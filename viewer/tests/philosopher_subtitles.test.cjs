const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../static/philosopher_audio.js'),'utf8');
function fixture(align=async()=>({words:[{word:'Primera',start:.2,end:.6},{word:'segunda.',start:1.4,end:1.8}]})){
  const captions=[],states=[],sources=[],contexts=[];let ended=0;const timers=new Map();let id=0;
  class AudioContext {
    constructor(){this.sampleRate=24000;this.currentTime=0;this.state='running';this.destination={};this.audioWorklet={addModule:async()=>{}};contexts.push(this);}
    async resume(){this.state='running';}async suspend(){this.state='suspended';}async close(){this.state='closed';}
    createBuffer(ch,length,rate){return {duration:length/rate,copyToChannel:x=>{this.samples=x;}};}
    createBufferSource(){const source={connect(){},disconnect(){},start(t){this.startTime=t;},stop(){this.stopped=true;}};sources.push(source);return source;}
    getOutputTimestamp(){return {contextTime:this.currentTime};}
  }
  const ctx={window:{},AudioContext,Float32Array,Uint8Array,DataView,AbortController,Math,Promise,
    btoa:x=>Buffer.from(x,'binary').toString('base64'),
    setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},clearTimeout:key=>timers.delete(key)};
  vm.createContext(ctx);vm.runInContext(source,ctx);
  const voice=new ctx.window.PhilosopherVoice({align,onCaption:w=>captions.push([...w]),onState:x=>states.push(x),onEnd:()=>ended++,onError:e=>{throw e;}});
  return {voice,captions,states,sources,contexts,timers,get ended(){return ended;}};
}
async function chunk(f,seconds=2){f.voice.frames=[new Float32Array(24000*seconds).fill(.02)];f.voice.length=24000*seconds;f.voice.flush();await f.voice.serial;await Promise.resolve();}
async function complete(f){f.voice.finish();const tail=[...f.timers.values()].find(t=>t.ms===450);assert.ok(tail);tail.fn();await f.voice.serial;await Promise.resolve();}
test('audio waits for measured timestamps and captions follow irregular speech, not word count',async()=>{
  let resolve;const f=fixture(()=>new Promise(r=>resolve=r));await f.voice.ready;f.voice.begin();
  f.voice.frames=[new Float32Array(48000).fill(.02)];f.voice.length=48000;f.voice.flush();await Promise.resolve();
  assert.equal(f.sources.length,0,'no audio before alignment');
  resolve({words:[{word:'Primera',start:.2,end:.6},{word:'segunda.',start:1.4,end:1.8}]});await f.voice.serial;assert.equal(f.sources.length,0);await complete(f);
  const start=f.sources[0].startTime;
  f.voice.output.currentTime=start+.1;f.voice.tick();assert.deepEqual(f.captions.at(-1),[]);
  f.voice.output.currentTime=start+.25;f.voice.tick();assert.deepEqual(f.captions.at(-1),['Primera']);
  f.voice.output.currentTime=start+1.2;f.voice.tick();assert.deepEqual(f.captions.at(-1),['Primera'],'long gap has no invented words');
  f.voice.output.currentTime=start+1.5;f.voice.tick();assert.deepEqual(f.captions.at(-1),['Primera','segunda.']);
  f.voice.pause(true);assert.equal(f.voice.output.state,'suspended');assert.deepEqual(f.captions.at(-1),[]);
  f.voice.pause(false);assert.deepEqual(f.captions.at(-1),['Primera','segunda.']);
  f.voice.finished=true;f.voice.active=false;f.voice.output.currentTime=start+2.1;f.voice.tick();assert.equal(f.ended,1);
  f.voice.close();
});
test('watchdog progress counts audible capture and playback, not empty or silent capture',async()=>{
  const f=fixture();await f.voice.ready;f.voice.begin();
  assert.deepEqual({...f.voice.progress()},{received:0,heard:0});
  f.voice.receive(new Float32Array(2400));assert.equal(f.voice.progress().received,0);
  f.voice.receive(new Float32Array(2400).fill(.02));assert.equal(f.voice.progress().received,2400);
  await chunk(f);await complete(f);const start=f.sources[0].startTime;
  f.voice.output.currentTime=start+.5;assert.ok(f.voice.progress().heard>=500);
  f.voice.cancel();assert.deepEqual({...f.voice.progress()},{received:0,heard:0});f.voice.close();
});
test('short answer waits for alignment and plays contiguous chunks without cumulative drift',async()=>{
  const f=fixture();await f.voice.ready;f.voice.begin();await chunk(f);
  f.voice.output.currentTime=12;await chunk(f);
  assert.equal(f.sources.length,0,'short responses still wait for completion');await complete(f);
  assert.equal(f.sources[0].startTime,12.08);assert.equal(f.sources[1].startTime,14.08);
  f.voice.output.currentTime=14.4;f.voice.tick();assert.deepEqual(f.captions.at(-1),['Primera','segunda.','Primera']);
  assert.ok(f.voice.heardMs()>2000);f.voice.close();
});
test('interrupt aborts alignment, stops scheduled sources, and cannot revive a stale response',async()=>{
  let resolve,signal;const f=fixture((_,s)=>{signal=s;return new Promise(r=>resolve=r);});await f.voice.ready;f.voice.begin();
  const pending=chunk(f);await Promise.resolve();f.voice.cancel();assert.equal(signal.aborted,true);
  resolve({words:[]});await pending;assert.equal(f.sources.length,0);
  const g=fixture();await g.voice.ready;g.voice.begin();await chunk(g);await complete(g);g.voice.cancel();assert.equal(g.sources[0].stopped,true);
  assert.equal(g.voice.timeline.length,0);f.voice.close();g.voice.close();assert.ok(g.contexts.every(c=>c.state==='closed'));
});
test('an alignment failure preserves actual audio and does not fabricate captions',async()=>{
  const f=fixture(async()=>{throw Error('offline');});await f.voice.ready;f.voice.begin();await chunk(f);await complete(f);
  assert.equal(f.sources.length,1);f.voice.output.currentTime=f.sources[0].startTime+.1;f.voice.tick();assert.ok(f.states.includes('uncaptioned'));assert.equal(f.voice.timeline[0].words.length,0);f.voice.close();
});
test('context overlap affects recognition only: playback samples are not duplicated',async()=>{
  const inputs=[];const f=fixture(async body=>{inputs.push(body);return {words:[{word:'previo',start:0,end:.2},{word:'actual',start:.7,end:1}]};});
  await f.voice.ready;f.voice.begin();await chunk(f);await chunk(f);await complete(f);
  assert.equal(Buffer.from(inputs[1].pcm_base64,'base64').length,24000*2*2.4);
  assert.equal(f.sources[1].buffer.duration,2);assert.deepEqual([...f.voice.timeline[1].words.map(w=>w.word)],['actual']);f.voice.close();
});
const ui=fs.readFileSync(path.join(__dirname,'../static/philosopher.js'),'utf8');
function subtitleFixture(){
  let now=0;const timers=new Map();let id=0;
  const subtitles={hidden:true,style:{},textContent:''};Object.defineProperty(subtitles,'scrollHeight',{get:()=>subtitles.textContent.length>25?125:40});
  const s={voice:{clock:()=>now}},viewport={getBoundingClientRect:()=>({left:0,right:1400})};
  const ctx={session:s,subtitles,viewport,window:{innerWidth:1400},context:{reader:{getBoundingClientRect:()=>({left:360,right:1280})}},
    setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},clearTimeout:key=>timers.delete(key),
    getComputedStyle:n=>n===viewport?{paddingLeft:'240',paddingRight:'0'}:{lineHeight:'40'}};
  vm.createContext(ctx);vm.runInContext(ui.slice(ui.indexOf('  function positionSubtitles('),ui.indexOf('  function rebuild(')),ctx);
  return {ctx,s,subtitles,advance:t=>{now=t;ctx.renderSubtitles(s);}};
}
test('sentence boundary holds the latest displayed word for at least one second, including final word',()=>{
  const f=subtitleFixture(),{ctx,s,subtitles}=f;
  ctx.showSubtitles(s,['Una']);f.advance(.4);ctx.showSubtitles(s,['Una','frase.']);
  f.advance(.6);ctx.showSubtitles(s,['Una','frase.','Otra']);assert.equal(subtitles.textContent,'Una frase.');
  f.advance(1.39);assert.equal(subtitles.textContent,'Una frase.');
  f.advance(1.41);assert.equal(subtitles.textContent,'Otra');
  ctx.showSubtitles(s,[]);f.advance(2.40);assert.equal(subtitles.textContent,'Otra');
  f.advance(2.42);assert.equal(subtitles.hidden,true);
  assert.equal(subtitles.style.left,'820px');assert.equal(subtitles.style.width,'920px');assert.equal(subtitles.style.paddingInline,'64px');
});
test('two-line boundary retains words received during the hold, without dropping final pending subtitles',()=>{
  const f=subtitleFixture(),{ctx,s,subtitles}=f;
  ctx.showSubtitles(s,['Palabras','largas','que']);f.advance(.3);
  ctx.showSubtitles(s,['Palabras','largas','que','llenan','las','dos','líneas']);
  assert.equal(subtitles.textContent,'Palabras largas que');ctx.showSubtitles(s,[]);
  f.advance(.99);assert.equal(subtitles.textContent,'Palabras largas que');
  f.advance(1.01);assert.equal(subtitles.textContent,'llenan las dos líneas');
  f.advance(2);assert.equal(subtitles.textContent,'llenan las dos líneas');
  f.advance(2.02);assert.equal(subtitles.hidden,true);
});

