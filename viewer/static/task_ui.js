/* A Duda only becomes a TODO after an explicit reviewed save. */
(()=>{
  let draft=null,pending=null;
  const api=(url,body)=>window.OrganizationUI.api(url,body);
  async function capture(ctx){const overlay=document.getElementById('task-capture-overlay');draft=ctx;overlay.hidden=false;document.getElementById('task-capture-title').value=ctx.ann.title||'Resolver esta duda';document.getElementById('task-capture-description').value='';document.getElementById('task-capture-error').textContent='';try{const data=await api('/api/task-context?repo='+encodeURIComponent(ctx.repoId));if(draft===ctx)draft={...ctx,revision:data.revision};}catch(e){document.getElementById('task-capture-error').textContent=e.message;}}
  document.addEventListener('DOMContentLoaded',()=>{
    document.getElementById('task-capture-close').onclick=()=>{draft=null;document.getElementById('task-capture-overlay').hidden=true;};
    document.getElementById('task-capture-reload').onclick=async()=>{if(!draft)return;const value=draft;try{const data=await api('/api/task-context?repo='+encodeURIComponent(value.repoId));if(draft===value){draft={...value,revision:data.revision};document.getElementById('task-capture-error').textContent='Revisión actualizada. Revisá el borrador antes de guardar.';}}catch(e){document.getElementById('task-capture-error').textContent=e.message;}};
    document.getElementById('task-capture-form').onsubmit=async e=>{e.preventDefault();if(!draft?.revision)return;const value=draft,save=document.getElementById('task-capture-save');save.disabled=true;try{await api('/api/task-context',{repo:value.repoId,action:'capture',path:value.path,comment_id:value.ann.id,base_revision:value.revision,title:document.getElementById('task-capture-title').value,description:document.getElementById('task-capture-description').value});if(draft===value)document.getElementById('task-capture-close').click();}catch(e){document.getElementById('task-capture-error').textContent=e.message;}finally{save.disabled=false;}};
  });
  function link(repo,path,id){return window.OrganizationUI.link(repo,'__comment__/'+encodeURIComponent(id)+'/'+path);}
  function open(repo,path,id){pending={repo,path,id};}
  function ready(reader,repo,path,annotations,show){if(!pending||pending.repo!==repo||pending.path!==path)return;const id=pending.id;pending=null;const ann=annotations.find(a=>a.id===id),mark=[...reader.querySelectorAll('mark[data-ann-id]')].find(m=>m.dataset.annId===id);if(mark&&ann){let parent=mark.parentElement;while(parent){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}mark.scrollIntoView({block:'center'});show(mark,ann);}else{const p=document.createElement('p');p.dataset.readerUi='true';p.textContent='La tarea apunta a un comentario eliminado o sin ancla actual. El documento original sigue disponible.';reader.prepend(p);}}
  window.TaskUI={capture,link,open,ready};
})();
