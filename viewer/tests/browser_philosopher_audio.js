// Actual Web Audio/AudioWorklet, synthetic in-memory signal and mocked alignment.
// No microphone, provider calls or persisted data.
async page => {
  const checks=[],errors=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  await page.route('**/api/**',route=>route.request().method()==='GET'?route.continue():route.abort());
  page.on('pageerror',error=>errors.push(error.message));
  try{
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(()=>typeof PhilosopherVoice==='function');
    await page.evaluate(async()=>{
      window.captionFrames=[];window.voiceDone=false;window.voiceError=null;
      window.testVoice=new PhilosopherVoice({
        align:async()=>({words:[{word:'Primera',start:.2,end:.5},{word:'segunda.',start:.9,end:1.15}]}),
        onCaption:words=>captionFrames.push({words,time:testVoice.clock()}),onState:()=>{},onEnd:()=>voiceDone=true,
        onError:error=>{window.voiceError=error.message;}
      });
      await testVoice.ready;
      window.signalContext=new AudioContext();await signalContext.resume();
      const oscillator=signalContext.createOscillator(),gain=signalContext.createGain(),dest=signalContext.createMediaStreamDestination();
      gain.gain.value=.01;oscillator.connect(gain);gain.connect(dest);oscillator.start();window.testOscillator=oscillator;
      await testVoice.attach(dest.stream);testVoice.begin();
    });
    await page.waitForFunction(()=>testVoice.length>testVoice.capture.sampleRate);
    check(await page.evaluate(()=>testVoice.sources.size===0),'Capture is silent until audio is aligned');
    await page.evaluate(()=>{testOscillator.stop();testVoice.finish();});
    await page.waitForFunction(()=>captionFrames.some(f=>f.words.join(' ')==='Primera'));
    check(await page.evaluate(()=>{const frame=captionFrames.find(f=>f.words.join(' ')==='Primera');return Math.abs(frame.time-testVoice.timeline[0].start-.2)<.15;}),'Caption follows actual device playback timestamp');
    await page.evaluate(()=>testVoice.pause(true));
    await page.waitForFunction(()=>testVoice.output.state==='suspended');
    const paused=await page.evaluate(()=>testVoice.output.currentTime);
    await page.waitForTimeout(350);
    check(await page.evaluate(t=>Math.abs(testVoice.output.currentTime-t)<.02,paused),'Pause freezes the audio clock');
    await page.evaluate(()=>testVoice.pause(false));
    await page.waitForFunction(()=>captionFrames.some(f=>f.words.join(' ')==='Primera segunda.'));
    await page.waitForFunction(()=>voiceDone);
    check(await page.evaluate(()=>!voiceError&&captionFrames.at(-1).words.length===0),'End clears captions after audible playback');
    await page.evaluate(()=>{testVoice.close();void signalContext.close();});
    await page.waitForFunction(()=>testVoice.output.state==='closed'&&testVoice.capture.state==='closed');
    await page.evaluate(async()=>{
      window.liveAligned=0;window.liveEnded=false;window.liveCaptions=[];
      window.liveVoice=new PhilosopherVoice({mode:'none',align:async()=>{liveAligned++;throw Error('Unexpected alignment');},onCaption:w=>liveCaptions.push(w),onState:()=>{},onEnd:()=>liveEnded=true,onError:e=>voiceError=e.message});
      await liveVoice.ready;window.liveContext=new AudioContext();await liveContext.resume();
      window.liveOscillator=liveContext.createOscillator();const gain=liveContext.createGain(),dest=liveContext.createMediaStreamDestination();gain.gain.value=.02;liveOscillator.connect(gain);gain.connect(dest);liveOscillator.start();
      await liveVoice.attach(dest.stream);liveVoice.begin();
    });
    await page.waitForFunction(()=>liveVoice.sources.size>0&&liveVoice.heardMs()>100);
    check(await page.evaluate(()=>liveAligned===0&&liveVoice.active&&liveVoice.captureOffset<3),'Fluent voice plays before response end without any alignment');
    check(await page.evaluate(()=>liveCaptions.every(w=>!w.length)),'Fluent voice produces no subtitle words');
    await page.evaluate(()=>{liveOscillator.stop();liveVoice.finish();});await page.waitForFunction(()=>liveEnded);
    await page.evaluate(()=>{liveVoice.close();void liveContext.close();});
    check(errors.length===0,'No browser errors');
  }catch(error){return {checks,errors,failure:error.message};}
  return {checks,errors};
}