test('long answer starts after a short aligned buffer and subsequent chunks share the schedule',async()=>{
  const f=fixture();await f.voice.ready;f.voice.begin();await chunk(f,4);assert.equal(f.sources.length,0);
  await chunk(f,4);assert.equal(f.sources.length,2,'does not wait for response.done');
  const start=f.sources[0].startTime;assert.equal(f.sources[1].startTime,start+4);
  f.voice.output.currentTime=start+2;await chunk(f,4);assert.equal(f.sources[2].startTime,start+8);
  assert.equal(f.ended,0);f.voice.close();
});
test('stalled alignment times out without blocking the actual voice',async()=>{
  const f=fixture(()=>new Promise(()=>{}));await f.voice.ready;f.voice.begin();
  f.voice.frames=[new Float32Array(48000).fill(.02)];f.voice.length=48000;f.voice.flush();await Promise.resolve();
  const timeout=[...f.timers.values()].find(t=>t.ms===15000);assert.ok(timeout);timeout.fn();
  await f.voice.serial;await complete(f);assert.equal(f.sources.length,1);assert.equal(f.voice.timeline[0].words.length,0);f.voice.close();
});
function lifecycle(){
  const errors=[],states=[],timers=new Map();let id=0,finished=0,now=0;
  const s={voice:{cancel(){},begin(){},finish(){finished++;}}};
  const ctx={session:s,performance:{now:()=>now},preferences:{mode:'subtitles'},subtitles:{dataset:{}},setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},clearTimeout:key=>timers.delete(key),
    fail:(_,e)=>errors.push(e.message),status:(label,state)=>states.push({label,state}),microphone(){},clearSubtitles(){},capture:()=>({}),send:()=>true};
  vm.createContext(ctx);vm.runInContext(ui.slice(ui.indexOf('  function watchTurn('),ui.indexOf('  async function start(')),ctx);
  return {ctx,s,errors,states,timers,elapse:ms=>{now+=ms;},get finished(){return finished;}};
}
test('completed response with no audio or tools fails explicitly instead of staying thinking',()=>{
  const f=lifecycle();f.ctx.event(f.s,{type:'response.created',response:{id:'r1'}});
  f.ctx.event(f.s,{type:'response.done',response:{status:'completed',output:[]}});
  assert.match(f.errors[0],/sin generar voz/);
});
test('provider completion does not finish remote audio early, while a missing end event has a timeout',()=>{
  const f=lifecycle();f.ctx.event(f.s,{type:'response.created',response:{id:'r1'}});
  f.ctx.event(f.s,{type:'output_audio_buffer.started',response_id:'r1'});
  f.ctx.event(f.s,{type:'response.done',response:{status:'completed',output:[]}});
  assert.equal(f.finished,0);assert.equal(f.errors.length,0);
  f.elapse(45000);[...f.timers.values()].at(-1).fn();assert.match(f.errors[0],/a tiempo/);
  f.ctx.event(f.s,{type:'output_audio_buffer.stopped',response_id:'r1'});assert.equal(f.finished,1);
});
test('token truncation is identified as a response limit, not an incomplete user question',()=>{
  const f=lifecycle();f.ctx.event(f.s,{type:'response.done',response:{status:'incomplete',status_details:{reason:'max_output_tokens'}}});
  assert.match(f.errors[0],/límite de la respuesta/);
});

