const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../static/read_aloud.js'),'utf8');
const restore=source.slice(source.indexOf('  function restoreFollow('),source.indexOf('  async function resumePractice('));
function fixture(overrides={}) {
  const events=[];
  const scope={session:{follow:true,audio:{paused:false},raf:7},document:{hidden:false},
    cancelAnimationFrame:id=>events.push(['cancel',id]),
    requestAnimationFrame:fn=>{scope.callback=fn;return 8;},tick:s=>events.push(['tick',s]),...overrides};
  vm.createContext(scope);vm.runInContext(restore+'\nthis.restore=restoreFollow;',scope);
  return {scope,events};
}
test('returning to visible window restarts one RAF and requests recovery',()=>{
  const {scope,events}=fixture();scope.restore();
  assert.equal(scope.session.resumeFollow,true);assert.equal(scope.session.raf,8);
  assert.deepEqual(events,[['cancel',7]]);scope.callback();assert.equal(events[1][0],'tick');
});
test('does not override manual scrolling, pause, hidden tabs or absent audio',()=>{
  for(const overrides of [{session:null},{document:{hidden:true}},{session:{follow:false,audio:{paused:false}}},{session:{follow:true,audio:{paused:true}}},{session:{follow:true}}]) {
    const {scope,events}=fixture(overrides);scope.restore();assert.equal(events.length,0);assert.equal(scope.callback,undefined);
  }
});
test('focus, visibility and layout changes are wired to recovery',()=>{
  for(const text of ["window.addEventListener('focus', restoreFollow)","window.addEventListener('resize', restoreFollow)","document.addEventListener('fullscreenchange', restoreFollow)","else restoreFollow();"])assert.ok(source.includes(text));
});
