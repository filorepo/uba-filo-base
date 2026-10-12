const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname,'../static/annotations.js'),'utf8');
const fn = source.slice(source.indexOf('  function handleReaderScroll('),source.indexOf('  function placeFixed('));
function scroll(valid, insidePopup = false) {
  let hidden=0, hover=0;
  const state={reader:{contains:()=>true},pending:valid == null ? null : {range:{
    startContainer:{isConnected:valid},endContainer:{isConnected:valid},commonAncestorContainer:{},
  }}};
  const context={state,HOVER_DELAY:180,els:{hover:{matches:()=>insidePopup}},clearTimeout:()=>{},performance:{now:()=>100},hideMenu:()=>hidden++,hideHover:()=>hover++};
  vm.createContext(context);
  vm.runInContext(fn+'\nhandleReaderScroll();',context);
  return {hidden,hover};
}
test('scroll preserves the active toolbar and its captured selection',()=>{
  assert.deepEqual(scroll(true),{hidden:0,hover:0});
});
test('missing or detached selection dismisses the toolbar',()=>{
  assert.equal(scroll(false).hidden,1);
  assert.equal(scroll(null).hidden,1);
});
test('scroll does not dismiss a hovered or focused comment',()=>{
  assert.equal(scroll(true,true).hover,0);
});
test('repeated mouseover on the same comment does not rebuild it',()=>{
  const fn=source.slice(source.indexOf('  function showHover('),source.indexOf('  function readPopupsPref('));
  const state={popupsEnabled:true,hoverId:'one'};
  const context={state,els:{hover:{hidden:false,matches:()=>false},hoverBody:{}},performance:{now:()=>100},commentById:()=>({id:'one'}),document:{createElement:()=>{throw Error('Unexpected rerender');}}};
  vm.createContext(context);
  vm.runInContext(fn+'\nshowHover({dataset:{annId:"one"}});',context);
  state.hoverBlockedUntil=200;
  state.hoverId=null;
  vm.runInContext('showHover({dataset:{annId:"one"}});',context);
});
test('stale mouseout timer cannot close a popup while scrolling or hovered',()=>{
  const fn=source.slice(source.indexOf('  function scheduleHideHover('),source.indexOf('  function closeCommentDialog('));
  let callback, hidden=0, hovered=false;
  const state={hoverBlockedUntil:200};
  const context={state,HOVER_DELAY:180,pointerInsideHover:()=>false,clearTimeout:()=>{},setTimeout:f=>{callback=f;},performance:{now:()=>100},els:{hover:{matches:()=>hovered}},hideHover:()=>hidden++};
  vm.createContext(context);
  vm.runInContext(fn+'\nscheduleHideHover(null);',context);
  callback(); assert.equal(hidden,0);
  state.hoverBlockedUntil=0; hovered=true;
  callback(); assert.equal(hidden,0);
  hovered=false; callback(); assert.equal(hidden,1);
});
test('popup survives a compositor mouseout while the pointer remains inside its bounds',()=>{
  const geometry=source.slice(source.indexOf('  function pointerInsideHover('),source.indexOf('  function placeFixed('));
  const hide=source.slice(source.indexOf('  function scheduleHideHover('),source.indexOf('  function closeCommentDialog('));
  let callback,hidden=0,now=100;
  const state={hoverPointer:{x:120,y:150}};
  const els={hover:{hidden:false,matches:()=>false,getBoundingClientRect:()=>({left:100,right:300,top:100,bottom:400})}};
  const context={state,els,HOVER_DELAY:180,performance:{now:()=>now},clearTimeout:()=>{},setTimeout:f=>{callback=f;},hideHover:()=>hidden++};
  vm.createContext(context);vm.runInContext(geometry+hide+'\nscheduleHideHover(null);',context);
  now=500;callback();assert.equal(hidden,0,'does not flash the underlying book');
  state.hoverPointer={x:350,y:150};callback();assert.equal(hidden,1,'intentional pointer departure still closes');
});
test('scrolling a popup blocks replacement without dismissing the selection toolbar',()=>{
  const block=source.slice(source.indexOf('  function blockHoverDuringScroll('),source.indexOf('  function pointerInsideHover('));
  let cancelled=0;const state={hoverTimer:123};
  const context={state,HOVER_DELAY:180,performance:{now:()=>1000},clearTimeout:id=>{assert.equal(id,123);cancelled++;}};
  vm.createContext(context);vm.runInContext(block+'\nblockHoverDuringScroll();',context);
  assert.equal(state.hoverBlockedUntil,1180);assert.equal(cancelled,1);
});
test('visible popup cannot be replaced by a different comment even without hover',()=>{
  const fn=source.slice(source.indexOf('  function showHover('),source.indexOf('  function readPopupsPref('));
  const state={popupsEnabled:true,hoverId:'original'};
  const context={state,els:{hover:{hidden:false},hoverBody:{}},performance:{now:()=>1000},commentById:()=>{throw Error('Must not load a different comment');},document:{createElement:()=>{throw Error('Must not mutate popup');}}};
  vm.createContext(context);
  vm.runInContext(fn+'\nshowHover({dataset:{annId:"different"}});',context);
  assert.equal(state.hoverId,'original');
});
