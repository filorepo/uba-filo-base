/* Translate caret and visible passage between rendered Markdown and raw source. */
(() => {
 'use strict';
 function translated(raw,plain,index,toRaw){
  const parts=Diff.diffChars(raw,plain,{timeout:80});if(!parts)return Math.min(index,toRaw?raw.length:plain.length);
  let source=0,visible=0;
  for(const part of parts){
   const n=part.value.length;
   if(toRaw){
    if(part.removed){source+=n;continue;}
    if(index<=visible+n)return part.added?source:source+index-visible;
   }else{
    if(part.added){visible+=n;continue;}
    if(index<=source+n)return part.removed?visible:visible+index-source;
   }
   if(!part.added)source+=n;if(!part.removed)visible+=n;
  }
  return toRaw?source:visible;
 }
 function sourceOffset(session,node,index){
  const field=session.mode==='raw'?session.rawEditor:session.preview;
  if(session.mode==='raw')return ViewerEditSelection.offset(field,node,index);
  ViewerMarkdownEditor.read(session);
  const entry=session.sourceBlocks.find(item=>item.nodes.some(part=>part===node||part.contains?.(node)))||session.sourceBlocks.find(item=>item.nodes.includes(field.childNodes[index]))||session.sourceBlocks.at(-1);
  if(!entry)return 0;
  let offset=0;
  for(const part of entry.nodes){
   if(part===node||part.contains?.(node)){offset+=ViewerEditSelection.offset(part,node,index);break;}
   offset+=ViewerEditSelection.text(part).length;
  }
  const plain=entry.nodes.map(ViewerEditSelection.text).join('');
  return entry.start+translated(entry.raw,plain,offset,true);
 }
 function point(session,index){
  if(session.mode==='raw')return ViewerEditSelection.at(session.rawEditor,index);
  ViewerMarkdownEditor.read(session);
  const entry=session.sourceBlocks.find(item=>index>=item.start&&index<item.start+item.raw.length)||session.sourceBlocks.at(-1);
  if(!entry)return {node:session.preview,offset:0};
  const plain=entry.nodes.map(ViewerEditSelection.text).join('');
  let offset=translated(entry.raw,plain,Math.max(0,index-entry.start),false);
  for(const part of entry.nodes){
   const n=ViewerEditSelection.text(part).length;
   if(offset<=n)return ViewerEditSelection.at(part,offset);offset-=n;
  }
  return ViewerEditSelection.at(entry.nodes.at(-1),offset);
 }
 function capture(session){
  const field=session.mode==='raw'?session.rawEditor:session.preview;
  if(!field?.isConnected||!field.checkVisibility())return null;
  const viewport=session.shell.parentElement,rect=field.getBoundingClientRect(),port=viewport.getBoundingClientRect();
  const header=document.body.classList.contains('zen-mode')?0:document.querySelector('.topbar')?.getBoundingClientRect().height||0;
  const x=Math.min(rect.right-5,rect.left+(parseFloat(getComputedStyle(field).paddingLeft)||0)+12),y=Math.max(rect.top+5,port.top+header+18);
  let passage;
  const hit=document.caretPositionFromPoint?.(x,y);
  if(hit)passage={node:hit.offsetNode,offset:hit.offset};
  else{const range=document.caretRangeFromPoint?.(x,y);if(range)passage={node:range.startContainer,offset:range.startOffset};}
  if(!passage||!field.contains(passage.node))passage={node:field,offset:0};
  const source=sourceOffset(session,passage.node,passage.offset),box=caretRect(passage);
  const selection=getSelection(),inside=selection.rangeCount&&field.contains(selection.anchorNode)&&field.contains(selection.focusNode);
  const anchor=inside?sourceOffset(session,selection.anchorNode,selection.anchorOffset):source,focus=inside?sourceOffset(session,selection.focusNode,selection.focusOffset):source;
  const caret=inside?caretRect({node:selection.focusNode,offset:selection.focusOffset}):null;
  const caretVisible=caret&&caret.top>=port.top+header&&caret.bottom<=port.bottom;
  return {anchor,focus,passage:caretVisible?focus:source,y:(caretVisible?caret:box).top-port.top,scroll:viewport.scrollTop};
 }
 function caretRect(where){
  const range=document.createRange();range.setStart(where.node,Math.min(where.offset,where.node.length??where.node.childNodes.length));range.collapse(true);
  return range.getClientRects()[0]||where.node.parentElement?.getBoundingClientRect()||where.node.getBoundingClientRect();
 }
 function restore(session,saved){
  const field=session.mode==='raw'?session.rawEditor:session.preview;field.focus({preventScroll:true});
  if(!saved){const p=point(session,0);getSelection().setBaseAndExtent(p.node,p.offset,p.node,p.offset);return;}
  const a=point(session,saved.anchor),f=point(session,saved.focus);getSelection().setBaseAndExtent(a.node,a.offset,f.node,f.offset);
  const viewport=session.shell.parentElement,position=point(session,saved.passage),box=caretRect(position);
  viewport.scrollTop+=box.top-viewport.getBoundingClientRect().top-saved.y;
 }
 window.ViewerMarkdownNavigation={capture,restore,sourceOffset,point};
})();
