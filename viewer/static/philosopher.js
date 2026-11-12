/* Conversar voice companion. The personal API key never enters the browser. */
(() => {
  'use strict';
  const viewport=document.getElementById('viewport');
  const toggle=document.getElementById('philosopher-toggle');
  let context=null, blocks=[], session=null, scrollTimer=0;
  const preferenceKey='uba-philosopher-settings';
  const modes=['subtitles','none','word'];
  const voices=['','cedar','marin','alloy','ash','ballad','coral','echo','sage','shimmer','verse'];
  let preferences={mode:'subtitles',voice:'',speed:'',style:''};
  try{
    const saved=JSON.parse(localStorage.getItem(preferenceKey)||'null');
    if(saved&&typeof saved==='object')preferences={
      mode:modes.includes(saved.mode)?saved.mode:'subtitles',voice:voices.includes(saved.voice)?saved.voice:'',
      speed:['','0.5','0.7','0.8','0.9','1','1.1','1.2'].includes(saved.speed)?saved.speed:'',
      style:typeof saved.style==='string'?saved.style.slice(0,1000):''};
  }catch{}
  function voicePreferences(){const result={};if(preferences.voice)result.voice=preferences.voice;if(preferences.speed)result.speed=Number(preferences.speed);if(preferences.style.trim())result.style=preferences.style.trim();return result;}
  const settingsForm=document.getElementById('philosopher-settings');
  for(const field of ['mode','voice','speed'])document.getElementById('philosopher-'+field).value=preferences[field];
  document.getElementById('philosopher-voice-style').value=preferences.style;
  function describeMode(){document.getElementById('philosopher-mode-description').textContent={
    subtitles:'Hasta dos líneas, con palabras sincronizadas con la voz y tiempo de lectura antes de cambiar la frase.',
    none:'La voz empieza sin esperar los subtítulos. Podés interrumpir a Conversar hablando para hacer otra pregunta. No se muestra texto.',
    word:'Se muestra únicamente la última palabra pronunciada, reemplazándola al llegar la siguiente. Usa la misma sincronización que las frases.'
  }[preferences.mode];}
  describeMode();
  settingsForm.addEventListener('submit',e=>e.preventDefault());
  settingsForm.addEventListener('input',()=>{
    preferences={mode:document.getElementById('philosopher-mode').value,voice:document.getElementById('philosopher-voice').value,
      speed:document.getElementById('philosopher-speed').value,style:document.getElementById('philosopher-voice-style').value};
    describeMode();
    try{localStorage.setItem(preferenceKey,JSON.stringify(preferences));}catch{}
  });
  // Styled selects dispatch change; native inputs dispatch input.
  settingsForm.addEventListener('change',()=>settingsForm.dispatchEvent(new Event('input')));
  document.addEventListener('DOMContentLoaded',()=>{for(const field of ['mode','voice','speed'])window.ViewerSelects?.enhance(document.getElementById('philosopher-'+field));});
  const host=document.createElement('section');
  host.id='philosopher';host.className='philosopher';host.hidden=true;host.dataset.readerUi='philosopher';host.setAttribute('aria-label','Conversar');
  host.innerHTML=`<canvas id="philosopher-border" aria-hidden="true"></canvas>
    <div class="philosopher-controls">
      <span id="philosopher-status" role="status" aria-live="polite"></span>
      <span id="philosopher-recording-status" role="status" hidden></span>
      <button id="philosopher-sound" type="button" class="icon-btn" aria-label="Escuchar Conversar" hidden>${window.ViewerIcons.icon("sound-high")}</button>
      <button id="philosopher-mute" type="button" class="icon-btn" aria-label="Silenciar micrófono" aria-pressed="false">${window.ViewerIcons.icon("microphone")}</button>
      <button id="philosopher-close" type="button" class="icon-btn" aria-label="Cerrar modo filosófico">${window.ViewerIcons.icon("xmark")}</button>
    </div>`;
  document.body.append(host);
  const subtitles=document.createElement('div');
  subtitles.id='philosopher-subtitles';subtitles.className='philosopher-subtitles';subtitles.hidden=true;subtitles.dataset.readerUi='philosopher-subtitles';
  subtitles.setAttribute('role','status');subtitles.setAttribute('aria-live','off');subtitles.setAttribute('aria-label','Subtítulos de Conversar');
  document.body.append(subtitles);
  const get=id=>document.getElementById('philosopher-'+id);
  const border=get('border'),borderMask=document.createElement('canvas');let borderFrame=0,cueContext=null;
  // Independent of the controls so the halo can fade out after the session closes.
  document.body.append(border);
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function cue(on){
    try{
      cueContext??=new AudioContext();void cueContext.resume();
      const start=cueContext.currentTime,notes=on?[523.25,783.99]:[587.33,392];
      notes.forEach((frequency,i)=>{
        const oscillator=cueContext.createOscillator(),gain=cueContext.createGain(),at=start+i*.095;
        oscillator.type='sine';oscillator.frequency.setValueAtTime(frequency,at);
        gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.045,at+.018);
        gain.gain.exponentialRampToValueAtTime(.001,at+.2);
        oscillator.connect(gain).connect(cueContext.destination);oscillator.start(at);oscillator.stop(at+.21);
        oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
      });
    }catch{}
  }
  function meter(s){
    const audio=s.voice.capture;if(!audio?.createMediaStreamSource)return;
    s.meterSource=audio.createMediaStreamSource(s.stream);
    s.meter=audio.createAnalyser();s.meter.fftSize=1024;
    s.meterSink=audio.createGain();s.meterSink.gain.value=0;
    s.meterSource.connect(s.meter);s.meter.connect(s.meterSink);s.meterSink.connect(audio.destination);
    s.meterSamples=new Uint8Array(s.meter.fftSize);
  }
  function drawBorder(s){
    if(session!==s||host.hidden)return;
    const width=window.innerWidth,height=window.innerHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(border.width!==Math.round(width*dpr)||border.height!==Math.round(height*dpr)){
      border.width=Math.round(width*dpr);border.height=Math.round(height*dpr);
      borderMask.width=border.width;borderMask.height=border.height;
    }
    const ctx=border.getContext('2d');if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    let level=0;
    if(s.meter&&s.ready&&!s.muted&&!document.hidden&&!window.ViewerDialogs?.active()&&s.stream?.getAudioTracks().some(track=>track.enabled)){
      s.meter.getByteTimeDomainData(s.meterSamples);
      let energy=0;for(const sample of s.meterSamples){const value=(sample-128)/128;energy+=value*value;}
      level=Math.min(1,Math.sqrt(energy/s.meterSamples.length)*8);
    }
    level=Math.max(level,s.voice?.outputLevel?.()||0);
    level=level<.04?0:Math.sqrt(level);
    s.borderLevel=(s.borderLevel||0)+(level-(s.borderLevel||0))*(level>(s.borderLevel||0) ? .28 : .11);
    // Local rendering inspired by Skiper's Apple AI gradient preview; no Pro source.
    const glow=Math.min(24,Math.min(width,height)*.045);
    const thickness=Math.min(16,Math.min(width,height)*.027)+(reducedMotion.matches?0:5*(s.borderLevel||0));
    const angle=reducedMotion.matches?-.6:performance.now()*.00035;
    const color=ctx.createConicGradient(angle,width/2,height/2);
    const colors=['#f5a477','#ed72a8','#b27df5','#6e9df4','#79caf1','#f5a477'];
    colors.forEach((value,i)=>color.addColorStop(i/(colors.length-1),value));
    ctx.fillStyle=color;ctx.fillRect(0,0,width,height);
    const mask=borderMask.getContext('2d');if(!mask)return;
    mask.setTransform(dpr,0,0,dpr,0,0);mask.clearRect(0,0,width,height);
    const b=thickness,radius=Math.min(28,width/7,height/7);
    // A blurred continuous cutout keeps the middle clear and the corners seamless.
    mask.fillStyle='#fff';mask.fillRect(0,0,width,height);
    mask.globalCompositeOperation='destination-out';mask.filter=`blur(${glow}px)`;
    mask.beginPath();mask.roundRect(b,b,width-2*b,height-2*b,radius);
    mask.closePath();mask.fill();mask.filter='none';mask.globalCompositeOperation='source-over';
    ctx.globalCompositeOperation='destination-in';ctx.drawImage(borderMask,0,0,width,height);
    ctx.globalCompositeOperation='source-over';
    if(!reducedMotion.matches)borderFrame=requestAnimationFrame(()=>drawBorder(s));
  }
  const text=node=>{
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let value='';
    while(walker.nextNode())if(!walker.currentNode.parentElement?.closest('[data-reader-ui]:not([data-reader-ui="comments"]),[data-concept-ui],.comments-summary-quote,.katex-html,script,style'))value+=walker.currentNode.data;
    return value.replace(/\s+/g,' ').trim();
  };
  function available(){return Boolean(context?.reader?.isConnected);}
  function sync(){
    toggle.disabled=!available();toggle.setAttribute('aria-pressed',String(Boolean(session)));
    toggle.title=session?'Cerrar conversación':'Conversar';
    toggle.setAttribute('aria-label',session?'Cerrar conversación':'Conversar');
    border.classList.toggle('is-active',Boolean(session));
    get('mute').disabled=!session?.ready;
  }
  function status(label,state='listening'){const node=get('status');if(node.textContent!==label)node.textContent=label;if(host.dataset.state!==state)host.dataset.state=state;}
  function positionSubtitles(){
    const vp=viewport.getBoundingClientRect(),style=getComputedStyle(viewport);
    const reader=context?.reader?.getBoundingClientRect();
    const start=Math.max(0,vp.left+(parseFloat(style.paddingLeft)||0),reader?.left??vp.left);
    const end=Math.min(window.innerWidth,vp.right-(parseFloat(style.paddingRight)||0),reader?.right??vp.right);
    const width=Math.max(0,end-start);
    subtitles.style.left=`${start+width/2}px`;
    const nextWidth=`${Math.min(width,1248)}px`;
    subtitles.style.width=nextWidth;
    subtitles.style.paddingInline=`${Math.min(64,width*.08)}px`;
  }
  function showSubtitles(s,words){
    if(session!==s)return;
    if(s.voice.paused){subtitles.hidden=true;return;}
    if(words.length)s.subtitleWords=words;
    s.subtitleEnded=!words.length;
    renderSubtitles(s);
  }
  function renderSubtitles(s){
    clearTimeout(s.subtitleTimer);
    if(session!==s||s.voice.paused)return;
    const now=s.voice.clock(),words=s.subtitleWords||[];
    if(s.mode==='none'){subtitles.textContent='';subtitles.hidden=true;return;}
    if(s.mode==='word'){
      const word=words.at(-1)||'';
      if(word!==subtitles.textContent){subtitles.textContent=word;s.subtitleLastAdded=now;}
      positionSubtitles();subtitles.hidden=!word;
      if(s.subtitleEnded&&word){
        if(now-s.subtitleLastAdded>=1){s.subtitleWords=[];subtitles.textContent='';subtitles.hidden=true;}
        else s.subtitleTimer=setTimeout(()=>renderSubtitles(s),40);
      }
      return;
    }
    s.subtitleCursor??=0;s.subtitleFrame??=[];
    positionSubtitles();subtitles.hidden=false;
    const lineHeight=parseFloat(getComputedStyle(subtitles).lineHeight);
    while(s.subtitleCursor<words.length){
      const word=words[s.subtitleCursor],last=s.subtitleFrame.at(-1);
      subtitles.textContent=[...s.subtitleFrame,word].join(' ');
      const boundary=last&&(/[.!?…][”"')]*$/.test(last)||subtitles.scrollHeight>lineHeight*2+2);
      if(boundary){
        // Every word in the old frame, including the last one, gets a full second.
        if(now-s.subtitleLastAdded<1)break;
        s.subtitleFrame=[];
      }
      s.subtitleFrame.push(word);s.subtitleCursor++;s.subtitleLastAdded=now;
    }
    subtitles.textContent=s.subtitleFrame.join(' ');subtitles.hidden=!s.subtitleFrame.length;
    const pending=s.subtitleCursor<words.length;
    if(s.subtitleEnded&&!pending&&now-(s.subtitleLastAdded??-Infinity)>=1){
      s.subtitleFrame=[];subtitles.textContent='';subtitles.hidden=true;return;
    }
    if(pending||s.subtitleEnded)s.subtitleTimer=setTimeout(()=>renderSubtitles(s),40);
  }
  function clearSubtitles(s){
    clearTimeout(s?.subtitleTimer);
    if(s){s.subtitleWords=[];s.subtitleCursor=0;s.subtitleFrame=[];s.subtitleLastAdded=null;s.subtitleEnded=false;s.subtitleResponseId=null;s.subtitleItemId=null;s.subtitleContentIndex=0;}
    subtitles.textContent='';subtitles.hidden=true;
  }
  function rebuild(){
    blocks=[];if(!available())return;
    let page=null, outline={};
    const commentsOnly=Boolean(context.reader.querySelector('.comments-summary'));
    const selector=commentsOnly?'.comments-summary-segment > div':'h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,table';
    for(const node of context.reader.querySelectorAll(selector)){
      if(commentsOnly ? !node.closest('.comments-summary-segment') : node.closest('[data-reader-ui],[data-concept-ui]'))continue;
      if(node.closest('[hidden],details:not([open])'))continue;
      const parent=node.parentElement?.closest(selector);if(parent&&context.reader.contains(parent))continue;
      if(commentsOnly){
        const segment=node.closest('.comments-summary-segment');
        const anchor=segment?.querySelector('.comments-summary-quote')?.textContent?.replace(/\s+/g,' ').trim() || text(node);
        if(anchor)blocks.push({node,page:null,section:'',sourceAnchor:anchor,commentId:segment.dataset.annId});
        continue;
      }
      if(node.matches('.ocr-page')){const number=parseInt(node.textContent,10);if(Number.isFinite(number))page=number;continue;}
      if(/^H[1-6]$/.test(node.tagName)){const level=Number(node.tagName[1]);outline=Object.fromEntries(Object.entries(outline).filter(([key])=>Number(key)<level));outline[level]=text(node);}
      blocks.push({node,page,section:Object.values(outline).join(' › ')});
    }
  }
  function capture(){
    if(!available())throw Error('Abrí un libro Markdown para usar Conversar.');
    if(!blocks.length)rebuild();if(!blocks.length)throw Error('No hay un pasaje de texto disponible.');
    const vp=viewport.getBoundingClientRect(),focus=vp.top+Math.min(160,vp.height*.22);
    let lo=0,hi=blocks.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(blocks[mid].node.getBoundingClientRect().bottom<=focus)lo=mid+1;else hi=mid;}
    let index=Math.min(lo,blocks.length-1),selection='';
    const selected=window.getSelection();
    if(selected&&!selected.isCollapsed&&context.reader.contains(selected.anchorNode)&&context.reader.contains(selected.focusNode)){
      selection=selected.toString().slice(0,4000);const element=selected.anchorNode.nodeType===Node.ELEMENT_NODE?selected.anchorNode:selected.anchorNode.parentElement;
      const selectedIndex=blocks.findIndex(block=>block.node===element||block.node.contains(element));if(selectedIndex>=0)index=selectedIndex;
    }
    const block=blocks[index];let anchor=block.sourceAnchor||text(block.node);
    if(anchor.length>2000){
      const rect=block.node.getBoundingClientRect(),x=Math.max(vp.left+10,Math.min(vp.right-10,rect.left+80));
      const caret=document.caretRangeFromPoint?.(x,focus);
      if(caret&&block.node.contains(caret.startContainer)){
        const before=document.createRange();before.selectNodeContents(block.node);before.setEnd(caret.startContainer,caret.startOffset);
        const offset=before.toString().replace(/\s+/g,' ').length;anchor=anchor.slice(Math.max(0,offset-150));
      }
    }
    return {repo:context.repoId,path:context.path,voice_settings:session?.voiceSettings||voicePreferences(),conversation_mode:preferences.mode,position:{anchor:anchor.slice(0,900),selection,page:block.page,section:block.section.slice(0,1500),ordinal:index,reading_mode:block.sourceAnchor!==undefined?'comments':'text',comment_id:block.commentId||null}};
  }
  async function api(route,body,s,signal=s?.abort.signal){
    const response=await fetch('/api/philosopher/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
    const value=await response.json();if(!response.ok)throw Error(value.error||'No se pudo completar la conversación.');return value;
  }
  function recordingRequest(route,body){
    return fetch('/api/conversations/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(async response=>{
      if(!response.headers.get('Content-Type')?.toLowerCase().includes('application/json')){
        throw Error('El servidor del viewer está desactualizado. Reinicialo y recargá esta página.');
      }
      const value=await response.json();if(!response.ok)throw Error(value.error||'No se pudo guardar la grabación.');return value;
    });
  }
  async function beginRecording(s){
    if(session!==s)return;
    const indicator=get('recording-status');
    const warning=reason=>{indicator.textContent=reason?.message?.includes('desactualizado')?'Grabación no disponible · reiniciá el viewer':reason?.message||'Grabación no disponible';indicator.title=reason?.message||'';indicator.dataset.error='true';indicator.hidden=false;};
    if(!window.MediaRecorder||!s.voice?.recordingSink){warning();return;}
    const mime=['audio/webm;codecs=opus','audio/webm'].find(type=>MediaRecorder.isTypeSupported(type));
    if(!mime){warning();return;}
    const book={repo:s.book.repo,path:s.book.path};
    try{
      await recordingRequest('start',{...book,id:s.id,anchor:s.book.position.anchor,page:s.book.position.page,
        section:s.book.position.section,ordinal:s.book.position.ordinal,reading_mode:s.book.position.reading_mode,comment_id:s.book.position.comment_id,created_at:new Date().toISOString(),mime});
      if(session!==s){await recordingRequest('finish',{...book,id:s.id});return;}
      const mix=s.voice.output.createMediaStreamDestination();
      s.recordingMic=s.voice.output.createMediaStreamSource(s.stream);
      s.recordingMic.connect(mix);
      s.recordingVoice=s.voice.output.createMediaStreamSource(s.voice.recordingSink.stream);
      s.recordingVoice.connect(mix);
      // One mixed track contains the microphone and the scheduled assistant
      // voice; silent intervals remain in their original chronological place.
      // Spoken conversation does not need the browser's often generous default
      // bitrate. Keep Opus and the mixed stereo track, but cap new recordings
      // conservatively so voice remains clear while files are substantially smaller.
      const recorder=new MediaRecorder(mix.stream,{mimeType:mime,audioBitsPerSecond:64000});
      s.recording={recorder,queue:Promise.resolve(),index:0,book};
      recorder.ondataavailable=e=>{
        if(!e.data.size)return;
        const index=s.recording.index++;
        s.recording.queue=s.recording.queue.then(()=>fetch('/api/conversations/chunk?'+new URLSearchParams({...book,id:s.id,index}),
          {method:'POST',headers:{'Content-Type':'application/octet-stream'},body:e.data})).then(async response=>{
          if(!response.ok)throw Error((await response.json()).error||'No se pudo guardar el audio.');
        }).catch(error=>{s.recording.failed=true;console.error('Conversar: grabación',error);warning();});
      };
      recorder.start(2000);
      indicator.textContent='● Grabando';indicator.dataset.error='false';indicator.hidden=false;
    }catch(error){console.error('Conversar: grabación',error);if(session===s)warning(error);}
  }
  function endRecording(s){
    const recording=s.recording;if(!recording)return;
    recording.recorder.onstop=()=>{
      void recording.queue.then(()=>{
        if(recording.failed)throw Error('La grabación quedó incompleta.');
        return recordingRequest('finish',{...recording.book,id:s.id});
      }).then(savedRecording=>{
        document.dispatchEvent(new CustomEvent('viewer:conversation-saved',{detail:{repoId:recording.book.repo,path:recording.book.path,recording:savedRecording}}));
      }).catch(error=>console.error('Conversar: grabación',error));
      s.recordingMic?.disconnect();
      s.recordingVoice?.disconnect();
    };
    if(recording.recorder.state!=='inactive')recording.recorder.stop();
  }
  function send(s,value){if(session!==s||s.dc?.readyState!=='open')return false;s.dc.send(JSON.stringify(value));return true;}
  function microphone(s){
    if(session!==s)return;
    const suspended=document.hidden||Boolean(window.ViewerDialogs?.active());
    for(const track of s.stream?.getAudioTracks()||[])track.enabled=s.ready&&!s.muted&&!suspended&&(!s.responding||s.mode==='none');
    s.voice?.pause(suspended);host.inert=suspended;
    get('mute').setAttribute('aria-pressed',String(s.muted));get('mute').setAttribute('aria-label',s.muted?'Activar micrófono':'Silenciar micrófono');get('mute').innerHTML=window.ViewerIcons.icon(s.muted?'sound-off':'microphone');
    if(s.ready&&!s.responding&&!s.speaking)status(suspended?'En pausa':s.muted?'Micrófono silenciado':'Podés preguntar',suspended?'paused':s.muted?'muted':'ready');
  }
  function release(s){
    endRecording(s);
    clearSubtitles(s);
    cancelAnimationFrame(borderFrame);borderFrame=0;
    s.meterSource?.disconnect();s.meter?.disconnect();s.meterSink?.disconnect();
    s.abort.abort();clearTimeout(s.watchdog);clearTimeout(s.turnWatchdog);clearTimeout(s.disconnectTimer);
    s.stream?.getTracks().forEach(track=>track.stop());s.dc?.close();s.pc?.close();s.voice?.close();
    if(s.connectRequested)fetch('/api/philosopher/stop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:s.id}),keepalive:true}).catch(()=>{});
  }
  function stop(withCue=false){const old=session;session=null;clearTimeout(scrollTimer);if(old){if(withCue)cue(false);release(old);}host.hidden=true;sync();}
  function fail(s,error){
    if(session!==s)return;session=null;release(s);const message=error.name==='NotAllowedError'?'Permití el micrófono y volvé a activar Conversar desde el header.':(error.message||'Se perdió la conversación. Volvé a activarla desde el header.').replace(/Sócrates|Socrates/g,'Conversar');status(message,'error');
    host.hidden=false;sync();
  }
  function watchTurn(s){
    clearTimeout(s.turnWatchdog);
    const progress=()=>s.voice?.progress?.()||{received:0,heard:s.voice?.heardMs?.()||0};
    let previous=progress(),lastActivity=performance.now();
    const check=()=>{
      if(session!==s||!s.responding)return;
      const now=performance.now(),current=progress();
      // Bound stalled turns, not the duration of a voice that is still arriving
      // or being heard. Silent capture frames do not count as activity.
      if(s.voice?.paused||current.received!==previous.received||current.heard!==previous.heard){lastActivity=now;previous=current;}
      if(now-lastActivity>=45000){
        fail(s,Error(s.playbackStarted?'La voz de Conversar dejó de avanzar. Volvé a activarlo y repetí la pregunta.':'Conversar no pudo preparar la voz a tiempo. Volvé a activarlo y repetí la pregunta.'));
        return;
      }
      s.turnWatchdog=setTimeout(check,Math.min(5000,45000-(now-lastActivity)));
    };
    s.turnWatchdog=setTimeout(check,5000);
  }
  function requestResponse(s){
    s.mode=preferences.mode;s.responding=true;microphone(s);watchTurn(s);status('Σκέφτομαι…','thinking');
    if(!send(s,{type:'response.create'}))fail(s,Error('La conexión de Conversar no está lista. Volvé a activarlo.'));
  }
  function interruptResponse(s){
    const id=s.subtitleResponseId;
    s.ignoredResponses??=new Set();if(id)s.ignoredResponses.add(id);
    while(s.ignoredResponses.size>32)s.ignoredResponses.delete(s.ignoredResponses.values().next().value);
    s.turnEpoch=(s.turnEpoch||0)+1;clearTimeout(s.turnWatchdog);
    s.voice.cancel();clearSubtitles(s);s.responding=false;s.hasResponseAudio=false;
    send(s,{type:'response.cancel',...(id?{response_id:id}:{})});
    // WebRTC clear also truncates the unplayed server-side answer in history.
    send(s,{type:'output_audio_buffer.clear'});
  }
  function update(s,snapshot,respond=false){
    const epoch=s.turnEpoch||0;
    // Serialize context updates and replies: a late scroll fetch cannot overwrite
    // the passage captured at speech-start before its response is requested.
    s.queue=s.queue.then(async()=>{
      if(session!==s||respond&&epoch!==(s.turnEpoch||0))return;
      const signature=JSON.stringify(snapshot);
      if(signature!==s.signature){const located=await api('context',snapshot,s);if(session!==s||respond&&epoch!==(s.turnEpoch||0))return;
        send(s,{type:'session.update',session:{type:'realtime',instructions:located.instructions}});s.signature=signature;}
      if(respond&&session===s){requestResponse(s);}
    }).catch(error=>{if(session===s&&error.name!=='AbortError')fail(s,error);});
    return s.queue;
  }
  async function tool(s,item){
    if(item.name!=='buscar_en_libro')return;
    const epoch=s.turnEpoch||0;
    try{const args=JSON.parse(item.arguments);const result=await api('search',{repo:s.book.repo,path:s.book.path,query:args.query},s);if(session!==s||epoch!==(s.turnEpoch||0))return;
      send(s,{type:'conversation.item.create',item:{type:'function_call_output',call_id:item.call_id,output:JSON.stringify(result)}});requestResponse(s);
    }catch(error){if(session!==s||epoch!==(s.turnEpoch||0))return;send(s,{type:'conversation.item.create',item:{type:'function_call_output',call_id:item.call_id,output:JSON.stringify({error:error.message})}});requestResponse(s);}
  }
  function event(s,data){
    if(session!==s)return;
    const responseId=data.response_id||data.response?.id;
    if(responseId&&s.ignoredResponses?.has(responseId))return;
    if((data.type.startsWith('response.output_')||data.type.startsWith('output_audio_buffer.'))&&data.response_id&&s.subtitleResponseId&&data.response_id!==s.subtitleResponseId)return;
    if(data.type==='response.done'&&data.response?.id&&s.subtitleResponseId&&data.response.id!==s.subtitleResponseId)return;
    switch(data.type){
      case 'input_audio_buffer.speech_started':
        if(s.responding){if(s.mode!=='none')return;interruptResponse(s);}
        s.voice.cancel();clearSubtitles(s);s.speaking=true;s.responding=false;microphone(s);status('Te escucho…','listening');s.turn=capture();break;
      case 'input_audio_buffer.speech_stopped':
        s.speaking=false;break;
      case 'input_audio_buffer.committed':
        if(s.responding)return;
        {const turn=s.turn||capture();s.turn=null;s.speaking=false;s.responding=true;s.toolRounds=0;watchTurn(s);microphone(s);status('Σκέφτομαι…','thinking');update(s,turn,true);}break;
      case 'conversation.item.input_audio_transcription.completed':break;
      case 'conversation.item.input_audio_transcription.failed':break;
      case 'response.created':
        if(s.speaking&&s.mode==='none'){s.subtitleResponseId=data.response?.id||null;interruptResponse(s);return;}
        s.voice.cancel();clearSubtitles(s);s.mode=preferences.mode;s.voice.mode=s.mode;subtitles.dataset.mode=s.mode;s.subtitleResponseId=data.response?.id||null;s.hasResponseAudio=false;s.playbackStarted=false;
        s.responding=true;watchTurn(s);microphone(s);status('Σκέφτομαι…','thinking');break;
      case 'response.output_item.added':
        if(data.item?.type==='message')s.subtitleItemId=data.item.id;break;
      case 'response.output_audio_transcript.delta':
      case 'response.output_audio_transcript.done':
        s.subtitleItemId=data.item_id||s.subtitleItemId;s.subtitleContentIndex=data.content_index||0;break;
      case 'output_audio_buffer.started':s.hasResponseAudio=true;s.voice.begin();watchTurn(s);status('Preparando voz…','thinking');break;
      case 'output_audio_buffer.stopped':s.voice.finish();break;
      case 'output_audio_buffer.cleared':s.voice.cancel();clearSubtitles(s);s.responding=false;clearTimeout(s.turnWatchdog);microphone(s);break;
      case 'response.done':
        if(data.response?.status==='incomplete'){fail(s,Error(data.response.status_details?.reason==='max_output_tokens'?'La voz alcanzó el límite de la respuesta. Volvé a activar Conversar y pedí una explicación más breve.':'OpenAI no completó la respuesta. Volvé a activar Conversar.'));return;}
        if(data.response?.status==='failed'){fail(s,Error('OpenAI no pudo generar la respuesta. Reactivá Conversar desde el header.'));return;}
        if(data.response?.status==='cancelled'){fail(s,Error('La respuesta fue cancelada antes de terminar. Volvé a activar Conversar.'));return;}
        {const calls=(data.response?.output||[]).filter(item=>item.type==='function_call');
          if(calls.length){
            if((s.toolRounds=(s.toolRounds||0)+1)>3){fail(s,Error('Conversar no pudo resolver la búsqueda en el libro. Volvé a preguntar con una referencia más concreta.'));return;}
            for(const item of calls)void tool(s,item);
          }else if(!s.hasResponseAudio){fail(s,Error('Conversar terminó el turno sin generar voz. Volvé a activarlo y repetí la pregunta.'));return;}
        }

        break;
      case 'error':
        if(data.error?.code==='response_cancel_not_active'||(s.truncateEventId&&data.error?.event_id===s.truncateEventId))return;
        fail(s,Error('La conversación encontró un error de OpenAI. Reactivá Conversar desde el header.'));break;
    }
  }
  async function start(){
    if(!available())return;
    stop();cue(true);get('sound').hidden=true;
    get('recording-status').hidden=true;
    host.hidden=false;status('Σκέφτομαι…','connecting');
    const s={id:crypto.randomUUID(),abort:new AbortController(),ready:false,muted:false,mode:preferences.mode,voiceSettings:voicePreferences(),queue:Promise.resolve()};session=s;sync();drawBorder(s);
    try{
      subtitles.dataset.mode=s.mode;
      s.voice=new window.PhilosopherVoice({mode:s.mode,
        align:(body,signal)=>api('align',{...body,session_id:s.id},s,signal),
        onCaption:words=>showSubtitles(s,words),
        onState:state=>{if(session===s&&!s.speaking){if((state==='speaking'||state==='uncaptioned')&&!s.playbackStarted){s.playbackStarted=true;watchTurn(s);}status(state==='speaking'?(s.mode==='none'?'Habla · podés interrumpir':'Conversar habla…'):state==='uncaptioned'?'Conversar habla (sin subtítulos)':s.hasResponseAudio?'Preparando voz…':'Σκέφτομαι…',state==='speaking'?'speaking':'thinking');}},
        onEnd:()=>{if(session!==s)return;s.responding=false;clearTimeout(s.turnWatchdog);microphone(s);},
        onError:error=>fail(s,error)
      });
    }catch(error){fail(s,error);return;}

    try{
      if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('Este navegador no permite conversación por voz. Usá Chrome con el viewer local.');
      window.ReadAloud?.pause();rebuild();s.book=capture();
      s.watchdog=setTimeout(()=>fail(s,Error('La conexión tardó demasiado. Volvé a conectar.')),45000);
      s.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(session!==s){s.stream.getTracks().forEach(track=>track.stop());return;}
      s.stream.getAudioTracks().forEach(track=>track.enabled=false);
      await s.voice.ready;if(session!==s)return;
      meter(s);
      s.pc=new RTCPeerConnection();
      s.pc.ontrack=e=>{if(session!==s)return;void s.voice.attach(e.streams[0]||new MediaStream([e.track])).catch(error=>fail(s,error));};
      s.pc.onconnectionstatechange=()=>{
        if(session!==s)return;
        if(['failed','closed'].includes(s.pc.connectionState))fail(s,Error('Se perdió la conexión de voz. Volvé a conectar.'));
        else if(s.pc.connectionState==='disconnected')s.disconnectTimer=setTimeout(()=>{if(session===s&&s.pc.connectionState==='disconnected')fail(s,Error('Se perdió la conexión de voz.'));},8000);
        else clearTimeout(s.disconnectTimer);
      };
      s.stream.getAudioTracks().forEach(track=>s.pc.addTrack(track,s.stream));
      s.dc=s.pc.createDataChannel('oai-events');
      s.dc.onopen=()=>{if(session!==s)return;clearTimeout(s.watchdog);s.ready=true;sync();microphone(s);void beginRecording(s);};
      s.dc.onclose=()=>{if(session===s)fail(s,Error('La conversación terminó. Volvé a conectar.'));};
      s.dc.onmessage=e=>{try{event(s,JSON.parse(e.data));}catch(error){if(session===s)fail(s,error);}};
      const offer=await s.pc.createOffer();if(session!==s)return;await s.pc.setLocalDescription(offer);if(session!==s)return;
      s.connectRequested=true;
      const answer=await api('connect',{...s.book,session_id:s.id,sdp:offer.sdp},s);if(session!==s)return;
      s.signature=JSON.stringify(s.book);await s.pc.setRemoteDescription({type:'answer',sdp:answer.sdp});
    }catch(error){if(session===s&&error.name!=='AbortError')fail(s,error);}
  }
  function schedule(){
    if(!session?.ready)return;clearTimeout(scrollTimer);
    scrollTimer=setTimeout(()=>{const s=session;if(!s?.ready)return;try{const snapshot=capture();if(!s.speaking&&!s.responding){update(s,snapshot);}}catch(error){fail(s,error);}},350);
  }
  toggle.addEventListener('click',()=>session?stop(true):void start());
  get('close').addEventListener('click',()=>stop(true));
  get('mute').addEventListener('click',()=>{const s=session;if(!s?.ready)return;s.muted=!s.muted;microphone(s);});
  get('sound').addEventListener('click',()=>{const s=session;if(s)s.voice.output.resume().then(()=>get('sound').hidden=true).catch(()=>status('El navegador bloqueó la voz. Revisá los permisos de sonido.','error'));});
  document.addEventListener('keydown',e=>{
    if(window.ViewerShortcuts.key(e)!=='`'||window.ViewerShortcuts.typingOutsideEditor(e)||window.ViewerDialogs?.active())return;
    e.preventDefault();e.stopImmediatePropagation();if(session)stop(true);else void start();
  },true);
  document.addEventListener('viewer:md-ready',e=>{stop();context=e.detail;blocks=[];sync();});
  document.addEventListener('viewer:md-leave',()=>{stop();context=null;blocks=[];sync();});
  document.addEventListener('viewer:reading-view-changed',()=>{if(!available())stop();blocks=[];sync();});
  document.addEventListener('viewer:audio-starting',()=>stop());
  viewport.addEventListener('scroll',schedule,{passive:true});viewport.addEventListener('toggle',()=>{if(session){rebuild();schedule();}},true);
  function refreshBorder(){cancelAnimationFrame(borderFrame);borderFrame=0;if(session)drawBorder(session);}
  reducedMotion.addEventListener('change',refreshBorder);
  window.addEventListener('resize',()=>{positionSubtitles();schedule();if(reducedMotion.matches)refreshBorder();});window.addEventListener('pagehide',()=>stop());
  document.addEventListener('visibilitychange',()=>{if(session)microphone(session);});
  new MutationObserver(()=>queueMicrotask(()=>{if(session){microphone(session);positionSubtitles();}})).observe(document.body,{attributes:true,attributeFilter:['hidden','open','class'],subtree:true});
  new ResizeObserver(()=>{if(session)positionSubtitles();}).observe(viewport);
  window.Philosopher={stop,isEnabled:()=>Boolean(session),capture};
  sync();
})();
