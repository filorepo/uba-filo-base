const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('viewer/static/organization_ui.js','utf8');
const functions=source.slice(source.indexOf('  function orderedResources('),source.indexOf('  async function resources('));
const scope={};vm.createContext(scope);vm.runInContext(functions,scope);
const items=[{id:'a',title:'Alfa',type:'synthesis'},{id:'b',title:'Beta',type:'synthesis'},{id:'c',title:'Mapa',type:'interactive'},{id:'d',title:'Delta',type:'synthesis'}];
const ids=rows=>Array.from(rows,i=>i.id);
test('default ordering is unchanged; saved order takes precedence; new resources follow',()=>{
 assert.deepEqual(ids(scope.orderedResources({items})),['c','a','b','d']);
 assert.deepEqual(ids(scope.orderedResources({items,order:['absent','b','a']})),['b','a','c','d']);
 assert.deepEqual(items.map(i=>i.id),['a','b','c','d']);
});
test('move before and after supports both directions and same-card drops',()=>{
 const move=(a,b,after)=>Array.from(scope.reorderedResources(items,['a','b','c','d'],a,b,after));
 assert.deepEqual(move('a','c',true),['b','c','a','d']);
 assert.deepEqual(move('d','b',false),['a','d','b','c']);
 assert.deepEqual(move('b','b',true),['a','b','c','d']);
 assert.deepEqual(move('invalid','b',true),['a','b','c','d']);
});
test('filtered reorder preserves hidden slots',()=>{
 assert.deepEqual(Array.from(scope.reorderedResources(items,['a','c','d'],'d','a',false)),['d','b','a','c']);
});
