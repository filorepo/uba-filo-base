const {test}=require('node:test'),assert=require('node:assert/strict'),model=require('../static/progress_model.js');
test('history is ten plus one and uses most recent answer, not creation order',()=>{
 const rows=Array.from({length:11},(_,i)=>({id:String(i),status:'evaluated',created_at:'2026-09-01T00:00:00Z',answered_at:new Date(Date.UTC(2026,9,1,i)).toISOString()}));
 rows[0].answered_at='2026-10-02T00:00:00Z';const a=model.page(rows),b=model.page(rows,1);assert.equal(a.items.length,10);assert.equal(b.items.length,1);assert.equal(a.items[0].id,'0');assert.equal(a.total,11);
});
test('pending date and invalid dates sort consistently; filters clamp pages',()=>{
 const rows=[{id:'bad',created_at:'invalid'},{id:'p',status:'pending',created_at:'2026-10-02T00:00:00Z',profile_id:'oral',score:null},{id:'old',status:'evaluated',answered_at:'2026-09-01T00:00:00Z'}];assert.equal(model.ordered(rows)[0].id,'p');assert.equal(model.ordered(rows)[2].id,'bad');const r=model.page(rows,9,'oral');assert.equal(r.index,0);assert.equal(r.total,1);assert.equal(r.items[0].score,null);
});
