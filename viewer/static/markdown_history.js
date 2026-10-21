/* Word-sized undo/redo for both editor surfaces; no writes or DOM diff marks. */
(() => {
  'use strict';
  function path(root, node) {
    const result=[];
    while (node && node!==root) { result.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes,node)); node=node.parentNode; }
    return node===root?result:null;
  }
  function position(session) {
    if(session.mode==='raw')return window.ViewerMarkdownRaw.position(session.rawEditor);
    const selection=getSelection();
    return {anchor:path(session.preview,selection.anchorNode),anchorOffset:selection.anchorOffset,focus:path(session.preview,selection.focusNode),focusOffset:selection.focusOffset};
  }
  function collapsed(session) {
    return getSelection().isCollapsed;
  }
  function capture(session) {
    return {content:session.textarea.value,html:session.preview.innerHTML,document:session.editDocument,mode:session.mode,position:position(session),scroll:session.shell.parentElement?.scrollTop||0};
  }
  function restore(session,saved) {
    session.textarea.value=saved.content;
    if(session.mode==='preview') {
      if(saved.mode==='preview') {session.preview.innerHTML=saved.html;session.editDocument=saved.document;}
      else window.ViewerMarkdownEditor.render(session);
      session.preview.focus({preventScroll:true});
      if(saved.mode==='preview') {
        const resolve=parts=>parts?.reduce((node,index)=>node?.childNodes[index],session.preview);
        const anchor=resolve(saved.position.anchor),focus=resolve(saved.position.focus);
        if(anchor&&focus)getSelection().setBaseAndExtent(anchor,saved.position.anchorOffset,focus,saved.position.focusOffset);
      }
    }else{
      window.ViewerMarkdownRaw.render(session);
      if(saved.mode==='raw')window.ViewerMarkdownRaw.select(session.rawEditor,saved.position.start,saved.position.end);
      else session.rawEditor.focus({preventScroll:true});
    }
    if(session.shell.parentElement)session.shell.parentElement.scrollTop=saved.scroll;
  }
  function deletionCharacter(session,backward) {
    if(session.mode==='raw') {
      const here=window.ViewerMarkdownRaw.position(session.rawEditor),value=session.textarea.value;
      return backward?value.slice(Math.max(0,here.start-1),here.start):value.slice(here.end,here.end+1);
    }
    const selection=getSelection();
    if(!selection.rangeCount)return '';
    const range=selection.getRangeAt(0).cloneRange();
    if(backward){range.setStart(session.preview,0);return range.toString().slice(-1);}
    range.setEnd(session.preview,session.preview.childNodes.length);return range.toString().slice(0,1);
  }
  function connect(session,changed) {
    const undo=[],redo=[];
    let active=null,composing=false;
    const blockIds=new WeakMap();let nextBlock=0;
    function caretKey(){
      if(session.mode==='raw')return JSON.stringify(window.ViewerMarkdownRaw.position(session.rawEditor));
      const saved=window.ViewerEditSelection.capture(session.preview);
      if(!saved)return '';
      const point=value=>{if(!blockIds.has(value.block))blockIds.set(value.block,++nextBlock);return [blockIds.get(value.block),value.index];};
      return JSON.stringify([point(saved.anchor),point(saved.focus)]);
    }
    function push(stack,value) {
      stack.push(value);
      let bytes=stack.reduce((size,item)=>size+item.content.length*2+item.html.length*2,0);
      while(stack.length>1&&(stack.length>128||bytes>16_000_000)) {
        const removed=stack.shift();bytes-=removed.content.length*2+removed.html.length*2;
      }
    }
    function before(event) {
      if(event.inputType==='historyUndo'||event.inputType==='historyRedo') {
        event.preventDefault();travel(event.inputType==='historyRedo');return;
      }
      const type=event.inputType||'other';
      const typing=type==='insertText'&&typeof event.data==='string'&&Array.from(event.data).length===1;
      const kind=composing?'composition':typing?'typing':type==='deleteContentBackward'||type==='deleteContentForward'?type:'atomic';
      const here=caretKey();
      const deleting=kind==='deleteContentBackward'||kind==='deleteContentForward';
      const character=typing?event.data:deleting?deletionCharacter(session,kind==='deleteContentBackward'):'';
      const separator=(typing||deleting)&&!/[\p{L}\p{N}\p{M}_'’]/u.test(character);
      const same=kind!=='atomic'&&active?.kind===kind&&active.mode===session.mode&&active.after===here&&collapsed(session)&&!((typing||deleting)&&active.ended&&!separator);
      if(!same){push(undo,capture(session));active={kind,mode:session.mode,ended:false};}
      if(typing||deleting)active.ended=separator;
      redo.length=0;
    }
    function after() {
      if(active)active.after=caretKey();
    }
    function travel(forward) {
      const from=forward?redo:undo,to=forward?undo:redo;
      if(!from.length)return;
      push(to,capture(session));
      restore(session,from.pop());active=null;changed();
    }
    function breakGroup(){active=null;}
    for(const field of [session.rawEditor,session.preview]) {
      field.addEventListener('beforeinput',before);
      field.addEventListener('input',after);
      field.addEventListener('pointerdown',breakGroup);
      field.addEventListener('compositionstart',()=>{composing=true;breakGroup();});
      field.addEventListener('compositionend',()=>{composing=false;breakGroup();});
      field.addEventListener('keydown',event=>{
        if(event.isComposing)return;
        const key=event.key.toLowerCase();
        if((event.ctrlKey||event.metaKey)&&!event.altKey&&(key==='z'||key==='y')){
          event.preventDefault();event.stopPropagation();travel(key==='y'||event.shiftKey);return;
        }
        if(event.key.startsWith('Arrow')||['Home','End','PageUp','PageDown'].includes(event.key))breakGroup();
      });
    }
    return {before,breakGroup};
  }
  window.ViewerMarkdownHistory={connect};
})();
