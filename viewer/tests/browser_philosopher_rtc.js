// Real local WebRTC peers: remote-track capture, no microphone or paid provider.
async page => {
  const checks=[],errors=[];const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const route=route=>route.request().method()==='GET'?route.continue():route.abort();
  const onError=error=>errors.push(error.message);
  await page.route('**/api/**',route);page.on('pageerror',onError);
  try{
    await page.goto('http://127.0.0.1:8765/');await page.waitForFunction(()=>typeof PhilosopherVoice==='function');
    await page.evaluate(async()=>{
      window.rtcResult={peak:0,ended:false,captions:[],error:null};
      window.rtcVoice=new PhilosopherVoice({
        align:async body=>{const raw=atob(body.pcm_base64);for(let i=0;i<raw.length;i+=2){const n=raw.charCodeAt(i)|(raw.charCodeAt(i+1)<<8);rtcResult.peak=Math.max(rtcResult.peak,Math.abs(n>32767?n-65536:n));}return {words:rtcResult.peak>10?[{word:'Señal',start:.2,end:.5}]:[]};},
        onCaption:w=>rtcResult.captions.push(w.join(' ')),onState:()=>{},onEnd:()=>rtcResult.ended=true,onError:e=>rtcResult.error=e.message
      });await rtcVoice.ready;
      window.signalContext=new AudioContext();await signalContext.resume();
      const osc=signalContext.createOscillator(),gain=signalContext.createGain(),dest=signalContext.createMediaStreamDestination();
      gain.gain.value=.02;osc.connect(gain);gain.connect(dest);osc.start();window.rtcOscillator=osc;
      window.peerA=new RTCPeerConnection();window.peerB=new RTCPeerConnection();
      for(const [from,to] of [[peerA,peerB],[peerB,peerA]])from.onicecandidate=e=>{if(e.candidate)to.addIceCandidate(e.candidate).catch(e=>rtcResult.error=e.message);};
      peerB.ontrack=e=>{window.remoteTrack=e.track;void rtcVoice.attach(e.streams[0]||new MediaStream([e.track]));};
      for(const track of dest.stream.getTracks())peerA.addTrack(track,dest.stream);
      const offer=await peerA.createOffer();await peerA.setLocalDescription(offer);await peerB.setRemoteDescription(offer);
      const answer=await peerB.createAnswer();await peerB.setLocalDescription(answer);await peerA.setRemoteDescription(answer);
    });
    await page.waitForFunction(()=>peerB.connectionState==='connected');await page.evaluate(()=>rtcVoice.begin());
    await page.waitForFunction(()=>rtcVoice.length>rtcVoice.capture.sampleRate*1.2);
    await page.evaluate(()=>{rtcOscillator.stop();rtcVoice.finish();});await page.waitForFunction(()=>rtcResult.ended);
    const result=await page.evaluate(()=>rtcResult);
    check(result.peak>10,'Remote WebRTC PCM contains audible samples');
    check(await page.evaluate(()=>rtcVoice.remoteAudio.volume===0),'Remote stream decoder remains inaudible');
    check(result.captions.includes('Señal'),'Remote audio produces timed captions');check(!result.error&&!errors.length,'No audio/RTC errors');
    return {checks,errors,peak:result.peak};
  }catch(error){return {checks,errors,failure:error.message,diagnostics:await page.evaluate(()=>window.rtcResult)};}
  finally{await page.evaluate(()=>{window.rtcVoice?.close();window.peerA?.close();window.peerB?.close();void window.signalContext?.close();});await page.unroute('**/api/**',route);page.off('pageerror',onError);}
}
