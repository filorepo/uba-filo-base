// Isolated QA server provides existing speech and local Whisper, with paid calls forbidden.
// Actual WebRTC -> AudioWorklet -> POST alignment -> buffered playback -> timed captions.
async page => {
  const checks=[],errors=[];const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const route=route=>route.request().method()==='GET'||new URL(route.request().url()).pathname==='/api/philosopher/align'?route.continue():route.abort();
  const onError=error=>errors.push(error.message);
  await page.route('**/api/**',route);page.on('pageerror',onError);
  try{
    await page.goto('http://127.0.0.1:8765/');await page.waitForFunction(()=>typeof PhilosopherVoice==='function');
    await page.evaluate(async()=>{
      const input=await fetch('/_qa/audio').then(r=>r.json());
      const raw=atob(input.pcm_base64),view=new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer),samples=new Float32Array(raw.length/2);
      for(let i=0;i<samples.length;i++)samples[i]=view.getInt16(i*2,true)/32768;
      window.referenceWords=input.words;window.wiredResult={words:[],captions:[],ended:false,error:null};
      window.rtcVoice=new PhilosopherVoice({
        align:async(body,signal)=>{
          const response=await fetch('/api/philosopher/align',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,session_id:input.session_id}),signal});
          const result=await response.json();if(!response.ok)throw Error(result.error);
          wiredResult.words.push(...result.words);return result;
        },
        onCaption:words=>{if(words.length)wiredResult.captions.push({words,time:rtcVoice.clock()});},
        onState:()=>{},onEnd:()=>wiredResult.ended=true,onError:error=>wiredResult.error=error.message
      });await rtcVoice.ready;
      window.signalContext=new AudioContext();await signalContext.resume();
      const buffer=signalContext.createBuffer(1,samples.length,input.sample_rate);buffer.copyToChannel(samples,0);
      const dest=signalContext.createMediaStreamDestination();window.speech=signalContext.createBufferSource();speech.buffer=buffer;speech.connect(dest);
      window.peerA=new RTCPeerConnection();window.peerB=new RTCPeerConnection();
      for(const [from,to] of [[peerA,peerB],[peerB,peerA]])from.onicecandidate=e=>{if(e.candidate)to.addIceCandidate(e.candidate).catch(e=>wiredResult.error=e.message);};
      peerB.ontrack=e=>void rtcVoice.attach(e.streams[0]||new MediaStream([e.track]));
      for(const track of dest.stream.getTracks())peerA.addTrack(track,dest.stream);
      const offer=await peerA.createOffer();await peerA.setLocalDescription(offer);await peerB.setRemoteDescription(offer);
      const answer=await peerB.createAnswer();await peerB.setLocalDescription(answer);await peerA.setRemoteDescription(answer);
    });
    await page.waitForFunction(()=>peerB.connectionState==='connected'&&rtcVoice.remoteAudio?.readyState>=2);
    await page.evaluate(()=>{rtcVoice.begin();speech.onended=()=>rtcVoice.finish();speech.start();});
    await page.waitForFunction(()=>wiredResult.captions.length>0,{},{timeout:25000});
    check(await page.evaluate(()=>wiredResult.words.length>5),'Local alignment recognizes received speech');
    check(await page.evaluate(()=>{const chunk=rtcVoice.timeline[0],frame=wiredResult.captions[0];return Math.abs(frame.time-chunk.start-chunk.words[0].start)<.2;}),'Recognized word uses the audible playback timestamp');
    await page.waitForFunction(()=>wiredResult.ended,{},{timeout:25000});
    check(await page.evaluate(()=>!wiredResult.error&&rtcVoice.pending===0),'Playback and local alignment finish successfully');
    check(await page.evaluate(()=>{const fold=w=>w.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu,'');const spoken=new Set(referenceWords.map(fold)),shown=new Set(wiredResult.captions.flatMap(f=>f.words).map(fold));return [...spoken].filter(w=>shown.has(w)).length>=spoken.size*.5;}),'Subtitles contain the words spoken in the received audio');
    check(!errors.length,'No browser errors');return {checks,errors};
  }catch(error){return {checks,errors,failure:error.message,diagnostics:await page.evaluate(()=>window.wiredResult)};}
  finally{await page.evaluate(()=>{window.rtcVoice?.close();window.peerA?.close();window.peerB?.close();void window.signalContext?.close();});await page.unroute('**/api/**',route);page.off('pageerror',onError);}
}
