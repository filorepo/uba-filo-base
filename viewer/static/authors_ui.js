/* Canonical author reader/editor shared by books and Carrera Filo. */
(() => {
  'use strict';
  let editorCard=null, editorEpoch=0, popupId=null, popupEpoch=0, hideTimer=null;
  const cards=new Map(),cardEpochs=new Map(),catalogEpochs=new WeakMap();
  const get=id=>document.getElementById(id);
  async function api(url,options){const response=await fetch(url,options),data=await response.json();if(!response.ok){const error=new Error(data.error||'No se pudo cargar la ficha');error.status=response.status;throw error;}return data;}
  async function card(id,fresh=false){if(!fresh&&cards.has(id))return cards.get(id);const epoch=(cardEpochs.get(id)||0)+1;cardEpochs.set(id,epoch);const value=await api('/api/author?id='+encodeURIComponent(id));if(cardEpochs.get(id)===epoch)cards.set(id,value);return value;}
  function closePopup(){popupEpoch++;popupId=null;get('author-popup').hidden=true;clearTimeout(hideTimer);}
  function sources(target,value){
    const list=document.createElement('ul');list.className='author-sources';
    value.sources.forEach(source=>{const li=document.createElement('li'),a=document.createElement('a');a.textContent=source.label;a.href=source.kind==='url'?source.ref:`#/${source.repo}/${source.path}`;a.target=source.kind==='url'?'_blank':'_self';a.rel='noopener noreferrer';li.append(a);list.append(li);});target.append(list);
  }
  async function openPopup(id,anchor,explicit=false){
    if(!window.AnnPopups?.isEnabled())return;
    const popup=get('author-popup');if(!popup.hidden&&!explicit)return;
    if(explicit)closePopup();window.PersonalComments?.hide();
    popupId=id;const epoch=++popupEpoch;const body=get('author-popup-body');body.textContent='Cargando ficha…';popup.hidden=false;
    const rect=anchor.getBoundingClientRect();popup.style.left=Math.max(8,Math.min(rect.left,innerWidth-Math.min(520,innerWidth-16)-8))+'px';popup.style.top=Math.max(8,Math.min(rect.bottom+8,innerHeight-340))+'px';
    try {const value=await card(id);if(epoch!==popupEpoch)return;const title=document.createElement('h2');title.textContent='Autor · '+value.name;const content=document.createElement('div');content.className='reader';window.ViewerMarkdown.render(content,value.body_md);body.replaceChildren(title,content);sources(body,value);}
    catch(error){if(epoch===popupEpoch)body.textContent=error.message;}
  }
  async function edit(id){
    closePopup();editorCard=null;const epoch=++editorEpoch;['author-name','author-aliases','author-body','author-reviewed'].forEach(id=>get(id).disabled=true);get('author-overlay').hidden=false;get('author-error').hidden=true;get('author-save').disabled=true;get('author-save').textContent='Guardar para todas las apariciones';
    try {const value=await card(id,true);if(epoch!==editorEpoch)return;editorCard=value;['author-name','author-aliases','author-body','author-reviewed'].forEach(id=>get(id).disabled=false);get('author-name').value=value.name;get('author-aliases').value=value.aliases.join(', ');get('author-body').value=value.body_md;get('author-reviewed').checked=value.review_status==='reviewed';get('author-save').disabled=false;get('author-body').focus();}
    catch(error){if(epoch===editorEpoch){get('author-error').hidden=false;get('author-error').textContent=error.message;}}
  }
  function closeEditor(){editorEpoch++;get('author-overlay').hidden=true;editorCard=null;}
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('uba-canonical-authors'):null;
  function changed(id){if(id){cards.delete(id);cardEpochs.set(id,(cardEpochs.get(id)||0)+1);}else{cards.clear();for(const [key,value]of cardEpochs)cardEpochs.set(key,value+1);}document.dispatchEvent(new CustomEvent('viewer:authors-changed',{detail:{id}}));}
  async function save(){
    if(!editorCard)return;const previous=editorCard,epoch=editorEpoch;const button=get('author-save');button.disabled=true;button.textContent='Guardando…';['author-name','author-aliases','author-body','author-reviewed'].forEach(id=>get(id).disabled=true);
    const body={...previous,name:get('author-name').value,aliases:get('author-aliases').value.split(',').map(a=>a.trim()).filter(Boolean),body_md:get('author-body').value,review_status:get('author-reviewed').checked?'reviewed':'draft'};delete body.revision;
    try {const value=await api('/api/author',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:body.id,base_revision:previous.revision,body})});if(epoch!==editorEpoch)return;cards.set(value.id,value);closeEditor();changed(value.id);channel?.postMessage({id:value.id});}
    catch(error){if(epoch!==editorEpoch)return;const target=get('author-error');target.hidden=false;target.textContent=error.message;
      if(error.status===409){const reload=document.createElement('button');reload.type='button';reload.textContent='Cargar versión actual para comparar';reload.addEventListener('click',async()=>{reload.disabled=true;try {const latest=await card(previous.id,true);if(epoch!==editorEpoch)return;editorCard=latest;const text=document.createElement('pre');text.textContent=latest.body_md;target.replaceChildren(document.createTextNode('Revisá la versión guardada. Tu borrador sigue en el editor.'),text);}catch(e){target.append(document.createTextNode(e.message));reload.disabled=false;}});target.append(reload);}
    }finally{if(epoch===editorEpoch){button.disabled=false;button.textContent='Guardar para todas las apariciones';['author-name','author-aliases','author-body','author-reviewed'].forEach(id=>get(id).disabled=false);}}
  }
  async function catalog(target){
    const epoch=(catalogEpochs.get(target)||0)+1;catalogEpochs.set(target,epoch);target.textContent='Cargando autores…';const index=await api('/api/authors');if(!target.isConnected||catalogEpochs.get(target)!==epoch)return;
    const header=document.createElement('header');header.className='authors-header';const title=document.createElement('h1');title.textContent='Autores · Carrera Filo';const intro=document.createElement('p');intro.textContent='Una ficha por autor, compartida entre materias. Las notas personales permanecen en sus documentos.';header.append(title,intro);
    const nav=document.createElement('nav');nav.className='authors-related';
    [['Materias','#/base/README.md'],['Recursos de Antigua','#/12001/__recursos__'],['Recursos de Fundamentos','#/12012/__recursos__']].forEach(([name,href])=>{const link=document.createElement('a');link.textContent=name;link.href=href;nav.append(link);});header.append(nav);
    const search=document.createElement('input');search.type='search';search.placeholder='Buscar autor o contenido de fichas';search.setAttribute('aria-label','Buscar autor o contenido de fichas');header.append(search);const grid=document.createElement('div');grid.className='authors-grid';target.replaceChildren(header,grid);const normalize=value=>window.AuthorModel.normalize(value).text;
    function filterAuthors(){const query=normalize(search.value.trim()),cards=[...grid.querySelectorAll('.author-card')],named=cards.filter(s=>normalize(s.dataset.authorName+' '+s.dataset.aliases).includes(query));const matchName=Boolean(query&&named.length);cards.forEach(s=>{s.hidden=Boolean(query)&&!(matchName?named.includes(s):normalize(s.textContent+' '+s.dataset.aliases).includes(query));});}
    search.oninput=filterAuthors;
    for(const row of index.items){const section=document.createElement('section');section.className='author-card';section.dataset.aliases=row.aliases.join(' ');section.dataset.authorName=row.name;const heading=document.createElement('h2');heading.textContent=row.name;const status=document.createElement('p');status.className='muted';status.textContent='Borrador · no se muestra en libros';const content=document.createElement('div');content.className='reader author-content';content.id='author-content-'+row.id;section.append(heading);if(row.review_status!=='reviewed')section.append(status);section.append(content);grid.append(section);
      const expand=document.createElement('button');expand.type='button';expand.className='ui-button author-expand';expand.textContent='...';expand.disabled=true;expand.setAttribute('aria-expanded','false');expand.setAttribute('aria-controls',content.id);expand.setAttribute('aria-label','Expandir ficha de '+row.name);section.append(expand);expand.onclick=()=>{const open=section.classList.toggle('is-expanded');expand.textContent=open?'Mostrar menos':'...';expand.setAttribute('aria-expanded',String(open));expand.setAttribute('aria-label',(open?'Contraer':'Expandir')+' ficha de '+row.name);if(!open)section.scrollIntoView({block:'nearest'});};content.addEventListener('focusin',()=>{if(!section.classList.contains('is-expanded')&&!expand.disabled)expand.click();});
      const actions=document.createElement('div');actions.className='author-actions';const editButton=document.createElement('button');editButton.type='button';editButton.textContent='Editar ficha';editButton.addEventListener('click',()=>edit(row.id));const appearances=document.createElement('button');appearances.type='button';appearances.textContent='Ver apariciones';const results=document.createElement('div');results.className='author-appearances';
      let offset=0;
      appearances.addEventListener('click',async()=>{appearances.disabled=true;results.textContent='Buscando en las fuentes locales…';try {const data=await api(`/api/author-occurrences?id=${encodeURIComponent(row.id)}&offset=${offset}`);if(!section.isConnected)return;results.replaceChildren();const count=document.createElement('p');count.textContent=`${data.total} documentos${data.skipped_large_files?' · '+data.skipped_large_files+' archivos grandes pendientes de indexar':''}`;results.append(count);data.items.forEach(item=>{const link=document.createElement('a');link.href=`#/${item.repo}/__author__/${encodeURIComponent(row.id)}/${item.path}`;link.textContent=`${item.repo} · ${item.path} (${item.count})`;results.append(link);});offset+=data.items.length;if(offset>=data.total)offset=0;appearances.textContent=offset?'Ver siguientes':'Ver apariciones';}catch(e){results.textContent=e.message;}finally{appearances.disabled=false;}});
      const related=document.createElement('button');related.textContent='Recursos relacionados';let resourceOffset=0;related.onclick=async()=>{related.disabled=true;try{const data=await api(`/api/author-connections?id=${row.id}&offset=${resourceOffset}`);if(!section.isConnected)return;results.replaceChildren();const note=document.createElement('p');note.textContent=data.total+' recursos · coincidencias locales, no equivalencias conceptuales';results.append(note);data.items.forEach(r=>{const a=document.createElement(r.available?'a':'span');a.textContent=r.repo+' · '+r.title+(r.available?'':' · fuente no disponible');if(r.available)a.href=`#/${r.repo}/${r.path}`;results.append(a);});resourceOffset+=data.items.length;if(resourceOffset>=data.total)resourceOffset=0;related.textContent=resourceOffset?'Siguientes recursos':'Recursos relacionados';}catch(e){results.textContent=e.message;}finally{related.disabled=false;}};
      actions.append(editButton,appearances,related);section.append(actions,results);
      card(row.id).then(value=>{if(!content.isConnected)return;window.ViewerMarkdown.render(content,value.body_md);sources(content,value);expand.disabled=false;filterAuthors();}).catch(error=>content.textContent=error.message);
    }
    target.dataset.authorCatalog='true';
  }
  document.addEventListener('DOMContentLoaded',()=>{
    get('author-close').addEventListener('click',closeEditor);get('author-save').addEventListener('click',save);
    get('author-popup-close').addEventListener('click',closePopup);get('author-popup-edit').addEventListener('click',()=>{if(popupId)edit(popupId);});
    get('author-overlay').addEventListener('click',event=>{if(event.target===get('author-overlay'))closeEditor();});
    get('author-body').addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();save();}});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!window.ViewerDialogs?.active())closePopup();});
    get('author-popup').addEventListener('mouseleave',()=>{hideTimer=setTimeout(()=>{if(!get('author-popup').matches(':hover,:focus-within'))closePopup();},180);});
    get('author-popup').addEventListener('mouseenter',()=>clearTimeout(hideTimer));
    get('author-popup-body').addEventListener('wheel',event=>event.stopPropagation(),{passive:true});
    document.addEventListener('mousedown',event=>{if(!event.target.closest('#author-popup,.syn-author,[data-author-trigger]'))closePopup();});
    document.addEventListener('viewer:md-leave',closePopup);
    document.addEventListener('viewer:popups-changed',event=>{if(!event.detail.enabled)closePopup();});
    channel?.addEventListener('message',event=>changed(event.data?.id));
    window.addEventListener('focus',()=>changed());
    document.addEventListener('viewer:authors-changed',()=>{document.querySelectorAll('[data-author-catalog]').forEach(target=>catalog(target).catch(error=>target.textContent=error.message));});
  });
  let pending=null,referenceReady=false,referenceContext=null;
  document.addEventListener('viewer:md-ready',e=>{referenceContext=e.detail;referenceReady=false;});
  document.addEventListener('viewer:annotations-ready',e=>{if(referenceContext?.reader===e.detail.reader)referenceReady=true;});
  function follow(reader){if(!pending||!referenceReady||referenceContext?.reader!==reader)return;const ref=pending;if(ref.repo!==referenceContext.repoId||ref.path!==referenceContext.path){pending=null;return;}requestAnimationFrame(()=>requestAnimationFrame(()=>{if(pending!==ref||!reader.isConnected)return;const target=[...reader.querySelectorAll('.syn-author')].find(n=>n.dataset.authorId===ref.id);if(target){target.scrollIntoView({block:'center'});target.tabIndex=-1;target.focus({preventScroll:true});}else{const p=document.createElement('p');p.dataset.readerUi='author-reference';p.textContent='La aparición puede haber cambiado o no ser visible en esta versión; buscá el autor en el documento.';reader.prepend(p);}pending=null;}));}
  window.CarreraReference={open:(repo,path,id)=>{pending={repo,path,id};referenceReady=false;},follow};
  window.AuthorsUI={card,edit,catalog,openPopup,closePopup};
})();
