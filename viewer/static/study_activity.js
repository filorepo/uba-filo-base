/* Local opt-in presence and playback observations. No source or answer bodies. */
(()=>{
  let enabled=false,config=null,current=null,queue=[],sending=false,lastInteraction=Date.now(),readStart=Date.now()/1000;
  const session=crypto.randomUUID(),now=()=>Date.now()/1000;
  function event(ctx,kind,payload={}){if(!enabled||!ctx)return;queue.push({event_id:crypto.randomUUID(),session_id:session,repo:ctx.repoId,path:ctx.path,mode:ctx.mode||'text',generation_id:ctx.generation_id||null,kind,client_timestamp:new Date().toISOString(),payload});if(queue.length>100)queue.shift();}
  async function flush(){if(!enabled||sending||!queue.length)return;sending=true;const batch=queue.slice(),groups=new Map();for(const e of batch){if(!groups.has(e.repo))groups.set(e.repo,[]);groups.get(e.repo).push(e);}try{for(const [repo,events] of groups){const r=await fetch('/api/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo,events}),keepalive:true});if(r.ok){const ids=new Set(events.map(e=>e.event_id));queue=queue.filter(e=>!ids.has(e.event_id));}}}catch{/* Best effort; preserve the same IDs for retry. */}finally{sending=false;}}
  function readTick(){const end=now();if(current&&enabled&&!document.hidden&&document.hasFocus()&&Date.now()-lastInteraction<120000&&end-readStart>0&&end-readStart<=30)event(current,'active_read',{start:readStart,end});readStart=end;}
  ['pointerdown','keydown','wheel'].forEach(type=>document.addEventListener(type,()=>{lastInteraction=Date.now();},{passive:true}));
  document.addEventListener('viewer:md-ready',e=>{readTick();current={repoId:e.detail.repoId,path:e.detail.path,mode:'text'};readStart=now();event(current,'open');});
  document.addEventListener('viewer:md-leave',()=>{readTick();current=null;void flush();});
  document.addEventListener('viewer:reading-view-changed',e=>{if(current&&typeof e.detail.comments==='boolean')current.mode=e.detail.comments?'comments':'text';});
  document.addEventListener('visibilitychange',()=>{readTick();void flush();});window.addEventListener('blur',()=>{readTick();void flush();});window.addEventListener('pagehide',()=>{readTick();void flush();});
  setInterval(readTick,15000);setInterval(flush,30000);
  function audio(audio,ctx){let segment=null,lastTime=audio.currentTime,lastWall=now();
    function finish(){if(segment&&segment.content_end>segment.content_start&&segment.end>segment.start)event(ctx,'audio_interval',segment);segment=null;}
    function sample(){const wall=now(),position=audio.currentTime,elapsed=wall-lastWall,delta=position-lastTime;
      if(enabled&&!audio.paused&&elapsed>0&&elapsed<=30&&delta>0&&delta<=elapsed*(audio.playbackRate||1)+1.5){if(!segment)segment={start:lastWall,end:wall,content_start:lastTime,content_end:position,part:ctx.part,duration:audio.duration};else{segment.end=wall;segment.content_end=position;}if(segment.end-segment.start>=25)finish();}else finish();lastTime=position;lastWall=wall;
    }
    audio.addEventListener('timeupdate',sample);audio.addEventListener('play',()=>{lastTime=audio.currentTime;lastWall=now();});audio.addEventListener('seeking',finish);audio.addEventListener('seeked',()=>{lastTime=audio.currentTime;lastWall=now();});for(const type of ['pause','ended','emptied'])audio.addEventListener(type,()=>{finish();void flush();});
  }
  async function load(repo){const r=await fetch('/api/activity?repo='+encodeURIComponent(repo));if(!r.ok)throw Error('No se pudo cargar actividad');const data=await r.json();const initial=!config;config=data.settings;enabled=config.enabled;if(initial&&current&&enabled)event(current,'open');return data;}
  document.addEventListener('DOMContentLoaded',()=>{
    const toggle=document.getElementById('activity-enabled'),error=document.getElementById('activity-error');
    const repo=()=>window.UbaViewer?.getRepoId()||'base';
    document.querySelector('[data-tab="activity"]').onclick=async()=>{try{await load(repo());toggle.checked=enabled;error.textContent='';}catch(e){error.textContent=e.message;}};
    toggle.onchange=async()=>{toggle.disabled=true;try{if(!config)await load(repo());const r=await fetch('/api/activity-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo:repo(),enabled:toggle.checked,base_revision:config.revision})}),data=await r.json();if(!r.ok)throw Error(data.error);config=data;enabled=data.enabled;if(!enabled)queue=[];readStart=now();}catch(e){toggle.checked=enabled;error.textContent=e.message;}finally{toggle.disabled=false;}};
    document.getElementById('activity-export').onclick=async()=>{try{const r=await fetch('/api/activity-export?repo='+encodeURIComponent(repo()));if(!r.ok)throw Error('No se pudo exportar');const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='actividad-'+repo()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){error.textContent=e.message;}};
    document.getElementById('activity-clear').onclick=async()=>{if(!confirm('¿Borrar sólo la actividad local de esta materia? El historial de preguntas se conserva.'))return;try{const r=await fetch('/api/activity-clear',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo:repo(),confirm:true})});if(!r.ok)throw Error('No se pudo borrar');queue=queue.filter(e=>e.repo!==repo());error.textContent='Actividad borrada.';}catch(e){error.textContent=e.message;}};
    document.addEventListener('viewer:md-ready',e=>{if(!config)load(e.detail.repoId).catch(()=>{});});
  });
  window.StudyActivity={audio,flush,load,stateChanged:(ctx,state)=>event(ctx,'reading_state_changed',{state})};
})();
