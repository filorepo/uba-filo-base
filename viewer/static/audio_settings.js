/* Preferences and explicit generation choices. Saving never synthesizes speech. */
(() => {
  'use strict';
  const get=id=>document.getElementById(id);
  let settings=null,settingsEpoch=0,pending=null;
  async function api(url,options={}){const response=await fetch(url,options),body=await response.json();if(!response.ok){const error=new Error(body.error||'No se pudo preparar el audio');error.status=response.status;error.payload=body;throw error;}return body;}
  function selectOptions(select,rows,value){select.replaceChildren();for(const [id,label]of rows){const option=document.createElement('option');option.value=id;option.textContent=label;select.append(option);}select.value=value||rows[0]?.[0]||'';window.ViewerSelects?.enhance(select);select.dispatchEvent(new Event('reading:options'));select.dispatchEvent(new Event('change'));}
  function values(){return {voice:get('audio-settings-voice').value,profile:get('audio-settings-profile').value,speed:Number(get('audio-settings-speed').value),omissions:{tables:get('audio-settings-tables').checked,footnotes:get('audio-settings-footnotes').checked,image_descriptions:get('audio-settings-images').checked}};}
  function showError(id,message){const node=get(id);node.hidden=!message;node.textContent=message||'';}
  let loading=false,dirty=false,saving=null,saveTimer=null,saveFailed=false,sampleEpoch=0;
  const status=message=>{const node=get('audio-settings-status');node.textContent=message;node.hidden=!message;node.dataset.saveState=message==='Guardando…'?'saving':message==='Cambios pendientes de guardar'?'pending':message?'error':'saved';};
  const locked=()=>!settings||Object.keys(settings.overrides||{}).length>0;
  function stopSample(){++sampleEpoch;get('audio-sample-status').textContent='Muestra de voz IA.';get('audio-sample-results').querySelectorAll('audio').forEach(a=>a.pause());get('audio-sample-results').replaceChildren();get('audio-sample-results').hidden=true;get('audio-sample-generate').disabled=false;}
  async function saveSettings(){clearTimeout(saveTimer);if(saving)return saving;if(!dirty||locked()||saveFailed)return;showError('audio-settings-error','');get('audio-settings-retry').hidden=true;
    saving=(async()=>{while(dirty&&!locked()&&!saveFailed){const draft=values();dirty=false;status('Guardando…');try{settings=await api('/api/audio-settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({base_revision:settings.revision,settings:draft})});status(dirty?'Guardando…':'');}catch(error){dirty=true;saveFailed=true;status('Cambios pendientes de guardar');showError('audio-settings-error',error.message);get('audio-settings-retry').hidden=false;}}})();
    try{await saving;}finally{saving=null;}
  }
  function scheduleSave(event){if(loading||locked())return;if(event.target.id==='audio-settings-voice'||event.target.id==='audio-settings-profile')stopSample();dirty=true;status('Cambios pendientes de guardar');clearTimeout(saveTimer);saveTimer=setTimeout(saveSettings,300);}
  async function loadSettings(){if(saving)await saving;if(dirty){await saveSettings();if(dirty)return;}const epoch=++settingsEpoch;loading=true;showError('audio-settings-error','');
    try{const result=await api('/api/audio-settings');if(epoch!==settingsEpoch)return;settings=result;const effective=result.effective;
      selectOptions(get('audio-settings-voice'),result.voices.map(v=>[v,v.charAt(0).toUpperCase()+v.slice(1)]),effective.voice);
      selectOptions(get('audio-settings-profile'),Object.entries(result.profiles).map(([id,p])=>[id,p.label]),effective.profile);
      const speeds=Array.from({length:16},(_,i)=>(i+1)/4);if(!speeds.includes(effective.speed))speeds.push(effective.speed);speeds.sort((a,b)=>a-b);selectOptions(get('audio-settings-speed'),speeds.map(v=>[String(v),v+'×']),String(effective.speed));get('audio-settings-tables').checked=effective.omissions.tables;get('audio-settings-footnotes').checked=effective.omissions.footnotes;get('audio-settings-images').checked=effective.omissions.image_descriptions;
      get('audio-settings-form').querySelectorAll('select,input').forEach(n=>n.disabled=locked());
      status(locked()?'Los ajustes están fijados por el entorno del servidor.':'');stopSample();get('audio-settings-retry').hidden=true;
    }catch(error){if(epoch===settingsEpoch)showError('audio-settings-error',error.message);}finally{if(epoch===settingsEpoch)loading=false;}
  }
  async function testVoice(){if(!settings)return;stopSample();const epoch=sampleEpoch,voice=get('audio-settings-voice').value,profile=get('audio-settings-profile').value;get('audio-sample-generate').disabled=true;get('audio-sample-status').textContent='Cargando muestra…';
    try{const bank=await api('/api/audio-samples');let sample=bank.items.find(s=>s.voice===voice&&s.profile===profile);if(epoch!==sampleEpoch)return;if(!sample?.ready){get('audio-sample-status').textContent='Preparando esta muestra de voz IA por primera vez…';sample=await api('/api/audio-profile-sample',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({voice,profile})});}if(epoch!==sampleEpoch)return;
      const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src='/api/audio-profile-sample-audio?generation_id='+encodeURIComponent(sample.generation_id);audio.addEventListener('error',()=>{if(epoch===sampleEpoch)get('audio-sample-status').textContent='No se pudo reproducir la muestra. Volvé a probar.';});get('audio-sample-results').append(audio);get('audio-sample-results').hidden=false;get('audio-sample-status').textContent='Muestra de voz IA';try{await audio.play();}catch{if(epoch===sampleEpoch)get('audio-sample-status').textContent+=' · Pulsá reproducir para escuchar';}
    }catch(error){if(epoch===sampleEpoch)get('audio-sample-status').textContent=error.message;}finally{if(epoch===sampleEpoch)get('audio-sample-generate').disabled=false;}
  }
  function key(ctx,hash){return 'uba-audio-existing:'+JSON.stringify([ctx.repoId,ctx.path,ctx.mode||'text',hash]);}
  function remember(ctx,info,id){try{localStorage.setItem(key(ctx,info.settings.config_hash),JSON.stringify({generation_id:id,source_hash:info.source_hash}));}catch{}}
  function remembered(ctx,info){try{const value=JSON.parse(localStorage.getItem(key(ctx,info.settings.config_hash)));return value?.source_hash===info.source_hash&&info.items.some(i=>i.generation_id===value.generation_id)?value.generation_id:null;}catch{return null;}}
  function finish(result){if(!pending)return;const choice=pending;pending=null;choice.signal.removeEventListener('abort',choice.abort);get('audio-choice-overlay').hidden=true;choice.resolve(result);}
  function ranges(){const start=get('audio-choice-range-start').value,end=get('audio-choice-range-end').value;if(!start&&!end)return [];const a=Number(start),b=Number(end);if(!start||!end||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<=a)throw Error('Indicá offsets enteros válidos desde/hasta');return [{start:a,end:b}];}
  function previewBody(value){const target=get('audio-choice-preview');target.replaceChildren();const excerpt=document.createElement('pre');excerpt.textContent=value.text.slice(0,6000)||'No queda texto para narrar';const info=document.createElement('p');info.textContent=`${value.paragraphs.length} bloques para narrar · ${value.skipped_blocks.length} exclusiones. Omitir no indica relevancia para el examen.`;const list=document.createElement('ul');for(const item of value.skipped_blocks.slice(0,50)){const li=document.createElement('li');li.textContent=`${item.type} · ${item.ref} · ${item.reason}`;list.append(li);}target.append(info,excerpt,list);}
  async function resolveSelection(ctx,signal,force=false){
    const params=new URLSearchParams({repo:ctx.repoId,path:ctx.path,mode:ctx.mode||'text'}),info=await api('/api/read-aloud-generations?'+params,{signal});
    if(signal.aborted)return null;
    const current=info.items.find(i=>i.generation_id===info.active_generation_id);
    if(!force){
      const existing=current||info.items.find(i=>i.ready)||info.items[0];
      if(existing)return {generation_id:existing.generation_id};
      return api('/api/read-aloud-generation',{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({repo:ctx.repoId,path:ctx.path,mode:ctx.mode||'text',comment_ids:ctx.commentIds,base_generation_id:info.active_generation_id,request_id:crypto.randomUUID(),config_revision:info.settings.revision})});
    }
    if(pending)finish(null);
    const promise=new Promise(resolve=>{pending={ctx,info,signal,resolve,abort:()=>finish(null),requestId:crypto.randomUUID()};signal.addEventListener('abort',pending.abort,{once:true});});
    const selected=info.items.filter(i=>i.ready||i.legacy),voice=info.settings.effective.voice;
    selectOptions(get('audio-choice-version'),selected.map(i=>[i.generation_id,`${i.voice||'Voz histórica'} · ${i.profile} · ${i.prepared_parts}/${i.parts} partes · ${i.legacy?'Original':new Date(i.created_at).toLocaleString()}`]),current?.generation_id);
    get('audio-choice-version-label').hidden=!selected.length;get('audio-choice-existing').disabled=!selected.length;get('audio-choice-remember').checked=false;
    get('audio-choice-description').textContent=current?`Este documento tiene una lectura con ${current.voice||'voz histórica'} (${current.prepared_parts}/${current.parts} partes preparadas). Los ajustes para audio nuevo son ${voice} · ${info.settings.profiles[info.settings.effective.profile].label}.${current.source_changed?' La fuente o sus comentarios cambiaron desde esa grabación.':''} Usar existente conserva su voz, texto y omisiones. Si faltan partes, completarlas con los ajustes originales consume API. Sólo se crea otra versión al elegir Generar.`:'Este documento todavía no tiene audio. Preparar una lectura nueva consume API y conserva el texto previsto y sus omisiones.';
    get('audio-choice-generate').disabled=false;get('audio-choice-generate').textContent='Generar con los nuevos ajustes (consume API)';get('audio-choice-range-start').value='';get('audio-choice-range-end').value='';showError('audio-choice-error','');get('audio-choice-preview').textContent='Cargando texto previsto…';get('audio-choice-overlay').hidden=false;
    const choice=pending;
    api('/api/read-aloud-preview?'+params,{signal}).then(value=>{if(pending===choice)previewBody(value);}).catch(error=>{if(pending===choice)get('audio-choice-preview').textContent=error.message;});
    return promise;
  }
  async function generate(){const choice=pending;if(!choice)return;get('audio-choice-generate').disabled=true;showError('audio-choice-error','');
    try{const result=await api('/api/read-aloud-generation',{method:'POST',headers:{'Content-Type':'application/json'},signal:choice.signal,body:JSON.stringify({repo:choice.ctx.repoId,path:choice.ctx.path,mode:choice.ctx.mode||'text',comment_ids:choice.ctx.commentIds,base_generation_id:choice.info.active_generation_id,request_id:choice.requestId,config_revision:choice.info.settings.revision,manual_ranges:ranges()})});if(pending===choice)finish(result);}
    catch(error){if(pending===choice&&error.name!=='AbortError'){showError('audio-choice-error',error.message+' La versión anterior sigue disponible.');get('audio-choice-generate').textContent='Reintentar preparación (puede consumir API)';}}
    finally{if(pending===choice)get('audio-choice-generate').disabled=false;}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelector('[data-tab="audio"]').addEventListener('click',()=>loadSettings());get('audio-settings-reload').addEventListener('click',loadSettings);
    get('audio-settings-form').addEventListener('submit',event=>event.preventDefault());get('audio-settings-form').addEventListener('change',scheduleSave);
    get('audio-settings-retry').addEventListener('click',async()=>{try{const latest=await api('/api/audio-settings');settings=latest;saveFailed=false;await saveSettings();}catch(error){showError('audio-settings-error',error.message);}});
    for(const id of ['audio-choice-close','audio-choice-cancel'])get(id).addEventListener('click',()=>finish(null));get('audio-choice-overlay').addEventListener('click',event=>{if(event.target===get('audio-choice-overlay'))finish(null);});
    new MutationObserver(()=>{if(get('audio-choice-overlay').hidden&&pending)finish(null);}).observe(get('audio-choice-overlay'),{attributes:true,attributeFilter:['hidden']});
    get('audio-choice-existing').addEventListener('click',()=>{if(!pending)return;const id=get('audio-choice-version').value;if(!id)return;if(get('audio-choice-remember').checked)remember(pending.ctx,pending.info,id);finish({generation_id:id});});get('audio-choice-generate').addEventListener('click',generate);
    get('audio-choice-range-preview').addEventListener('click',async()=>{const choice=pending;if(!choice)return;try{const value=await api('/api/read-aloud-preview',{method:'POST',signal:choice.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({repo:choice.ctx.repoId,path:choice.ctx.path,mode:choice.ctx.mode||'text',manual_ranges:ranges()})});if(pending===choice)previewBody(value);}catch(error){if(pending===choice)showError('audio-choice-error',error.message);}});
    get('audio-sample-generate').addEventListener('click',testVoice);
    document.querySelectorAll('#settings-overlay [data-tab]').forEach(tab=>tab.addEventListener('click',()=>{if(tab.dataset.tab!=='audio')stopSample();}));
    new MutationObserver(()=>{if(get('settings-overlay').hidden)stopSample();}).observe(get('settings-overlay'),{attributes:true,attributeFilter:['hidden']});

  });
  window.AudioSettings={resolveSelection};
})();
