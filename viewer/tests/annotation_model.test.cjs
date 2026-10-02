const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../static/annotation_model.js');
const text='Uno **dos**.\nSegundo párrafo: filosofía 🦉.\nTres.';
const hl=(id,start,end)=>({id,type:'highlight',...M.anchor(text,start,end),created:'old'});
test('subtracts a multiparagraph selection from all overlapping highlights and keeps notes',()=>{
  const note={id:'note',type:'comment',quote:text,comment:'Preservar'};
  const rows=[hl('a',0,text.length),hl('b',4,38),note];
  const saved=M.subtract(text,rows,10,31,()=> 'new','now');
  assert.equal(saved.length,5);
  assert.equal(saved[0].quote,text.slice(0,10));
  assert.equal(saved[1].quote,text.slice(31));
  assert.equal(saved[1].parent_id,'a');
  assert.equal(saved[0].id,'a');
  assert.strictEqual(saved.at(-1),note);
  assert.equal(rows[0].quote,text);
});
test('full removal, edge trimming and nonoverlap preserve IDs and Unicode',()=>{
  assert.equal(M.subtract(text,[hl('a',0,10)],0,10,()=>'', 'now').length,0);
  const saved=M.subtract(text,[hl('a',0,text.length)],0,31,()=>'', 'now');
  assert.equal(saved[0].id,'a'); assert.equal(saved[0].quote,text.slice(31));
  const untouched=hl('b',31,text.length);
  assert.strictEqual(M.subtract(text,[untouched],0,10,()=>'', 'now')[0],untouched);
});
test('repeated quotes require decisive context',()=>{
  assert.equal(M.locate('uno uno',{quote:'uno'}),null);
  assert.equal(M.locate('uno uno',{quote:'uno',prefix:'uno '}),4);
  assert.equal(M.locate('único',{quote:'único'}),0);
});
test('opening appears once, followed by anchored groups and unresolved notes',()=>{
  const a={id:'a',type:'comment',...M.anchor(text,0,3),order:2};
  const b={...a,id:'b',order:1};
  const pin={...a,id:'pin',pinned:true};
  const pending={...a,id:'pending',quote:'ausente'};
  assert.deepEqual(M.ordered(text,[a,pending,pin,b]).map(x=>x.ann.id),['pin','b','a','pending']);
});
