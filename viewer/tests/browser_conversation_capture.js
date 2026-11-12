// Verify recording origin capture in the full app, without starting microphone/voice/API.
async page => {
  const checks=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const path='conversation-capture-fixture.md';
  await page.route('**/api/**',route=>{
    const request=route.request(),url=new URL(request.url());
    if(request.method()!=='GET')return route.abort();
    if(url.pathname==='/api/file'&&url.searchParams.get('path')===path)return route.fulfill({json:{content:'# Libro de prueba\n\nPasaje inicial para conversar.\n\nSegundo pasaje.'}});
    if(url.pathname==='/api/annotations'&&url.searchParams.get('path')===path)return route.fulfill({json:{version:2,revision:'fixture',annotations:[{id:'comment-fixture',type:'comment',quote:'Pasaje inicial para conversar.',prefix:'',suffix:'',comment:'Explicación del pasaje inicial.'}]}});
    return route.continue();
  });
  try{
    await page.goto('http://127.0.0.1:8765/#/12001/'+path);
    await page.waitForFunction(()=>!document.getElementById('comments-view-toggle').disabled);
    check(await page.evaluate(()=>{const p=Philosopher.capture().position;return p.reading_mode==='text'&&p.comment_id===null;}),'Source capture explicitly identifies the text view');
    await page.locator('#comments-view-toggle').click();
    await page.locator('.comments-summary-segment').waitFor();
    check(await page.evaluate(()=>{const p=Philosopher.capture().position;return p.reading_mode==='comments'&&p.comment_id==='comment-fixture'&&p.anchor==='Pasaje inicial para conversar.';}),'Mode 8 capture preserves comment identity and verified source anchor');
    await page.locator('#comments-view-toggle').click();
    check(await page.evaluate(()=>Philosopher.capture().position.reading_mode==='text'),'Returning to source resets the capture view');
    return {checks};
  }catch(e){return {checks,failure:e.stack};}
};
