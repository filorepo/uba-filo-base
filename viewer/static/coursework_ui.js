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
  const data=await api('/api/tps?repo='+encodeURIComponent(repo));if(!valid())return;
  host.className='assignments-page';host.innerHTML=`<header class="screen-header"><div><h1>Trabajos prácticos</h1><p>Consignas y desarrollos de la materia.</p></div><a href="${link(repo,'CALIFICACIONES.md')}">Calificaciones ↗</a></header><div class="assignment-grid">${data.items.map(i=>`<article class="assignment-card"><header><span class="assignment-number">${esc(i.id)}</span><span class="status-badge">${i.requirement==='optional'?'Optativo':i.requirement==='required'?'Obligatorio':'Trabajo práctico'}</span></header><h2>${window.ViewerMarkdown.inline(i.instance)}</h2><dl><div><dt>Fecha</dt><dd>${esc(date(i.date))}</dd></div><div><dt>Estado</dt><dd>${esc(i.status)}</dd></div></dl><div class="assignment-actions">${i.development.length?anchor(repo,i.development[0],'Abrir desarrollo →','ui-button primary-button'):anchor(repo,i.target,'Abrir consigna →','ui-button primary-button')}${i.statement.map(r=>anchor(repo,r,'Enunciado '+(r.ext||'').slice(1).toUpperCase(),'ui-button')).join('')}</div><p class="assignment-note">${i.requirement==='optional'?'Práctica optativa':'Estado indicado en el índice de la materia'}</p></article>`).join('')||'<div class="screen-empty"><h2>No hay trabajos registrados</h2><p>Los trabajos aparecerán aquí cuando se agreguen al índice.</p></div>'}</div><p class="screen-footer"><a href="${link(repo,'tps/README.md')}">Ver índice original de TPs</a></p>`;
 }
 window.CourseworkUI={sessions,tps};
})();
