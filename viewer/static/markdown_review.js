/* Character diff on a rendered clone; never mutates the editable document. */
(() => {
  'use strict';
  function surfaces(session) {
    session.textarea.hidden=Boolean(session.showGitDiff)||session.mode!=='raw';
    session.preview.hidden=Boolean(session.showGitDiff)||session.mode!=='preview';
    session.inlineDiff.hidden=!session.showGitDiff;
  }
  function rendered(session,source) {
    // Clone native edits exactly; raw mode uses the same renderer as editing.
    if(source===null)return session.preview.cloneNode(true);
    const preview=document.createElement('article');
    window.ViewerMarkdownEditor.render({textarea:{value:source},preview});
    return preview;
  }
  function textMap(root) {
    const nodes=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let node,plain='';
    while(node=walker.nextNode()){
      nodes.push({node,start:plain.length,end:plain.length+node.length});plain+=node.nodeValue;
    }
    return {nodes,plain};
  }
  function markCharacters(root,map,parts) {
    if(!map.nodes.length){
      const paragraph=root.querySelector('p,h1,h2,h3,li,td')||root.appendChild(document.createElement('p'));
      const node=paragraph.appendChild(document.createTextNode(''));
      map.nodes.push({node,start:0,end:0});
    }
    const plans=new Map();
    const plan=item=>{if(!plans.has(item))plans.set(item,{adds:[],removes:[]});return plans.get(item);};
    // Choose the following text node at a boundary, retaining its formatting.
    function at(offset){
      let low=0,high=map.nodes.length;
      while(low<high){const middle=(low+high)>>1;if(map.nodes[middle].end<=offset)low=middle+1;else high=middle;}
      return map.nodes[Math.min(low,map.nodes.length-1)];
    }
    let offset=0;
    for(const part of parts){
      if(part.removed){
        const item=at(offset);plan(item).removes.push({offset:Math.max(0,Math.min(item.node.length,offset-item.start)),text:part.value});
        continue;
      }
      if(part.added){
        const end=offset+part.value.length;
        let index=map.nodes.indexOf(at(offset));
        while(index<map.nodes.length&&map.nodes[index].start<end){
          const item=map.nodes[index++],start=Math.max(offset,item.start)-item.start,stop=Math.min(end,item.end)-item.start;
          if(stop>start)plan(item).adds.push({start,end:stop});
        }
      }
      offset+=part.value.length;
    }
    function mark(tag,text){const node=document.createElement(tag);node.className=tag==='ins'?'markdown-inline-add':'markdown-inline-remove';node.textContent=text;return node;}
    for(const [item,changes] of plans){
      const text=item.node.nodeValue,fragment=document.createDocumentFragment();
      const boundaries=[...new Set([0,text.length,...changes.adds.flatMap(range=>[range.start,range.end]),...changes.removes.map(change=>change.offset)])].sort((a,b)=>a-b);
      for(let index=0;index<boundaries.length;index++){
        const start=boundaries[index],end=boundaries[index+1];
        for(const removal of changes.removes)if(removal.offset===start)fragment.append(mark('del',removal.text));
        if(end>start){
          const piece=text.slice(start,end),added=changes.adds.some(range=>range.start<=start&&range.end>=end);
          fragment.append(added?mark('ins',piece):document.createTextNode(piece));
        }
      }
      item.node.replaceWith(fragment);
    }
  }
  function draw(session) {
    if(!session.reviewActive||!session.shell.isConnected)return;
    window.CSS?.highlights?.delete('md-editor-additions');surfaces(session);
    session.shell.querySelector('.markdown-edit-notice').textContent=session.publishNotice||'';
    const button=document.getElementById('publish-md');
    if(button)button.title=session.publishNotice||(button.disabled?'Guardá con ⌘/Ctrl+S antes de hacer commit y push':'Commit y push de este archivo');
    session.reviewMapCleanup?.();session.reviewMapCleanup=null;
    if(!session.showGitDiff)return;
    const view=session.inlineDiff,base=session.gitBase;
    view.replaceChildren();
    const status=document.createElement('p');status.className='markdown-inline-status';status.setAttribute('role','status');view.append(status);
    if(!base||!base.available){status.textContent=session.gitError||base?.reason||'Cargando versión de Git…';return;}
    const current=rendered(session,session.mode==='preview'?null:session.textarea.value);
    current.className='reader markdown-review-rendered';
    current.removeAttribute('hidden');current.removeAttribute('contenteditable');current.removeAttribute('aria-label');
    for(const element of [current,...current.querySelectorAll('[data-md-edit-token],[contenteditable],[id]')]){
      element.removeAttribute('data-md-edit-token');element.removeAttribute('contenteditable');element.removeAttribute('id');
    }
    // A file without HEAD needs a real starting point, not an empty document.
    const baseline=rendered(session,base.tracked?base.content:session.reviewInitialContent);
    const old=textMap(baseline),now=textMap(current);
    // Native contenteditable uses NBSP to display trailing spaces; ignore that
    // presentation-only distinction while preserving the original DOM text.
    const parts=Diff.diffChars(old.plain.replaceAll('\u00a0',' '),now.plain.replaceAll('\u00a0',' '),{timeout:150});
    if(!parts){status.textContent='La comparación excedió el tiempo disponible';view.append(current);return;}
    const changed=parts.some(part=>part.added||part.removed);
    if(base.tracked){status.classList.add('is-accessible-only');status.textContent=changed?'Cambios respecto de Git':'Sin cambios respecto de Git';}
    else status.textContent='Sin versión en Git: comparación con el texto al abrir el editor';
    if(changed)markCharacters(current,now,parts);
    const layout=document.createElement('div');layout.className='markdown-review-layout';
    const minimap=document.createElement('aside');minimap.className='markdown-review-minimap';minimap.setAttribute('aria-label','Minimapa de cambios');
    layout.append(current,minimap);view.append(layout);
    session.reviewMapCleanup=window.ViewerMarkdownMinimap.mount(session,current,minimap);
  }
  function schedule(session){
    if(!session.reviewActive)return;
    clearTimeout(session.reviewTimer);session.reviewTimer=setTimeout(()=>draw(session),100);
  }
  function toggle(session){
    session.history?.breakGroup();
    if(!session.showGitDiff){
      if(session.mode==='preview'){
        const selection=getSelection();session.reviewCaret=selection.rangeCount?selection.getRangeAt(0).cloneRange():null;
      }
      session.reviewScroll=session.shell.parentElement.scrollTop;
    }
    session.showGitDiff=!session.showGitDiff;
    draw(session);
    if(session.showGitDiff)session.inlineDiff.focus({preventScroll:true});
    else{
      const field=session.mode==='raw'?session.textarea:session.preview;field.focus({preventScroll:true});
      if(session.mode==='preview'&&session.reviewCaret&&session.preview.contains(session.reviewCaret.startContainer)){
        const selection=getSelection();selection.removeAllRanges();selection.addRange(session.reviewCaret);
      }
      session.shell.parentElement.scrollTop=session.reviewScroll||0;
    }
  }
  async function start(session) {
    session.reviewActive=true;session.gitError=null;
    session.reviewInitialContent ??= session.savedContent;
    session.inlineDiff=session.shell.querySelector('.markdown-inline-diff');
    session.reviewAbort?.abort();session.reviewAbort=new AbortController();draw(session);
    const controller=session.reviewAbort;
    try{
      const response=await fetch(`/api/markdown-base?repo=${encodeURIComponent(session.repo)}&path=${encodeURIComponent(session.path)}`,{signal:controller.signal});
      const data=await response.json();
      if(!response.ok)throw Error(data.error||'No se pudo leer la versión de Git');
      if(controller.signal.aborted)return;session.gitBase=data;
    }catch(error){if(controller.signal.aborted)return;session.gitBase=null;session.gitError=error.message;}
    draw(session);
  }
  function stop(session){session.reviewMapCleanup?.();session.reviewMapCleanup=null;session.reviewActive=false;clearTimeout(session.reviewTimer);session.reviewAbort?.abort();window.CSS?.highlights?.delete('md-editor-additions');}
  window.ViewerMarkdownReview={start,schedule,stop,toggle};
})();
