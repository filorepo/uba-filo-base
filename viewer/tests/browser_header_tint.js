async(page)=>{
 const checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/file'&&url.searchParams.get('path')==='header-fixture.md')return route.fulfill({json:{content:'# Título de prueba del documento\n\nContenido sin cambios.',base_revision:'fixture'}});
  if(req.method()!=='GET')return route.abort();
  return route.continue();
 });
 try{
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://127.0.0.1:8765/#/12005/__recursos__');await page.locator('.crumb-section').waitFor();
  const color=selector=>page.locator(selector).evaluate(n=>({background:getComputedStyle(n).backgroundColor,border:getComputedStyle(n).borderColor,color:getComputedStyle(n).color,height:n.getBoundingClientRect().height}));
  await page.evaluate(()=>document.body.dataset.theme='light');const section=await color('.crumb-section');
  await page.goto('http://127.0.0.1:8765/#/12005/README.md');await page.locator('.crumb-document').waitFor();
  const documentTitle=await color('.crumb-document');
  check(section.background===documentTitle.background&&section.color===documentTitle.color,'Section and document title share subtle green treatment');
  check(documentTitle.color==='rgb(35, 97, 62)'&&documentTitle.height===34,'Light title keeps contrast and existing 34px geometry');
  check(await page.locator('.crumb-document-label').innerText()==='README','Header preserves document identity');
  await page.evaluate(()=>document.body.dataset.theme='dark');const dark=await color('.crumb-document');
  check(dark.color==='rgb(185, 232, 205)'&&dark.background!==documentTitle.background,'Dark mode uses a high-contrast green tint');
  await page.setViewportSize({width:390,height:844});
  check(await page.locator('.crumb-document').evaluate(n=>n.getBoundingClientRect().right<=innerWidth),'Document title remains inside mobile header');
  return {checks};
 }catch(error){return {checks,failure:error.message};}
}
