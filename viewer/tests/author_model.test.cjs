const test=require('node:test'),assert=require('node:assert/strict'),{find}=require('../static/author_model.js');
const card={id:'platon',name:'Platón',aliases:['Platon'],review_status:'reviewed'};
test('Unicode case/accent matching preserves original UTF16 offsets',()=>{const text='😀 PLAtoN, Plato\u0301n y Platón.';const hits=find(text,[card]);assert.deepEqual(hits.map(h=>text.slice(h.start,h.end)),['PLAtoN','Plato\u0301n','Platón']);});
test('word boundaries and draft authors are excluded',()=>{assert.equal(find('neoplatonismo Platones _Platon Platon2',[card]).length,0);assert.equal(find('Platón',[{...card,review_status:'draft'}]).length,0);});
test('longest alias wins and ambiguous author names fail closed',()=>{assert.equal(find('Platón de Atenas',[{...card,aliases:['Platón de Atenas']}])[0].end,16);assert.equal(find('Platón',[card,{...card,id:'otro'}]).length,0);});
test('300 occurrences have stable source offsets',()=>{const text=Array(300).fill('Platón').join(' ');const hits=find(text,[card]);assert.equal(hits.length,300);assert.equal(text.slice(hits[299].start,hits[299].end),'Platón');});
test('compiled catalog can be reused across paragraphs without leaking regex state',()=>{
  const match=require('../static/author_model.js').compile([card,{id:'socrates',name:'Sócrates',aliases:[],review_status:'reviewed'}]);
  for(const text of ['Platón y Sócrates','Nada','😀 Plato\u0301n','Platón y Sócrates'])assert.deepEqual(match(text),find(text,[card,{id:'socrates',name:'Sócrates',aliases:[],review_status:'reviewed'}]));
  assert.deepEqual(require('../static/author_model.js').compile([])('Platón'),[]);
});
test('multilingual aliases and saint honorifics resolve to one canonical author',()=>{
  const aristotle={id:'aristoteles',name:'Aristóteles',aliases:['Aristotle'],review_status:'reviewed'};
  const aquinas={id:'tomas-de-aquino',name:'Tomás de Aquino',aliases:['Thomas Aquinas','Santo Tomás de Aquino'],review_status:'reviewed'};
  assert.deepEqual(find('Aristotle y Aristoteles',[aristotle]).map(hit=>hit.id),['aristoteles','aristoteles']);
  assert.deepEqual(find('St. Tomas de Aquino; San Tomás de Aquino; Tomás de Aquino',[aquinas]).map(hit=>hit.id),['tomas-de-aquino','tomas-de-aquino','tomas-de-aquino']);
});