test('single-word captions replace immediately, stay singular, and hold the last word at the end',()=>{
  const f=subtitleFixture();f.s.mode='word';f.ctx.showSubtitles(f.s,['Una','frase']);assert.equal(f.subtitles.textContent,'frase');
  f.advance(.2);f.ctx.showSubtitles(f.s,['Una','frase','completa.']);assert.equal(f.subtitles.textContent,'completa.');
  f.ctx.showSubtitles(f.s,[]);f.advance(1.19);assert.equal(f.subtitles.textContent,'completa.');
  f.advance(1.21);assert.equal(f.subtitles.hidden,true);
});
test('no-caption voice schedules every received frame without alignment or a sentence buffer',async()=>{
  let aligned=0;const f=fixture(async()=>{aligned++;throw Error('Must not align');});await f.voice.ready;f.voice.mode='none';f.voice.begin();
  for(let i=0;i<40;i++)f.voice.receive(new Float32Array(2400).fill(.02));
  assert.equal(aligned,0);assert.equal(f.sources.length,40);assert.equal(f.voice.pending,0);
  assert.equal(f.sources[1].startTime,f.sources[0].startTime+.1);
  f.voice.output.currentTime=.2;f.voice.tick();assert.equal(f.states.at(-1),'speaking');assert.ok(f.captions.every(w=>!w.length));
  f.voice.pause(true);assert.equal(f.voice.output.state,'suspended');f.voice.pause(false);
  await complete(f);f.voice.output.currentTime=5;f.voice.tick();assert.equal(f.ended,1);f.voice.close();
});
test('no-subtitle mode never renders transcript words',()=>{
  const f=subtitleFixture();f.s.mode='none';f.ctx.showSubtitles(f.s,['Nunca','dibujar']);assert.equal(f.subtitles.hidden,true);assert.equal(f.subtitles.textContent,'');
});

