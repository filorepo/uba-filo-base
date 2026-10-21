/* Zen document index; preserves the reader and its text. */
(()=>{
 let context=null,dialog=null;
 document.addEventListener('keydown',e=>{
  const active=document.querySelector('dialog[open]'),zen=document.body.classList.contains('zen-mode'),key=window.ViewerShortcuts.key(e);
  if(zen&&key==='i'){
   if(active&&!active.classList.contains('zen-drawer'))return;
   if(!active&&window.ViewerDialogs?.active())return;
   if(!active&&window.ViewerShortcuts.typingOutsideEditor(e))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!e.repeat){if(active)active.close();else document.getElementById('zen-tools-open')?.click();}
   return;
  }
  if(active?.classList.contains('zen-drawer')&&zen&&key==='z'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat){active.close();document.getElementById('zen-mode-toggle')?.click();}return;}
  if(active&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();active.close();}
 },true);
 document.addEventListener('DOMContentLoaded',()=>{
  delete document.body.dataset.zenPaper;delete document.body.dataset.zenRings;
  try{localStorage.removeItem('uba-zen-paper');localStorage.removeItem('uba-zen-rings');}catch{}
  const tools=document.createElement('div');tools.className='zen-tools';tools.dataset.readerUi='zen-tools';tools.innerHTML='<button id="zen-tools-open" type="button" aria-haspopup="dialog" aria-keyshortcuts="Alt+I" title="Índice (Option/Alt+I)">Índice</button>';document.body.append(tools);
  tools.querySelector('button').onclick=()=>{
   const reader=context?.reader?.isConnected?context.reader:[...document.querySelectorAll('#viewport .markdown-editor-shell .reader')].find(el=>el.checkVisibility());
   if(!reader||dialog)return;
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
   dialog.querySelector('#zen-drawer-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();dialog=null;});dialog.showModal();
  };
  new MutationObserver(()=>{if(!document.body.classList.contains('zen-mode'))dialog?.close();}).observe(document.body,{attributes:true,attributeFilter:['class']});
 });
 document.addEventListener('viewer:md-ready',e=>context=e.detail);document.addEventListener('viewer:md-leave',()=>{context=null;dialog?.close();document.querySelectorAll('dialog[open]').forEach(d=>d.close());});
})();
