/* Organization screens use existing source files and explicit user actions. */
(()=>{
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const link=(repo,path)=>`#/${encodeURIComponent(repo)}/${path.split('/').map(encodeURIComponent).join('/')}`;
  async function api(url,body){const r=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),data=await r.json();if(!r.ok)throw Error(data.error||'No se pudo guardar');return data;}
  const chosen=(repo,data)=>{let id='';try{id=localStorage.getItem('uba-active-exam:'+repo)||'';}catch{}return data?(data.items.some(i=>i.id===id)?id:data.default_exam_id||data.items[0]?.id||''):id;};
  function setActive(repo,id){try{localStorage.setItem('uba-active-exam:'+repo,id);}catch{}window.dispatchEvent(new CustomEvent('viewer:active-exam',{detail:{repo,id}}));}
  function activePicker(host,repo,data){
    if(repo==='base'||!data.items.length){host.hidden=true;return;}
    host.innerHTML=`<div class="section-heading"><h2>Parcial activo</h2><span class="muted">Elegí qué querés estudiar o repasar</span></div><div class="active-exam-row"><label>Parcial<select id="home-active-exam">${data.items.map(i=>`<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('')}</select></label><a class="ui-button primary-button" id="home-exam-link">Abrir lecturas →</a></div><p class="muted" id="home-exam-date"></p><p class="muted">Tu elección se conserva hasta que la cambies.</p>`;
    const select=host.querySelector('select');select.value=chosen(repo,data);
    function paint(){
      const item=data.items.find(i=>i.id===select.value),result=item?.academic_result;
      const date=item?.date?.date ? new Date(item.date.date+'T12:00:00') : null;
      const today=new Date();today.setHours(0,0,0,0);
      const status=result?.graded ? ` · Calificación: ${result.grade}` : date && date<today ? ' · Fecha pasada · Sin calificación registrada' : '';
      host.querySelector('#home-exam-link').href=link(repo,'__examenes__/'+select.value+'/lecturas');
      host.querySelector('#home-exam-date').textContent=(date?'Fecha: '+date.toLocaleDateString('es-AR'):'Fecha a confirmar')+status;
    }
    select.onchange=()=>{setActive(repo,select.value);paint();};paint();window.ViewerSelects?.enhance(select);
  }
  function coverage(host,data){const c=data.coverage;if(!c)return;const p=document.createElement('p');p.className='scope-summary';p.textContent=`${c.percent==null?'Sin alcance obligatorio confirmado o recortes sin estado propio':Math.round(c.percent)+'% de obligatorias declaradas leídas'} · ${c.read}/${c.required} obligatorias · ${c.missing} faltantes · ${c.omitted} omitidas · ${c.optional} opcionales · ${c.unknown} sin obligatoriedad confirmada. ${c.note}`;host.append(p);const counts=document.createElement('p');counts.className='muted';counts.textContent=Object.entries(c.distribution).map(([k,v])=>`${k}: ${v}`).join(' · ');host.append(counts);}
  function formatMinutes(value){const minutes=Math.max(0,Math.round(Number(value)||0));const hours=Math.floor(minutes/60),rest=minutes%60;return hours?`${hours} h${rest?` ${rest} min`:''}`:`${minutes} min`;}
  function advancement(host,item){
    const a=item?.reading?.advancement;if(!a)return;
    const total=a.active_minutes,completed=a.completed_minutes,started=a.started_minutes;
    const states=['Por leer','Iniciado','Leído','Aprendido','Incorporado'];
    const labels=states.map((state,index)=>`<span class="exam-advance-segment" style="--advance-size:${total?((a.reading_minutes?.[state]||0)/total)*100:0}%;--advance-color:var(--reading-color-${index})" title="${esc(state==='Aprendido'?'Completo':state)}"></span>`).join('');
    const section=document.createElement('section');section.className='exam-advancement';section.setAttribute('aria-labelledby','exam-advancement-title');
    section.innerHTML=`<div class="exam-advancement-heading"><div><h2 id="exam-advancement-title">Avance de lecturas</h2><p class="muted">Tiempo estimado a ${a.words_per_minute} palabras por minuto · se excluyen las omitidas.</p></div><span class="exam-advance-badge">${a.percentage}%</span></div><div class="exam-advancement-grid"><div><strong>${formatMinutes(completed)} <small>/ ${formatMinutes(total)}</small></strong><span>Tiempo completado</span></div><div><strong>${a.started_percentage}%</strong><span>En iniciado · ${formatMinutes(started)}</span></div><div class="exam-advance-chart"><div class="exam-advance-ring" style="--advance-percent:${a.percentage}%"><span>${a.percentage}%</span></div><span>Avance por tiempo</span></div></div><div class="exam-advance-bar" role="img" aria-label="${a.percentage}% del tiempo de lecturas no omitidas en estados leídos, aprendidos o incorporados">${labels}</div><div class="exam-advance-legend"><span><i></i>Completado ${a.percentage}%</span><span><i></i>Iniciado ${a.started_percentage}%</span><span><i></i>Por leer ${Math.max(0,100-a.percentage-a.started_percentage)}%</span></div>${a.unmeasured?`<p class="muted exam-advance-note">${a.unmeasured} material${a.unmeasured===1?'':'es'} sin texto medible; no entra en el cálculo temporal.</p>`:''}`;
    host.append(section);
  }
  function orderedResources(data){
    const order=new Map((data.order||[]).map((id,index)=>[id,index]));
    return [...data.items].sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity)||Number(b.type==='interactive')-Number(a.type==='interactive')||a.title.localeCompare(b.title,'es'));
  }
  function reorderedResources(items,visibleIds,sourceId,targetId,after){
    if(sourceId===targetId||!visibleIds.includes(sourceId)||!visibleIds.includes(targetId))return items.map(i=>i.id);
    const visible=visibleIds.filter(id=>id!==sourceId);
    visible.splice(visible.indexOf(targetId)+(after?1:0),0,sourceId);
    const filtered=new Set(visibleIds);let next=0;
    // Filtered-out resources retain their slots in the complete catalog.
    return items.map(item=>filtered.has(item.id)?visible[next++]:item.id);
  }
  async function resources(host,repo,valid=()=>host.isConnected){
    let data=await api('/api/resources?repo='+encodeURIComponent(repo));if(!valid())return;
    const examNames={primer_parcial:'1º parcial',segundo_parcial:'2º parcial'};
    host.className='resources-page';host.innerHTML=`<header class="screen-header"><div><h1>Recursos</h1><p>Resúmenes, cuadros, mapas y materiales para estudiar.</p></div><button class="ui-button add-button resource-add-button" id="resource-add-open">${window.ViewerIcons.icon("plus")}<span>Agregar</span></button></header>
     <div class="organization-filters"><label class="search-field">Buscar recurso<input id="resource-topic" type="search" placeholder="Título, autor o tema"></label><label>Tipo<select id="resource-type"><option value="">Todos los tipos</option>${[...new Set(data.items.map(i=>i.type))].map(v=>`<option value="${esc(v)}">${esc(data.types[v]||v)}</option>`).join('')}</select></label><label>Parcial<select id="resource-exam"><option value="">Todos los parciales</option>${[...new Set(data.items.flatMap(i=>i.exam_ids||[]))].map(v=>`<option value="${esc(v)}">${esc(examNames[v]||v)}</option>`).join('')}</select></label><button id="resource-clear" class="ui-button text-button" hidden>Quitar filtros</button></div>
     <p id="resource-count" class="result-count" role="status"></p><p id="resource-order-help" class="resource-order-help muted">Arrastrá una tarjeta para ordenar. Con el teclado, enfocala y usá Alt + flechas.</p><div class="resource-order-feedback"><p id="resource-order-status" role="status" aria-live="polite"></p><button id="resource-order-reload" class="ui-button" hidden>Actualizar catálogo</button></div><div id="resource-list" class="resource-grid reorder-grid"></div>
     <details id="resource-add" class="settings-section"><summary>Agregar un archivo o crear una nota</summary><form>
     <label>Título<input name="title" required maxlength="300" placeholder="Cómo querés que aparezca en Recursos"></label><label>Qué querés agregar<select name="mode"><option value="existing">Un archivo que ya está en la materia</option><option value="markdown">Una nota nueva en Markdown</option><option value="import">Importar un archivo de mi computadora</option></select></label>
     <label>Ruta del archivo<input name="path" placeholder="resumenes/mi_material.md" required></label><label class="resource-import-field" hidden>Archivo a importar<input name="file" type="file" accept=".md,.html,.htm,.pdf,.txt"></label><label>Tipo de material<select name="type">${Object.entries(data.types).map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>
     <label>Descripción breve<textarea name="description" rows="2"></textarea></label><details><summary>Organización opcional</summary><label>Temas, separados por coma<input name="topics"></label><label>Parciales (primer_parcial, segundo_parcial)<input name="exam_ids"></label><label>Versión Markdown, si el recurso es HTML<input name="fallback_path"></label></details>
     <button type="submit" class="ui-button primary-button">Revisar antes de agregar</button><p role="alert" class="resource-error"></p><button type="button" class="resource-reload text-button">Actualizar catálogo</button><div class="resource-review" hidden></div></form></details>
     <p class="screen-footer"><a href="${link(repo,'resumenes/README.md')}">Ver índice original de resúmenes</a></p>`;
    let savingOrder=false,pendingOrder=null;
    const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    function paint(){
     const type=host.querySelector('#resource-type').value,query=norm(host.querySelector('#resource-topic').value),exam=host.querySelector('#resource-exam').value;
     const rows=orderedResources(pendingOrder?{...data,order:pendingOrder}:data).filter(i=>(!type||i.type===type)&&(!query||norm([i.title,i.description,i.path,...i.topics||[]].join(' ')).includes(query))&&(!exam||(i.exam_ids||[]).includes(exam)));
     host.querySelector('#resource-order-help').hidden=data.items.length<2;
     host.querySelector('#resource-list').setAttribute('aria-busy',String(savingOrder));
     host.querySelector('#resource-count').textContent=`${rows.length} de ${data.items.length} recursos`;
     host.querySelector('#resource-clear').hidden=!type&&!query&&!exam;
     host.querySelector('#resource-list').innerHTML=rows.length?rows.map(i=>`<article class="resource-card reorder-card" data-resource-id="${esc(i.id)}" draggable="${!savingOrder&&rows.length>1}" tabindex="0" aria-label="${esc(i.title)}" aria-roledescription="recurso reordenable" aria-describedby="resource-order-help" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"><div class="resource-icon" aria-hidden="true">${window.ViewerIcons.icon(({interactive:'network',map:'frame',comparison:'arrow-right-circle',outline:'list',synthesis:'notes'})[i.type]||'reports')}</div><div class="resource-content"><p class="page-eyebrow">${esc(data.types[i.type]||'Material')}</p><h2 title="${esc(i.title)}">${i.missing?esc(i.title):`<a class="card-main-link" draggable="false" href="${link(repo,i.path)}">${esc(i.title)}</a>`}</h2>${i.description&&!i.description.startsWith('Descubierto')?`<p class="resource-description" title="${esc(i.description)}">${esc(i.description)}</p>`:''}${(i.exam_ids||[]).length||i.missing?`<p class="muted">${esc((i.exam_ids||[]).map(id=>examNames[id]||id).join(' · '))}${i.missing?'Archivo no disponible':''}</p>`:''}${i.fallback_path?`<a class="resource-alt" draggable="false" href="${link(repo,i.fallback_path)}">Leer en Markdown</a>`:''}</div><footer class="resource-card-actions"><button class="ui-button resource-delete" type="button" data-resource-id="${esc(i.id)}" ${i.delete_error||savingOrder?'disabled':''} title="${esc(i.delete_error||'Borrar recurso y sus archivos')}" aria-label="${esc('Borrar recurso: '+i.title)}">${window.ViewerIcons.icon("trash")}</button></footer></article>`).join(''):'<div class="screen-empty"><h2>Sin resultados</h2><p>Probá otro título o quitá los filtros.</p></div>';
    }
    const grid=host.querySelector('#resource-list'),orderStatus=host.querySelector('#resource-order-status'),reloadOrder=host.querySelector('#resource-order-reload');
    const visibleIds=()=>[...grid.querySelectorAll('.resource-card')].map(card=>card.dataset.resourceId);
    async function move(sourceId,targetId,after){
      if(savingOrder||!valid())return;
      const before=orderedResources(data),ids=reorderedResources(before,visibleIds(),sourceId,targetId,after);
      if(ids.every((id,index)=>id===before[index].id))return;
      savingOrder=true;pendingOrder=ids;reloadOrder.hidden=true;orderStatus.textContent='Guardando orden…';paint();
      try{
        const fresh=await api('/api/resources',{repo,action:'reorder',base_revision:data.revision,ids});
        if(!valid())return;
        data=fresh;orderStatus.textContent='Orden guardado.';
      }catch(error){
        if(valid()){orderStatus.textContent=error.message+' El orden anterior se conserva.';reloadOrder.hidden=false;}
      }finally{
        savingOrder=false;pendingOrder=null;
        if(valid()){paint();[...grid.querySelectorAll('.resource-card')].find(card=>card.dataset.resourceId===sourceId)?.focus({preventScroll:true});}
      }
    }
    reloadOrder.onclick=async()=>{
      if(savingOrder)return;
      try{const fresh=await api('/api/resources?repo='+encodeURIComponent(repo));if(!valid())return;data=fresh;paint();orderStatus.textContent='Catálogo actualizado.';reloadOrder.hidden=true;}
      catch(error){if(valid())orderStatus.textContent=error.message;}
    };
    window.ViewerReorder.mount(grid,{grid,cardSelector:'.resource-card',getId:card=>card.dataset.resourceId,disabled:()=>savingOrder||!valid(),onMove:move,status:orderStatus});
    grid.addEventListener('keydown',event=>{
      if(event.isComposing||event.getModifierState('AltGraph')||!event.target.matches('.resource-card')||!event.altKey||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();const ids=visibleIds(),sourceId=event.target.closest('.resource-card').dataset.resourceId,index=ids.indexOf(sourceId),offset=['ArrowUp','ArrowLeft'].includes(event.key)?-1:1,targetId=ids[index+offset];
      if(targetId)void move(sourceId,targetId,offset>0);
    });
    host.querySelector('#resource-list').addEventListener('click',async event=>{
      const button=event.target.closest('.resource-delete');if(!button)return;
      const item=data.items.find(i=>i.id===button.dataset.resourceId);if(!item)return;
      if(!window.confirm(`Borrar «${item.title}» y estos archivos del disco:\n${item.deletion_files.map(f=>f.path).join('\n')||'(archivo ya ausente)'}\nSe conserva una copia recuperable local.`))return;
      button.disabled=true;
      try{data=await api('/api/resources',{repo,action:'remove',id:item.id,base_revision:data.revision,files:item.deletion_files,confirm:true});if(valid())paint();}
      catch(e){host.querySelector('.resource-error').textContent=e.message;host.querySelector('.resource-error').scrollIntoView({block:'nearest'});button.disabled=false;}
    });
    host.querySelector('#resource-add-open').onclick=()=>{const d=host.querySelector('#resource-add');d.open=true;d.scrollIntoView({block:'start',behavior:'smooth'});d.querySelector('input').focus({preventScroll:true});};
    host.querySelector('[name=mode]').onchange=e=>{host.querySelector('.resource-import-field').hidden=e.target.value!=='import';};
    host.querySelector('#resource-clear').onclick=()=>{host.querySelectorAll('.organization-filters input,.organization-filters select').forEach(e=>{e.value='';e.dispatchEvent(new Event('reading:sync'));});paint();};
    for(const el of host.querySelectorAll('.organization-filters input,.organization-filters select'))el.addEventListener(el.tagName==='SELECT'?'change':'input',paint);paint();
    const form=host.querySelector('form');form.querySelector('.resource-reload').onclick=async()=>{try{const fresh=await api('/api/resources?repo='+encodeURIComponent(repo));if(!valid())return;data=fresh;paint();form.querySelector('.resource-error').textContent='Catálogo actualizado. Revisá el alta antes de confirmar.';}catch(e){form.querySelector('.resource-error').textContent=e.message;}};form.onsubmit=async e=>{e.preventDefault();const error=form.querySelector('.resource-error'),review=form.querySelector('.resource-review');error.textContent='';review.replaceChildren();review.hidden=false;const text=document.createElement('p');text.textContent=`${form.elements.title.value} → ${form.elements.path.value}. No se genera IA y no se sobrescriben archivos.`;const save=document.createElement('button');save.type='button';save.textContent='Confirmar alta';const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancelar';cancel.onclick=()=>review.hidden=true;review.append(text,save,cancel);save.onclick=async()=>{save.disabled=true;try{const item={title:form.elements.title.value,path:form.elements.path.value,type:form.elements.type.value,description:form.elements.description.value,fallback_path:form.elements.fallback_path.value||null};for(const k of ['topics','exam_ids'])item[k]=form.elements[k].value.split(',').map(s=>s.trim()).filter(Boolean);const body={repo,base_revision:data.revision,mode:form.elements.mode.value,item};if(body.mode==='import'){const file=form.elements.file.files[0];if(!file||file.size>5*1024*1024)throw Error('Elegí un archivo de hasta 5 MiB');const bytes=new Uint8Array(await file.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));body.content_base64=btoa(raw);}const result=await api('/api/resources',body);if(!valid())return;data=result;paint();review.hidden=true;form.reset();form.querySelectorAll('select').forEach(s=>s.dispatchEvent(new Event('reading:sync')));host.querySelector('.resource-import-field').hidden=true;}catch(e){error.textContent=e.message;}finally{save.disabled=false;}};};
    host.querySelectorAll('select').forEach(s=>window.ViewerSelects?.enhance(s));
  }
  let focusExamTab=false;
  async function exams(host,repo,route,valid=()=>host.isConnected){
    const data=await api('/api/exams?repo='+encodeURIComponent(repo));if(!valid())return null;
    const parts=route.split('/'),id=data.items.some(i=>i.id===parts[1])?parts[1]:chosen(repo,data)||'otros';const item=data.items.find(i=>i.id===id);const panel=['lecturas','practica','recursos','ejemplos'].includes(parts[2])?parts[2]:'lecturas';

    host.className='examenes-page';host.innerHTML=`<header class="screen-header"><div><h1>Material Exámenes</h1><p>Lecturas y práctica para cada instancia.</p></div><button class="ui-button" id="exam-make-active" ${id===chosen(repo,data)?'disabled':''}>${id===chosen(repo,data)?'Parcial activo':'Usar como parcial activo'}</button></header><div class="exam-advance-host"></div><nav class="organization-tabs" role="tablist" aria-label="Instancias">${data.items.map(i=>`<a role="tab" aria-selected="${i.id===id}" tabindex="${i.id===id?0:-1}" href="${link(repo,'__examenes__/'+i.id+'/lecturas')}">${esc(i.label)}</a>`).join('')}</nav><nav class="organization-tabs" aria-label="Panel del parcial">${[['lecturas','Lecturas'],['practica','Práctica'],['recursos','Recursos'],['ejemplos','Ejemplos y devoluciones']].map(([p,label])=>`<a href="${link(repo,'__examenes__/'+id+'/'+p)}" ${p===panel?'aria-current="page"':''}>${label}</a>`).join('')}</nav><section class="exam-panel"></section>`;
    advancement(host.querySelector('.exam-advance-host'),item);
    host.querySelector('#exam-make-active').onclick=e=>{setActive(repo,id);e.target.textContent='Parcial activo';e.target.disabled=true;};
    const tabs=[...host.querySelectorAll('[role="tab"]')];tabs.forEach((t,i)=>t.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;focusExamTab=true;tabs[n].click();}});
    if(focusExamTab){focusExamTab=false;host.querySelector('[aria-selected="true"]')?.focus();}
    const area=host.querySelector('.exam-panel');
    const date=document.createElement('p');date.className='muted';date.textContent=item?.date?.date?new Date(item.date.date+'T12:00:00').toLocaleDateString('es-AR')+' · '+(item.date.status||''):'Fecha a confirmar';host.querySelector('.exam-panel').before(date);
    if(panel==='lecturas'){
      if(item){let fragments=[];if(!item.reading.manifest&&item.has_tag){try{fragments=(await api('/api/content-tag-view?'+new URLSearchParams({repo,tag:id}))).fragments||[];}catch(e){area.append(document.createTextNode(e.message));}}if(!valid())return null;const list=document.createElement('div');window.ReadingList.render(list,repo,{...item.reading,tag:id},fragments);area.append(list);if(item.has_tag)area.insertAdjacentHTML('beforeend',`<p><a href="${link(repo,'__tag__/'+id)}">Abrir fragmentos y resúmenes vinculados</a></p>`);}else area.textContent='Sin lista de lecturas para esta instancia. Los ejemplos siguen disponibles.';
    }else if(panel==='recursos'){const catalog=await api('/api/resources?repo='+encodeURIComponent(repo));if(!valid())return null;const rows=catalog.items.filter(i=>(i.exam_ids||[]).includes(id)||i.path.includes(id));area.innerHTML=rows.length?rows.map(i=>`<p><a href="${link(repo,i.path)}">${esc(i.title)}</a></p>`).join(''):'<p>Sin recursos vinculados todavía.</p>';area.insertAdjacentHTML('beforeend',`<p><a href="${link(repo,'__recursos__')}">Ver todos los recursos</a></p>`);
    }else if(panel==='practica'){area.innerHTML='<h2>Práctica del parcial</h2><p>Elegí una fuente o un plan confirmado. Abrir este panel no genera preguntas.</p><button type="button" class="exam-practice ann-btn-primary">Nueva pregunta</button><section class="exam-training"></section>';area.querySelector('button').onclick=()=>window.StudyUI?.openStudy?.({repo});window.LearningUI?.mount(area.querySelector('.exam-training'),repo,true);
    }else{const rows=data.examples.filter(e=>e.category===id||id==='otros');area.innerHTML=`<h2>Ejemplos y devoluciones</h2><p><a href="${link(repo,'CALIFICACIONES.md')}">Calificaciones y observaciones originales</a></p>`+rows.map(e=>`<article class="home-card"><h3>${esc(e.title)}</h3>${e.files.map(f=>`<a href="${link(repo,f.path)}">${window.ViewerIcons?.file(f.ext)||''} ${esc(f.name)}</a>`).join(' · ')}</article>`).join('');}
    const refresh=async()=>{if(!host.isConnected)return;try{const fresh=await api('/api/exams?repo='+encodeURIComponent(repo)),freshItem=fresh.items.find(i=>i.id===id);const target=host.querySelector('.exam-advance-host');if(target&&freshItem){target.replaceChildren();advancement(target,freshItem);}}catch{}};
    if(window.__examAdvanceRefresh)window.removeEventListener('viewer:reading-progress-changed',window.__examAdvanceRefresh);window.__examAdvanceRefresh=refresh;window.addEventListener('viewer:reading-progress-changed',refresh);
    return '__examenes__/'+id+'/'+panel;
  }
  async function html(host,repo,path,valid=()=>host.isConnected){
    // Catalog is only a convenience: legacy HTML URLs remain valid.
    const data=await api('/api/resources?repo='+encodeURIComponent(repo));if(!valid())return;const item=data.items.find(i=>i.path===path),fallback=item?.fallback_path;
    const bar=document.createElement('div');bar.className='resource-toolbar';bar.innerHTML=`<a href="${link(repo,'__recursos__')}">← Recursos</a>${fallback?`<a href="${link(repo,fallback)}">Versión Markdown</a>`:''}<span>Vista aislada. Buscar, plegar e imprimir se realizan dentro del recurso.</span>`;
    const frame=document.createElement('iframe');frame.className='html-frame';frame.title=item?.title||path;frame.setAttribute('sandbox','allow-scripts allow-modals');frame.src='/api/resource-html?'+new URLSearchParams({repo,path});host.append(bar,frame);
    // Opaque origin: verify the exact sending window and ask server validation
    // against the link catalog, never accept arbitrary commands from content.
    const handler=async event=>{if(event.source!==frame.contentWindow||event.data?.type!=='openSource'||event.data.resource_path!==path||typeof event.data.path!=='string')return;try{const result=await api('/api/resource-sources?'+new URLSearchParams({repo,path}));if(valid()&&result.paths.includes(event.data.path))location.hash=link(repo,event.data.path);}catch{}};
    window.addEventListener('message',handler);const cleanup=()=>{window.removeEventListener('message',handler);document.removeEventListener('viewer:md-leave',cleanup);};document.addEventListener('viewer:md-leave',cleanup,{once:true});
  }
  async function progress(host,repo,attempts){
   try{
    const [data,activity]=await Promise.all([api('/api/exams?repo='+encodeURIComponent(repo)),api('/api/activity?repo='+encodeURIComponent(repo))]);if(!host.isConnected)return;
    host.innerHTML=`<div class="section-heading"><h2>Lecturas del parcial</h2><label class="compact-field">Parcial<select id="progress-exam">${data.items.map(i=>`<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('')}</select></label></div><div class="reading-overview"></div>`;
    const select=host.querySelector('select'),area=host.querySelector('.reading-overview');select.value=chosen(repo,data);
    function paint(){
     const item=data.items.find(i=>i.id===select.value),c=item?.reading?.coverage;
     if(!c){area.innerHTML='<p class="muted">Esta materia todavía no tiene una lista de lecturas por parcial.</p>';return;}
     const total=Object.values(c.distribution).reduce((a,b)=>a+b,0),read=['Leído','Aprendido','Incorporado'].reduce((n,s)=>n+(c.distribution[s]||0),0),started=c.distribution.Iniciado||0;
     if(!total){area.innerHTML=`<p class="muted">Todavía no hay lecturas vinculadas a este parcial.</p><a href="${link(repo,'__examenes__/'+select.value+'/lecturas')}">Ver lecturas del parcial →</a>`;return;}
     area.innerHTML=`<div class="reading-metrics"><article><strong>${read}<small> / ${total}</small></strong><span>Textos leídos</span></article><article><strong>${started}</strong><span>En lectura</span></article><article><strong>${Math.max(0,total-read-started-(c.distribution.Omitido||0))}</strong><span>Por leer</span></article></div><div class="reading-state-bar" role="img" aria-label="Distribución de estados personales">${Object.entries(c.distribution).map(([label,n],i)=>`<span style="flex:${n};--state-color:var(--reading-color-${['Por leer','Iniciado','Leído','Aprendido','Incorporado','Omitido','Sin registrar'].indexOf(label)})" title="${esc(label==='Aprendido'?'Completo':label)}: ${n}"></span>`).join('')}</div><div class="reading-legend">${Object.entries(c.distribution).map(([label,n])=>`<span>${esc(label==='Aprendido'?'Completo':label)} <strong>${n}</strong></span>`).join('')}</div><div class="reading-footer"><a href="${link(repo,'__examenes__/'+select.value+'/lecturas')}">Actualizar estados de lectura →</a><span class="muted">${c.percent==null?'Lista del parcial; obligatoriedad sin confirmar':Math.round(c.percent)+'% de lecturas obligatorias completadas'}</span></div>`;
    }
    select.onchange=paint;paint();window.ViewerSelects?.enhance(select);
    const observed=document.createElement('details');observed.className='activity-details';observed.innerHTML=`<summary>Actividad de lectura y audio <span class="muted">${activity.settings.enabled?'Registro activado':'Registro desactivado'}</span></summary><p>${activity.summary.opens} aperturas · ${Math.round(activity.summary.active_seconds/60)} min de lectura activa aproximada · ${Math.round(activity.summary.audio_clock_seconds/60)} min de escucha.</p><p class="muted">Podés activar el registro en Ajustes → Actividad. No cambia tus estados de lectura.</p>`;host.append(observed);
   }catch(e){if(host.isConnected)host.textContent=e.message;}
  }
  window.OrganizationUI={resources,exams,html,coverage,chosen,setActive,activePicker,api,link,esc,progress};
})();