test('fluent speech interruption cancels output and ignores delayed events from that response',()=>{
  const f=lifecycle(),sent=[];f.ctx.preferences.mode='none';f.ctx.send=(_,data)=>{sent.push(data);return true;};
  f.ctx.event(f.s,{type:'response.created',response:{id:'r1'}});f.ctx.event(f.s,{type:'output_audio_buffer.started',response_id:'r1'});
  f.ctx.event(f.s,{type:'input_audio_buffer.speech_started'});
  assert.equal(f.s.responding,false);assert.equal(f.s.speaking,true);
  assert.deepEqual(sent.map(e=>e.type),['response.cancel','output_audio_buffer.clear']);
  assert.equal(sent[0].response_id,'r1');assert.equal(f.s.turnEpoch,1);
  f.ctx.event(f.s,{type:'response.done',response:{id:'r1',status:'cancelled'}});
  f.ctx.event(f.s,{type:'output_audio_buffer.stopped',response_id:'r1'});
  assert.equal(f.errors.length,0);assert.equal(f.finished,0);
});
test('interrupting during a context request prevents a late old response from being created',async()=>{
  const f=lifecycle();let resolve;const sent=[];f.s.queue=Promise.resolve();f.ctx.send=(_,data)=>{sent.push(data);return true;};
  f.ctx.api=()=>new Promise(r=>resolve=r);f.s.responding=true;f.s.mode='none';
  const pending=f.ctx.update(f.s,{position:{}},true);await Promise.resolve();
  f.ctx.interruptResponse(f.s);resolve({instructions:'old passage'});await pending;
  assert.equal(sent.some(x=>x.type==='response.create'),false);
});
