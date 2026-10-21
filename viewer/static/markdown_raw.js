/* Editable raw source; the hidden textarea remains the canonical save buffer. */
(() => {
 'use strict';
 function read(root){
  if(root.childNodes.length===1&&root.firstChild.nodeName==='BR')return '';
  function walk(node){
   if(node.nodeType===3)return node.nodeValue;
   if(node.nodeType!==1&&node.nodeType!==11)return '';
   if(node.classList?.contains('markdown-inline-remove'))return '';
   if(node.nodeName==='BR')return !node.nextSibling&&(node.parentNode===root||/^(DIV|P)$/.test(node.parentNode.nodeName))?'':'\n';
   let value='';
   for(const child of node.childNodes){
    const block=child.nodeType===1&&/^(DIV|P)$/.test(child.nodeName);
    if(block&&value&&!value.endsWith('\n'))value+='\n';
    value+=walk(child);
    if(block&&child.nextSibling&&!value.endsWith('\n'))value+='\n';
   }
   return value;
  }
  return walk(root);
 }
 function select(root,start,end=start){
  const a=ViewerEditSelection.at(root,start),f=ViewerEditSelection.at(root,end);
  root.focus({preventScroll:true});getSelection().setBaseAndExtent(a.node,a.offset,f.node,f.offset);
 }
 function position(root){const s=getSelection();return root.contains(s.anchorNode)?{start:ViewerEditSelection.offset(root,s.anchorNode,s.anchorOffset),end:ViewerEditSelection.offset(root,s.focusNode,s.focusOffset)}:{start:0,end:0};}
 function render(session){session.rawEditor.textContent=session.textarea.value;}
 function normalize(session){
  const root=session.rawEditor;
  if(session.reviewComposing||!root.querySelector('br,div,p'))return;
  const selection=getSelection(),inside=selection.rangeCount&&root.contains(selection.anchorNode)&&root.contains(selection.focusNode),saved=inside?position(root):null;
  render(session);if(saved)select(root,Math.min(saved.start,session.textarea.value.length),Math.min(saved.end,session.textarea.value.length));
 }
 function insert(root,value){
  const selection=getSelection();if(!selection.rangeCount)return;
  const range=selection.getRangeAt(0);range.deleteContents();const node=document.createTextNode(value);range.insertNode(node);range.setStartAfter(node);range.collapse(true);selection.removeAllRanges();selection.addRange(range);
  root.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function connect(session){
  const root=session.rawEditor;
  root.addEventListener('beforeinput',event=>{
   if(event.inputType?.startsWith('delete')){
    const selection=getSelection(),here=position(root),value=session.textarea.value;
    if(!selection.isCollapsed){event.preventDefault();insert(root,'');return;}
    if(value.length===1&&((event.inputType==='deleteContentBackward'&&here.start===1)||(event.inputType==='deleteContentForward'&&here.start===0))){event.preventDefault();select(root,0,1);insert(root,'');return;}
   }
   if(['insertParagraph','insertLineBreak'].includes(event.inputType)){
    event.preventDefault();insert(root,'\n');
   }
  });
  root.addEventListener('paste',event=>{
   event.preventDefault();
   const value=event.clipboardData.getData('text/plain');
   if(root.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,cancelable:true,inputType:'insertFromPaste',data:value})))insert(root,value);
  });
  root.addEventListener('keydown',event=>{
   if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='a'){event.preventDefault();select(root,0,session.textarea.value.length);return;}
   if(event.key!=='Tab')return;
   event.preventDefault();
   if(root.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,cancelable:true,inputType:'insertText',data:'  '})))insert(root,'  ');
  });
 }
 window.ViewerMarkdownRaw={read,render,normalize,position,select,connect};
})();
