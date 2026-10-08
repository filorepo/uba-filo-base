/* Capture remote voice without forwarding it to the speakers. */
class PhilosopherCapture extends AudioWorkletProcessor {
  constructor(){super();this.frames=[];this.length=0;}
  process(inputs){
    const channels=inputs[0];
    if(channels?.length){
      const mono=new Float32Array(channels[0].length);
      for(const channel of channels)for(let i=0;i<mono.length;i++)mono[i]+=channel[i]/channels.length;
      this.frames.push(mono);this.length+=mono.length;
      if(this.length>=sampleRate*.1){
        const samples=new Float32Array(this.length);let offset=0;
        for(const frame of this.frames){samples.set(frame,offset);offset+=frame.length;}
        this.port.postMessage(samples,[samples.buffer]);this.frames=[];this.length=0;
      }
    }
    return true;
  }
}
registerProcessor('philosopher-capture',PhilosopherCapture);
