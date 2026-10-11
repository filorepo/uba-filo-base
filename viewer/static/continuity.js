/* Continue is local and independent of optional activity recording. */
(()=>{
  let current=null,pending=null,readyReader=null,scrollSaveFrame=0;
  const key=repo=>'uba-continue:'+repo;
  function read(repo){try{return JSON.parse(localStorage.getItem(key(repo))||'null');}catch{return null;}}
  function save(){if(!current)return;try{localStorage.setItem(key(current.repoId),JSON.stringify(current));}catch{}}
  function saveScroll(){
    if(!current||scrollSaveFrame)return;
    scrollSaveFrame=requestAnimationFrame(()=>{
      scrollSaveFrame=0;
      if(!current)return;
      current.scrollTop=document.getElementById('viewport')?.scrollTop||0;
      save();
    });
  }
  document.addEventListener('viewer:md-ready',e=>{if(/^(?:README|CRONOGRAMA|TODO|BIBLIOGRAFIA|CALIFICACIONES)\.md$|^(?:administracion|prompts)\/|^cursada\/README\.md$/.test(e.detail.path))return;readyReader=e.detail.reader;const old=read(e.detail.repoId);const same=old?.path===e.detail.path;current={repoId:e.detail.repoId,path:e.detail.path,title:e.detail.reader.querySelector('h1,h2')?.textContent||e.detail.path,mode:same&&old.mode==='comments'?'comments':'text',scrollTop:document.getElementById('viewport').scrollTop,audio:same?old.audio:null};if(!pending&&current.mode==='comments')pending={...old,listen:false};save();});
  document.addEventListener('viewer:md-leave',()=>{if(current){current.scrollTop=document.getElementById('viewport').scrollTop;save();}current=null;readyReader=null;});
  document.addEventListener('viewer:reading-view-changed',e=>{if(current&&typeof e.detail.comments==='boolean'){current.mode=e.detail.comments?'comments':'text';save();}});
  document.getElementById('viewport')?.addEventListener('scroll',saveScroll,{passive:true});
  document.addEventListener('viewer:annotations-ready',()=>{if(!pending||!current||pending.repoId!==current.repoId||pending.path!==current.path)return;const value=pending;pending=null;queueMicrotask(()=>{if(!current||current.path!==value.path)return;if(value.mode==='comments'&&!window.CommentsView?.isEnabled())window.CommentsView?.toggle();document.getElementById('viewport').scrollTop=value.scrollTop||0;if(value.listen)void window.ReadAloud?.resumeReference(value.audio);});});
  window.addEventListener('viewer:audio-position',e=>{if(current&&current.path===e.detail.path&&current.repoId===e.detail.repoId){current.audio=e.detail;save();}});
  function mount(host,repo){const entry=read(repo);host.className='home-card continue-card';host.innerHTML='<p class="page-eyebrow">Retomar</p><h2>Continuar</h2>';if(!entry){const p=document.createElement('p');p.textContent='Abrí una lectura para retomarla desde acá.';host.append(p);return;}host.querySelector('h2').remove();const title=document.createElement('h2');title.className='continue-title';title.textContent=entry.title;host.append(title);for(const listen of [false,true]){const b=document.createElement('button');b.type='button';b.textContent=listen?'Escuchar':'Leer';b.className=listen?'ann-btn-secondary':'ann-btn-primary';if(listen&&!entry.audio)b.disabled=true;b.onclick=async()=>{pending={...entry,listen};try{await window.UbaViewer.navigateToScrollPosition(repo,entry.path,entry.scrollTop||0);}catch{pending=null;}};host.append(b);}const clear=document.createElement('button');clear.type='button';clear.className='ann-btn-secondary';clear.textContent='Quitar de Retomar';clear.onclick=()=>{try{localStorage.removeItem(key(repo));}catch{}mount(host,repo);};host.append(clear);const note=document.createElement('p');note.className='muted';note.textContent=entry.mode==='comments'?'Retomarás tus comentarios en la última posición.':'Retomarás el texto donde lo dejaste.';host.append(note);}
  window.Continuity={mount};
})();
