async page=>{
 const checks=[],errors=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};page.on('pageerror',e=>errors.push(e.message));
 const route=async r=>{if(['POST','PUT','DELETE'].includes(r.request().method()))return r.abort();return r.continue();};await page.route('**/api/**',route);
 try{
 await page.setViewportSize({width:1280,height:950});await page.goto('http://127.0.0.1:8765/?v=authors14#/base/__autores__');await page.waitForFunction(()=>document.querySelectorAll('.author-card').length===14&&document.querySelectorAll('.author-expand:not(:disabled)').length===14);
 const search=page.getByRole('searchbox',{name:'Buscar autor o contenido de fichas'});await search.fill('');
 check(await page.locator('.author-content').evaluateAll(nodes=>nodes.every(n=>n.clientHeight===360)),'All fourteen cards have bounded previews');
 check(await page.locator('.authors-header').evaluate(el=>document.querySelector('.authors-grid').getBoundingClientRect().top-el.getBoundingClientRect().bottom>=23),'Search separated from cards');
 await search.fill('aris');check(await page.locator('.author-card:visible > h2').allTextContents().then(names=>names.length===1&&names[0]==='Aristóteles'),'Aris finds only Aristotle by name');
 await search.fill('  ARISTÓ  ');check(await page.locator('.author-card:visible > h2').allTextContents().then(names=>names.length===1&&names[0]==='Aristóteles'),'Name matching ignores case, accents and edge spaces');
 await page.locator('.author-card:visible .author-expand').click();check(await page.locator('.author-card:visible').evaluate(el=>el.classList.contains('is-expanded')&&el.querySelector('.author-content').clientHeight>360),'Ellipsis opens complete Wikipedia content');await page.locator('.author-card:visible .author-expand').click();
 await search.fill('ápeiron');check((await page.locator('.author-card:visible > h2').allTextContents()).includes('Anaximandro'),'No author-name match falls back to card content');
 await search.fill('zzzzsinresultados');check(await page.locator('.author-card:visible').count()===0,'Unmatched search hides every card');await search.fill('');check(await page.locator('.author-card:visible').count()===14,'Clearing search restores all authors');
 check(!(await page.locator('.authors-grid').textContent()).includes('Extractos seleccionados del artículo'),'Removed introductory notice stays absent');
 for(const width of [1280,390]){await page.setViewportSize({width,height:950});check(await page.locator('.authors-page').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Authors fit '+width);}
 check(errors.length===0,'No runtime errors');return {checks};
 }catch(e){return {failure:e.message,checks,errors};}finally{await page.unroute('**/api/**',route);}
}
