/* Temporary character marks on editable hosts, excluded from Markdown source. */
(() => {
  'use strict';
  function surfaces(session) {
    session.textarea.hidden=true;
    session.rawEditor.hidden=session.mode!=='raw';session.preview.hidden=session.mode!=='preview';
  }
  function rendered(source){const preview=document.createElement('article');window.ViewerMarkdownEditor.render({textarea:{value:source},preview});return preview;}
  function clean(session){for(const field of [session.preview,session.rawEditor])if(field)window.ViewerEditSelection.clean(field);}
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
      const paragraph=root.classList.contains('markdown-editor-raw')?root:root.querySelector('p,h1,h2,h3,li,td')||root.appendChild(document.createElement('p'));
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
    function mark(tag,text){const node=document.createElement(tag);node.className=tag==='ins'?'markdown-inline-add':'markdown-inline-remove';node.textContent=text;if(tag==='del')node.contentEditable='false';return node;}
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
    clearTimeout(session.reviewTimer);session.reviewTimer=null;
    if(!session.reviewActive||!session.shell.isConnected||session.reviewComposing)return;
    const needsMap=session.mode==='raw'||session.showGitDiff;
    const minimap=session.shell.querySelector('.markdown-review-minimap');
    if(needsMap&&session.mapMode===session.mode&&minimap.classList.contains('is-dragging')){session.reviewAfterDrag=true;return;}
    session.reviewMapCleanup?.();session.reviewMapCleanup=null;
    surfaces(session);clean(session);if(session.mode==='raw')window.ViewerMarkdownRaw.normalize(session);
    const field=session.mode==='raw'?session.rawEditor:session.preview;
    const caret=window.ViewerEditSelection.capture(field);
    const base=session.gitBase,status=session.shell.querySelector('.markdown-inline-status');
    session.shell.querySelector('.markdown-edit-notice').textContent=session.publishNotice||'';
    const button=document.getElementById('publish-md');
    if(button){
      const dirty=session.textarea.value!==session.savedContent;
      const pending=base?.available&&(!base.tracked||session.savedContent!==base.content||base.pending_push);
      button.disabled=!pending||dirty||Boolean(session.inFlight||session.publishing);
      button.title=session.publishing?'Creando commit y haciendo push…':dirty?'Guardá con ⌘/Ctrl+S antes de hacer commit y push':!pending?'Sin cambios pendientes de publicar':session.publishNotice||'Commit y push de este archivo';
    }
    for(const surface of [session.preview,session.rawEditor])surface.classList.toggle('markdown-inline-diff',surface===field&&Boolean(session.showGitDiff));
    session.inlineDiff=field;
    session.shell.querySelector('.markdown-editor-layout').classList.toggle('has-minimap',Boolean(needsMap));minimap.hidden=!needsMap;
    status.textContent='';
    if(session.showGitDiff){
      if(!base||!base.available)status.textContent=session.gitError||base?.reason||'Cargando versión de Git…';
      else{
        const source=base.tracked?base.content:session.reviewInitialContent;
        const baseline=session.mode==='raw'?source:textMap(rendered(source)).plain;
        const now=textMap(field);
        const comparable=text=>session.mode==='raw'?text:text.replaceAll('\u00a0',' ');
        const parts=Diff.diffChars(comparable(baseline),comparable(now.plain),{timeout:150});
        if(parts){
          if(parts.some(part=>part.added||part.removed))markCharacters(field,now,parts);
          status.textContent=base.tracked?'Comparación con Git':'Sin versión en Git: comparación con el texto al abrir el editor';
        }else status.textContent='La comparación excedió el tiempo disponible';
      }
    }
    window.ViewerEditSelection.restore(field,caret);
    if(needsMap){minimap.replaceChildren();session.mapMode=session.mode;session.reviewMapCleanup=window.ViewerMarkdownMinimap.mount(session,field,minimap);}
  }
  function schedule(session){if(!session.reviewActive)return;clearTimeout(session.reviewTimer);session.reviewTimer=setTimeout(()=>draw(session),100);}
  function toggle(session){
    session.history?.breakGroup();
    const position=window.ViewerMarkdownNavigation.capture(session);
    session.reviewShown ||= {preview:false,raw:true};session.showGitDiff=!session.showGitDiff;session.reviewShown[session.mode]=session.showGitDiff;
    draw(session);window.ViewerMarkdownNavigation.restore(session,position);
  }
  async function start(session){
    session.reviewActive=true;session.gitError=null;session.reviewInitialContent ??= session.savedContent;
    session.reviewAbort?.abort();session.reviewAbort=new AbortController();draw(session);
    const controller=session.reviewAbort;
    try{
      const response=await fetch(`/api/markdown-base?repo=${encodeURIComponent(session.repo)}&path=${encodeURIComponent(session.path)}`,{signal:controller.signal});const data=await response.json();
      if(!response.ok)throw Error(data.error||'No se pudo leer la versión de Git');
      if(controller.signal.aborted)return;session.gitBase=data;
    }catch(error){if(controller.signal.aborted)return;session.gitBase=null;session.gitError=error.message;}
    draw(session);
  }
  function stop(session){session.reviewActive=false;session.reviewMapCleanup?.();session.reviewMapCleanup=null;clearTimeout(session.reviewTimer);session.reviewAbort?.abort();clean(session);}
  window.ViewerMarkdownReview={start,schedule,stop,toggle,clean,refresh:draw};
})();
