/* Local document chats and saved Conversar playback. */
(() => {
  'use strict';
  const toggle=document.getElementById('text-chat-toggle');
  const tab=document.getElementById('text-chat-tab');
  const viewport=document.getElementById('viewport');
  let context=null,history={chats:[],recordings:[]},activeId=null,requestEpoch=0,player=null,pending=null,soundContext=null,draftNewChat=false,draftPosition=null,loading=false;
  const widthPreferenceKey='uba-text-chat-width';
  const panel=document.createElement('section');
  panel.id='text-chat';panel.className='text-chat';panel.dataset.readerUi='text-chat';
  panel.setAttribute('aria-label','Chat sobre este texto');
  panel.innerHTML=`<div id="text-chat-resize" role="separator" aria-label="Cambiar ancho del chat" aria-orientation="vertical" tabindex="0"></div><header><strong>Chat</strong><button type="button" id="text-chat-history" title="Chats guardados" aria-label="Chats guardados" aria-pressed="false">Chats</button><button type="button" id="text-chat-new" title="Nuevo chat" aria-label="Nuevo chat">${window.ViewerIcons.icon('chat-bubble')}</button><button type="button" id="text-chat-expand" title="Ampliar chat" aria-label="Ampliar chat" aria-pressed="false">${window.ViewerIcons.icon('expand')}</button><button type="button" id="text-chat-close" title="Cerrar chat" aria-label="Cerrar chat">${window.ViewerIcons.icon('xmark')}</button></header>
    <div id="text-chat-threads" aria-label="Conversaciones guardadas" hidden></div>
    <details id="text-chat-selection" hidden open><summary>Fragmento seleccionado</summary><blockquote></blockquote></details>
    <div id="text-chat-messages" role="log" aria-live="polite"></div>
    <p id="text-chat-error" role="alert" hidden></p>
    <form id="text-chat-form"><textarea id="text-chat-input" rows="2" maxlength="8000" placeholder="Preguntá sobre el texto…" aria-label="Tu mensaje" aria-describedby="text-chat-input-help"></textarea><div class="text-chat-compose-actions"><span id="text-chat-input-help">Enter envía · Shift+Enter nueva línea</span><button type="submit" id="text-chat-send">Enviar</button></div></form>`;
  document.body.append(panel);
  const byId=id=>document.getElementById(id);
  const resizeHandle=byId('text-chat-resize');
  function widthLimits(){return {min:Math.min(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w'))||240,window.innerWidth),max:window.innerWidth};}
  function setWidth(width,{persist=true}={}){
    const limits=widthLimits(),value=Math.round(Math.max(limits.min,Math.min(limits.max,width)));
    panel.style.width=value+'px';panel.classList.remove('is-expanded');
    const expandButton=byId('text-chat-expand');
    if(expandButton){expandButton.innerHTML=window.ViewerIcons.icon('expand');expandButton.title='Ampliar chat';expandButton.setAttribute('aria-label','Ampliar chat');expandButton.setAttribute('aria-pressed','false');}
    resizeHandle.setAttribute('aria-valuemin',String(Math.round(limits.min)));resizeHandle.setAttribute('aria-valuemax',String(Math.round(limits.max)));resizeHandle.setAttribute('aria-valuenow',String(value));
    if(persist)try{localStorage.setItem(widthPreferenceKey,String(value));}catch{/* Keep the width for this visit. */}
  }
  try{const saved=Number(localStorage.getItem(widthPreferenceKey));setWidth(Number.isFinite(saved)&&saved>0?saved:panel.getBoundingClientRect().width,{persist:false});}catch{/* Use the default width. */}
  let widthDrag=null;
  resizeHandle.addEventListener('pointerdown',event=>{
    if(event.button!==0||window.innerWidth<=600)return;
    widthDrag={id:event.pointerId,startX:event.clientX,startWidth:panel.getBoundingClientRect().width};
    resizeHandle.setPointerCapture(event.pointerId);panel.classList.add('is-resizing');event.preventDefault();
  });
  resizeHandle.addEventListener('pointermove',event=>{
    if(!widthDrag||event.pointerId!==widthDrag.id)return;
    setWidth(widthDrag.startWidth+event.clientX-widthDrag.startX,{persist:false});event.preventDefault();
  });
  function finishWidthDrag(event){
    if(!widthDrag||event.pointerId!==widthDrag.id)return;
    widthDrag=null;panel.classList.remove('is-resizing');
    if(resizeHandle.hasPointerCapture(event.pointerId))resizeHandle.releasePointerCapture(event.pointerId);
    setWidth(panel.getBoundingClientRect().width);
  }
  resizeHandle.addEventListener('pointerup',finishWidthDrag);
  resizeHandle.addEventListener('pointercancel',finishWidthDrag);
  resizeHandle.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||window.innerWidth<=600)return;
    event.preventDefault();const limits=widthLimits(),current=panel.getBoundingClientRect().width;
    setWidth(event.key==='Home'?limits.min:event.key==='End'?limits.max:current+(event.key==='ArrowRight'?24:-24));
  });
  const markerLayer=document.createElement('div');markerLayer.className='conversation-markers';markerLayer.dataset.readerUi='conversation-markers';document.body.append(markerLayer);
  const readerResize=new ResizeObserver(()=>positionMarkers());
  const markerMenu=document.createElement('div');markerMenu.className='conversation-marker-menu';markerMenu.dataset.readerUi='conversation-marker-menu';markerMenu.setAttribute('role','menu');markerMenu.hidden=true;
  markerMenu.innerHTML='<button type="button" role="menuitem">Eliminar</button><p role="alert" hidden></p>';document.body.append(markerMenu);
  const deleteMarkerButton=markerMenu.querySelector('button'),markerMenuError=markerMenu.querySelector('p');
  let markerMenuTarget=null;
  function closeMarkerMenu(){markerMenu.hidden=true;markerMenuTarget=null;markerMenuError.hidden=true;markerMenuError.textContent='';}
  function openMarkerMenu(event,button,recording){
    event.preventDefault();event.stopPropagation();
    markerMenuTarget={button,recording,book:context};markerMenuError.hidden=true;markerMenuError.textContent='';markerMenu.hidden=false;
    markerMenu.style.left=Math.max(8,Math.min(event.clientX,window.innerWidth-markerMenu.offsetWidth-8))+'px';
    markerMenu.style.top=Math.max(8,Math.min(event.clientY,window.innerHeight-markerMenu.offsetHeight-8))+'px';
    deleteMarkerButton.focus();
  }
  function open(value){
    if(value&&!context)return;
    panel.classList.toggle('is-open',value);toggle.setAttribute('aria-pressed',String(value));
    tab?.setAttribute('aria-expanded',String(value));panel.inert=!value;
    if(value&&!loading&&!pending)requestAnimationFrame(()=>input.focus());
  }
  function focusComposerAtEnd(){
    if(!draftNewChat||!panel.classList.contains('is-open')||input.disabled)return;
    input.focus();input.setSelectionRange(input.value.length,input.value.length);input.scrollTop=input.scrollHeight;
  }
  panel.addEventListener('transitionend',event=>{if(event.propertyName==='transform')focusComposerAtEnd();});
  function error(message){const node=byId('text-chat-error');node.textContent=message||'';node.hidden=!message;}
  async function jsonResponse(response){
    if(!response.headers.get('Content-Type')?.toLowerCase().includes('application/json')){
      throw Error('El servidor del viewer está desactualizado. Reinicialo y recargá esta página.');
    }
    const value=await response.json();
    if(!response.ok)throw Error(value.error||'No se pudo completar la solicitud.');
    return value;
  }
  function selected(){return history.chats.find(chat=>chat.id===activeId)||null;}
  function activeSelection(){
    const saved=selected()?.selection;
    if(saved?.quote)return {repo:context?.repoId,path:context?.path,...saved,chatId:activeId};
    return selectionContext;
  }
  function answerCanBecomeComment(){
    const selection=activeSelection();
    return Boolean(selection && selection.chatId && activeId===selection.chatId && context && selection.repo===context.repoId && selection.path===context.path && selection.quote);
  }
  async function copyAnswer(text,button){
    try{
      if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
      else{
        const field=document.createElement('textarea');field.value=text;field.readOnly=true;field.style.cssText='position:fixed;opacity:0;pointer-events:none';document.body.append(field);field.select();
        const copied=document.execCommand('copy');field.remove();if(!copied)throw Error('No se pudo copiar.');
      }
      button.innerHTML=window.ViewerIcons.icon('check');button.setAttribute('aria-label','Respuesta copiada');button.title='Respuesta copiada';
      setTimeout(()=>{if(!button.isConnected)return;button.innerHTML=window.ViewerIcons.icon('copy');button.setAttribute('aria-label','Copiar respuesta');button.title='Copiar respuesta';},1800);
    }catch{error('No se pudo copiar la respuesta.');}
  }
  async function addAnswerAsComment(text,button){
    if(!answerCanBecomeComment()||!window.ViewerAnnotations?.addConversationComment){
      error('Esta respuesta no tiene una selección de texto asociada.');
      return;
    }
    button.disabled=true;
    try{
      await window.ViewerAnnotations.addConversationComment({
        ...activeSelection(),
        comment:text,
      });
      button.innerHTML=window.ViewerIcons.icon('check');button.setAttribute('aria-label','Respuesta agregada como comentario');button.title='Respuesta agregada como comentario';
    }catch(exc){
      error(exc.message||'No se pudo agregar la respuesta como comentario.');
      button.disabled=false;
    }
  }
  function prepareSound(){
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    if(!AudioContext)return;
    try{soundContext||=new AudioContext();if(soundContext.state==='suspended')void soundContext.resume().catch(()=>{});}catch{/* Sound is optional. */}
  }
  function playAnswerSound(){
    if(!soundContext||soundContext.state!=='running')return;
    try{
      const start=soundContext.currentTime;
      for(const [offset,frequency] of [[0,660],[.095,880]]){
        const oscillator=soundContext.createOscillator(),gain=soundContext.createGain();oscillator.type='sine';oscillator.frequency.value=frequency;
        gain.gain.setValueAtTime(0,start+offset);gain.gain.linearRampToValueAtTime(.025,start+offset+.012);gain.gain.exponentialRampToValueAtTime(.001,start+offset+.12);
        oscillator.connect(gain);gain.connect(soundContext.destination);oscillator.start(start+offset);oscillator.stop(start+offset+.13);
      }
    }catch{/* The answer remains available if audio output fails. */}
  }
  function showThreads(value){
    panel.classList.toggle('is-history',value);
    byId('text-chat-threads').hidden=!value;
    byId('text-chat-history').setAttribute('aria-pressed',String(value));
  }
  function render(scrollMode='bottom'){
    if(!draftNewChat&&(!activeId||!selected()))activeId=history.chats[0]?.id||null;
    const threads=byId('text-chat-threads');threads.replaceChildren();
    byId('text-chat-history').hidden=!history.chats.length;
    for(const chat of history.chats){
      const row=document.createElement('div');row.className='text-chat-thread-row';
      const select=document.createElement('button');select.type='button';select.className='text-chat-thread';select.textContent=chat.title;
      select.setAttribute('aria-current',String(!draftNewChat&&chat.id===activeId));
      select.addEventListener('click',()=>{activeId=chat.id;selectionContext=null;draftNewChat=false;draftPosition=null;byId('text-chat-input').value='';showThreads(false);render();});
      const remove=document.createElement('button');remove.type='button';remove.className='text-chat-thread-delete';remove.title='Eliminar chat';remove.setAttribute('aria-label',`Eliminar chat: ${chat.title}`);remove.innerHTML=window.ViewerIcons.icon('xmark');
      remove.addEventListener('click',async()=>{
        if(pending)return;
        const book=context;remove.disabled=true;
        try{
          await call('delete-chat',{id:chat.id},book);
          if(book!==context)return;
          history.chats=history.chats.filter(item=>item.id!==chat.id);
          if(activeId===chat.id)activeId=null;
          render();error('');
        }catch(exc){if(book===context){remove.disabled=false;error(exc.message);}}
      });
      row.append(select,remove);threads.append(row);
    }
    const excerpt=byId('text-chat-selection');
    const quote=(draftNewChat?selectionContext:selected()?.selection)?.quote||'';
    excerpt.hidden=!quote;
    excerpt.querySelector('blockquote').textContent=quote;
    const list=byId('text-chat-messages');list.replaceChildren();
    const messages=pending?.newChat||draftNewChat?[]:(selected()?.messages||[]);
    if(!messages.length&&!pending){const empty=document.createElement('p');empty.className='text-chat-empty';empty.textContent=loading?'Cargando chats…':context?.reader?'Preguntá algo sobre el pasaje que estás leyendo.':'Preguntá sobre tu materia o la carrera. Este chat se guarda separado de los documentos.';list.append(empty);}
    for(const item of messages){
      const bubble=document.createElement(item.role==='assistant'?'div':'p');bubble.className='text-chat-message '+item.role;
      if(item.role!=='assistant'){bubble.textContent=item.text;list.append(bubble);continue;}
      bubble.classList.add('text-chat-markdown');bubble.innerHTML=window.ViewerMarkdown.html(item.text);
      const answer=document.createElement('div');answer.className='text-chat-answer';answer.append(bubble);
      const actions=document.createElement('div');actions.className='text-chat-actions';
      if(answerCanBecomeComment()){
        const comment=document.createElement('button');comment.type='button';comment.className='text-chat-comment';comment.title='Agregar respuesta como comentario';comment.setAttribute('aria-label','Agregar respuesta como comentario');comment.innerHTML=window.ViewerIcons.icon('chat-bubble');
        comment.addEventListener('click',()=>void addAnswerAsComment(item.text,comment));actions.append(comment);
      }
      const copy=document.createElement('button');copy.type='button';copy.className='text-chat-copy';copy.title='Copiar respuesta';copy.setAttribute('aria-label','Copiar respuesta');copy.innerHTML=window.ViewerIcons.icon('copy');
      copy.addEventListener('click',()=>void copyAnswer(item.text,copy));actions.append(copy);answer.append(actions);list.append(answer);
    }
    if(pending){
      const question=document.createElement('p');question.className='text-chat-message user';question.textContent=pending.message;list.append(question);
      const loader=document.createElement('div');loader.className='text-chat-pending';loader.setAttribute('role','status');loader.setAttribute('aria-label','Cargando respuesta');
      const spinner=document.createElement('span');spinner.className='text-chat-spinner';spinner.setAttribute('aria-hidden','true');loader.append(spinner);list.append(loader);
    }
    if(scrollMode==='response-start'){
      const answer=list.querySelector('.text-chat-answer:last-of-type');
      if(answer)list.scrollTop+=answer.getBoundingClientRect().top-list.getBoundingClientRect().top;
    }else list.scrollTop=list.scrollHeight;
  }
  async function call(route,body,book=context){
    const response=await fetch('/api/conversations/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,repo:book.repoId,path:book.path,...(!book.reader?{section:book.section}:{})})});
    return jsonResponse(response);
  }
  async function load(){
    const epoch=++requestEpoch,book=context;if(!book)return;
    loading=true;input.disabled=true;byId('text-chat-send').disabled=true;byId('text-chat-new').disabled=true;render();
    try{
      const response=await fetch('/api/conversations?'+new URLSearchParams({repo:book.repoId,path:book.path}));
      const value=await jsonResponse(response);
      if(epoch!==requestEpoch||context!==book)return;
      history=value;render();renderMarkers();error('');
    }catch(exc){if(epoch===requestEpoch)error(exc.message);}
    finally{if(epoch===requestEpoch&&context===book){loading=false;input.disabled=false;byId('text-chat-send').disabled=false;byId('text-chat-new').disabled=false;render();}}
  }
  function readingMode(){return context?.reader?.querySelector('.comments-summary')?'comments':'text';}
  function recordingMode(recording){
    if(['text','comments'].includes(recording.reading_mode))return recording.reading_mode;
    // Old comments captures always had null page, empty section and a block ordinal.
    return recording.page===null&&recording.section===''&&Number.isInteger(recording.ordinal)?'comments':'text';
  }
  function commentBody(id){
    return [...context.reader.querySelectorAll('.comments-summary-segment')].find(node=>node.dataset.annId===id)?.querySelector(':scope > div')||null;
  }
  function markerAnchors(){
    if(readingMode()==='comments')return [...context.reader.querySelectorAll('.comments-summary-segment > div')];
    return [...context.reader.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,table')].filter(node=>
      !node.matches('.ocr-page,.page-break')&&!node.closest('[data-reader-ui],[data-concept-ui],[hidden]')&&
      !node.parentElement?.closest('p,li,blockquote,pre,table'));
  }
  function placementAnchor(placement){
    if(placement.comment_id)return commentBody(placement.comment_id);
    if(!placement.anchor_quote)return null;
    const nodes=markerAnchors().filter(node=>(node.textContent||'').replace(/\s+/g,' ').trim().startsWith(placement.anchor_quote));
    return nodes[placement.anchor_occurrence||0]||null;
  }
  function findAnchor(recording){
    if(readingMode()==='comments'){
      if(recording.comment_id)return commentBody(recording.comment_id);
      const needle=(recording.anchor||'').replace(/\s+/g,' ').trim().slice(0,100);
      return [...context.reader.querySelectorAll('.comments-summary-segment')].find(node=>
        needle&&(node.querySelector('.comments-summary-quote')?.textContent||'').replace(/\s+/g,' ').includes(needle))?.querySelector(':scope > div')||null;
    }
    const needle=recording.anchor.replace(/\s+/g,' ').trim().slice(0,100);
    if(!needle)return null;
    let page=null,index=0,best=null,bestDistance=Infinity;
    for(const node of context.reader.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,table')){
      if(node.closest('[data-reader-ui]:not([data-reader-ui="comments"]),[data-concept-ui]'))continue;
      if(node.matches('.ocr-page')){const value=node.textContent.match(/\d+/);if(value)page=Number(value[0]);continue;}
      if((node.textContent||'').replace(/\s+/g,' ').includes(needle)){
        const distance=(recording.ordinal==null?0:Math.abs(index-recording.ordinal))+(recording.page!=null&&recording.page!==page?1000000:0);
        if(distance<bestDistance){best=node;bestDistance=distance;}
      }
      index++;
    }
    return best;
  }
  const markerMargin=4;
  function markerBounds(button){
    const box=viewport.getBoundingClientRect(),style=getComputedStyle(viewport);
    const left=box.left+(parseFloat(style.paddingLeft)||0)+markerMargin;
    const top=box.top+(parseFloat(style.paddingTop)||0)+markerMargin;
    return {left,top,width:Math.max(0,box.right-left-(button.offsetWidth||32)-markerMargin),
      height:Math.max(0,box.bottom-top-(button.offsetHeight||32)-markerMargin)};
  }
  function markerStorageKey(recording){return `uba-viewer-conversation-orb:${context.repoId}:${context.path}:${recording.id}`;}
  function savedPlacement(key){
    try{
      const value=JSON.parse(localStorage.getItem(key)||'null');
      if(value&&Number.isFinite(value.anchorDx)&&Number.isFinite(value.anchorDy))return value;
      if(value&&Number.isFinite(value.docLeft)&&Number.isFinite(value.docTop))return {docLeft:value.docLeft,docTop:value.docTop};
      if(value&&Number.isFinite(value.left)&&Number.isFinite(value.top))return {left:value.left,top:value.top};
      if(value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&value.x>=0&&value.x<=1&&value.y>=0&&value.y<=1)return value;
    }catch{/* Ignore unavailable or malformed local preferences. */}
    return null;
  }
  function placeMarker(button,left,top){
    const bounds=markerBounds(button);
    button.style.left=Math.min(bounds.left+bounds.width,Math.max(bounds.left,left))+'px';
    button.style.top=Math.min(bounds.top+bounds.height,Math.max(bounds.top,top))+'px';
  }
  function saveMarkerPlacement(button){
    const box=viewport.getBoundingClientRect(),rect={left:parseFloat(button.style.left),top:parseFloat(button.style.top),height:button.offsetHeight};
    // Anchor the drop location, rather than the passage where the conversation began.
    const nodes=markerAnchors().filter(node=>node.getClientRects().length);
    const center=rect.top+rect.height/2;
    const distance=node=>{const r=node.getBoundingClientRect();return Math.max(r.top-center,center-r.bottom,0);};
    const node=nodes.reduce((best,node)=>!best||distance(node)<distance(best)?node:best,null);
    const anchor=node?.getBoundingClientRect();
    const value={version:2,reading_mode:readingMode(),docLeft:rect.left-box.left+viewport.scrollLeft,
      docTop:rect.top-box.top+viewport.scrollTop};
    if(anchor){
      value.anchorDx=rect.left-anchor.left;value.anchorDy=rect.top-anchor.top;
      const segment=node.closest('.comments-summary-segment');
      if(segment)value.comment_id=segment.dataset.annId;
      else{
        value.anchor_quote=(node.textContent||'').replace(/\s+/g,' ').trim().slice(0,180);
        value.anchor_occurrence=nodes.filter(item=>(item.textContent||'').replace(/\s+/g,' ').trim().startsWith(value.anchor_quote)).indexOf(node);
      }
    }
    button._anchor=node;button._placement=value;
    try{localStorage.setItem(button._storageKey,JSON.stringify(value));}catch{/* Keep the placement for this visit. */}
    anchorMarkerInDocument(button);
  }
  function anchorMarkerInDocument(button){
    const placement=button._placement;if(!placement||!Number.isFinite(placement.docLeft)||!Number.isFinite(placement.docTop))return;
    viewport.append(button);button.classList.add('is-document-anchored');
    button.style.left=placement.docLeft+'px';button.style.top=placement.docTop+'px';button.hidden=false;
  }
  function floatMarkerForDrag(button){
    if(!button.classList.contains('is-document-anchored'))return;
    const box=viewport.getBoundingClientRect(),left=box.left+parseFloat(button.style.left)-viewport.scrollLeft,top=box.top+parseFloat(button.style.top)-viewport.scrollTop;
    markerLayer.append(button);button.classList.remove('is-document-anchored');
    button.style.left=left+'px';button.style.top=top+'px';
  }
  function makeDraggable(button){
    let drag=null;
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:parseFloat(button.style.left),top:parseFloat(button.style.top),moved:false};
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove',event=>{
      if(!drag||event.pointerId!==drag.id)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<5)return;
      if(!drag.moved){floatMarkerForDrag(button);drag.left=parseFloat(button.style.left);drag.top=parseFloat(button.style.top);}
      drag.moved=true;button.classList.add('is-dragging');
      placeMarker(button,drag.left+dx,drag.top+dy);
      event.preventDefault();
    });
    function end(event){
      if(!drag||event.pointerId!==drag.id)return;
      if(drag.moved){saveMarkerPlacement(button);button._draggedUntil=performance.now()+350;}
      button.classList.remove('is-dragging');drag=null;
      positionMarkers();
      if(button.hasPointerCapture(event.pointerId))button.releasePointerCapture(event.pointerId);
    }
    button.addEventListener('pointerup',end);
    button.addEventListener('pointercancel',event=>{if(drag?.id===event.pointerId){drag=null;button.classList.remove('is-dragging');if(button._placement)anchorMarkerInDocument(button);positionMarkers();}});
  }
  function positionMarkers(){
    const box=viewport.getBoundingClientRect(),reader=context?.reader?.getBoundingClientRect();
    const viewportStyle=getComputedStyle(viewport);
    const safeLeft=box.left+(parseFloat(viewportStyle.paddingLeft)||0);
    const safeTop=box.top+(parseFloat(viewportStyle.paddingTop)||0);
    markerLayer.style.clipPath=`inset(${Math.max(0,safeTop)}px ${Math.max(0,window.innerWidth-box.right)}px ${Math.max(0,window.innerHeight-box.bottom)}px ${Math.max(0,safeLeft)}px)`;
    for(const button of document.querySelectorAll('.conversation-marker')){
      if(button.classList.contains('is-dragging'))continue;
      if(button._placement){
        let placement=button._placement,changed=false;
        const anchor=button._anchor?.isConnected?button._anchor.getBoundingClientRect():null;
        if(!Number.isFinite(placement.docLeft)){
          const bounds=markerBounds(button);
          const left=Number.isFinite(placement.left)?placement.left:bounds.left+placement.x*bounds.width;
          const top=Number.isFinite(placement.top)?placement.top:bounds.top+placement.y*bounds.height;
          placement={docLeft:left-box.left+viewport.scrollLeft,docTop:top-box.top+viewport.scrollTop};
          changed=true;
        }
        if(changed){
          button._placement=placement;
          try{localStorage.setItem(button._storageKey,JSON.stringify(placement));}catch{/* Continue with the in-memory position. */}
        }
        const left=placement.version===2&&anchor&&Number.isFinite(placement.anchorDx)?anchor.left+placement.anchorDx:box.left+placement.docLeft-viewport.scrollLeft;
        const top=placement.version===2&&anchor&&Number.isFinite(placement.anchorDy)?anchor.top+placement.anchorDy:box.top+placement.docTop-viewport.scrollTop;
        const anchored=button.classList.contains('is-document-anchored');
        button.style.left=(anchored?left-box.left+viewport.scrollLeft:left)+'px';
        button.style.top=(anchored?top-box.top+viewport.scrollTop:top)+'px';
        button.hidden=left+(button.offsetWidth||32)<=safeLeft||left>=box.right||top+(button.offsetHeight||32)<=safeTop||top>=box.bottom;
        continue;
      }
      const node=button._anchor,rect=node?.isConnected?node.getBoundingClientRect():null;
      const visible=rect&&rect.bottom>safeTop+50&&rect.top<box.bottom-50&&reader&&reader.width>0;
      button.hidden=!visible;
      if(visible){
        placeMarker(button,reader.left-4,Math.max(safeTop+4,Math.min(box.bottom-62,rect.top+8)));
      }
    }
  }
  function playbackError(current){
    if(player!==current)return;
    current.playing=false;current.button.classList.remove('is-playing');
    current.button.title='No se pudo reproducir la grabación. Tocá para reintentar.';
    current.button.setAttribute('aria-label',current.button.title);
    error(current.button.title);open(true);
  }
  function renderMarkers(){
    closeMarkerMenu();
    readerResize.disconnect();
    for(const orb of document.querySelectorAll('.conversation-marker .orb-visual'))orb._disposeOrb?.();
    for(const button of viewport.querySelectorAll(':scope > .conversation-marker'))button.remove();
    markerLayer.replaceChildren();if(!context?.reader)return;
    const mode=readingMode();
    if(player&&!history.recordings.some(item=>item.id===player.id&&recordingMode(item)===mode)){player.audio.pause();player=null;}
    for(const recording of history.recordings){
      if(!recording.complete||!recording.bytes||recordingMode(recording)!==mode)continue;
      const placement=savedPlacement(markerStorageKey(recording));
      if(placement?.reading_mode&&placement.reading_mode!==mode)continue;
      const node=placement?.version===2?placementAnchor(placement):findAnchor(recording);
      if(mode==='comments'&&!node&&(placement?.comment_id||recording.comment_id))continue;
      if(!node&&!placement)continue;
      const button=document.createElement('button');button.type='button';button.className='conversation-marker';
      button.dataset.recordingId=recording.id;
      button._anchor=node;button.innerHTML=`<span class="orb-visual" aria-hidden="true"></span><span class="conversation-marker-playing" aria-hidden="true">${window.ViewerIcons.icon('pause')}</span>`;
      button._storageKey=markerStorageKey(recording);button._placement=placement;
      if(player?.id===recording.id){player.button=button;button.classList.toggle('is-playing',!!player.playing);}
      button.title='Reproducir conversación guardada · arrastrá para mover';button.setAttribute('aria-label','Reproducir conversación guardada; arrastrar para mover');
      makeDraggable(button);
      button.addEventListener('contextmenu',event=>openMarkerMenu(event,button,recording));
      button.addEventListener('click',()=>{
        if(performance.now()<(button._draggedUntil||0))return;
        if(player?.id===recording.id){
          if(!player.audio.paused){player.audio.pause();return;}
          if(!player.audio.ended){const resumed=player;resumed.audio.play().catch(()=>playbackError(resumed));return;}
        }
        if(player){player.audio.pause();player.button.classList.remove('is-playing');}
        const audio=new Audio('/api/conversations/audio?'+new URLSearchParams({repo:context.repoId,path:context.path,id:recording.id}));
        const current={id:recording.id,audio,button,playing:false};player=current;
        const sync=playing=>{if(player!==current)return;current.playing=playing;current.button.classList.toggle('is-playing',playing);current.button.setAttribute('aria-pressed',String(playing));};
        audio.onplaying=()=>sync(true);
        audio.onwaiting=()=>sync(false);
        audio.onended=()=>sync(false);
        audio.onpause=()=>sync(false);
        audio.onerror=()=>{sync(false);playbackError(current);};
        audio.play().catch(()=>{sync(false);playbackError(current);});
      });
      markerLayer.append(button);
      window.ViewerOrb?.mount(button.querySelector('.orb-visual'));
      if(placement&&Number.isFinite(placement.docLeft)&&Number.isFinite(placement.docTop))anchorMarkerInDocument(button);
    }
    positionMarkers();
    readerResize.observe(context.reader);
    for(const button of document.querySelectorAll('.conversation-marker'))if(button._anchor)readerResize.observe(button._anchor);
  }
  deleteMarkerButton.addEventListener('click',async()=>{
    const target=markerMenuTarget;if(!target||!target.book)return;
    deleteMarkerButton.disabled=true;
    try{
      await call('delete',{id:target.recording.id},target.book);
      try{localStorage.removeItem(target.button._storageKey);}catch{/* The recording is still deleted. */}
      if(player?.id===target.recording.id){player.audio.pause();player=null;}
      if(context===target.book){
        history.recordings=history.recordings.filter(row=>row.id!==target.recording.id);
        target.button.querySelector('.orb-visual')?._disposeOrb?.();target.button.remove();
      }
      closeMarkerMenu();
    }catch(exc){if(markerMenuTarget===target){markerMenuError.textContent=exc.message;markerMenuError.hidden=false;}}
    finally{deleteMarkerButton.disabled=false;}
  });
  document.addEventListener('pointerdown',event=>{if(!markerMenu.hidden&&!markerMenu.contains(event.target))closeMarkerMenu();});
  document.addEventListener('keydown',event=>{if((event.key==='Escape'||window.ViewerShortcuts.key(event)==='t')&&!markerMenu.hidden)closeMarkerMenu();});
  toggle.addEventListener('click',()=>open(!panel.classList.contains('is-open')));
  tab?.addEventListener('click',()=>open(!panel.classList.contains('is-open')));
  byId('text-chat-close').addEventListener('click',()=>{open(false);(tab&&!tab.disabled?tab:toggle).focus();});
  function setExpanded(expanded){
    panel.style.removeProperty('width');
    panel.classList.toggle('is-expanded',expanded);
    const button=byId('text-chat-expand');button.innerHTML=window.ViewerIcons.icon(expanded?'compress':'expand','',expanded?'text-chat-horizontal-compress':'');
    button.title=expanded?'Reducir chat':'Ampliar chat';button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(expanded));
  }
  byId('text-chat-expand').addEventListener('click',()=>setExpanded(!panel.classList.contains('is-expanded')));
  byId('text-chat-new').addEventListener('click',async()=>{
    if(pending)return;
    const button=byId('text-chat-new'),book=context;button.disabled=true;
    try{const chat=await call('new',{},book);if(book!==context)return;history.chats.unshift(chat);activeId=chat.id;selectionContext=null;draftNewChat=false;draftPosition=null;byId('text-chat-input').value='';showThreads(false);render();error('');byId('text-chat-input').focus();}catch(exc){if(book===context)error(exc.message);}finally{if(book===context)button.disabled=false;}
  });
  byId('text-chat-history').addEventListener('click',()=>showThreads(!panel.classList.contains('is-history')));
  const form=byId('text-chat-form'),input=byId('text-chat-input');
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit();}});
  async function sendQuestion(message,{newChat=false,position=null}={}){
    message=message.trim();if(!message||!context||pending||loading)return;
    const firstDiscussQuestion=Boolean(selectionContext?.chatId===null&&draftNewChat);
    if(firstDiscussQuestion)setExpanded(true);
    prepareSound();
    const book=context,snapshot=position||!context.reader?null:window.Philosopher.capture();let responseArrived=false;
    const currentPending={message,newChat:newChat||draftNewChat||!selected()};pending=currentPending;
    input.disabled=true;byId('text-chat-send').disabled=true;byId('text-chat-new').disabled=true;byId('text-chat-history').disabled=true;showThreads(false);open(true);error('');render();
    try{
      if(currentPending.newChat){const selection=selectionContext?{quote:selectionContext.quote,prefix:selectionContext.prefix,suffix:selectionContext.suffix,...(selectionContext.parent_id?{parent_id:selectionContext.parent_id}:{})}:null;const chat=await call('new',selection?{selection}:{},book);if(book!==context)return;history.chats.unshift(chat);activeId=chat.id;if(selectionContext)selectionContext.chatId=chat.id;draftNewChat=false;draftPosition=null;currentPending.newChat=false;render();}
      const chatId=activeId;
      const chat=await call('message',{chat_id:chatId,message,position:position||snapshot?.position},book);
      if(book!==context)return;
      history.chats=history.chats.map(row=>row.id===chat.id?chat:row);if(input.value.trim()===message)input.value='';playAnswerSound();responseArrived=true;
    }catch(exc){if(book===context){if(!input.value.trim())input.value=message;error(exc.message);}}
    finally{if(pending===currentPending){pending=null;input.disabled=false;byId('text-chat-send').disabled=false;byId('text-chat-new').disabled=false;byId('text-chat-history').disabled=false;if(book===context){render(responseArrived?'response-start':'bottom');input.focus();}}}
  }
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(input.value.trim()==='/prince'){
      input.value='';error('');open(false);
      document.dispatchEvent(new CustomEvent('viewer:prince-open'));
      return;
    }
    void sendQuestion(input.value,{newChat:draftNewChat,position:draftPosition});
  });
  let selectionContext=null;
  window.ViewerTextChat={askSelection({text,position,repo,path,prefix='',suffix='',parent_id}){
    if(pending||!context||context.repoId!==repo||context.path!==path)return;
    selectionContext={repo,path,quote:text,prefix,suffix,...(parent_id?{parent_id}:{}),chatId:null};
    activeId=null;draftNewChat=true;draftPosition=position||null;
    byId('text-chat-selection').open=true;input.value='';showThreads(false);open(true);error('');render();
    focusComposerAtEnd();
    requestAnimationFrame(focusComposerAtEnd);
  }};
  document.addEventListener('keydown',e=>{
    if(window.ViewerShortcuts.key(e)!=='1'||window.ViewerShortcuts.typingOutsideEditor(e)||window.ViewerDialogs?.active()||!context)return;
    e.preventDefault();e.stopImmediatePropagation();open(!panel.classList.contains('is-open'));
  },true);
  function activateContext(book){
    context=book;toggle.disabled=false;if(tab)tab.disabled=false;
    panel.setAttribute('aria-label',book.reader?'Chat sobre este texto':'Chat de la materia o carrera');
    input.placeholder=book.reader?'Preguntá sobre el texto…':'Preguntá sobre tu materia o la carrera…';
    void load();
  }
  document.addEventListener('viewer:md-ready',e=>activateContext(e.detail));
  window.addEventListener('viewer:context-changed',e=>{
    const {repoId,path}=e.detail||{};if(!repoId)return;
    // Markdown readiness owns document chats, including legacy reader routes.
    if(context?.reader&&context.repoId===repoId&&context.path===path)return;
    if(context?.path==='__app__'&&context.repoId===repoId){context.section=path||'__home__';return;}
    activateContext({repoId,path:'__app__',section:path||'__home__',reader:null});
  });
  document.addEventListener('viewer:md-leave',()=>{requestEpoch++;context=null;selectionContext=null;history={chats:[],recordings:[]};activeId=null;draftNewChat=false;draftPosition=null;pending=null;input.value='';input.disabled=false;byId('text-chat-send').disabled=false;byId('text-chat-new').disabled=false;byId('text-chat-history').disabled=false;loading=false;toggle.disabled=true;if(tab)tab.disabled=true;open(false);showThreads(false);renderMarkers();if(player){player.audio.pause();player=null;}});
  document.addEventListener('viewer:conversation-saved',e=>{
    if(context?.repoId!==e.detail.repoId||context?.path!==e.detail.path)return;
    const recording=e.detail.recording;
    if(recording?.id&&recording.complete&&recording.bytes){
      history.recordings=[...history.recordings.filter(item=>item.id!==recording.id),recording];
      renderMarkers();
      return;
    }
    void load();
  });
  document.addEventListener('viewer:reading-view-changed',renderMarkers);
  viewport.addEventListener('scroll',()=>{closeMarkerMenu();positionMarkers();},{passive:true});window.addEventListener('resize',()=>{positionMarkers();if(panel.style.width)setWidth(panel.getBoundingClientRect().width,{persist:false});});
  viewport.addEventListener('transitionend',event=>{if(event.propertyName==='padding-left')positionMarkers();});
  new MutationObserver(positionMarkers).observe(document.body,{attributes:true,attributeFilter:['class']});
  new ResizeObserver(positionMarkers).observe(viewport);
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!panel.classList.contains('is-open')||window.ViewerDialogs?.active())return;
    event.preventDefault();event.stopImmediatePropagation();open(false);(tab&&!tab.disabled?tab:toggle).focus();
  },true);
  panel.inert=true;
})();
