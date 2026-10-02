const test=require('node:test'),assert=require('node:assert/strict'),{find}=require('../static/author_model.js');
const card={id:'platon',name:'Platón',aliases:['Platon'],review_status:'reviewed'};
test('Unicode case/accent matching preserves original UTF16 offsets',()=>{const text='😀 PLAtoN, Plato\u0301n y Platón.';const hits=find(text,[card]);assert.deepEqual(hits.map(h=>text.slice(h.start,h.end)),['PLAtoN','Plato\u0301n','Platón']);});
test('word boundaries and draft authors are excluded',()=>{assert.equal(find('neoplatonismo Platones _Platon Platon2',[card]).length,0);assert.equal(find('Platón',[{...card,review_status:'draft'}]).length,0);});
test('longest alias wins and ambiguous author names fail closed',()=>{assert.equal(find('Platón de Atenas',[{...card,aliases:['Platón de Atenas']}])[0].end,16);assert.equal(find('Platón',[card,{...card,id:'otro'}]).length,0);});
test('300 occurrences have stable source offsets',()=>{const text=Array(300).fill('Platón').join(' ');const hits=find(text,[card]);assert.equal(hits.length,300);assert.equal(text.slice(hits[299].start,hits[299].end),'Platón');});
