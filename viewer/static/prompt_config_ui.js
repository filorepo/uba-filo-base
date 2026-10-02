/* A source-file table and direct JSON/Markdown editor. Saving never generates. */
(()=>{
 'use strict';
 const {esc,api}=window.OrganizationUI;
 const drafts=new Map();
 async function mount(host,repo,valid){
  const inventory=await api('/api/prompt-files?repo='+encodeURIComponent(repo));if(!valid())return;
  host.className='prompt-config-page';
  host.innerHTML=`<header class="screen-header"><div><h1>Prompts</h1><p>Elegí un prompt para ver su contenido y editarlo.</p></div></header>
   <section id="prompt-list"><div class="prompt-table-scroll"><table class="prompt-table"><thead><tr><th scope="col">Prompt</th><th scope="col">Descripción</th></tr></thead><tbody>${inventory.items.map((i,n)=>`<tr data-prompt-index="${n}"><td><button type="button" class="prompt-file-open">${esc(i.name)}</button><small>${i.scope==='global'?'Compartido · todas las materias':'Esta materia'}${i.path.split('/').length>2?' · '+esc(i.path):''}</small></td><td>${esc(i.description)}</td></tr>`).join('')}</tbody></table></div>${inventory.items.length?'':'<p class="screen-empty">No hay archivos de prompts disponibles.</p>'}</section>
   <section id="prompt-editor" hidden></section>`;
  const list=host.querySelector('#prompt-list'),area=host.querySelector('#prompt-editor');let sequence=0;
  async function open(item){
   const seq=++sequence;list.hidden=true;area.hidden=false;host.querySelector('.screen-header').hidden=true;
   area.innerHTML='<button type="button" id="prompt-back" class="text-button">← Volver a los prompts</button><p role="status">Cargando prompt…</p>';
   const back=()=>{++sequence;area.hidden=true;list.hidden=false;host.querySelector('.screen-header').hidden=false;list.querySelector(`[data-prompt-index="${inventory.items.indexOf(item)}"] button`)?.focus();};area.querySelector('#prompt-back').onclick=back;
   const params=new URLSearchParams({repo,scope:item.scope,path:item.path});
   const draftKey=JSON.stringify([repo,item.scope,item.path]);
   try{
    let current=await api('/api/prompt-file?'+params);if(!valid()||seq!==sequence)return;
    const draft=drafts.get(draftKey);if(draft)current={...current,base_revision:draft.base_revision};
    area.innerHTML=`<button type="button" id="prompt-back" class="text-button">← Volver a los prompts</button>
     <textarea id="prompt-text" spellcheck="false" aria-label="Contenido de ${esc(item.name)}"></textarea>
     <div class="prompt-actions"><button type="button" id="prompt-save" class="ann-btn-primary">Guardar cambios</button><span id="prompt-status" role="status"></span></div>
     <p id="prompt-error" role="alert" hidden></p><button type="button" id="prompt-current" hidden>Ver versión guardada</button><section id="prompt-comparison" hidden><h3>Versión guardada actualmente</h3><pre id="prompt-current-content"></pre></section>`;
    const text=area.querySelector('#prompt-text'),save=area.querySelector('#prompt-save'),status=area.querySelector('#prompt-status'),error=area.querySelector('#prompt-error'),compare=area.querySelector('#prompt-current');
    text.value=draft?.content??current.content;
    const remember=()=>{if(text.value!==current.content)drafts.set(draftKey,{content:text.value,base_revision:current.base_revision});else drafts.delete(draftKey);};
    const showError=message=>{error.textContent=message;error.hidden=!message;};
    function changed(){const dirty=text.value!==current.content;save.disabled=!dirty;status.textContent=dirty?'Cambios sin guardar':'';remember();}
    text.addEventListener('input',()=>{showError('');changed();});
    text.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();text.setRangeText('  ',text.selectionStart,text.selectionEnd,'end');changed();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!save.disabled)save.click();}});
    area.querySelector('#prompt-back').onclick=()=>{remember();back();};changed();
    save.onclick=async()=>{
     const content=text.value;if(current.format==='JSON'){try{JSON.parse(content);}catch(e){showError('JSON inválido: '+e.message);return;}}
     save.disabled=true;text.readOnly=true;showError('');status.textContent='Guardando…';
     try{
      const response=await fetch('/api/prompt-file',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo,scope:item.scope,path:item.path,content,base_revision:current.base_revision})}),data=await response.json();
      if(!valid()||seq!==sequence)return;
      if(!response.ok){if(response.status===409)compare.hidden=false;throw Error(data.error||'No se pudo guardar');}
      current=data;text.value=data.content;drafts.delete(draftKey);compare.hidden=true;area.querySelector('#prompt-comparison').hidden=true;status.textContent=data.changed?'Cambios guardados':'Sin cambios';
     }catch(e){if(valid()&&seq===sequence){showError(e.message);status.textContent='Cambios sin guardar';remember();}}
     finally{if(valid()&&seq===sequence){text.readOnly=false;save.disabled=text.value===current.content;}}
    };
    compare.onclick=async()=>{try{const fresh=await api('/api/prompt-file?'+params);if(!valid()||seq!==sequence)return;area.querySelector('#prompt-current-content').textContent=fresh.content;area.querySelector('#prompt-comparison').hidden=false;current=fresh;remember();showError('Compará la versión guardada con tu borrador antes de volver a guardar.');save.disabled=text.value===current.content;}catch(e){if(valid()&&seq===sequence)showError(e.message);}};
    text.focus({preventScroll:true});
   }catch(e){if(valid()&&seq===sequence){const error=document.createElement('p');error.setAttribute('role','alert');error.textContent=e.message;area.append(error);}}
  }
  list.querySelectorAll('[data-prompt-index]').forEach(row=>row.addEventListener('click',()=>open(inventory.items[Number(row.dataset.promptIndex)])));
 }
 window.PromptConfigUI={mount};
})();
