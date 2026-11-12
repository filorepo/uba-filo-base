/* Use platform cursors: pointer movement must not depend on reader paint/RAF. */
(() => {
  'use strict';
  document.body.classList.remove('ink-cursor-enabled');
  let shift=false,lastTarget=null;
  const excluded='a,button,input,textarea,select,[contenteditable="true"],[data-reader-ui]:not([data-reader-ui="comments"]),[data-concept-ui]';
  function sync(){
    const eligible=shift&&!document.getElementById('read-aloud-toggle')?.disabled&&
      Boolean(lastTarget?.closest('.reader'))&&!lastTarget.closest(excluded);
    document.body.classList.toggle('read-from-here-cursor',eligible);
  }
  // Ordinary movement requires no JS or DOM writes. Only track targets while
  // Shift is held; audio hover/drag keeps its existing handlers and semantics.
  document.addEventListener('pointerover',event=>{
    lastTarget=event.target instanceof Element?event.target:null;
    if(shift)sync();
  },{passive:true});
  document.addEventListener('keydown',event=>{if(event.key==='Shift'&&!shift){shift=true;sync();}},true);
  document.addEventListener('keyup',event=>{if(event.key==='Shift'){shift=false;sync();}},true);
  window.addEventListener('blur',()=>{shift=false;sync();});
})();
