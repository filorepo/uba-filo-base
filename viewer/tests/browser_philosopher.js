// Isolated browser, in-memory book, microphone/WebRTC/OpenAI mocked. No paid calls or writes.
async page => {
  const checks=[],errors=[],requests=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  page.setDefaultTimeout(8000);await page.setViewportSize({width:1400,height:950});
  const path='bibliografia/socrates-fixture.md';
  const markdown='# República\n\n'+Array.from({length:120},(_,i)=>`## Libro ${i+1}\n\n<p class="ocr-page">${i+1}</p>\n\nPasaje ${i+1}: La idea del bien y la educación. `+'Un argumento para examinar juntos. '.repeat(18)).join('\n\n');
  await page.addInitScript(()=>{
    window.rtcLog=[];window.micTracks=[];window.peers=[];
    const stream=()=>{const track={enabled:true,stopped:false,stop(){this.stopped=true;}};window.micTracks.push(track);return {getTracks:()=>[track],getAudioTracks:()=>[track]};};
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
      if(window.micError)throw new DOMException('Denied','NotAllowedError');
      if(window.delayMic)return await new Promise(resolve=>window.resolveMic=()=>resolve(stream()));
      return stream();
    }});
    window.RTCPeerConnection=class {
      constructor(){this.connectionState='new';window.peers.push(this);}
      addTrack(){}
      createDataChannel(){this.dc={readyState:'connecting',send:value=>window.rtcLog.push(JSON.parse(value)),close:()=>{this.dc.readyState='closed';this.dc.onclose?.();}};return this.dc;}
      async createOffer(){return {type:'offer',sdp:'v=0\r\na=fixture'};}
      async setLocalDescription(value){this.localDescription=value;}
      async setRemoteDescription(){this.connectionState='connected';this.dc.readyState='open';this.dc.onopen?.();}
      close(){this.connectionState='closed';this.onconnectionstatechange?.();}
    };
    window.rtcEvent=data=>window.peers.at(-1).dc.onmessage({data:JSON.stringify(data)});
  });
  const handler=async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==='/philosopher_audio.js')return route.fulfill({contentType:'application/javascript',body:`window.PhilosopherVoice=class {
      constructor(hooks){this.hooks=hooks;this.mode=hooks.mode;this.ready=Promise.resolve();window.voiceAudio=this;this.output={resume:async()=>{}};}
      clock(){return performance.now()/1000;}
      pause(value){this.paused=value;}
      cancel(){this.hooks.onCaption([]);}
      begin(){this.cancel();}
      finish(){this.hooks.onCaption([]);this.hooks.onEnd();}
      heardMs(){return 0;}
      close(){this.closed=true;this.cancel();}
    };`});
    if(url.pathname.startsWith('/api/philosopher/')){
      const body=req.postDataJSON(),name=url.pathname.split('/').at(-1);requests.push({name,body});
      if(name==='stop')return route.fulfill({json:{closed:true}});
      if(name==='search')return route.fulfill({json:{book:'República',hits:[{page:120,section:'Libro 120',passage:'La educación al final del libro.'}]}});
      const context={book:'República',section:body.position.section,page:body.position.page,exact:true,passage:body.position.anchor};
      if(name==='connect')return route.fulfill({json:{sdp:'v=0\r\na=answer',session_id:body.session_id,context}});
      return route.fulfill({json:{context,instructions:'Contexto verificado: '+body.position.anchor}});
    }
    if(req.method()!=='GET')return route.abort();
    if(url.pathname==='/api/file'&&url.searchParams.get('path')===path)return route.fulfill({json:{content:markdown}});
    if(url.pathname==='/api/annotations'&&url.searchParams.get('path')===path)return route.fulfill({json:{annotations:[],revision:'fixture',version:2}});
    return route.continue();
  };
  const pageError=error=>errors.push(error.message);
  page.on('pageerror',pageError);await page.route('**/api/**',handler);await page.route('**/philosopher_audio.js*',handler);
  const connected=()=>page.waitForFunction(()=>document.querySelector('#philosopher-status').textContent==='Podés preguntar');
  try{
    await page.goto('http://127.0.0.1:8765/?socrates-qa='+Date.now()+'#/12001/'+path);
    await page.evaluate(()=>localStorage.removeItem('uba-philosopher-settings'));await page.reload();
    await page.waitForFunction(()=>!document.querySelector('#philosopher-toggle').disabled);
    check(await page.evaluate(()=>document.querySelector('#philosopher-toggle').nextElementSibling.id==='text-chat-toggle'&&document.querySelector('#text-chat-toggle').nextElementSibling.id==='read-aloud-toggle'),'Chat sits between Conversar and narration');
    await page.evaluate(()=>{window.pauseCount=0;const original=ReadAloud.pause;ReadAloud.pause=()=>{pauseCount++;original();};});
    await page.keyboard.press('Alt+`');await connected();
    check(await page.evaluate(()=>Philosopher.isEnabled()&&micTracks.at(-1).enabled&&pauseCount===1),'Backtick opens voice and pauses narration');
    check(requests.find(x=>x.name==='connect').body.position.anchor.length<=900,'Initial book passage is bounded');
    check(await page.locator('.philosopher-dock').count()===0,'Voice opens without the former floating panel');
    check(await page.locator('#philosopher-toggle .orb-visual').isVisible()&&await page.locator('#philosopher-border').isVisible(),'Orb header icon and screen edge replace the portrait');
    await page.evaluate(()=>{rtcLog=[];rtcEvent({type:'input_audio_buffer.speech_started'});rtcEvent({type:'input_audio_buffer.speech_stopped'});rtcEvent({type:'input_audio_buffer.committed',item_id:'u1'});});
    await page.waitForFunction(()=>rtcLog.some(x=>x.type==='response.create'));
    check(await page.evaluate(()=>rtcLog.some(x=>x.type==='response.create')),'Speaking with voice mode active triggers a response');
    check(await page.evaluate(()=>!micTracks.at(-1).enabled&&document.querySelector('#philosopher').dataset.state!=='ready'),'Walkie-talkie disables microphone and readiness indicator during preparation');
    await page.evaluate(()=>{rtcEvent({type:'response.created'});rtcEvent({type:'output_audio_buffer.started'});rtcEvent({type:'response.output_audio_transcript.delta',delta:'La educación exige volver a mirar.'});rtcEvent({type:'response.output_audio_transcript.done'});});
    check(await page.locator('#philosopher-subtitles').textContent().then(x=>!x),'Transcript waits for audio playback');
    await page.evaluate(()=>voiceAudio.hooks.onCaption(['La']));
    await page.waitForFunction(()=>document.querySelector('#philosopher-subtitles').textContent==='La');
    await page.evaluate(()=>voiceAudio.hooks.onCaption(['La','educación','exige','volver','a','mirar.']));
    check(await page.locator('#philosopher-subtitles').textContent().then(x=>x==='La educación exige volver a mirar.'),'Voice response appears as live subtitles');
    check(await page.locator('#philosopher-subtitles').isVisible(),'Subtitles are visible while Conversar speaks');
    check(await page.evaluate(()=>{const r=document.querySelector('.reader').getBoundingClientRect(),s=document.querySelector('#philosopher-subtitles'),rect=s.getBoundingClientRect();return Math.abs(parseFloat(s.style.left)-(r.left+r.right)/2)<1&&rect.left>=r.left-1&&rect.right<=r.right+1&&parseFloat(s.style.paddingInline)>=30;}),'Subtitles stay centered and padded inside the document');
    check(await page.evaluate(()=>{rtcEvent({type:'input_audio_buffer.speech_started'});return !micTracks.at(-1).enabled&&document.querySelector('#philosopher-subtitles').textContent==='La educación exige volver a mirar.';}),'Late speech events cannot interrupt playback');
    await page.evaluate(()=>rtcEvent({type:'response.done',response:{status:'completed',output:[]}}));
    check(await page.evaluate(()=>!micTracks.at(-1).enabled&&document.querySelector('#philosopher').dataset.state!=='ready'),'Provider generation end does not signal readiness before playback ends');
    await page.evaluate(()=>rtcEvent({type:'output_audio_buffer.stopped'}));
    check(await page.evaluate(()=>micTracks.at(-1).enabled&&document.querySelector('#philosopher').dataset.state==='ready'&&document.querySelector('#philosopher-status').textContent==='Podés preguntar'),'Completed playback enables microphone and visibly invites next question');
    check(await page.evaluate(()=>{const status=document.querySelector('#philosopher-status');return getComputedStyle(status).fontWeight==='600'&&getComputedStyle(status).color==='rgb(255, 255, 255)';}),'Ready state remains legible on the top edge');
    await page.locator('#philosopher').screenshot({path:'output/playwright/socrates-ready.png'});
    check(await page.locator('#philosopher-subtitles').textContent().then(x=>x.endsWith('mirar.')),'Final subtitle survives Conversar audio end');
    await page.waitForFunction(()=>document.querySelector('#philosopher-subtitles').hidden);
    await page.locator('#philosopher-mute').click();
    check(await page.evaluate(()=>!micTracks.at(-1).enabled),'Mute disables microphone track');
    await page.locator('#philosopher-mute').click();
    await page.locator('#philosopher-mute').blur();await page.keyboard.press('Alt+h');
    await page.waitForFunction(()=>!micTracks.at(-1).enabled&&document.querySelector('#philosopher').inert);
    await page.keyboard.press('Alt+`');
    check(await page.evaluate(()=>Philosopher.isEnabled()),'Modal suspends microphone and blocks toggle shortcut');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>micTracks.at(-1).enabled);
    await page.evaluate(()=>document.querySelectorAll('.reader h2')[59].scrollIntoView());
    await page.waitForTimeout(450);
    check(requests.some(x=>x.name==='context'&&x.body.position.section.includes('Libro 60')),'Scrolling updates current book section');
    // A speech turn retains its starting passage even if the reader moves mid-sentence.
    await page.evaluate(()=>{rtcLog=[];document.querySelectorAll('.reader h2')[60].scrollIntoView();rtcEvent({type:'input_audio_buffer.speech_started'});document.querySelectorAll('.reader h2')[89].scrollIntoView();});
    await page.waitForTimeout(450);
    await page.evaluate(()=>rtcEvent({type:'input_audio_buffer.speech_stopped'}));
    check(await page.evaluate(()=>!rtcLog.some(x=>x.type==='response.create')),'Reply waits for committed user audio');
    await page.evaluate(()=>rtcEvent({type:'input_audio_buffer.committed',item_id:'u2'}));
    await page.waitForFunction(()=>rtcLog.some(x=>x.type==='response.create'));
    check(await page.evaluate(()=>rtcLog.findIndex(x=>x.type==='session.update')<rtcLog.findIndex(x=>x.type==='response.create')&&/Libro 61|Pasaje 61:/.test(rtcLog.find(x=>x.type==='session.update')?.session.instructions||'')),'Speech response uses passage captured when speaking started');
    await page.evaluate(()=>{rtcEvent({type:'output_audio_buffer.stopped'});rtcLog=[];});
    await page.evaluate(()=>rtcEvent({type:'response.done',response:{output:[{type:'function_call',name:'buscar_en_libro',call_id:'tool1',arguments:'{"query":"educación"}'}]}}));
    await page.waitForFunction(()=>rtcLog.some(x=>x.item?.type==='function_call_output'));
    check(requests.some(x=>x.name==='search'&&x.body.path===path),'Conversar tool searches whole current book');
    await page.evaluate(()=>rtcEvent({type:'output_audio_buffer.stopped'}));
    await page.locator('#philosopher-mute').blur();await page.keyboard.press('Alt+z');
    await page.waitForFunction(()=>document.body.classList.contains('zen-mode'));
    check(await page.locator('#philosopher-border').isVisible()&&await page.locator('#philosopher-close').isVisible(),'Voice edge and close control remain visible in Zen');
    await page.screenshot({path:'output/playwright/socrates-zen.png'});
    await page.keyboard.press('Alt+z');
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>document.body.dataset.theme='dark');
    await page.locator('#philosopher-close').waitFor({state:'visible'});
    await page.screenshot({path:'output/playwright/socrates-mobile.png'});
    check(await page.evaluate(()=>{const rect=document.querySelector('.philosopher-controls').getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth;}),'Edge controls fit mobile width');
    await page.locator('#philosopher-close').click();
    check(await page.evaluate(()=>!Philosopher.isEnabled()&&micTracks.every(x=>x.stopped)&&peers.every(x=>x.connectionState==='closed')),'Closing releases microphone and peer connection');
    await page.waitForFunction(()=>document.querySelector('#philosopher').hidden);
    await page.setViewportSize({width:1400,height:950});
    await page.evaluate(()=>window.micError=true);await page.locator('#philosopher-toggle').click();
    await page.waitForFunction(()=>document.querySelector('#philosopher').dataset.state==='error');
    check(await page.locator('#philosopher-status').textContent().then(x=>x.includes('Permití')),'Microphone denial is recoverable');
    await page.evaluate(()=>window.micError=false);await page.locator('#philosopher-toggle').click();await connected();
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('viewer:audio-starting')));
    check(await page.evaluate(()=>!Philosopher.isEnabled()&&micTracks.at(-1).stopped),'Starting narration closes Conversar');
    await page.evaluate(()=>window.delayMic=true);await page.locator('#philosopher-toggle').click();
    await page.waitForFunction(()=>Boolean(window.resolveMic));await page.locator('#philosopher-close').click();
    await page.evaluate(()=>{resolveMic();delayMic=false;});
    await page.waitForFunction(()=>micTracks.at(-1).stopped);
    check(await page.evaluate(()=>!Philosopher.isEnabled()),'Late microphone permission cannot revive cancelled conversation');
    await page.locator('#philosopher-toggle').click();await connected();
    await page.evaluate(()=>{const pc=peers.at(-1);pc.connectionState='failed';pc.onconnectionstatechange();});
    await page.waitForFunction(()=>document.querySelector('#philosopher').dataset.state==='error');
    check(await page.evaluate(()=>micTracks.at(-1).stopped),'Connection failure releases microphone');
    await page.locator('#philosopher-toggle').click();await connected();
    await page.keyboard.press('Alt+8');
    await page.waitForFunction(()=>!document.querySelector('#philosopher-toggle').disabled);
    check(await page.evaluate(()=>!document.querySelector('#philosopher-toggle').disabled),'Comments view keeps Conversar available');
    await page.locator('#philosopher-toggle').click();
    await page.waitForFunction(()=>!Philosopher.isEnabled());
    await page.keyboard.press('Alt+8');
    await page.locator('#philosopher-toggle').click();await connected();
    await page.evaluate(()=>location.hash='#/12001');
    await page.waitForFunction(()=>document.querySelector('#philosopher').hidden);
    check(await page.evaluate(()=>!Philosopher.isEnabled()&&micTracks.at(-1).stopped),'Navigation closes conversation and releases microphone');
    await page.goto('http://127.0.0.1:8765/#/12001/'+path);await page.locator('#viewport > .reader').waitFor();
    await page.locator('#settings-open').click();await page.locator('[data-tab="socrates"]').click();
    const choose=async(label,option)=>{await page.getByRole('button',{name:new RegExp('^'+label+':')}).click();await page.getByRole('option',{name:option,exact:true}).click();};
    await choose('Modo de Conversar','Voz fluida, sin subtítulos');
    await choose('Voz de Conversar','Ash');await choose('Velocidad de Conversar','1,1×');
    await page.locator('#philosopher-voice-style').fill('Voz grave, cálida y sin teatralidad.');
    check(await page.evaluate(()=>{const prefs=JSON.parse(localStorage.getItem('uba-philosopher-settings'));return prefs.mode==='none'&&prefs.voice==='ash'&&prefs.speed==='1.1'&&prefs.style.includes('grave');}),'Conversar settings tab saves mode and voice preferences');
    await page.locator('#settings-close').click();await page.locator('#philosopher-toggle').click();await connected();
    check(requests.at(-1).body.voice_settings.voice==='ash'&&requests.at(-1).body.voice_settings.speed===1.1,'Personal voice settings reach connection request');
    await page.evaluate(()=>{rtcEvent({type:'response.created',response:{id:'fluent1'}});rtcEvent({type:'output_audio_buffer.started',response_id:'fluent1'});voiceAudio.hooks.onCaption(['No','mostrar']);});
    check(await page.evaluate(()=>voiceAudio.mode==='none'&&document.querySelector('#philosopher-subtitles').hidden),'No-subtitle mode hides text throughout the response');
    check(await page.evaluate(()=>micTracks.at(-1).enabled),'Fluent mode keeps microphone active during Conversar response');
    await page.evaluate(()=>{rtcLog=[];rtcEvent({type:'input_audio_buffer.speech_started'});});
    check(await page.evaluate(()=>rtcLog.some(x=>x.type==='response.cancel'&&x.response_id==='fluent1')&&rtcLog.some(x=>x.type==='output_audio_buffer.clear')&&document.querySelector('#philosopher-status').textContent==='Te escucho…'),'Speaking cancels fluent response, clears remote audio and listens');
    await page.evaluate(()=>{rtcEvent({type:'response.done',response:{id:'fluent1',status:'cancelled'}});rtcEvent({type:'output_audio_buffer.cleared',response_id:'fluent1'});rtcEvent({type:'output_audio_buffer.stopped',response_id:'fluent1'});});
    check(await page.evaluate(()=>Philosopher.isEnabled()&&micTracks.at(-1).enabled&&document.querySelector('#philosopher-status').textContent==='Te escucho…'),'Late cancelled response events leave new question intact');
    await page.evaluate(()=>{rtcEvent({type:'input_audio_buffer.speech_stopped'});rtcEvent({type:'input_audio_buffer.committed'});});
    await page.waitForFunction(()=>rtcLog.some(x=>x.type==='response.create'));
    await page.evaluate(()=>{rtcEvent({type:'response.created',response:{id:'fluent2'}});rtcEvent({type:'output_audio_buffer.started',response_id:'fluent2'});});
    check(await page.evaluate(()=>Philosopher.isEnabled()&&voiceAudio.mode==='none'&&micTracks.at(-1).enabled),'Interrupted fluent conversation answers the following question');
    await page.locator('#settings-open').click();await page.locator('[data-tab="socrates"]').click();
    await choose('Modo de Conversar','Una palabra a la vez');
    check(await page.evaluate(()=>voiceAudio.mode==='none'),'Changing mode preserves the response already playing');
    await page.locator('#settings-close').click();
    await page.evaluate(()=>{rtcEvent({type:'output_audio_buffer.stopped'});rtcEvent({type:'response.created'});rtcEvent({type:'output_audio_buffer.started'});voiceAudio.hooks.onCaption(['Una','palabra']);});
    check(await page.locator('#philosopher-subtitles').textContent().then(x=>x==='palabra'),'Next response uses single-word subtitles');
    await page.evaluate(()=>voiceAudio.hooks.onCaption(['Una','palabra','nueva']));
    check(await page.locator('#philosopher-subtitles').textContent().then(x=>x==='nueva'),'Only the latest word remains rendered');
    await page.locator('#philosopher-close').click();await page.reload();await page.locator('#viewport > .reader').waitFor();
    await page.locator('#settings-open').click();await page.locator('[data-tab="socrates"]').click();
    const restored=await page.evaluate(()=>({mode:document.querySelector('#philosopher-mode').value,voice:document.querySelector('#philosopher-voice').value,speed:document.querySelector('#philosopher-speed').value}));
    check(restored.mode==='word'&&restored.voice==='ash'&&restored.speed==='1.1','Mode and voice preferences survive reload');
    await page.screenshot({path:'output/playwright/socrates-settings.png'});await page.locator('#settings-close').click();
    check(!errors.length,'No browser JavaScript errors');
    return {checks,connections:requests.filter(x=>x.name==='connect').length,errors};
  }catch(error){return {checks,errors,failure:error.message,stack:error.stack};}
  finally{await page.evaluate(()=>window.Philosopher?.stop());await page.unroute('**/api/**',handler);await page.unroute('**/philosopher_audio.js*',handler);page.off('pageerror',pageError);}
}
