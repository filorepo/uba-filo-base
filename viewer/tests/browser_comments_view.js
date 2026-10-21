// Read-only regression; no content writes or AI calls.
async (page) => {
  const checks=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const block=route=>['POST','PUT','DELETE'].includes(route.request().method())?route.abort():route.continue();
  await page.route('**/api/**',block);
  try {
    await page.goto('http://127.0.0.1:8765/#/12005/bibliografia/practica/guia_de_ejercicios.md');
    await page.waitForFunction(()=>!document.getElementById('comments-view-toggle').disabled);
    await page.evaluate(()=>{
      window.savedReader=document.querySelector('#viewport > .reader');
      window.savedNodes=[...window.savedReader.childNodes];
      document.getElementById('viewport').scrollTop=400;
      window.savedScroll=document.getElementById('viewport').scrollTop;
    });
    const button=page.locator('#comments-view-toggle');
    await button.click();
    check(await button.getAttribute('aria-pressed')==='true','Button enables summary');
    check(await page.locator('.comments-summary-segment').count()>1,'Comments separated into numbered segments');
    check(await page.locator('#viewport .md-ann-comment').count()===0,'Markdown hidden');
    await page.evaluate(()=>{
      const viewport=document.getElementById('viewport');
      const segment=document.querySelectorAll('.comments-summary-segment')[1];
      viewport.scrollTop+=segment.getBoundingClientRect().top-viewport.getBoundingClientRect().top+40;
      window.savedSummaryScroll=viewport.scrollTop;
      window.savedCommentId=segment.dataset.annId;
    });
    await page.keyboard.press('Alt+8');
    check(await page.evaluate(()=>window.savedNodes.every((node,i)=>window.savedReader.childNodes[i]===node)),'Shortcut restores original nodes');
    check(await page.evaluate(()=>{
      const mark=[...document.querySelectorAll('#viewport mark.md-ann-comment')].find(el=>el.dataset.annId===window.savedCommentId);
      const passage=mark.closest('p, li, blockquote, h1, h2, h3, h4, h5, h6, td, th')||mark;
      return Math.abs(passage.getBoundingClientRect().top-document.getElementById('viewport').getBoundingClientRect().top)<2;
    }),'Text passage for current comment aligned at top');
    await page.keyboard.press('Alt+8');
    check(await button.getAttribute('aria-pressed')==='true','Shortcut enables summary');
    check(await page.evaluate(()=>document.getElementById('viewport').scrollTop===window.savedSummaryScroll),'Comments scroll restored');
    for(const theme of ['light','dark']) {
      await page.evaluate(theme=>{document.body.dataset.theme=theme;},theme);
      for(const width of [1280,390]) {
        await page.setViewportSize({width,height:900});
        check(await page.locator('.comments-summary-segment').first().evaluate(el=>getComputedStyle(el).borderTopStyle==='solid'),`${theme}/${width}: segment borders`);
      }
    }
    await page.goto('http://127.0.0.1:8765/#/12005');
    await page.waitForFunction(()=>document.getElementById('comments-view-toggle').disabled);
    check(await button.getAttribute('aria-pressed')==='false','Navigation resets summary');
    return {checks};
  } catch(error) {return {checks,failure:error.message};}
  finally {await page.unroute('**/api/**',block);}
}
