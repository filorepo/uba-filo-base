/* Sessions and assignments retain their source files and academic states. */
(()=>{
 const {esc,link,api}=window.OrganizationUI;
 const types={teorico:'Teórico',practico:'Práctico','teorico-practico':'Teórico-práctico'};
 function anchor(repo,ref,label,cls=''){if(!ref)return '';const title=label||ref.label||ref.path||ref.url;if(ref.missing)return `<span class="muted">${esc(title)} · no disponible</span>`;return `<a class="${cls}" href="${ref.external?esc(ref.url):link(repo,ref.path)}" ${ref.external?'target="_blank" rel="noopener noreferrer"':''}>${esc(title)}</a>`;}
 const date=value=>value?new Date(value+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'short'}):'A confirmar';
 async function sessions(host,repo,valid){
  const data=await api('/api/cursada?repo='+encodeURIComponent(repo));if(!valid())return;
  let filters={};try{filters=JSON.parse(sessionStorage.getItem('uba-class-filter:'+repo)||'{}');}catch{}
  host.className='sessions-page';host.innerHTML=`<header class="screen-header"><div><h1>Cursada</h1><p>Apuntes, notas y grabaciones de cada clase.</p></div><a href="${link(repo,'__cursada_indice__')}">Ver calendario e índice original ↗</a></header><div class="organization-filters"><label class="search-field">Buscar clase<input id="class-search" type="search" placeholder="Tema o título"></label><label>Tipo de clase<select id="class-kind"><option value="">Todas las clases</option>${[...new Set(data.items.map(i=>i.tipo))].map(t=>`<option value="${esc(t)}">${esc(types[t]||t)}</option>`).join('')}</select></label><label>Fecha<input id="class-date" type="date"></label><button id="class-clear" class="ui-button text-button" hidden>Quitar filtros</button></div><p id="class-count" class="result-count" role="status"></p><div id="class-items"></div>`;
  const kind=host.querySelector('#class-kind'),day=host.querySelector('#class-date'),search=host.querySelector('#class-search');kind.value=filters.kind||'';day.value=filters.day||'';search.value=filters.q||'';
  const norm=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  function paint(){
   filters={kind:kind.value,day:day.value,q:search.value};try{sessionStorage.setItem('uba-class-filter:'+repo,JSON.stringify(filters));}catch{}
   const rows=data.items.filter(i=>(!kind.value||i.tipo===kind.value)&&(!day.value||i.date===day.value)&&norm(i.title).includes(norm(search.value)));
   host.querySelector('#class-count').textContent=`${rows.length} clases`;host.querySelector('#class-clear').hidden=!kind.value&&!day.value&&!search.value;
   host.querySelector('#class-items').innerHTML=rows.length?rows.map(i=>{
    const main=i.resources.find(r=>r.ext==='.md'&&r.path?.startsWith('cursada/'))||i.resources.find(r=>r.ext==='.md')||i.resources[0];
    return `<article class="session-card"><div class="session-date"><time datetime="${i.date}">${esc(date(i.date))}</time><span>${esc(types[i.tipo]||i.tipo)}</span></div><div class="session-content"><h2>${main?anchor(repo,main,i.title):esc(i.title)}</h2><div class="session-actions">${main?anchor(repo,main,'Leer apunte','ui-button primary-button'):''}${anchor(repo,i.notes,'Notas personales','ui-button')}${i.audio.length?anchor(repo,i.audio[0],i.audio.length>1?'Audio · '+i.audio.length+' partes':'Escuchar grabación','ui-button'):''}</div><details><summary>Todos los materiales <span class="muted">(${i.resources.length+i.audio.length+(i.notes?1:0)})</span></summary><ul>${i.resources.map(r=>`<li>${anchor(repo,r)}</li>`).join('')}${i.audio.map((r,n)=>`<li>${anchor(repo,r,'Audio'+(i.audio.length>1?' · parte '+(n+1):''))}</li>`).join('')}</ul></details></div></article>`;
   }).join(''):'<div class="screen-empty"><h2>No hay clases con estos filtros</h2><p>Elegí otra fecha o buscá otro tema.</p></div>';
  }
  kind.onchange=paint;day.onchange=paint;search.oninput=paint;host.querySelector('#class-clear').onclick=()=>{kind.value='';day.value='';search.value='';kind.dispatchEvent(new Event('reading:sync'));paint();};paint();window.ViewerSelects.enhance(kind);
 }
 async function tps(host,repo,valid){
  let data=await api('/api/tps?repo='+encodeURIComponent(repo));if(!valid())return;
  let busy=false,status='',failed=false,pendingOrder=null;
  function paint(){
   const visibleItems=pendingOrder?pendingOrder.map(id=>data.items.find(i=>i.stable_id===id)):data.items;
   host.className='assignments-page';host.innerHTML=`<header class="screen-header"><div><h1>Trabajos prácticos</h1><p>Consignas y desarrollos de la materia.</p></div><a href="${link(repo,'CALIFICACIONES.md')}">Calificaciones ↗</a></header><p id="tp-help" class="resource-order-help muted">Arrastrá una tarjeta para ordenar o enfocala y usá Alt + flechas.</p><div class="resource-order-feedback"><p id="tp-status" role="status" aria-live="polite"></p><button id="tp-reload" class="ui-button" hidden>Actualizar lista</button></div><div class="assignment-grid reorder-grid" aria-busy="${busy}">${visibleItems.map(i=>`<article class="assignment-card reorder-card" data-tp-id="${esc(i.stable_id)}" draggable="${!busy&&data.items.length>1}" tabindex="0" aria-label="${esc('Trabajo práctico: '+i.id)}" aria-describedby="tp-help" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"><header><span class="assignment-number">${esc(i.id)}</span><span class="status-badge">${i.requirement==='optional'?'Optativo':i.requirement==='required'?'Obligatorio':'Trabajo práctico'}</span></header><h2>${window.ViewerMarkdown.inline(i.instance)}</h2><dl><div><dt>Fecha</dt><dd>${esc(date(i.date))}</dd></div><div><dt>Estado</dt><dd>${esc(i.status)}</dd></div></dl><div class="assignment-actions">${i.development.length?anchor(repo,i.development[0],'Abrir desarrollo →','ui-button primary-button'):anchor(repo,i.target,'Abrir consigna →','ui-button primary-button')}${i.statement.map(r=>anchor(repo,r,'Enunciado '+(r.ext||'').slice(1).toUpperCase(),'ui-button')).join('')}</div><p class="assignment-note">${i.requirement==='optional'?'Práctica optativa':'Estado indicado en el índice de la materia'}</p><footer class="resource-card-actions"><button class="ui-button resource-delete" type="button" ${busy?'disabled':''} aria-label="${esc('Quitar TP de la lista: '+i.id)}" title="Quitar de la lista; los archivos se conservan">${window.ViewerIcons.icon("trash")}</button></footer></article>`).join('')||'<div class="screen-empty"><h2>No hay trabajos registrados</h2><p>Los trabajos aparecerán aquí cuando se agreguen al índice.</p></div>'}</div><details class="tp-hidden"><summary>Trabajos ocultos (${(data.hidden_items||[]).length})</summary><p class="muted">Los archivos y sus estados se conservan.</p>${(data.hidden_items||[]).map(i=>`<p>${esc(i.id)} · ${window.ViewerMarkdown.inline(i.instance)} <button class="ui-button tp-restore" data-tp-id="${esc(i.stable_id)}" ${busy?'disabled':''}>Restaurar</button></p>`).join('')}</details><p class="screen-footer"><a href="${link(repo,'tps/README.md')}">Ver índice original de TPs</a></p>`;
   host.querySelector('#tp-status').textContent=status;
   host.querySelector('#tp-reload').hidden=!failed;
   host.querySelector('#tp-reload').disabled=busy;
   host.querySelectorAll('.assignment-card a,.assignment-card img').forEach(node=>node.draggable=false);
  }
  async function save(change,focusId){
   if(busy)return;
   busy=true;pendingOrder=change.action==='reorder'?change.ids:null;status='Guardando…';paint();
   try{const fresh=await api('/api/tps',{repo,base_revision:data.revision,...change});if(!valid())return;data=fresh;status=change.action==='hide'?'Quitado de la lista. Los archivos se conservan.':change.action==='restore'?'Trabajo restaurado.':'Orden guardado.';failed=false;}
   catch(error){if(valid()){status=error.message+'. No se pudo confirmar el guardado. Actualizá la lista para revisar el estado.';failed=true;}}
   finally{busy=false;pendingOrder=null;if(valid()){paint();[...host.querySelectorAll('.assignment-card')].find(c=>c.dataset.tpId===focusId)?.focus({preventScroll:true});}}
  }
  function move(source,target,after){
   const ids=data.items.map(i=>i.stable_id);if(busy||source===target||!ids.includes(source)||!ids.includes(target))return;
   ids.splice(ids.indexOf(source),1);ids.splice(ids.indexOf(target)+(after?1:0),0,source);
   if(ids.every((id,n)=>id===data.items[n].stable_id))return;
   void save({action:'reorder',ids},source);
  }
  host.addEventListener('click',async event=>{
   if(!valid()||busy)return;
   if(event.target.closest('#tp-reload')){
    busy=true;status='Actualizando…';paint();
    try{const fresh=await api('/api/tps?repo='+encodeURIComponent(repo));if(!valid())return;data=fresh;status='Lista actualizada.';failed=false;}catch(error){status=error.message;failed=true;}finally{busy=false;if(valid())paint();}return;
   }
   const restore=event.target.closest('.tp-restore');if(restore){void save({action:'restore',id:restore.dataset.tpId});return;}
   const button=event.target.closest('.resource-delete');if(!button)return;
   const id=button.closest('.assignment-card').dataset.tpId;
   if(window.confirm('Quitar de la lista; los archivos se conservan. Podés restaurar este TP desde Trabajos ocultos.'))void save({action:'hide',id,confirm:true});
  });
  host.addEventListener('keydown',event=>{
   if(!valid()||busy||event.isComposing||event.getModifierState('AltGraph')||!event.target.matches('.assignment-card')||!event.altKey||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();const ids=data.items.map(i=>i.stable_id),source=event.target.closest('.assignment-card').dataset.tpId,offset=['ArrowUp','ArrowLeft'].includes(event.key)?-1:1,target=ids[ids.indexOf(source)+offset];if(target)move(source,target,offset>0);
  });
  window.ViewerReorder.mount(host,{grid:()=>host.querySelector('.assignment-grid'),cardSelector:'.assignment-card',getId:card=>card.dataset.tpId,disabled:()=>busy||!valid(),onMove:move,status:()=>host.querySelector('#tp-status')});
  paint();
 }
 window.CourseworkUI={sessions,tps};
})();
