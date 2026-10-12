/* Buffered Cedar audio + locally measured timestamps, on one playback clock. */
(() => {
  'use strict';
  const join=frames=>{const result=new Float32Array(frames.reduce((n,x)=>n+x.length,0));let offset=0;for(const frame of frames){result.set(frame,offset);offset+=frame.length;}return result;};
  function pcmBase64(samples){
    const bytes=new Uint8Array(samples.length*2),view=new DataView(bytes.buffer);
    for(let i=0;i<samples.length;i++)view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);
    let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);
  }
  class Voice {
    constructor({align,onCaption,onState,onEnd,onError,mode='subtitles'}){
      Object.assign(this,{align,onCaption,onState,onEnd,onError,mode});
      this.capture=new AudioContext();this.output=new AudioContext();
      this.recordingSink=this.output.createMediaStreamDestination?.();
      this.outputMeter=this.output.createAnalyser?.();
      if(this.outputMeter){this.outputMeter.fftSize=1024;this.outputMeter.connect(this.output.destination);this.outputSamples=new Float32Array(this.outputMeter.fftSize);}
      this.epoch=0;this.closed=false;this.preroll=[];this.sources=new Set();this.timeline=[];this.pending=0;
      this.ready=Promise.all([this.capture.resume(),this.output.resume(),this.capture.audioWorklet.addModule('/philosopher_capture.worklet.js?v=20261008-timed1')]);
      this.ready.catch(error=>{if(!this.closed)this.onError(error);});
    }
    async attach(stream){
      await this.ready;if(this.closed)return;
      // Chromium needs an active media element to pull decoded remote RTP audio.
      // volume=0 keeps live audio inaudible; only the aligned buffer reaches speakers.
      this.remoteAudio=new Audio();this.remoteAudio.autoplay=true;this.remoteAudio.volume=0;
      this.remoteAudio.srcObject=stream;
      const playing=this.remoteAudio.play();
      this.input=this.capture.createMediaStreamSource(stream);
      this.recorder=new AudioWorkletNode(this.capture,'philosopher-capture');
      this.recorder.port.onmessage=e=>this.receive(e.data);
      this.recorder.onprocessorerror=()=>this.onError(Error('No se pudo capturar la voz para sincronizarla.'));
      this.input.connect(this.recorder);this.recorder.connect(this.capture.destination);
      await playing;
    }
    begin(){
      this.cancel();this.active=true;this.finished=false;this.frames=this.preroll.slice();this.length=this.frames.reduce((n,x)=>n+x.length,0);
      this.silentSamples=0;this.overlap=new Float32Array();this.serial=Promise.resolve();this.nextStart=0;this.startedPlayback=false;this.captureOffset=0;this.chunks=0;this.prepared=[];this.completedWords=[];
      this.receivedVoiceSamples=0;
      this.onState('buffering');
    }
    receive(samples){
      if(this.closed)return;
      this.preroll.push(samples);while(this.preroll.reduce((n,x)=>n+x.length,0)>this.capture.sampleRate*.4)this.preroll.shift();
      if(!this.active)return;
      this.frames.push(samples);this.length+=samples.length;
      let energy=0;for(const sample of samples)energy+=sample*sample;
      const quiet=Math.sqrt(energy/samples.length)<.006;
      if(!quiet)this.receivedVoiceSamples+=samples.length;
      this.silence=quiet?(this.silence||0)+samples.length:0;
      const rate=this.capture.sampleRate;
      this.silentSamples=quiet?this.silentSamples+samples.length:0;
      if(this.silentSamples>=rate*20){this.onError(Error('La conexión no está entregando voz audible. Volvé a activar Conversar.'));return;}
      if(this.mode==='none'){this.flush();return;}
      // Prefer pauses between phrases; hard cuts retain context for recognition.
      if(this.length>=rate*8||(this.length>=rate*4&&this.silence>=rate*.2))this.flush();
    }
    finish(){
      if(!this.active)return;
      const epoch=this.epoch;
      clearTimeout(this.tail);
      // Keep the jitter-buffer tail: data-channel stop can precede final samples.
      this.tail=setTimeout(()=>{if(epoch!==this.epoch||this.closed)return;this.active=false;this.flush();this.finished=true;if(!this.pending)this.playAll();this.tick();},450);
    }
    flush(){
      if(!this.length)return;
      const core=join(this.frames);this.frames=[];this.length=0;this.silence=0;
      if(this.mode==='none'){
        const rate=this.capture.sampleRate,offset=this.captureOffset;this.captureOffset+=core.length/rate;
        const buffer=this.output.createBuffer(1,core.length,rate);buffer.copyToChannel(core,0);
        this.prepared.push({buffer,words:[],offset});
        if(this.startedPlayback||this.finished||this.prepared.reduce((n,p)=>n+p.buffer.duration,0)>=.3)this.playAll();
        this.tick();return;
      }
      if(++this.chunks>32){this.onError(Error('La respuesta excedió el límite de audio de la conversación.'));return;}
      const rate=this.capture.sampleRate,prefix=this.overlap,pcm=join([prefix,core]),skip=prefix.length/rate;
      this.overlap=core.slice(-Math.round(rate*.4));
      const offset=this.captureOffset;this.captureOffset+=core.length/rate;
      const epoch=this.epoch,abort=this.chunkAbort;this.pending++;
      this.serial=this.serial.then(async()=>{
        if(this.closed||epoch!==this.epoch)return;
        let words=[];
        try{
          const controller=new AbortController(),stop=()=>controller.abort();
          abort.signal.addEventListener('abort',stop,{once:true});
          let timeout;
          try{
            const result=await Promise.race([
              this.align({pcm_base64:pcmBase64(pcm),sample_rate:rate},controller.signal),
              new Promise((_,reject)=>{timeout=setTimeout(()=>{controller.abort();reject(Error('La alineación tardó demasiado.'));},15000);})
            ]);
            words=result.words.filter(w=>(w.start+w.end)/2>=skip&&w.start<skip+core.length/rate)
              .map(w=>({...w,start:Math.max(0,w.start-skip),end:Math.min(core.length/rate,w.end-skip)}));
          }finally{clearTimeout(timeout);abort.signal.removeEventListener('abort',stop);}

        }catch(error){
          if(this.closed||epoch!==this.epoch||error.name==='AbortError')return;
          // Preserve the actual voice if alignment fails; never invent timestamps.
          // Playback reports the missing captions when this buffer is heard.
        }
        if(this.closed||epoch!==this.epoch)return;
        const buffer=this.output.createBuffer(1,core.length,rate);buffer.copyToChannel(core,0);
        this.prepared.push({buffer,words,offset});
      }).catch(error=>{if(!this.closed&&epoch===this.epoch)this.onError(error);}).finally(()=>{
        if(epoch===this.epoch){this.pending--;if(this.startedPlayback||this.finished&&!this.pending||this.prepared.reduce((n,p)=>n+p.buffer.duration,0)>=6)this.playAll();this.tick();}
      });
    }
    playAll(){
      // Keep a short head start instead of waiting for the entire remote answer.
      // New aligned buffers join the existing schedule without a processing gap.
      if(!this.prepared.length)return;
      const continuing=this.startedPlayback;this.startedPlayback=true;
      let start=Math.max(this.nextStart||0,this.output.currentTime+(continuing ? .035 : this.mode==='none' ? .12 : .08));
      for(const part of this.prepared){
        const source=this.output.createBufferSource();source.buffer=part.buffer;source.connect(this.outputMeter||this.output.destination);
        if(this.recordingSink)source.connect(this.recordingSink);
        const end=start+part.buffer.duration;
        this.timeline.push({start,end,words:part.words,offset:part.offset});this.sources.add(source);
        source.onended=()=>{this.sources.delete(source);source.disconnect();};source.start(start);start=end;
      }
      this.nextStart=start;this.prepared=[];
    }
    outputLevel(){
      if(!this.outputMeter||this.paused||!this.timeline.length)return 0;
      this.outputMeter.getFloatTimeDomainData(this.outputSamples);
      let energy=0;for(const sample of this.outputSamples)energy+=sample*sample;
      return Math.min(1,Math.sqrt(energy/this.outputSamples.length)*7);
    }
    clock(){
      const stamp=this.output.getOutputTimestamp?.();
      return stamp?.contextTime>0?stamp.contextTime:Math.max(0,this.output.currentTime-(this.output.baseLatency||0)-(this.output.outputLatency||0));
    }
    tick(){
      if(this.closed)return;clearTimeout(this.timer);
      const now=this.clock();
      while(this.timeline.length&&this.timeline[0].end<now){this.completedWords.push(...this.timeline[0].words.map(w=>w.word));this.lastHeard=this.timeline[0].offset+this.timeline[0].end-this.timeline[0].start;this.timeline.shift();}
      const chunk=this.timeline[0];
      if(!this.paused&&chunk&&now>=chunk.start){
        this.onState(this.mode==='none'||chunk.words.length?'speaking':'uncaptioned');
        const elapsed=now-chunk.start;
        // Recompute from timestamps, including after a delayed browser paint.
        const visible=chunk.words.filter(w=>w.start<=elapsed);
        this.onCaption([...this.completedWords,...visible.map(w=>w.word)]);
      }else if(!this.paused){this.onCaption([]);if(this.active||this.pending)this.onState('buffering');}
      if(this.finished&&!this.pending&&!this.timeline.length){this.finished=false;this.onCaption(this.completedWords);this.onCaption([]);this.onEnd();return;}
      this.timer=setTimeout(()=>this.tick(),40);
    }
    heardMs(){
      const chunk=this.timeline[0],now=this.clock();
      return Math.round(1000*(chunk&&now>=chunk.start?chunk.offset+Math.min(chunk.end-chunk.start,now-chunk.start):(this.lastHeard||0)));
    }
    progress(){return {received:this.receivedVoiceSamples||0,heard:this.heardMs()};}
    pause(value){
      if(this.closed||this.paused===value)return;this.paused=value;
      (value?this.output.suspend():this.output.resume()).catch(error=>{if(!this.closed)this.onError(error);});
      if(value)this.onCaption([]);else this.tick();
    }
    cancel(){
      this.epoch++;this.chunkAbort?.abort();this.chunkAbort=new AbortController();
      clearTimeout(this.tail);clearTimeout(this.timer);
      this.active=false;this.finished=false;this.pending=0;this.frames=[];this.length=0;this.timeline=[];this.prepared=[];this.completedWords=[];this.lastHeard=0;this.receivedVoiceSamples=0;
      for(const source of this.sources){source.onended=null;source.stop();source.disconnect();}this.sources.clear();this.onCaption([]);
    }
    close(){
      if(this.closed)return;
      this.cancel();this.closed=true;this.remoteAudio?.pause();if(this.remoteAudio)this.remoteAudio.srcObject=null;this.input?.disconnect();this.recorder?.disconnect();this.recorder?.port.close();
      this.outputMeter?.disconnect();void this.capture.close();void this.output.close();
    }
  }
  window.PhilosopherVoice=Voice;
})();
