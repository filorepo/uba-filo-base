/* Caret bookmarks independent of temporary diff wrappers. */
(() => {
 'use strict';
 const removed=node=>node.nodeType===1&&node.classList.contains('markdown-inline-remove');
 function text(node){
  if(removed(node))return '';
  if(node.nodeType===3)return node.nodeValue;
  if(node.nodeName==='BR')return '\n';
  return [...node.childNodes].map(text).join('');
 }
 function offset(root,node,index){
  const range=document.createRange();range.selectNodeContents(root);
  try{range.setEnd(node,index);}catch{return 0;}
  return text(range.cloneContents()).length;
 }
 function at(root,index){
  let left=Math.max(0,index),last={node:root,offset:0};
  function walk(node){
   if(removed(node))return null;
   if(node.nodeType===3){last={node,offset:node.length};if(left<=node.length)return {node,offset:left};left-=node.length;return null;}
   if(node.nodeName==='BR'){if(!left)return {node:node.parentNode,offset:[...node.parentNode.childNodes].indexOf(node)};left--;return null;}
   for(const child of node.childNodes){const found=walk(child);if(found)return found;}return null;
  }
  return walk(root)||last;
 }
 function container(root,node){
  let block=node?.nodeType===1?node:node?.parentNode;
  while(block?.parentNode&&block.parentNode!==root)block=block.parentNode;
  return block?.parentNode===root&&block.nodeType===1&&!block.matches('.markdown-inline-add,.markdown-inline-remove')?block:root;
 }
 function capture(root){
  const selection=getSelection();
  if(!selection.rangeCount||!root.contains(selection.anchorNode)||!root.contains(selection.focusNode))return null;
  const save=(node,index)=>{const block=container(root,node);return {block,index:offset(block,node,index)};};
  return {anchor:save(selection.anchorNode,selection.anchorOffset),focus:save(selection.focusNode,selection.focusOffset)};
 }
 function restore(root,saved){
  if(!saved)return;
  function point(value){return value.block.isConnected&&root.contains(value.block)?at(value.block,value.index):at(root,0);}
  const a=point(saved.anchor),f=point(saved.focus);getSelection().setBaseAndExtent(a.node,a.offset,f.node,f.offset);
 }
 function clean(root){
  const saved=capture(root);
  for(const node of root.querySelectorAll('.markdown-inline-remove'))node.remove();
  for(const node of root.querySelectorAll('.markdown-inline-add'))node.replaceWith(...node.childNodes);
  restore(root,saved);
 }
 window.ViewerEditSelection={text,offset,at,capture,restore,clean};
})();
