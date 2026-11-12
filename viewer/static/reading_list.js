/* Exam reading workflow. Metadata is stored by course/document, never in sources. */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const href = (repo, path) => `#/${encodeURIComponent(repo)}/${path.split('/').map(encodeURIComponent).join('/')}`;
  async function api(url, body) {
    const response = await fetch(url, body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'No se pudo guardar');
    return data;
  }
  function keyedItems(items) {
    const counts=new Map();
    return items.map((item,index)=>{
      const base=String(item.item_id||item.path||`missing:${item.title||index}`);
      const count=counts.get(base)||0; counts.set(base,count+1);
      return {item,key:count ? `${base}#${count+1}` : base,index};
    });
  }
  function enableOrdering(host,repo,tag,status) {
    let dragged=null,previous=[],moved=false;
    const rows=()=>[...host.querySelectorAll('.reading-row[data-order-key]')];
    const order=()=>rows().map(row=>row.dataset.orderKey);
    const restore=keys=>{
      const rank=new Map(keys.map((key,index)=>[key,index]));
      host.querySelectorAll('.reading-group-items').forEach(group=>{
        [...group.children].sort((a,b)=>(rank.get(a.dataset.orderKey)??Infinity)-(rank.get(b.dataset.orderKey)??Infinity)).forEach(row=>group.append(row));
      });
    };
    const persist=async(before)=>{
      status.textContent='Guardando orden…';
      try {
        await api('/api/reading-order',{repo,tag,order:order()});
        status.textContent='Orden guardado';
      } catch(error) {
        restore(before); status.textContent=error.message;
      }
    };
    rows().forEach(row=>{
      row.draggable=true;
      row.addEventListener('dragstart',event=>{
        dragged=row; previous=order(); moved=false;
        const invisibleGhost=document.createElement('canvas');
        invisibleGhost.width=1; invisibleGhost.height=1;
        event.dataTransfer.setDragImage(invisibleGhost,0,0);
        row.classList.add('is-dragging');
        event.dataTransfer.effectAllowed='move'; event.dataTransfer.setData('text/plain',row.dataset.orderKey);
      });
      row.addEventListener('dragend',()=>{
        const shouldPersist=moved, before=previous;
        row.classList.remove('is-dragging'); rows().forEach(item=>item.classList.remove('drop-before','drop-after')); dragged=null;
        if(shouldPersist) persist(before);
      });
      row.addEventListener('dragover',event=>{
        if(!dragged||dragged===row||dragged.parentElement!==row.parentElement)return;
        event.preventDefault();
        const after=event.clientY>row.getBoundingClientRect().top+row.offsetHeight/2;
        row.classList.toggle('drop-after',after); row.classList.toggle('drop-before',!after);
        const anchor=after?row.nextSibling:row;
        if(anchor!==dragged&&(!after||row.nextSibling!==dragged)){
          row.parentElement.insertBefore(dragged,anchor); moved=true;
        }
      });
      row.addEventListener('dragleave',()=>row.classList.remove('drop-before','drop-after'));
      row.addEventListener('drop',event=>{
        event.preventDefault();
        row.classList.remove('drop-before','drop-after');
      });
    });
  }
  function render(host, repo, data, fragments) {
    const sourceItems = data.manifest?.items ?? fragments.map(f => ({path:f.path,title:f.title,group:'Materiales del parcial'}));
    const rank=new Map((data.order||[]).map((key,index)=>[key,index]));
    const entries=keyedItems(sourceItems).sort((a,b)=>(rank.get(a.key)??Number.MAX_SAFE_INTEGER)-(rank.get(b.key)??Number.MAX_SAFE_INTEGER)||a.index-b.index);
    const completedStates = new Set(['Leído','Aprendido','Incorporado']);
    const visibleStates = data.states.filter(state => !['Leído','Incorporado'].includes(state));
    host.dataset.readerUi = 'true'; host.className = 'reading-list';
    const intro = document.createElement('p');
    intro.className='result-count';intro.textContent = `${entries.length} textos para este parcial`;
    host.append(intro);
    const orderStatus=document.createElement('p'); orderStatus.className='reading-order-save'; orderStatus.setAttribute('role','status'); host.append(orderStatus);


    let group=Symbol('initial'),groupHost;
    for (const {item,key} of entries) {
      if (item.group !== group) {
        group=item.group; const section=document.createElement('section'); section.className='reading-group';
        const h=document.createElement('h2'); h.textContent=group || 'Materiales';
        groupHost=document.createElement('div'); groupHost.className='reading-group-items'; section.append(h,groupHost); host.append(section);
      }
      const row=document.createElement('div'); row.className='reading-row';
      row.dataset.orderKey=key;
      row.dataset.readingState = '0';
      const title=document.createElement(item.path ? 'a' : 'span'); title.textContent=item.title;
      if(item.path) title.href=href(repo,item.path);
      row.append(title);
      if (!item.path) { groupHost.append(row); continue; }
      const controls=document.createElement('div'); controls.className='reading-controls';
      const message=document.createElement('span'); message.className='reading-save'; message.setAttribute('role','status');
      const scoped=Boolean(item.scope_ref&&item.item_id);
      const saved={state:data.states[0],priority:data.priorities[0],...(scoped?data.scopes?.[item.item_id]:data.progress[item.path])};
      if(completedStates.has(saved.state)) saved.state='Aprendido';
      if(item.scope_ref){const notice=document.createElement('small');notice.textContent=scoped?'Estado de este recorte: '+item.scope_ref:'Estado del documento completo; este recorte no tiene identidad propia';row.append(notice);}
      const paint = () => { row.dataset.readingState = String(Math.max(0, data.states.indexOf(saved.state))); };
      paint();
      const saveValue = async (key, value, control) => {
        if (control) control.disabled = true;
        message.textContent='Guardando…';
        try {
          await api('/api/reading-progress',{repo,path:item.path,...(scoped?{item_id:item.item_id,tag:data.tag}:{}),[key]:value});
          saved[key]=value;
          if(key==='state'){
            window.StudyActivity?.stateChanged({repoId:repo,path:item.path},value);
            window.dispatchEvent(new CustomEvent('viewer:reading-progress-changed',{detail:{repo,path:item.path,tag:data.tag}}));
          }
          paint(); message.textContent='Guardado';
        } catch(error) {
          message.textContent=error.message;
          throw error;
        } finally { if (control) control.disabled=false; }
      };
      for(const [key,label,values] of [['state','Estado',visibleStates]]) {
        const field=document.createElement('label');
        const select=document.createElement('select');
        select.setAttribute('aria-label',label);
        for(const value of values) select.add(new Option(value==='Aprendido'?'Completo':value,value));
        select.value=saved[key]; field.append(select); controls.append(field);
        select.addEventListener('change',async()=>{
          const value=select.value;
          const trigger=select.parentElement.querySelector('.repo-trigger'); if(trigger) trigger.disabled=true;
          try { await saveValue(key,value,select); }
          catch { select.value=saved[key]; select.dispatchEvent(new Event('reading:sync')); }
          finally { if(trigger) trigger.disabled=false; }
        });
        window.ViewerSelects.enhance(select);
      }
      const priority = document.createElement('div');
      priority.className='reading-priority'; priority.setAttribute('role','group'); priority.setAttribute('aria-label','Estrellas');
      const stars = [...data.priorities].filter(value=>/^★+$/.test(value)).sort((a,b)=>a.length-b.length);
      const paintPriority = () => {
        const selected = /^★+$/.test(saved.priority) ? saved.priority.length : 0;
        priority.dataset.rating = String(selected);
        priority.querySelectorAll('button').forEach((button,index)=>{
          const active=index < selected;
          button.classList.toggle('is-selected',active);
          button.setAttribute('aria-pressed',String(active));
          button.setAttribute('aria-label',selected ? `${index+1} estrella${index ? 's' : ''}` : 'Estrellas: Sin marcar');
        });
      };
      stars.forEach((value,index)=>{
        const button=document.createElement('button'); button.type='button'; button.className='reading-star';
        button.textContent='★'; button.setAttribute('aria-pressed','false');
        button.addEventListener('click',async()=>{
          const selected = /^★+$/.test(saved.priority) ? saved.priority.length : 0;
          const next = selected === index + 1 ? data.priorities[0] : value;
          try { await saveValue('priority',next,priority); paintPriority(); }
          catch { paintPriority(); }
        });
        priority.append(button);
      });
      controls.append(priority); paintPriority();
      row.append(controls,message); groupHost.append(row);
    }
    enableOrdering(host,repo,data.tag,orderStatus);
  }
  let generation=0;
  async function openBookmarks(repo) {
    if (!repo) return;
    const overlay=document.getElementById('bookmarks-overlay'), body=document.getElementById('bookmarks-body');
    const gen=++generation;
    overlay.hidden=false; body.textContent='Cargando bookmarks…';
    try {
      const data=await api(`/api/bookmarks?repo=${encodeURIComponent(repo)}`);
      if(gen!==generation || overlay.hidden) return;
      body.replaceChildren();
      if(!data.items.length) { body.textContent='Sin documentos guardados en esta materia.'; return; }
      const ul=document.createElement('ul'); ul.className='home-bookmark-list';
      for(const item of data.items) {
        const li=document.createElement('li');
        li.innerHTML=`<a href="${esc(href(repo,item.path))}">${esc(item.title||item.path)}</a>`;
        li.querySelector('a').onclick=()=>{overlay.hidden=true; generation++;};
        const remove=document.createElement('button'); remove.className='bookmark-remove'; remove.type='button';
        remove.textContent='Quitar'; remove.setAttribute('aria-label',`Quitar bookmark ${item.title||item.path}`);
        remove.onclick=async()=>{
          remove.disabled=true;
          try {
            const payload=await api('/api/bookmarks',{repo,path:item.path,action:'remove'});
            li.remove(); if(!ul.children.length) body.textContent='Sin documentos guardados en esta materia.';
            window.dispatchEvent(new CustomEvent('viewer:bookmarks-changed',{detail:payload}));
          } catch(error) { remove.disabled=false; const p=document.createElement('p'); p.setAttribute('role','alert'); p.textContent=error.message; li.append(p); }
        };
        li.append(remove); ul.append(li);
      }
      body.append(ul);
    } catch(error) { if(gen===generation) body.textContent=error.message; }
  }
  document.addEventListener('DOMContentLoaded',()=>{
    const overlay=document.getElementById('bookmarks-overlay');
    document.getElementById('bookmarks-close').onclick=()=>{overlay.hidden=true; generation++;};
    overlay.onclick=e=>{if(e.target===overlay) document.getElementById('bookmarks-close').click();};
    window.addEventListener('hashchange',()=>{overlay.hidden=true; generation++;});
    window.addEventListener('viewer:bookmarks-changed',()=>{
      const c=window.UbaViewer?.getContext();
      if(c) window.StudyUI?.refreshBookmark?.(c);
    });
  });
  window.ReadingList={render,openBookmarks};
})();
