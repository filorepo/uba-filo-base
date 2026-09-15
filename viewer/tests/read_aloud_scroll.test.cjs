const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../static/read_aloud.js'), 'utf8');
// Exercise the production function with geometry fixtures, without audio/API.
const fn = source.slice(source.indexOf('  function scrollToRange('), source.indexOf('  function track('));
function run(y, options = {}) {
  const calls = [];
  const s = {follow:true, scrollUntil:0, ...options.session};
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
test('scrolls before bottom, centering the active line in usable space',()=>{
  const [call] = run(460);
  assert.ok(call.top > 1000 && call.top < 1003); // small per-frame step, not a 91px jump
  assert.equal(call.behavior,'instant'); // animation is controlled by RAF
});
test('settles at the usable center',()=>assert.equal(run(369).length,0));
test('manual scroll and modal suppress following',()=>{
  assert.equal(run(600,{session:{follow:false}}).length,0);
  assert.equal(run(600,{modal:true}).length,0);
});
test('seek bypasses throttle and reduced motion uses instant scrolling',()=>{
  assert.equal(run(600,{force:true,session:{scrollUntil:1500}})[0].behavior,'instant');
  assert.equal(run(600,{reduced:true})[0].behavior,'instant');
});
test('long frame gaps are clamped to prevent jumps',()=>{
  assert.ok(run(900,{session:{followTime:0}})[0].top <= 1009);
});
test('camera advances during a line and across inter-word timestamp gaps',()=>{
  const scope = {};
  vm.createContext(scope);
  vm.runInContext(fn + '\nthis.camera = cameraRange;', scope);
  const s = {audio:{currentTime:0}, lineMotion:{
    from:{getBoundingClientRect:()=>({top:400,height:20})},
    to:{getBoundingClientRect:()=>({top:440,height:20})},start:0,end:4,
  }};
  const positions = [0,1,2,3,4].map(t=>{
    s.audio.currentTime=t; return scope.camera(s).getBoundingClientRect().top;
  });
  assert.deepEqual(positions,[400,410,420,430,440]);
  s.audio.currentTime=8;
  assert.equal(scope.camera(s).getBoundingClientRect().top,440);
});
