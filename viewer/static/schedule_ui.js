/* Read-only projection of canonical CRONOGRAMA.md; no academic state is inferred. */
(function(root){
 'use strict';
 const norm=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
 function exactDate(text){
  const m=String(text).trim().match(/^(?:(?:Lun|Mar|Mie|Mié|Jue|Vie|Sab|Sáb|Dom)\s+)?(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/i);
  if(!m)return null;
  const y=m[3].length===2?2000+Number(m[3]):Number(m[3]),month=Number(m[2]),day=Number(m[1]);
  const d=new Date(Date.UTC(y,month-1,day));
  return d.getUTCFullYear()===y&&d.getUTCMonth()===month-1&&d.getUTCDate()===day?`${y}-${m[2]}-${m[1]}`:null;
 }
 function columns(headers){
  const h=headers.map(norm),date=h.findIndex(s=>/^fecha(?:\s|$)|^inicio$/.test(s));
  return {kind:date>=0?'dated':h.includes('dia')&&h.includes('horario')?'weekly':'table',date,title:h.findIndex(s=>/^(instancia|tema(?: y materiales)?|actividad|tipo)$/.test(s))};
 }
 async function mount(host,repo,valid,render){
  const response=await fetch('/raw/'+encodeURIComponent(repo)+'/CRONOGRAMA.md');
  if(!response.ok)throw new Error('No se pudo abrir CRONOGRAMA.md ('+response.status+').');
  const markdown=await response.text();if(!valid())return;
  host.className='schedule-page';
  const header=document.createElement('header');header.className='schedule-head';
  header.innerHTML='<div><h1>Cronograma</h1><p>Horarios, fechas y materiales de la materia.</p></div><a class="ui-button" target="_blank" rel="noopener">Abrir fuente Markdown ↗</a>';
  header.querySelector('a').href='/raw/'+encodeURIComponent(repo)+'/CRONOGRAMA.md';
  const content=document.createElement('div');content.className='schedule-content';content.innerHTML=render(markdown);
  // Resolve relative resources without the reader's source-list rewriting: preserve every cell verbatim.
  content.querySelectorAll('a[href]').forEach(a=>{const href=a.getAttribute('href');if(!href||/^(?:[a-z]+:|\/\/|#)/i.test(href))return;const url=new URL(href,'https://viewer.invalid/');a.dataset.sourceHref=href;a.href='#/'+encodeURIComponent(repo)+'/'+url.pathname.slice(1);});
  content.querySelectorAll('img[src]').forEach(img=>{const src=img.getAttribute('src');if(src&&!/^(?:[a-z]+:|\/\/)/i.test(src))img.src='/raw/'+encodeURIComponent(repo)+'/'+new URL(src,'https://viewer.invalid/').pathname.slice(1);});
  // Only the redundant document title is omitted. Every context block stays in place.
  if(content.firstElementChild?.tagName==='H1'&&norm(content.firstElementChild.textContent)==='cronograma')content.firstElementChild.remove();
  const summary=document.createElement('p');summary.className='schedule-summary';
  const toolbar=document.createElement('div');toolbar.className='schedule-toolbar';
  toolbar.innerHTML='<span>Vista</span><button type="button" class="ui-button" aria-pressed="true">Agenda</button><button type="button" class="ui-button" aria-pressed="false">Tablas</button>';
  let events=0,weekly=0,groups=0;
  const projections=[];
  content.querySelectorAll('table').forEach(table=>{
   const headers=[...table.querySelectorAll('thead th')].map(th=>th.textContent.trim()),schema=columns(headers);
   const wrapper=document.createElement('div');wrapper.className='schedule-table';wrapper.tabIndex=0;wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label','Tabla del cronograma, desplazamiento horizontal');table.before(wrapper);wrapper.append(table);
   table.querySelectorAll('th').forEach(th=>th.scope='col');
   if(schema.kind==='table')return;
   const cards=document.createElement('div');cards.className='schedule-cards '+(schema.kind==='weekly'?'schedule-weekly':'');
   groups++;
   [...table.querySelectorAll('tbody tr')].forEach(row=>{
    const cells=[...row.children];if(cells.length!==headers.length)return;
    schema.kind==='weekly'?weekly++:events++;
    const article=document.createElement('article');article.className='schedule-event';
    const badge=document.createElement('div');badge.className='schedule-date';
    const primary=schema.kind==='weekly'?headers.map(norm).indexOf('dia'):schema.date;
    badge.innerHTML=cells[primary].innerHTML;
    const iso=schema.kind==='dated'?exactDate(cells[primary].textContent):null;
    if(iso){const time=document.createElement('time');time.dateTime=iso;time.innerHTML=badge.innerHTML;badge.replaceChildren(time);}
    const body=document.createElement('div');body.className='schedule-event-body';
    const title=schema.title>=0&&schema.title!==primary?schema.title:-1;
    if(title>=0){const h=document.createElement('h3');h.innerHTML=cells[title].innerHTML;body.append(h);}
    const dl=document.createElement('dl');cells.forEach((cell,i)=>{if(i===primary||i===title)return;const field=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=headers[i];dd.innerHTML=cell.innerHTML||'—';field.append(dt,dd);dl.append(field);});
    body.append(dl);article.append(badge,body);cards.append(article);
   });
   if(cards.children.length!==table.querySelectorAll('tbody tr').length)return;
   wrapper.before(cards);wrapper.hidden=true;projections.push({cards,wrapper});
  });
  summary.textContent=`${weekly} horarios semanales · ${events} entradas con fecha · ${groups} grupos en la fuente`;
  const note=document.createElement('p');note.className='schedule-note';note.textContent='Se conserva el orden y el contexto de la fuente. Las fechas aproximadas, ventanas y cambios de clase no se convierten en fechas exactas ni indican cumplimiento.';
  toolbar.querySelectorAll('button').forEach((button,index)=>button.onclick=()=>{toolbar.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));projections.forEach(({cards,wrapper})=>{cards.hidden=index===1;wrapper.hidden=index===0;});});
  const source=document.createElement('details');source.className='schedule-source';const sourceTitle=document.createElement('summary');sourceTitle.textContent='Ver Markdown original';const pre=document.createElement('pre');pre.textContent=markdown;source.append(sourceTitle,pre);
  host.replaceChildren(header,summary,note,toolbar,content,source);
 }
 const api={mount,exactDate,columns};if(typeof module!=='undefined')module.exports=api;else root.ScheduleUI=api;
})(typeof window!=='undefined'?window:globalThis);
