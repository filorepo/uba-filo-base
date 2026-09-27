const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../static/app.js'),'utf8');
const functions=source.slice(source.indexOf('  function rememberMdPos()'),source.indexOf('  async function openInEditor()'));
test('partial list restores exact scroll and expanded fragments, not an OCR page',()=>{
  let saved;
  const fragment={id:'frag-book'};
  const vp={scrollTop:1234,scrollHeight:5000,querySelectorAll:()=>[fragment]};
  const scope={state:{repoId:'12001',path:'__tag__/primer_parcial',shownRepoId:'12001',shownPath:'__tag__/primer_parcial',fileGen:1},
    els:{viewport:vp},clearTimeout(){},setTimeout(){},extOf:()=>'',visibleOcrPage:()=>19,
    posStorageKey:(r,p)=>r+p,localStorage:{setItem:(k,v)=>saved=v,getItem:()=>saved},
    requestAnimationFrame:fn=>fn(),setCollapsibleOpen:(el,open)=>el.open=open,
    scrollViewportToEl:()=>assert.fail('must not jump to embedded OCR page')};
  vm.createContext(scope);vm.runInContext(functions+'\nthis.save=rememberMdPos;this.restore=restoreMdPos;',scope);
  scope.save();vp.scrollTop=0;vp.scrollHeight=6000;
  scope.restore('12001','__tag__/primer_parcial',{querySelectorAll:s=>s==='img'?[]:[fragment]});
  assert.equal(vp.scrollTop,1234);assert.equal(fragment.open,true);
  scope.state.shownPath='another-page';vp.scrollTop=0;scope.save();
  assert.equal(JSON.parse(saved).scrollTop,1234);
});

test('ordinary pages and HOME restore their own exact viewport position',()=>{
  const saved=new Map();
  const vp={scrollTop:760,scrollHeight:2400,querySelectorAll:()=>[]};
  const state={repoId:'12001',path:'__examenes__',shownRepoId:'12001',shownPath:'__examenes__',fileGen:1,restoringPos:false};
  const scope={state,els:{viewport:vp},clearTimeout(){},setTimeout(){},extOf:()=>'',visibleOcrPage:()=>null,
    posStorageKey:(r,p)=>`${r}:${p}`,localStorage:{setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)||null},
    requestAnimationFrame:fn=>fn(),scrollViewportToEl:()=>assert.fail('ordinary page has no OCR anchor')};
  vm.createContext(scope);vm.runInContext(functions+'\nthis.save=rememberMdPos;this.restore=restoreMdPos;',scope);
  scope.save();vp.scrollTop=0;vp.scrollHeight=2800;
  scope.restore('12001','__examenes__',null);
  assert.equal(vp.scrollTop,760);
  state.path=null;state.shownPath=null;vp.scrollTop=430;scope.save();
  assert.equal(JSON.parse(saved.get('12001:__home__')).scrollTop,430);
  vp.scrollTop=0;scope.restore('12001','__home__',null);
  assert.equal(vp.scrollTop,430);
  state.path='__cursada__';state.shownPath='__cursada__';vp.scrollTop=0;
  scope.restore('12001','__home__',null);
  assert.equal(vp.scrollTop,0,'stale HOME restore must not move CURSADA');
});
