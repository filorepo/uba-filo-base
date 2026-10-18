/* Canonical author reader/editor shared by books and Carrera Filo. */
(() => {
  'use strict';
  let editorCard=null, editorEpoch=0, popupId=null, popupEpoch=0, hideTimer=null, returnAuthorId=null, authorListHash=null, listHistoryState=null;
  let addContext=null,addEpoch=0,addTimer=0;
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
  function closeAdd(){addEpoch++;clearTimeout(addTimer);addContext=null;get('author-add-overlay').hidden=true;get('author-add-results').replaceChildren();get('author-add-status').textContent='';}
  async function searchAdd(){
    const input=get('author-add-query'),results=get('author-add-results'),status=get('author-add-status'),query=input.value.trim(),epoch=++addEpoch;
    results.replaceChildren();if(query.length<3){status.textContent='Escribí al menos tres caracteres.';return;}
    status.textContent='Buscando nombres normalizados…';
    try{
      const data=await api('/api/author-suggestions?q='+encodeURIComponent(query));if(epoch!==addEpoch)return;
      status.textContent=data.items.length?'Elegí la persona correcta.':'No se encontraron coincidencias para ese nombre.';
      data.items.forEach(item=>{
        const button=document.createElement('button');button.type='button';button.className='author-add-option';button.setAttribute('role','option');
        const name=document.createElement('strong');name.textContent=item.name;button.append(name);
        button.addEventListener('click',async()=>{
          button.disabled=true;status.textContent=item.existing_id?'Abriendo la ficha existente…':'Creando borrador normalizado…';
          try{
            if(item.existing_id){closeAdd();await edit(item.existing_id);return;}
            const value=await api('/api/author-create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({qid:item.qid,...(addContext||{})})});
            const id=value.id;cards.set(id,value);closeAdd();changed(id);channel?.postMessage({id});await edit(id);
          }catch(error){button.disabled=false;status.textContent=error.message;}
        });results.append(button);
      });
    }catch(error){if(epoch===addEpoch)status.textContent=error.message;}
  }
  function add(initial='',context=null){
    closePopup();addContext=context;const overlay=get('author-add-overlay'),input=get('author-add-query');overlay.hidden=false;input.value=String(initial||'').trim();get('author-add-results').replaceChildren();get('author-add-status').textContent='';input.focus();input.select();
    if(input.value.length>=3)searchAdd();else get('author-add-status').textContent='Escribí al menos tres caracteres.';
  }
  const catalogControllers=new WeakMap();
  async function catalog(target){
    catalogControllers.get(target)?.abort();
    const controller=new AbortController();catalogControllers.set(target,controller);
    const epoch=(catalogEpochs.get(target)||0)+1;catalogEpochs.set(target,epoch);
    target.innerHTML='<div class="author-loader" role="status"><span class="author-spinner"></span><span>Cargando autores</span></div>';
    const restoreAuthorId=returnAuthorId;returnAuthorId=null;
    const index=await api('/api/authors');if(!target.isConnected||catalogEpochs.get(target)!==epoch)return;
    const rows=index.items, normalize=value=>window.AuthorModel.normalize(value||'').text;
    const banner=row=>`/author_banners/${row.id}.png`;
    const make=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
    const header=make('div','authors-header'),search=make('input','authors-search'),addButton=make('button','author-add-button','Agregar autor');
    search.type='search';search.placeholder='Buscar autor';search.setAttribute('aria-label','Buscar autor');addButton.type='button';addButton.onclick=()=>add();header.append(search,addButton);
    const listView=make('section','authors-list-view'),list=make('div','authors-list');
    listView.append(header,list);
    const stage=make('div','authors-stage'),carousel=make('div','authors-carousel'),detail=make('article','author-profile');
    carousel.setAttribute('aria-label','Banners de autores');const back=make('button','authors-back','← Todos los autores');back.type='button';back.hidden=true;back.onclick=()=>{if(history.state?.authorDetail)history.back();else showList();};stage.append(carousel,back);target.replaceChildren(listView,stage,detail);target.dataset.authorCatalog='true';stage.hidden=true;detail.hidden=true;
    function showList(){detail.hidden=true;stage.hidden=true;listView.hidden=false;back.hidden=true;search.focus();}
    let filtered=rows,selected=Math.max(0,rows.findIndex(row=>row.id==='anaxagoras')),renderToken=0;
    function renderList(){list.replaceChildren();if(!filtered.length){list.append(make('p','author-empty','No se encontraron autores.'));return;}const fragment=document.createDocumentFragment();filtered.forEach((row,index)=>{const button=make('button','author-list-card');button.type='button';button.setAttribute('aria-label',`Abrir ficha de ${row.name}`);const img=make('img','author-list-image');img.src=banner(row);img.alt='';img.loading=index<12?'eager':'lazy';img.decoding='async';button.append(img,make('span','author-list-name',row.name));button.onclick=()=>{selected=index;history.pushState({...history.state,authorDetail:true},'',authorListHash||location.hash);listView.hidden=true;stage.hidden=false;detail.hidden=false;back.hidden=false;renderCarousel();renderProfile();const viewport=target.closest('.viewport');if(viewport)viewport.scrollTop=0;};fragment.append(button);});list.append(fragment);}
    function select(index,behavior='smooth'){
      if(!filtered.length)return;
      const next=Math.max(0,Math.min(filtered.length-1,index));
      if(next!==selected){selected=next;carousel.querySelectorAll('.author-banner-slide').forEach((slide,i)=>slide.setAttribute('aria-current',i===selected?'true':'false'));renderProfile();}
      carousel.scrollTo({left:selected*carousel.clientWidth,behavior});
    }
    function shift(delta){select(selected+delta);}
    function renderCarousel(){carousel.replaceChildren();if(!filtered.length){carousel.append(make('p','author-empty','No se encontraron autores.'));return;}
      const fragment=document.createDocumentFragment();filtered.forEach((row,index)=>{const slide=make('button','author-banner-slide');slide.type='button';slide.setAttribute('aria-label',`Mostrar ficha de ${row.name}`);slide.setAttribute('aria-current',index===selected?'true':'false');const art=make('img','author-banner-image');art.src=banner(row);art.alt='';art.loading=Math.abs(index-selected)>1?'lazy':'eager';art.decoding='async';slide.append(art);slide.onclick=()=>select(index);fragment.append(slide);});carousel.append(fragment);
      requestAnimationFrame(()=>{if(carousel.isConnected)carousel.scrollTo({left:selected*carousel.clientWidth,behavior:'instant'});});
    }
    let scrollFrame=0;carousel.addEventListener('scroll',()=>{if(scrollFrame)cancelAnimationFrame(scrollFrame);scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;if(!filtered.length)return;const index=Math.max(0,Math.min(filtered.length-1,Math.round(carousel.scrollLeft/Math.max(1,carousel.clientWidth))));if(index!==selected){selected=index;carousel.querySelectorAll('.author-banner-slide').forEach((slide,i)=>slide.setAttribute('aria-current',i===selected?'true':'false'));renderProfile();}});},{passive:true,signal:controller.signal});
    let drag=null;carousel.addEventListener('pointerdown',event=>{if(event.pointerType!=='mouse')return;drag={x:event.clientX,left:carousel.scrollLeft};carousel.setPointerCapture(event.pointerId);},{signal:controller.signal});
    carousel.addEventListener('pointermove',event=>{if(!drag)return;carousel.scrollLeft=drag.left-(event.clientX-drag.x);},{signal:controller.signal});
    carousel.addEventListener('pointerup',()=>{if(!drag)return;drag=null;select(Math.round(carousel.scrollLeft/Math.max(1,carousel.clientWidth)));},{signal:controller.signal});
    carousel.addEventListener('pointercancel',()=>{drag=null;},{signal:controller.signal});
    window.addEventListener('popstate',()=>{if(!target.isConnected||location.hash!==authorListHash)return;if(history.state?.authorDetail){listView.hidden=true;stage.hidden=false;detail.hidden=false;back.hidden=false;return;}showList();},{signal:controller.signal});
    function loader(){const box=make('div','author-loader');box.setAttribute('role','status');box.append(make('span','author-spinner'),make('span','','Cargando'));return box;}
    function humanTitle(item){const stem=(item.path||'').split('/').pop().replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();return item.title||stem||item.path;}
    const repoLabels={'12001':'Historia Antigua','12005':'Lógica','12012':'Fundamentos',base:'Carrera'};
    async function loadAppearances(row,host,token){host.replaceChildren(loader());try{const data=await api(`/api/author-occurrences?id=${encodeURIComponent(row.id)}&offset=0&limit=100000`);if(renderToken!==token||!host.isConnected)return;host.replaceChildren();
      host.append(make('p','author-section-count',`${data.total} documentos`));
      if(!data.total){host.append(make('p','author-empty','Todavía no hay apariciones en el material local.'));return;}
      const list=make('ol','author-occurrence-list');
      data.items.forEach(item=>{const li=make('li','author-occurrence-item'),top=make('div','author-occurrence-top'),course=make('span','author-occurrence-course',repoLabels[item.repo]||item.repo),formats=make('div','author-occurrence-formats');
        const mdHref=`#/${item.repo}/__author__/${encodeURIComponent(row.id)}/${item.path}`;
        li.tabIndex=0;li.setAttribute('role','link');li.setAttribute('aria-label',`Abrir Markdown de ${humanTitle(item)}`);li.addEventListener('click',event=>{if(event.target.closest('a,button'))return;location.hash=mdHref;});li.addEventListener('keydown',event=>{if(event.target===li&&(event.key==='Enter'||event.key===' ')){event.preventDefault();location.hash=mdHref;}});
        const md=make('a','author-format-link');md.href=mdHref;md.setAttribute('aria-label',`Abrir Markdown de ${humanTitle(item)}`);md.innerHTML=window.ViewerIcons.file('.md');md.append(make('span','','MD'));formats.append(md);
        if(item.pdf_path){const pdf=make('a','author-format-link');pdf.href=`#/${item.repo}/${item.pdf_path}`;pdf.setAttribute('aria-label',`Abrir PDF de ${humanTitle(item)}`);pdf.innerHTML=window.ViewerIcons.file('.pdf');pdf.append(make('span','','PDF'));formats.append(pdf);}
        top.append(course,formats);const title=make('a','author-occurrence-title',humanTitle(item));title.href=mdHref;
        const parts=item.path.split('/'),location=parts.length>2?parts.slice(0,2).join(' / '):parts.slice(0,-1).join(' / ');
        const meta=make('p','author-occurrence-meta',`${item.count} ${item.count===1?'mención':'menciones'}${location?' · '+location:''}`);
        li.append(top,title,meta);list.append(li);});host.append(list);
    }catch(error){if(renderToken===token)host.replaceChildren(make('p','author-error',error.message));}}
    async function loadRelated(row,host,token){host.replaceChildren(loader());try{const data=await api(`/api/author-connections?id=${encodeURIComponent(row.id)}&offset=0&limit=100000`);if(renderToken!==token||!host.isConnected)return;host.replaceChildren();if(!data.total){host.append(make('p','author-empty','No hay recursos relacionados registrados para esta ficha.'));return;}const list=make('ul','author-related-list');data.items.forEach(item=>{const li=make('li',''),link=make(item.available?'a':'span','',item.title);if(item.available)link.href=`#/${item.repo}/${item.path}`;li.append(link,make('span','author-related-meta',`${item.repo} · ${item.relation||'Recurso local'}${item.available?'':' · Fuente no disponible'}`));list.append(li);});host.append(list);}catch(error){if(renderToken===token)host.replaceChildren(make('p','author-error',error.message));}}
    async function renderProfile(){const token=++renderToken;if(!filtered.length){detail.replaceChildren();return;}const row=filtered[selected];detail.replaceChildren(loader());try{const value=await card(row.id);if(token!==renderToken||!detail.isConnected)return;const profileHeader=make('div','author-profile-header'),heading=make('div','author-profile-heading');heading.append(make('span','author-eyebrow','FICHA DE AUTOR'),make('h2','',row.name));if(row.review_status!=='reviewed')heading.append(make('p','author-draft','Borrador · no se muestra en libros'));
        profileHeader.append(heading);
        const editButton=make('button','author-edit-float');editButton.type='button';editButton.setAttribute('aria-label',`Editar ficha de ${row.name}`);editButton.title='Editar ficha';editButton.innerHTML=window.ViewerIcons.icon('page-edit');editButton.onclick=()=>edit(row.id);
        const biography=make('section','author-profile-section'),bioTitle=make('h3','', 'Contenido'),content=make('div','reader author-content');content.id='author-content-'+row.id;window.ViewerMarkdown.render(content,value.body_md);content.querySelectorAll('img').forEach(img=>{const src=img.getAttribute('src')||'';if(src.startsWith('../author_banners/'))img.src='/author_banners/'+row.id+'.png';else if(src.startsWith('../'))img.src='/'+src.replace(/^\.\.\//,'');});
        content.querySelectorAll('details').forEach(node=>{const label=node.querySelector('summary')?.textContent||'';if(/fuentes de las im[aá]genes/i.test(label))node.remove();});
        const expand=make('button','author-expand','…');expand.type='button';expand.setAttribute('aria-expanded','false');expand.setAttribute('aria-controls',content.id);expand.setAttribute('aria-label','Expandir contenido de '+row.name);expand.onclick=()=>{const expanded=biography.classList.toggle('is-expanded');expand.textContent=expanded?'Mostrar menos':'…';expand.setAttribute('aria-expanded',String(expanded));};content.addEventListener('focusin',()=>{if(!biography.classList.contains('is-expanded'))expand.click();});biography.append(bioTitle,content,expand);requestAnimationFrame(()=>{if(content.isConnected)expand.hidden=content.scrollHeight<=content.clientHeight+4;});
        const appearances=make('section','author-profile-section'),appearTitle=make('h3','', 'Apariciones'),appearBody=make('div','author-appearances');appearances.append(appearTitle,appearBody);
        const related=make('section','author-profile-section'),relatedTitle=make('h3','', 'Recursos relacionados'),relatedBody=make('div','author-related');related.append(relatedTitle,relatedBody);
        const sourcesSection=make('section','author-profile-section'),sourcesTitle=make('h3','', 'Fuentes y enlaces');sourcesSection.append(sourcesTitle);sources(sourcesSection,value);
        detail.replaceChildren(editButton,profileHeader,biography,appearances,related,sourcesSection);setTimeout(()=>{if(token===renderToken&&detail.isConnected){loadAppearances(row,appearBody,token);loadRelated(row,relatedBody,token);}},250);
      }catch(error){if(token===renderToken)detail.replaceChildren(make('p','author-error',error.message));}}
    function render(){renderCarousel();renderProfile();}
    let searchEpoch=0;search.oninput=async()=>{const query=normalize(search.value.trim()),current=++searchEpoch;if(!query){filtered=rows;renderList();return;}const named=rows.filter(row=>normalize(row.name+' '+row.aliases.join(' ')).includes(query));if(named.length){filtered=named;renderList();return;}list.replaceChildren(loader());const values=await Promise.all(rows.map(row=>card(row.id).catch(()=>null)));if(current!==searchEpoch||!target.isConnected)return;filtered=rows.filter((row,i)=>values[i]&&normalize(values[i].body_md).includes(query));renderList();};
    window.addEventListener('keydown',event=>{if(!target.isConnected||!target.dataset.authorCatalog||event.target.closest('input,textarea,[contenteditable="true"]'))return;if(event.key==='ArrowLeft'){event.preventDefault();shift(-1);}if(event.key==='ArrowRight'){event.preventDefault();shift(1);}},{signal:controller.signal});
    authorListHash=location.hash;listHistoryState=history.state;renderList();
    if(restoreAuthorId){const index=filtered.findIndex(row=>row.id===restoreAuthorId);if(index>=0){selected=index;listView.hidden=true;stage.hidden=false;detail.hidden=false;back.hidden=false;renderCarousel();renderProfile();const viewport=target.closest('.viewport');if(viewport)viewport.scrollTop=0;}}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    get('author-close').addEventListener('click',closeEditor);get('author-save').addEventListener('click',save);
    get('author-popup-close').addEventListener('click',closePopup);get('author-popup-edit').addEventListener('click',()=>{if(popupId)edit(popupId);});
    get('author-overlay').addEventListener('click',event=>{if(event.target===get('author-overlay'))closeEditor();});
    get('author-body').addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();save();}});
    get('author-add-close').addEventListener('click',closeAdd);get('author-add-overlay').addEventListener('click',event=>{if(event.target===get('author-add-overlay'))closeAdd();});
    get('author-add-query').addEventListener('input',()=>{clearTimeout(addTimer);addTimer=setTimeout(searchAdd,250);});
    document.addEventListener('keydown',event=>{if(event.key!=='Escape'||window.ViewerDialogs?.active())return;if(!get('author-add-overlay').hidden){event.preventDefault();closeAdd();return;}closePopup();});
    get('author-popup').addEventListener('mouseleave',()=>{hideTimer=setTimeout(()=>{if(!get('author-popup').matches(':hover,:focus-within'))closePopup();},180);});
    get('author-popup').addEventListener('mouseenter',()=>clearTimeout(hideTimer));
    get('author-popup-body').addEventListener('wheel',event=>event.stopPropagation(),{passive:true});
    get('author-popup').addEventListener('pointerdown',event=>{
      const popup=get('author-popup');
      if(event.button!==0||event.pointerType==='touch'||popup.hidden||event.target.closest('button,a,input,textarea,select,[contenteditable="true"]'))return;
      const startX=event.clientX,startY=event.clientY,startRect=popup.getBoundingClientRect();let dragging=false;
      const move=moveEvent=>{
        const dx=moveEvent.clientX-startX,dy=moveEvent.clientY-startY;
        if(!dragging&&Math.hypot(dx,dy)<5)return;
        if(!dragging){dragging=true;window.getSelection()?.removeAllRanges();popup.setPointerCapture?.(event.pointerId);}
        moveEvent.preventDefault();
        const maxLeft=Math.max(8,window.innerWidth-popup.offsetWidth-8),maxTop=Math.max(8,window.innerHeight-popup.offsetHeight-8);
        popup.style.left=`${Math.round(Math.min(maxLeft,Math.max(8,startRect.left+dx)))}px`;
        popup.style.top=`${Math.round(Math.min(maxTop,Math.max(8,startRect.top+dy)))}px`;
      };
      const finish=()=>{document.removeEventListener('pointermove',move,true);document.removeEventListener('pointerup',finish,true);document.removeEventListener('pointercancel',finish,true);};
      document.addEventListener('pointermove',move,true);document.addEventListener('pointerup',finish,true);document.addEventListener('pointercancel',finish,true);
    });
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
  window.CarreraReference={open:(repo,path,id)=>{pending={repo,path,id};returnAuthorId=id;referenceReady=false;},follow};
  window.AuthorsUI={card,edit,catalog,openPopup,closePopup,add};
})();
