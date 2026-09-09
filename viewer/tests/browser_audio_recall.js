// Real cached MP3, synthetic boundaries/provider. Never synthesize or write academic data.
async page => {
  const checks=[], errors=[], rounds=[], evaluated=[];
  let failOnce=false;
  const transcriptions=[];
  const requestedRounds=[];
  const check=(ok,label)=>{if(!ok)throw new Error(label);checks.push(label);};
  const source='bibliografia/teorico-practico/ficha_de_clase_parmenides_1_20_08_26.md';
  const onError=e=>errors.push(e.message);
  page.on('pageerror',onError);
  const text='Primera tesis.\n\nSegunda relación.\n\nTercera distinción.\n\nÚltima idea.';
  const paragraphs=[{start:0,end:14},{start:15,end:32},{start:33,end:52},{start:53,end:65}];
  const makeAttempt=i=>({id:`recall-${rounds.length}-${i}`,repo:'12001',course:'Historia Antigua',status:'pending',
    question:`Pregunta ${i+1}: ¿Qué sostiene el fragmento?`,profile_id:'oral',profile_label:'Oral',answer_mode:'oral',
    source_path:source,time_budget:2,complexity:3,complexity_label:'Nivel parcial',conditions:{assistance:'unknown'},evidence:[]});
  const handler=async route=>{
    const req=route.request(),path=req.url().split('8765')[1].split('?')[0];
    if(path==='/api/training') return route.fulfill({json:{config:{audio:{paragraphs:3,seconds:300,default_every_parts:2}}}});
    if(path==='/api/read-aloud') return route.fulfill({json:{repo:'12001',path:source,parts:1,parts_text:[text],paragraphs,durations:[120]}});
    if(path==='/api/read-aloud-alignment') return route.fulfill({json:{words:[
      {word:'Primera',start:0,end:4},{word:'tesis',start:4,end:10},{word:'Segunda',start:11,end:14},{word:'relación',start:14,end:20},
      {word:'Tercera',start:21,end:24},{word:'distinción',start:24,end:30},{word:'Última',start:31,end:35},{word:'idea',start:35,end:40}]}});
    if(path==='/api/read-aloud-audio') {
      check(req.url().includes('part=0'),'only existing MP3 part zero');return route.continue();
    }
    if(req.method()!=='POST') return route.continue();
    const b=req.postDataJSON();
    if(path==='/api/study-audio-round') {
      requestedRounds.push(b.round_id);
      if(failOnce){failOnce=false;return route.fulfill({status:503,json:{error:'Fallo IA simulado: reintentá la ronda.'}});}
      let found=rounds.find(r=>r.body.round_id===b.round_id);
      if(!found){found={body:b,attempts:[0,1,2].map(makeAttempt)};rounds.push(found);}
      return route.fulfill({json:{attempts:found.attempts}});
    }
    if(path==='/api/study-evaluate') {
      await page.waitForTimeout(100);
      evaluated.push(b);
      const a=rounds.flatMap(r=>r.attempts).find(a=>a.id===b.attempt_id);
      Object.assign(a,{status:'evaluated',answer:b.answer,score:8,review:'Reconstrucción correcta del núcleo. Repeticiones orales no penalizadas.',
        strengths:['Identifica la tesis'],omissions:['Precisar la relación'],correction:'Respuesta orientativa.',evidence_status:'sufficient'});
      return route.fulfill({json:a});
    }
    if(path==='/api/study-transcribe') {
      transcriptions.push(b);
      await page.waitForTimeout(650);
      if(transcriptions.length===1) return route.fulfill({status:502,json:{error:'OpenAI no devolvió una transcripción.'}});
      if(transcriptions.length===2) return route.fulfill({json:{transcript:'   '}});
      return route.fulfill({json:{transcript:'La tesis distingue dos sentidos. Es en Jonia.'}});
    }
    return route.fulfill({status:409,json:{error:'QA: no paid calls or real writes'}});
  };
  await page.route('**/api/**',handler);
  await page.addInitScript(()=>{
    window.__recallAudio=[]; const Original=window.Audio;
    window.Audio=function(...args){const a=new Original(...args);window.__recallAudio.push(a);return a;};window.Audio.prototype=Original.prototype;
  });
  try {
    await page.setViewportSize({width:1280,height:900});
    await page.goto(`http://127.0.0.1:8765/#/12001/${source}`);await page.reload();
    await page.locator('#viewport > .reader').waitFor();
    await page.locator('#read-aloud-toggle').click();
    await page.waitForFunction(()=>window.__recallAudio.some(a=>!a.paused));
    await page.keyboard.press('z');
    check(await page.evaluate(()=>!!document.fullscreenElement),'oral flow enters real fullscreen zen');
    check(await page.locator('#read-aloud-recall').getAttribute('aria-pressed')==='false','brain is opt-in');
    await page.locator('#read-aloud-playback').click();
    await page.locator('#read-aloud-seek').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('change',{bubbles:true}));});
    await page.locator('#read-aloud-recall').click();
    check(await page.locator('#read-aloud-practice').isDisabled(),'legacy pauses cannot compete with recall');
    await page.locator('#read-aloud-playback').click();
    // Advance simulated listening, not the UI seek (which correctly clears coverage).
    await page.evaluate(()=>{const a=window.__recallAudio.findLast(a=>a.getAttribute('src'));a.currentTime=30.01;a.dispatchEvent(new Event('timeupdate'));});
    await page.locator('#study-question-stage').waitFor();
    check(rounds.length===1&&rounds[0].body.start===0&&rounds[0].body.end===2,'exactly three heard paragraphs sent by range, not client text');
    check(await page.evaluate(()=>window.__recallAudio.every(a=>a.paused)),'voice paused before answering');
    check(await page.locator('#study-record').isVisible(),'shared oral recorder available');
    await page.evaluate(()=>{
      // Native encoding of a synthetic stream; never access the real microphone.
      navigator.mediaDevices.getUserMedia=async()=>{
        const ctx=new AudioContext(), dest=ctx.createMediaStreamDestination(), oscillator=ctx.createOscillator();
        oscillator.connect(dest);oscillator.start();
        window.__testMic={ctx,oscillator,stream:dest.stream};
        return dest.stream;
      };
    });
    await page.locator('#study-answer').fill('Borrador previo');
    await page.locator('#study-record').click();
    await page.waitForFunction(()=>document.querySelector('#study-record').textContent.includes('Detener'));
    await page.waitForTimeout(250);
    await page.locator('#study-record').click();
    await page.waitForFunction(()=>document.querySelector('#study-record-status').dataset.kind==='busy');
    check(await page.locator('#study-record-status .study-spinner').isVisible(),'inline transcription loader visible in zen');
    await page.locator('#study-record-retry').waitFor();
    check(await page.locator('#study-answer').inputValue()==='Borrador previo','provider 502 never erases previous answer');
    check((await page.locator('#study-record-status').textContent()).includes('OpenAI no devolvió'),'provider error is next to recorder');
    check(await page.evaluate(()=>window.__testMic.stream.getTracks().every(t=>t.readyState==='ended')),'native microphone stream released after stopping');
    check(transcriptions[0].mime_type.includes('audio/webm')&&transcriptions[0].audio_base64.startsWith('GkXf'),'native recorder sends a real WebM container with MIME');
    await page.screenshot({path:'output/playwright/audio-recall-transcription-error-zen.png'});
    await page.locator('#study-record-retry').click();
    await page.locator('#study-record-retry').waitFor();
    check(await page.locator('#study-answer').inputValue()==='Borrador previo','empty 200 response preserves draft and offers retry');
    await page.locator('#study-record-retry').click();
    await page.locator('#study-answer').fill('Edición mientras transcribe');
    await page.waitForFunction(()=>document.querySelector('#study-answer').value.includes('Es en Jonia'));
    check((await page.locator('#study-answer').inputValue()).startsWith('Edición mientras transcribe'),'late transcript preserves concurrent edits');
    check(transcriptions.every(b=>b.audio_base64===transcriptions[0].audio_base64),'retry reuses exact captured audio without recording again');
    await page.evaluate(()=>{window.__testMic.oscillator.stop();window.__testMic.ctx.close();});
    check(await page.locator('#study-new').isHidden(),'cannot continue round before evaluation');
    await page.locator('#study-answer').fill('Mi borrador de la primera respuesta');
    await page.keyboard.press('Escape');
    check(await page.locator('#study-overlay').isHidden(),'Escape closes without resuming');
    await page.locator('#read-aloud-recall-open').click();
    await page.locator('#study-question-stage').waitFor();
    check(await page.locator('#study-answer').inputValue()==='Mi borrador de la primera respuesta','closing and reopening preserves draft');
    for(let i=0;i<3;i++){
      await page.locator('#study-answer').fill(`Respuesta oral revisada ${i+1}`);
      await page.locator('#study-evaluate').click();
      await page.waitForFunction(()=>document.querySelector('#study-result').textContent.includes('Identifica la tesis'));
      check((await page.locator('#study-result').textContent()).includes('Identifica la tesis'),`feedback ${i+1} includes strengths`);
      if(i===2){
        await page.evaluate(()=>document.body.dataset.theme='dark');
        await page.screenshot({path:'output/playwright/audio-recall-evaluation.png'});
      }
      await page.locator('#study-new').click();
    }
    await page.waitForFunction(()=>window.__recallAudio.some(a=>!a.paused));
    check(evaluated.length===3,'three separate evaluations recorded');
    check(await page.locator('#study-overlay').isHidden(),'continue closes round');
    check(await page.evaluate(()=>window.__recallAudio.findLast(a=>a.getAttribute('src')).currentTime>=30),'continue retains playback position');
    await page.locator('#read-aloud-playback').click();
    await page.locator('#read-aloud-seek').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('change',{bubbles:true}));});
    failOnce=true;
    await page.locator('#read-aloud-playback').click();
    await page.evaluate(()=>{const a=window.__recallAudio.findLast(a=>a.getAttribute('src'));a.currentTime=30.01;a.dispatchEvent(new Event('timeupdate'));});
    await page.waitForFunction(()=>document.querySelector('#read-aloud-recall-status').textContent.includes('Fallo IA simulado'));
    check(await page.evaluate(()=>window.__recallAudio.every(a=>a.paused)),'generation error leaves voice paused and retry available');
    const failedId=requestedRounds.at(-1);
    await page.locator('#read-aloud-recall-open').click();
    await page.locator('#study-question-stage').waitFor();
    check(requestedRounds.at(-1)===failedId,'retry preserves round UUID');
    await page.keyboard.press('Escape');
    await page.locator('#read-aloud-seek').evaluate(el=>{el.value='15';el.dispatchEvent(new Event('change',{bubbles:true}));});
    check(await page.locator('#read-aloud-recall-prompt').isHidden(),'seek clears active round');
    if(!await page.evaluate(()=>!!document.fullscreenElement)) await page.keyboard.press('z');
    await page.setViewportSize({width:390,height:844});
    check(await page.locator('#read-aloud-player').evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1),'mobile zen player does not overflow');
    await page.screenshot({path:'output/playwright/audio-recall-mobile-zen.png'});
    await page.locator('#read-aloud-stop').click();
    check(await page.locator('#read-aloud-player').isHidden(),'stop cleans up control');
    check(errors.length===0,'no JavaScript errors');
    return {checks};
  }catch(e){return {checks,failure:e.message,errors};}
  finally {await page.evaluate(()=>window.ReadAloud?.stop());await page.unroute('**/api/**',handler);page.off('pageerror',onError);}
}
