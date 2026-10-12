const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const AnnotationModel=require('../static/annotation_model.js');
const source=fs.readFileSync(path.join(__dirname,'../static/annotations.js'),'utf8');
const helpers=source.slice(source.indexOf('  function isNestedComment('),source.indexOf('  function syncCommentsToggle('));
function fixture(){
  const parents=['a','b'].map(id=>({id,type:'comment',quote:'Fuente '+id,comment:'Texto repetido.',tags:['resumen']}));
  const child={id:'child',type:'comment',parent_id:'b',quote:'Texto repetido.',prefix:'',suffix:'',comment:'Nota secundaria',group_id:'child-group',tags:[]};
  const bodies=['a','b'].map(id=>({id})),applied=[],renders=[],events=[];
  const reader={querySelectorAll:()=>bodies.map(body=>({dataset:{annId:body.id},querySelector:()=>body}))};
  const ctx={state:{annotations:[...parents,child],reader},commentsSourceText:'Fuente a Fuente b',commentsFilter:'resumen',commentsEntries:[],
    window:{AnnotationModel},commentById:id=>ctx.state.annotations.find(a=>a.type==='comment'&&a.id===id),
    findQuoteOffset:AnnotationModel.locate,applyAll:(root,notes)=>applied.push({root,ids:Array.from(notes,a=>a.id)}),
    renderCommentsSummary:()=>renders.push(ctx.commentsEntries.map(({ann})=>ann.id)),
    document:{dispatchEvent:event=>events.push(event)},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}};
  vm.createContext(ctx);vm.runInContext(helpers,ctx);
  return {ctx,parents,child,bodies,reader,applied,renders,events};
}
test('mode 8 lists only source comments and keeps the active tag filter',()=>{
  const f=fixture();f.ctx.refreshCommentsSummary();
  assert.deepEqual(f.renders[0],['a','b']);assert.equal(f.ctx.commentsFilter,'resumen');
});
test('a child is marked only inside its parent, even when another comment repeats its quote',()=>{
  const f=fixture();f.ctx.applyCommentViewAnnotations(f.reader);
  assert.deepEqual(f.applied.find(x=>x.root===f.bodies[0]).ids,[]);
  assert.deepEqual(f.applied.find(x=>x.root===f.bodies[1]).ids,['child']);
  assert.deepEqual(f.applied.find(x=>x.root===f.reader).ids,[]);
});
test('deleting a parent does not promote its child into the source-comment list',()=>{
  const f=fixture();f.ctx.state.annotations=[f.parents[0],f.child];f.ctx.refreshCommentsSummary();
  assert.deepEqual(f.renders[0],['a']);
  f.ctx.applyCommentViewAnnotations(f.reader);assert.ok(f.applied.every(x=>!x.ids.includes('child')));
});
test('saving on a comment retains parent identity, marks the passage and does not rebuild the list',async()=>{
  const f=fixture();let uid=0,saved,closed=0,redrawn=0;
  Object.assign(f.ctx,{commentsContent:{},uid:()=>`new-${++uid}`,nowIso:()=> 'fixture-date',
    els:{input:{value:'Nueva nota secundaria'},name:{value:'Nota nueva'},tags:{value:''},order:{value:'0'},pinned:{checked:false},saveBtn:{}},
    persist:async()=>{saved=f.ctx.state.annotations.at(-1);},closeCommentDialog:()=>closed++,
    redrawAnnotations:()=>{redrawn++;f.ctx.applyCommentViewAnnotations(f.reader);}});
  f.ctx.window.getSelection=()=>({removeAllRanges(){}});
  f.ctx.state.pending={parent_id:'a',quote:'Texto repetido.',prefix:'',suffix:''};
  const save=source.slice(source.indexOf('  async function saveComment('),source.indexOf('  async function deleteComment('));
  vm.runInContext(save,f.ctx);await f.ctx.saveComment();
  assert.equal(saved.parent_id,'a');assert.notEqual(saved.group_id,f.child.group_id);
  assert.equal(redrawn,1);assert.equal(closed,1);assert.equal(f.renders.length,0);assert.equal(f.ctx.commentsFilter,'resumen');
  assert.deepEqual(f.applied.find(x=>x.root===f.bodies[0]).ids,[saved.id]);
});
test('selection anchors are local to the parent body while global selection offsets remain intact',()=>{
  const body={},segment={dataset:{annId:'parent'},querySelector:()=>body};
  const element={closest:selector=>selector==='.comments-summary-segment'?segment:null};
  const range={commonAncestorContainer:{},startContainer:{parentElement:element}};
  const reader={contains:()=>true};
  const ctx={state:{reader},commentsContent:{},window:{getSelection:()=>({rangeCount:1,isCollapsed:false,getRangeAt:()=>range})},
    captureRange:root=>({start:root===reader?500:0,end:root===reader?520:20,quote:'Texto repetido.',prefix:root===reader?'otra nota':'local',suffix:'fin'})};
  vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('  function currentSelection('),source.indexOf('  function showMenuForSelection(')),ctx);
  const anchor=ctx.currentSelection();assert.equal(anchor.parent_id,'parent');assert.equal(anchor.prefix,'local');assert.equal(anchor.start,500);
  ctx.captureRange=root=>root===reader?{quote:'Título de la vista',start:0,end:18}:null;
  assert.equal(ctx.currentSelection(),null,'view headings or a cross-parent selection cannot become source comments');
});
