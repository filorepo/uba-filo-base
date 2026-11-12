/* Zen document index; preserves the reader and its text. */
(()=>{
 let context=null,dialog=null;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 function slide(panel,opening){
  const style=getComputedStyle(panel),from={transform:style.transform,opacity:style.opacity};
  panel._motion?.cancel();panel._closing=!opening;
  const hidden={transform:`translateX(-${panel.getBoundingClientRect().right+24}px)`,opacity:0};
  if(reduced.matches){if(!opening)panel._closeNow();return;}
  const animation=panel.animate([opening&&!panel._shown?hidden:from,opening?{transform:'translateX(0)',opacity:1}:hidden],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)',fill:'both'});
  panel._shown=true;panel._motion=animation;
  animation.onfinish=()=>{if(panel._motion!==animation)return;if(!opening)panel._closeNow();else{animation.cancel();panel._motion=null;}};
 }
 document.addEventListener('keydown',e=>{
  const active=document.querySelector('dialog[open]'),zen=document.body.classList.contains('zen-mode'),key=window.ViewerShortcuts.key(e);
  if(key==='i'){
   if(active&&!active.classList.contains('zen-drawer'))return;
   if(!active&&window.ViewerDialogs?.active())return;
   if(!active&&window.ViewerShortcuts.typingOutsideEditor(e))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!e.repeat)document.getElementById(zen?'zen-tools-open':'reader-index-toggle')?.click();
   return;
  }
  if(active?.classList.contains('zen-drawer')&&zen&&key==='z'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat){active.close();document.getElementById('zen-mode-toggle')?.click();}return;}
  if(active&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();active.close();}
 },true);
 document.addEventListener('DOMContentLoaded',()=>{
  delete document.body.dataset.zenPaper;delete document.body.dataset.zenRings;
  try{localStorage.removeItem('uba-zen-paper');localStorage.removeItem('uba-zen-rings');}catch{}
  const tools=document.createElement('div');tools.className='zen-tools';tools.dataset.readerUi='zen-tools';tools.innerHTML='<button id="zen-tools-open" type="button" aria-haspopup="dialog" aria-keyshortcuts="Alt+I" title="Índice (Option/Alt+I)">Índice</button>';document.body.append(tools);
  const normal=document.getElementById('reader-index-toggle');
  function sync(){normal.disabled=!context?.reader?.isConnected;normal.setAttribute('aria-pressed',dialog?'true':'false');normal.classList.toggle('active',!!dialog);}
  function toggle(){
   if(dialog){if(dialog._closing)slide(dialog,true);else dialog.close();return;}
   const reader=context?.reader?.isConnected?context.reader:[...document.querySelectorAll('#viewport .markdown-editor-shell .reader')].find(el=>el.checkVisibility());
   if(!reader)return;
   dialog=document.createElement('dialog');dialog.className='zen-drawer zen-index-dialog';dialog.setAttribute('aria-labelledby','zen-index-title');dialog.innerHTML='<header class="zen-index-header"><h2 id="zen-index-title">Índice</h2><button id="zen-drawer-close" type="button" class="icon-btn" aria-label="Cerrar índice">'+window.ViewerIcons.icon('xmark')+'</button></header><nav id="zen-outline" aria-label="Índice del documento"><ul class="zen-outline-list"></ul></nav>';document.body.append(dialog);
   const comments=reader.querySelector('.comments-summary');
   const headings=comments?[...comments.querySelectorAll('.comments-summary-segment > .comments-summary-heading')]:[...reader.querySelectorAll('h1,h2,h3,h4')].filter(h=>!h.closest('[data-reader-ui]'));
   const baseLevel=Math.min(...headings.map(h=>Number(h.tagName[1])));
   headings.forEach((h,index)=>{
    if(!h.id&&!reader.closest('.markdown-editor-shell')){let ident='zen-heading-'+index;while(document.getElementById(ident))ident+='-';h.id=ident;}
    const li=document.createElement('li'),a=document.createElement('a');li.style.setProperty('--outline-depth',Number(h.tagName[1])-baseLevel);li.dataset.outlineDepth=Number(h.tagName[1])-baseLevel;a.textContent=h.dataset.outlineLabel||h.textContent;a.href=h.id?'#'+encodeURIComponent(h.id):'#';
    a.onclick=e=>{e.preventDefault();dialog.close();h.scrollIntoView({block:'start'});h.tabIndex=-1;h.focus({preventScroll:true});};li.append(a);dialog.querySelector('ul').append(li);
   });
   if(!headings.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Este documento no tiene encabezados.';dialog.querySelector('nav').append(empty);}
   const panel=dialog;panel._closeNow=panel.close.bind(panel);panel.close=()=>slide(panel,false);
   panel.addEventListener('cancel',event=>{event.preventDefault();panel.close();});
   dialog.querySelector('#zen-drawer-close').onclick=()=>panel.close();panel.addEventListener('close',()=>{panel._motion?.cancel();panel.remove();if(dialog===panel)dialog=null;sync();});
   if(document.body.classList.contains('zen-mode'))dialog.showModal();else{
    const rect=document.getElementById('viewport').getBoundingClientRect();
    dialog.style.left=`${rect.left+12}px`;dialog.style.top=`${rect.top+12}px`;dialog.style.margin='0';dialog.style.height=`${Math.max(100,rect.height-24)}px`;dialog.style.maxHeight=dialog.style.height;dialog.show();
   }slide(dialog,true);sync();
  }
  tools.querySelector('button').onclick=toggle;normal.onclick=toggle;
  document.addEventListener('viewer:md-ready',()=>{dialog?._closeNow();sync();});document.addEventListener('viewer:md-leave',()=>{normal.disabled=true;});
  let wasZen=document.body.classList.contains('zen-mode');
  new MutationObserver(()=>{const isZen=document.body.classList.contains('zen-mode');if(isZen!==wasZen)dialog?._closeNow();wasZen=isZen;}).observe(document.body,{attributes:true,attributeFilter:['class']});
 });
 document.addEventListener('viewer:md-ready',e=>context=e.detail);document.addEventListener('viewer:md-leave',()=>{context=null;dialog?._closeNow();document.querySelectorAll('dialog[open]').forEach(d=>d.close());});
})();
