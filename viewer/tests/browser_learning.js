async (page) => {
  const checks = [], requests = [], errors = [];
  const check = (condition, label) => { if (!condition) throw new Error(label); checks.push(label); };
  const onError = error => errors.push(error.message);
  page.on('pageerror', onError);
  let attempt, counter = 0;
  const intercept = async route => {
    const request = route.request();
    if (request.method() !== 'POST') return route.continue();
    const body = request.postDataJSON();
    const url = request.url();
    requests.push({url, body});
    let payload;
    if (url.endsWith('/api/study-question') || url.endsWith('/api/study-guide-question')) {
      attempt = {...body, id:`fixture-${++counter}`, course:'Antigua', status:'pending', complexity_label:'Nivel parcial',
        question:body.guide_question || `Pregunta de prueba ${counter}: reconstruí el argumento.`, topic:'Tema de prueba',
        profile_label:body.profile_id === 'oral' ? 'Oral y repreguntas' : 'Parcial escrito', skill_label:'Reconstruir',
        conditions:{assistance:'unknown',answer_seen:body.retry_kind === 'repair' || body.answer_seen}};
      payload = attempt;
    } else if (url.endsWith('/api/study-hint')) payload = {hint:'Separá premisa y conclusión.'};
    else if (url.endsWith('/api/study-evaluate')) {
      attempt = {...attempt, status:'evaluated', score:7, answer:body.answer, conditions:body.conditions, evidence_status:'sufficient',
        review:'Argumento correcto.', strengths:['Distinción'], omissions:[], correction:'Revisá la premisa.', next_step:'Volvé a explicar la inferencia.',
        essential:'Núcleo',solid:'Fundamento',excellent:'Objeción', evidence:[],findings:[]};
      payload = attempt;
    } else if (url.endsWith('/api/study-human-review')) payload = {ok:true};
    else if (url.endsWith('/api/study-transcribe')) payload = {transcript:'Es en Jonia. Esta es una transcripción para revisar.'};
    else return route.fulfill({status:400, contentType:'application/json', body:JSON.stringify({error:'POST bloqueado durante QA'})});
    return route.fulfill({contentType:'application/json', body:JSON.stringify(payload)});
  };
  await page.route('**/api/**', intercept);
  try {
    await page.setViewportSize({width:1400,height:950});
    await page.goto('http://127.0.0.1:8765/#/12001/__progress__');
    await page.reload();
    await page.locator('.settings-section>summary').click();
    await page.locator('.learning-recommendations [data-rec]').first().waitFor();
    check(await page.locator('.learning-recommendations article').count() === 2, 'Preparation suggests bounded 40-minute session');
    await page.locator('.learning-recommendations [data-rec]').first().click();
    await page.locator('#study-topic option').nth(1).waitFor({state:'attached'});
    check(await page.locator('#study-profile').inputValue() === 'written', 'recommendation opens matching modality');
    await page.locator('#study-generate').click();
    await page.locator('#study-answer').waitFor({state:'visible'});
    check((await page.locator('#study-clock').textContent()).includes('no es un límite oficial'), 'timer distinguishes practice from official limits');
    await page.locator('#study-hint').click();
    await page.locator('#study-hint-text').waitFor({state:'visible'});
    check(await page.locator('#study-assistance').inputValue() === 'hint', 'hint records assistance in UI');
    await page.locator('#study-answer').fill('Reconstruyo las premisas y la conclusión.');
    await page.locator('#study-confidence').selectOption('3');
    await page.locator('#study-evaluate').click();
    await page.locator('#study-result .learning-feedback').waitFor();
    const evaluation = requests.find(r => r.url.endsWith('/api/study-evaluate'));
    check(evaluation.body.conditions.assistance === 'hint' && evaluation.body.conditions.confidence === 3, 'conditions submitted with answer');
    const original = attempt.id;
    await page.locator('#study-result [data-retry=repair]').click();
    await page.waitForFunction(id => document.querySelector('#study-question')?.textContent.includes('2'), original);
    check(requests.at(-1).body.parent_id === original && requests.at(-1).body.retry_kind === 'repair', 'repair linked to original attempt');
    check(await page.locator('#study-assistance').inputValue() === 'answer', 'repair marked answer seen');
    await page.keyboard.press('Escape');
    await page.goto('http://127.0.0.1:8765/#/12012/__progress__');await page.locator('.settings-section>summary').click();
    await page.locator('.learning-profile').waitFor({state:'attached'});
    check(await page.locator('.learning-profile option[value=workshop]').count() === 1, 'Fundamentos offers workshop');
    await page.locator('.learning-profile').selectOption('workshop', {force:true});
    await page.waitForFunction(() => document.querySelector('.learning-profile')?.value === 'workshop' && document.querySelector('.learning-recommendations [data-rec]'));
    await page.locator('.learning-recommendations [data-rec]').first().click();
    await page.locator('#study-profile option[value=workshop]').waitFor({state:'attached'});
    check(await page.locator('#study-profile').inputValue() === 'workshop', 'workshop selection survives modal opening');
    await page.keyboard.press('Escape');
    await page.goto('http://127.0.0.1:8765/#/12001/__super_guia__');
    await page.locator('.super-guide-oral-controls').first().waitFor();
    await page.locator('.super-guide-oral-controls button').filter({hasText:'Responder oralmente'}).first().click();
    await page.locator('#study-record').waitFor({state:'visible'});
    check(requests.at(-1).url.endsWith('/api/study-guide-question') && attempt.profile_id === 'oral', 'Super Guía opens existing question as oral practice');
    await page.evaluate(() => {
      window.__qaOriginalRecorder = window.MediaRecorder;
      window.__qaOriginalGetMedia = navigator.mediaDevices.getUserMedia;
      window.__qaTracksStopped = 0;
      navigator.mediaDevices.getUserMedia = async () => ({getTracks:() => [{stop:() => window.__qaTracksStopped++}]});
      window.MediaRecorder = class {
        constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; }
        start() { this.state = 'recording'; }
        stop() { this.state = 'inactive'; this.ondataavailable?.({data:new Blob(['fixture'],{type:'audio/webm'})}); this.onstop?.(); }
      };
    });
    await page.locator('#study-record').click();
    await page.waitForFunction(() => document.querySelector('#study-record').textContent.includes('Detener'));
    check(await page.locator('#study-evaluate').isDisabled() && await page.locator('#study-hint').isDisabled(), 'recording blocks evaluation and competing hint');
    const evaluationsBefore = requests.filter(r => r.url.endsWith('/api/study-evaluate')).length;
    await page.locator('#study-record').click();
    await page.waitForFunction(() => document.querySelector('#study-answer').value.includes('Jonia'));
    check(requests.filter(r => r.url.endsWith('/api/study-evaluate')).length === evaluationsBefore, 'transcription waits for student review before grading');
    await page.locator('#study-answer').fill('Es en Jonia. Texto revisado por el estudiante.');
    await page.locator('#study-evaluate').click();
    await page.locator('#study-result .learning-feedback').waitFor();
    check(attempt.answer.includes('Texto revisado'), 'oral evaluator receives reviewed transcript');
    check(await page.evaluate(() => window.__qaTracksStopped > 0), 'microphone tracks released');
    check(await page.locator('#study-record').isDisabled(), 'evaluated attempt cannot be recorded over');
    await page.keyboard.press('Escape');
    await page.goto('http://127.0.0.1:8765/#/12005/__progress__');await page.locator('.settings-section>summary').click();
    await page.locator('.logic-lab summary').click();
    await page.locator('.logic-premises').fill('P -> Q\nQ');
    await page.locator('.logic-conclusion').fill('P');
    await page.locator('.logic-check').click();
    check((await page.locator('.logic-result').textContent()).includes('P=F, Q=V'), 'local logical counterexample');
    await page.goto('http://127.0.0.1:8765/#/12001/__progress__');
    await page.locator('.settings-section>summary').click();await page.locator('#progress-learning .learning-cell').first().waitFor();
    check(await page.locator('.learning-cell').count() === 84, 'program matrix 14 topics × 6 skills');
    await page.setViewportSize({width:390,height:844});
    await page.waitForTimeout(350);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'mobile shell no horizontal overflow');
    await page.screenshot({path:'output/playwright/learning-progress-mobile.png'});
    check(errors.length === 0, 'no JS page errors');
    return {checks, errors, post_count:requests.length};
  } catch (error) { return {checks, errors, failure:error.message}; }
  finally {
    await page.evaluate(() => {
      if (window.__qaOriginalRecorder) window.MediaRecorder = window.__qaOriginalRecorder;
      if (window.__qaOriginalGetMedia) navigator.mediaDevices.getUserMedia = window.__qaOriginalGetMedia;
    });
    await page.unroute('**/api/**', intercept); page.off('pageerror', onError);
  }
}
