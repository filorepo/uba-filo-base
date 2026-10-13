/* A source-file table and direct JSON/Markdown editor. Saving never generates. */
(()=>{
 'use strict';
 const {esc,api}=window.OrganizationUI;
 const drafts=new Map();
 async function mount(host,repo,valid,options={}){
  const embedded=Boolean(options.embedded);
  const inventory=await api('/api/prompt-files?repo='+encodeURIComponent(repo));if(!valid())return;
  host.className=`prompt-config-page${embedded?' settings-prompts-page':''}`;
  host.innerHTML=`${embedded?'<div class="settings-prompts-header"><div><h3>Prompts</h3><p class="muted">Elegí un prompt para ver su contenido y editarlo.</p></div><button type="button" id="prompt-back-fixed" class="text-button" hidden>← Volver a los prompts</button></div>':'<header class="screen-header"><div><h1>Prompts</h1><p>Elegí un prompt para ver su contenido y editarlo.</p></div></header>'}
   <section id="prompt-list"><div class="prompt-table-scroll"><table class="prompt-table"><thead><tr><th scope="col">Prompt</th><th scope="col">Descripción</th></tr></thead><tbody>${inventory.items.map((i,n)=>`<tr data-prompt-index="${n}"><td><button type="button" class="prompt-file-open">${esc(i.name)}</button><small>${i.scope==='global'?'Compartido · todas las materias':'Esta materia'}${i.path.split('/').length>2?' · '+esc(i.path):''}</small></td><td>${esc(i.description)}</td></tr>`).join('')}</tbody></table></div>${inventory.items.length?'':'<p class="screen-empty">No hay archivos de prompts disponibles.</p>'}</section>
   <section id="prompt-editor" hidden></section>`;
  const list=host.querySelector('#prompt-list'),area=host.querySelector('#prompt-editor');let sequence=0;
  async function open(item){
   const seq=++sequence;list.hidden=true;area.hidden=false;const header=host.querySelector('.screen-header');const fixedHeader=host.querySelector('.settings-prompts-header');if(header)header.hidden=true;if(fixedHeader)fixedHeader.querySelector('#prompt-back-fixed').hidden=false;
   area.innerHTML='<p role="status">Cargando prompt…</p>';
   let flushSave=async()=>true;
   const back=async()=>{if(!await flushSave())return;++sequence;area.hidden=true;list.hidden=false;if(header)header.hidden=false;if(fixedHeader)fixedHeader.querySelector('#prompt-back-fixed').hidden=true;list.querySelector(`[data-prompt-index="${inventory.items.indexOf(item)}"] button`)?.focus();};
   const fixedBack=fixedHeader?.querySelector('#prompt-back-fixed');
   if(fixedBack)fixedBack.onclick=back;
   const params=new URLSearchParams({repo,scope:item.scope,path:item.path});
   const draftKey=JSON.stringify([repo,item.scope,item.path]);
   try{
    let current=await api('/api/prompt-file?'+params);if(!valid()||seq!==sequence)return;
    const draft=drafts.get(draftKey);if(draft)current={...current,base_revision:draft.base_revision};
    area.innerHTML=`${embedded?'':'<button type="button" id="prompt-back" class="text-button">← Volver a los prompts</button>'}
     <textarea id="prompt-text" spellcheck="false" aria-label="Contenido de ${esc(item.name)}"></textarea>
     <div class="prompt-actions"><span id="prompt-status" role="status"></span></div>
     <p id="prompt-error" role="alert" hidden></p><button type="button" id="prompt-current" hidden>Ver versión guardada</button><section id="prompt-comparison" hidden><h3>Versión guardada actualmente</h3><pre id="prompt-current-content"></pre></section>`;
    const text=area.querySelector('#prompt-text'),status=area.querySelector('#prompt-status'),error=area.querySelector('#prompt-error'),compare=area.querySelector('#prompt-current');
    text.value=draft?.content??current.content;
    const remember=()=>{if(text.value!==current.content)drafts.set(draftKey,{content:text.value,base_revision:current.base_revision});else drafts.delete(draftKey);};
    const showError=message=>{error.textContent=message;error.hidden=!message;};
    let saveTimer=0,saveInFlight=null;
    const persist=async()=>{
     clearTimeout(saveTimer);
     const content=text.value;if(current.format==='JSON'){try{JSON.parse(content);}catch(e){showError('JSON inválido: '+e.message);return;}}
     if(content===current.content){status.textContent='';remember();return true;}
     if(saveInFlight)return saveInFlight;
     text.readOnly=true;showError('');status.textContent='Guardando automáticamente…';
     const request=(async()=>{try{
      const response=await fetch('/api/prompt-file',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo,scope:item.scope,path:item.path,content,base_revision:current.base_revision})}),data=await response.json();
      if(!valid()||seq!==sequence)return;
      if(!response.ok){if(response.status===409)compare.hidden=false;throw Error(data.error||'No se pudo guardar');}
      current=data;text.value=data.content;drafts.delete(draftKey);compare.hidden=true;area.querySelector('#prompt-comparison').hidden=true;status.textContent='Guardado automáticamente';return true;
     }catch(e){if(valid()&&seq===sequence){showError(e.message);status.textContent='Cambios sin guardar';remember();}return false;}
     finally{if(valid()&&seq===sequence){text.readOnly=false;}}
     })();
     saveInFlight=request;
     try{return await request;}finally{if(saveInFlight===request)saveInFlight=null;}
    };
    flushSave=persist;
    const changed=()=>{const dirty=text.value!==current.content;status.textContent=dirty?'Cambios sin guardar':status.textContent==='Guardado automáticamente'?status.textContent:'';remember();if(dirty){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{void persist();},700);}};
    text.addEventListener('input',()=>{showError('');changed();});
    text.addEventListener('blur',()=>{void persist();});
    text.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();text.setRangeText('  ',text.selectionStart,text.selectionEnd,'end');changed();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();void persist();}});
    if(!embedded)area.querySelector('#prompt-back').onclick=()=>{remember();void back();};
    if(fixedBack)fixedBack.onclick=()=>{remember();void back();};
    changed();
    compare.onclick=async()=>{try{const fresh=await api('/api/prompt-file?'+params);if(!valid()||seq!==sequence)return;area.querySelector('#prompt-current-content').textContent=fresh.content;area.querySelector('#prompt-comparison').hidden=false;current=fresh;remember();showError('Compará la versión guardada con tu borrador antes de volver a guardar.');}catch(e){if(valid()&&seq===sequence)showError(e.message);}};
    text.focus({preventScroll:true});
   }catch(e){if(valid()&&seq===sequence){const error=document.createElement('p');error.setAttribute('role','alert');error.textContent=e.message;area.append(error);}}
  }
  list.querySelectorAll('[data-prompt-index]').forEach(row=>row.addEventListener('click',()=>open(inventory.items[Number(row.dataset.promptIndex)])));
 }
 window.PromptConfigUI={mount};
})();
