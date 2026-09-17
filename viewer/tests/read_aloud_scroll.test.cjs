const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../static/read_aloud.js'), 'utf8');
// Exercise the production function with geometry fixtures, without audio/API.
const fn = source.slice(source.indexOf('  function scrollToRange('), source.indexOf('  function track('));
function run(y, options = {}) {
  const calls = [];
  const s = {follow:true, scrollUntil:0, followPointEnd:1, followPoint:'0:1', audio:{currentTime:2}, ...options.session};
  const scope = {
    window:{ViewerDialogs:{active:()=>!!options.modal}},
    document:{querySelector:()=>null},
    viewport:{scrollTop:1000,getBoundingClientRect:()=>({top:0,bottom:800}),scrollTo:x=>calls.push(x)},
    ui:{player:{getBoundingClientRect:()=>({top:750})}},
    performance:{now:()=>1000}, matchMedia:()=>({matches:!!options.reduced}),
  };
  vm.createContext(scope);
  vm.runInContext(fn + '\nthis.followRange = scrollToRange;', scope);
  scope.followRange(s, {getBoundingClientRect:()=>({top:y,bottom:y+20,height:20})}, !!options.force);
  return calls;
}

test('stays still above the bottom 30% of usable space',()=>{
  for (const y of [0,100,369,460,506]) assert.equal(run(y).length,0);
});
test('at the 70% threshold, recenters in one discrete movement',()=>{
  const [call]=run(506.2);
  assert.ok(Math.abs(call.top-1137.2)<0.001);
  assert.equal(call.behavior,'smooth');
});
test('remains still after recentering instead of following each frame',()=>{
  const [call]=run(600);
  const newY=600-(call.top-1000);
  for(let i=0;i<120;i++) assert.equal(run(newY).length,0);
});
test('manual scroll and modal suppress following',()=>{
  assert.equal(run(600,{session:{follow:false}}).length,0);
  assert.equal(run(600,{modal:true}).length,0);
  assert.equal(run(600,{force:true,modal:true}).length,0);
});
test('seek and return-to-reading can recenter before the threshold',()=>{
  assert.equal(run(100,{force:true})[0].top,731);
});
test('reduced motion also uses a discrete movement',()=>{
  assert.equal(run(600,{reduced:true})[0].behavior,'instant');
});
test('tracking uses the actual spoken word without camera interpolation',()=>{
  assert.ok(source.includes('scrollToRange(s, s.followRange)'));
  assert.ok(!source.includes('cameraRange('));
  assert.ok(!source.includes('function lineMotion('));
});
test('waits for a period and for the spoken word to finish',()=>{
  assert.equal(run(600,{session:{followPointEnd:null}}).length,0);
  assert.equal(run(600,{session:{followPointEnd:3}}).length,0);
  assert.equal(run(600,{session:{followPointEnd:2}}).length,1);
});
test('does not restart smooth movement every frame or at a nearby period',()=>{
  assert.equal(run(600,{session:{scrolledPoint:'0:1'}}).length,0);
  assert.equal(run(600,{session:{scrollUntil:1500}}).length,0);
});
