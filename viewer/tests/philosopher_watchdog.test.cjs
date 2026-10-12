const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../static/philosopher.js'),'utf8');
const watchdog=source.slice(source.indexOf('  function watchTurn('),source.indexOf('  function requestResponse('));
function fixture(){
  let now=0,id=0,received=0,heard=0;const timers=new Map(),errors=[];
  const s={responding:true,voice:{paused:false,progress:()=>({received,heard})}};
  const ctx={session:s,performance:{now:()=>now},setTimeout:(fn,delay)=>{timers.set(++id,{fn,at:now+delay});return id;},clearTimeout:key=>timers.delete(key),fail:(_,error)=>errors.push(error.message)};
  vm.createContext(ctx);vm.runInContext(watchdog,ctx);ctx.watchTurn(s);
  function advance(ms){const end=now+ms;for(;;){const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;now=next[1].at;timers.delete(next[0]);next[1].fn();}now=end;}
  return {s,ctx,errors,timers,advance,receive:()=>received++,hear:()=>heard+=5000};
}
test('a voice that keeps playing survives beyond the old three minute cutoff',()=>{
  const f=fixture();f.s.playbackStarted=true;
  for(let i=0;i<72;i++){f.hear();f.advance(5000);}
  assert.deepEqual(f.errors,[]);assert.equal(f.timers.size,1);
});
test('audible input keeps a slow preparation alive, then a true stall expires',()=>{
  const f=fixture();for(let i=0;i<18;i++){f.receive();f.advance(5000);}
  assert.deepEqual(f.errors,[]);f.advance(44999);assert.deepEqual(f.errors,[]);
  f.advance(1);assert.match(f.errors[0],/preparar la voz/);
});
test('a stalled playback expires after 45 seconds without progress',()=>{
  const f=fixture();f.s.playbackStarted=true;f.advance(45000);
  assert.match(f.errors[0],/dejó de avanzar/);
});
test('pausing the output does not consume the inactivity allowance',()=>{
  const f=fixture();f.s.voice.paused=true;f.advance(300000);assert.deepEqual(f.errors,[]);
  f.s.voice.paused=false;f.advance(45000);assert.equal(f.errors.length,1);
});
test('rearming leaves one watchdog and stale sessions cannot fail the new session',()=>{
  const f=fixture();f.advance(40000);f.ctx.watchTurn(f.s);assert.equal(f.timers.size,1);
  f.advance(44000);assert.deepEqual(f.errors,[]);f.ctx.session={};f.advance(5000);
  assert.deepEqual(f.errors,[]);assert.equal(f.timers.size,0);
});
