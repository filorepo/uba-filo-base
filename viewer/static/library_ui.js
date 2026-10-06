/* Browsable local editions, with sourced book covers and reversible filters. */
(()=>{
 const {esc,link,api}=window.OrganizationUI;
 const storage=(key,value)=>{try{if(value===undefined)return JSON.parse(localStorage.getItem(key)||'null');localStorage.setItem(key,JSON.stringify(value));}catch{return null;}};
 const encode=value=>btoa(unescape(encodeURIComponent(JSON.stringify(value)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const decode=value=>{try{return JSON.parse(decodeURIComponent(escape(atob(value.replaceAll('-','+').replaceAll('_','/')))));}catch{return null;}};
 const labels={required:'Obligatoria',optional:'Optativa',unknown:'Sin clasificar',ficha:'Ficha de cátedra',primaria:'Fuente primaria',secundaria:'Bibliografía secundaria',optativa:'Optativa'};
 async function mount(host,repo,route,valid,onRoute){
  const data=await api('/api/library?repo='+encodeURIComponent(repo));if(!valid())return;
  const dims=['kinds','topics','exams','states','formats'],remember='uba-library-filters:'+repo,viewKey='uba-library-view:'+repo;
  let filters=decode(route.split('/')[1]||'')||storage(remember)||{},view=storage(viewKey)||'grid';
  for(const name of [...dims,'requirements'])if(!Array.isArray(filters[name]))filters[name]=[];
  filters.requirements=[]; // Retire the previous hidden classification filter.
  filters.q=String(filters.q||'');
  host.className='library-page';
  host.innerHTML=`<header class="screen-header"><div><h1>${repo === "extras" ? "Libros" : "Bibliografía"}</h1><p>${repo === "extras" ? "Lecturas independientes de las materias y del plan de carrera." : "Libros, textos y fichas de la materia."}</p></div><a class="subtle-link" href="${link(repo,'BIBLIOGRAFIA.md')}">${repo === "extras" ? "Índice de libros" : "Índice del programa"} ↗</a></header>
   <div class="library-search"><label class="search-field">Buscar en la biblioteca<input id="library-q" type="search" placeholder="Título, autor o tema"></label><button id="library-view" class="ui-button">Vista lista</button></div>
   <div class="library-filter-bar"><div class="library-filters"></div><button id="library-clear" class="ui-button text-button">Quitar filtros</button></div>
   <p id="library-count" class="result-count" role="status"></p><div id="library-items"></div>
   <p class="catalog-credit">Portadas de libros: <a href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">Open Library</a> y editoriales indicadas en cada ficha. La edición de la imagen puede diferir del archivo. Las fichas usan una vista del documento.</p>`;
  host.querySelector('#library-q').value=filters.q;
  const names={kinds:'Tipo de texto',topics:'Unidad / tema',exams:'Parcial',states:'Estado de lectura',formats:'Formato'};
  for(const name of dims){
   const values=[...new Set(data.items.flatMap(i=>name==='formats'?i.files.map(f=>f.ext):i[name]||[]))].sort();
   if(!values.length)continue;
   const field=document.createElement('details');field.className='library-filter';field.dataset.filter=name;
   field.innerHTML=`<summary>${names[name]} <span class="filter-count"></span><span aria-hidden="true">⌄</span></summary><fieldset><legend class="visually-hidden">${names[name]}</legend>${values.map(v=>`<label><input type="checkbox" data-dim="${name}" value="${esc(v)}" ${filters[name].includes(v)?'checked':''}>${esc(labels[v]||data.exam_labels[v]||(name==='formats'?v.replace(/^\./,'').toUpperCase():v))}</label>`).join('')}</fieldset>`;
   field.addEventListener('toggle',()=>{if(field.open)host.querySelectorAll('.library-filter').forEach(other=>{if(other!==field)other.open=false;});});
   host.querySelector('.library-filters').append(field);
  }
  function path(){return '__biblioteca__/'+encode(filters);}
  function paint(update=false){
   const norm=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
   const rows=data.items.filter(i=>norm(i.title+' '+(i.author||'')+' '+i.edition+' '+i.topics.join(' ')).includes(norm(filters.q))&&[...dims,'requirements'].every(name=>!filters[name].length||filters[name].some(v=>(name==='formats'?i.files.map(f=>f.ext):i[name]||[]).includes(v))));
   rows.sort((a,b)=>Number(Boolean(b.cover_url))-Number(Boolean(a.cover_url))||a.title.localeCompare(b.title,'es'));
   const list=host.querySelector('#library-items');list.className=view==='list'?'library-list':'library-grid';
   host.querySelector('#library-count').textContent=`${rows.length} de ${data.items.length} textos`;
   host.querySelector('#library-view').textContent=view==='grid'?'Vista lista':'Vista portadas';host.querySelector('#library-view').setAttribute('aria-pressed',String(view==='list'));
   host.querySelector('#library-clear').hidden=!filters.q&&![...dims,'requirements'].some(k=>filters[k].length);
   host.querySelectorAll('[data-filter]').forEach(e=>e.querySelector('.filter-count').textContent=filters[e.dataset.filter].length||'');
   list.innerHTML=rows.length?rows.map((i,index)=>{
    const preview=i.thumbnail_path?'/api/library-cover?'+new URLSearchParams({repo,path:i.thumbnail_path}):'';
    const image=i.cover_url||(i.cover?'/raw/'+encodeURIComponent(repo)+'/'+i.cover.split('/').map(encodeURIComponent).join('/'):preview);
    const type=i.kinds.includes('ficha')?'Ficha de cátedra':i.kinds.map(k=>labels[k]||k).join(' · ')||'Texto de estudio';
    return `<article class="library-card"><div class="library-cover" style="--cover-hue:${parseInt(i.id.slice(0,4),16)%360}">${image?`<img loading="${index<8?'eager':'lazy'}" decoding="async" referrerpolicy="no-referrer" src="${esc(image)}" data-fallback="${esc(preview)}" alt="${i.cover_url?'Portada del libro':'Vista del documento'}: ${esc(i.title)}"><span class="book-fallback cover-loading" aria-hidden="true"><small>${esc(type)}</small>${esc(i.title)}</span>`:`<span class="book-fallback"><small>${esc(type)}</small>${esc(i.title)}</span>`}</div><div class="library-info"><p class="library-classification">${esc(type)}</p><h2><a class="card-main-link" href="${link(repo,i.files[0].path)}">${esc(i.title)}</a></h2>${i.author?`<p class="book-author">${esc(i.author)}</p>`:''}<p class="book-state">${esc(i.states.filter(s=>s!=='Sin registrar').join(' · '))}</p><div class="library-actions">${i.files.map(f=>`<a href="${link(repo,f.path)}" aria-label="Abrir ${esc(f.ext.slice(1).toUpperCase())} de ${esc(i.title)}">${esc(f.ext.slice(1).toUpperCase())}</a>`).join('')}</div>${i.cover_source?`<a class="cover-credit" href="${esc(i.cover_source)}" target="_blank" rel="noopener noreferrer" title="Fuente de la portada; puede corresponder a otra edición">Portada ↗</a>`:''}</div></article>`;
   }).join(''):'<div class="screen-empty"><h2>No encontramos textos con esos filtros</h2><p>Probá otro título o quitá algún filtro.</p></div>';
   list.querySelectorAll('img').forEach(img=>{const ready=()=>{if(img.naturalWidth>0)img.parentElement.classList.add('cover-ready');};img.onload=ready;if(img.complete)ready();img.onerror=()=>{if(img.dataset.fallback&&img.src!==new URL(img.dataset.fallback,location.href).href){img.src=img.dataset.fallback;return;}const text=document.createElement('span');text.className='book-fallback';text.textContent=img.alt.replace(/^[^:]+: /,'');img.parentElement.querySelector('.cover-loading')?.remove();img.replaceWith(text);};});
   if(update){storage(remember,filters);onRoute(path());}
  }
  host.querySelector('#library-q').oninput=e=>{filters.q=e.target.value;paint(true);};
  host.querySelectorAll('[data-dim]').forEach(el=>el.onchange=()=>{filters[el.dataset.dim]=[...host.querySelectorAll('[data-dim="'+el.dataset.dim+'"]:checked')].map(e=>e.value);paint(true);});
  host.querySelector('#library-clear').onclick=()=>{filters={q:''};for(const name of [...dims,'requirements'])filters[name]=[];host.querySelector('#library-q').value='';host.querySelectorAll('[data-dim]').forEach(i=>i.checked=false);paint(true);};
  host.querySelector('#library-view').onclick=()=>{view=view==='grid'?'list':'grid';storage(viewKey,view);paint();};
  host.addEventListener('click',e=>{if(!e.target.closest('.library-filter'))host.querySelectorAll('.library-filter').forEach(d=>d.open=false);});
  host.addEventListener('keydown',e=>{if(e.key==='Escape')host.querySelectorAll('.library-filter').forEach(d=>d.open=false);});
  paint();return path();
 }
 window.LibraryUI={mount};
})();
