async (page) => {
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',route=>['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
 await page.goto('http://127.0.0.1:8765/?schedule-qa='+Date.now()+'#/12001/CRONOGRAMA.md');
 await page.waitForFunction(()=>window.ViewerMarkdown&&window.ScheduleUI);
 await page.waitForSelector('.schedule-page .schedule-event');
 const desktop=await page.evaluate(()=>{
  const host=document.querySelector('.schedule-page');
  const original=host.querySelector('.schedule-source pre').textContent;
  const source=document.createElement('div');source.innerHTML=window.ViewerMarkdown.html(original);
  const sourceRows=source.querySelectorAll('tbody tr').length;
  const cards=host.querySelectorAll('.schedule-event').length;
  const snippets=[...source.querySelectorAll('td')].map(n=>n.textContent.trim()).filter(Boolean);
  const projection=host.querySelector('.schedule-content').cloneNode(true);projection.querySelectorAll('.file-icon,svg').forEach(n=>n.remove());const normalize=s=>s.replace(/[\s·•]+/g,'').trim();const content=normalize(projection.textContent);
  return {sourceRows,cards,lostCells:snippets.filter(s=>!content.includes(normalize(s))),links:host.querySelectorAll('.schedule-cards a').length,sourceExact:original.startsWith('# Cronograma')};
 });
 await page.getByRole('button',{name:'Tablas',exact:true}).click();
 const tables=await page.locator('.schedule-table:visible').count();
 await page.getByRole('button',{name:'Agenda',exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 const mobile=await page.evaluate(()=>{const h=document.querySelector('.schedule-page');return {width:h.clientWidth,scroll:h.scrollWidth,visibleCards:[...h.querySelectorAll('.schedule-event')].filter(e=>e.getBoundingClientRect().height>0).length};});
 await page.waitForTimeout(500);
 await page.screenshot({path:'output/schedule-mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});
 await page.waitForTimeout(500);
 await page.screenshot({path:'output/schedule-desktop.png',fullPage:true});
 await page.evaluate(()=>document.body.setAttribute('data-theme','dark'));
 await page.screenshot({path:'output/schedule-dark.png',fullPage:true});
 const documentLink=page.locator('.schedule-event a[href*=".md"]').first();
 await documentLink.click();await page.waitForFunction(()=>!document.querySelector('.schedule-page'));
 await page.goBack();await page.waitForSelector('.schedule-page .schedule-event');
 const returned=await page.locator('.schedule-event').count();
 return {desktop,tables,mobile,returned,errors,failure:!!(returned!==49||errors.length||desktop.lostCells.length||desktop.sourceRows!==desktop.cards||!tables||mobile.scroll>mobile.width+1)};
}
