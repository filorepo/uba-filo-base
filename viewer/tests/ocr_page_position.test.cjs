const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../static/app.js'),'utf8');
const fn=source.slice(source.indexOf('  function currentOcrPageIndex('),source.indexOf('  function ocrPageMarks('));
function lookup(count,top,pack=false){
  let reads=0;
  const marks=Array.from({length:count},(_,i)=>({getBoundingClientRect(){reads++;return {top:i*1000};}}));
  const context={els:{viewport:{querySelector:()=>pack}}};vm.createContext(context);vm.runInContext(fn,context);
  return {index:context.currentOcrPageIndex(marks,top),reads};
}
test('large book position needs logarithmic geometry reads',()=>{
  const result=lookup(2060,1499000);assert.equal(result.index,1499);assert.ok(result.reads<=12);
});
test('start, threshold, last page and empty document',()=>{
  assert.equal(lookup(0,0).index,-1);assert.equal(lookup(2,-97).index,-1);
  assert.equal(lookup(2,-96).index,0);assert.equal(lookup(2,904).index,1);
  assert.equal(lookup(2060,3000000).index,2059);
});
test('collapsed packs keep their existing linear position semantics',()=>{
  const result=lookup(4,1000,true);assert.equal(result.index,1);assert.equal(result.reads,4);
});
