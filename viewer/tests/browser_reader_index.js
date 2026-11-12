async(page)=>{
 const checks=[];const check=(v,s)=>{if(!v)throw Error(s);checks.push(s);};
 await page.route('**/api/**',r=>r.request().method()==='POST'?r.abort():r.continue());
 try{
 await page.goto('http://127.0.0.1:8765/#/base/README.md');
 const button=page.locator('#reader-index-toggle');await button.waitFor();await page.waitForFunction(()=>!document.getElementById('reader-index-toggle').disabled);
 check(await page.locator('.crumb [data-reading-pages]').isHidden(),'page circle is hidden without printed pagination');
 await button.click();await page.locator('.zen-index-dialog[open]').waitFor();
 check(await page.locator('#zen-outline a').count()>0,'normal index has headings');
 await page.waitForFunction(()=>!document.querySelector('.zen-index-dialog')?._motion);
 check(await page.evaluate(()=>document.querySelector('.zen-index-dialog').getBoundingClientRect().left>=document.querySelector('#viewport').getBoundingClientRect().left),'index overlays reader');
 await page.keyboard.press('Alt+KeyI');
 check(await page.evaluate(()=>{const p=document.querySelector('.zen-index-dialog');return p.open&&p._closing&&p._motion.effect.getKeyframes().at(-1).transform.startsWith('translateX(-');}),'index slides left before closing');
 await page.waitForFunction(()=>!document.querySelector('.zen-index-dialog'));
 await page.keyboard.press('Alt+KeyI');check(await page.locator('.zen-index-dialog[open]').count()===1,'shortcut toggles index');
 check(await page.locator('.click-spark').count()>0,'shortcut sparks');
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.zen-index-dialog'));
 await page.evaluate(()=>{const r=document.querySelector('#viewport .reader');r.innerHTML='<h1>Libro</h1><p class="ocr-page">14</p><p>'+('palabra '.repeat(16799))+'</p><p class="ocr-page"><strong>200</strong></p>';document.dispatchEvent(new CustomEvent('viewer:md-ready',{detail:{reader:r}}));});
 await page.waitForFunction(()=>document.querySelector('[data-reading-page-label]').textContent==='pag. 14 / 200');
 check(true,'page indicator preserves printed numbering');
 check(await page.evaluate(()=>{const p=document.querySelector('.crumb .reading-page-disc'),label=p.querySelector('[data-reading-page-label]');return p.getBoundingClientRect().height===34 && label.getBoundingClientRect().left-p.getBoundingClientRect().left>=10;}),'page indicator uses a padded rounded rectangle');
 check(await page.locator('[data-reading-minutes]').first().textContent()==='1:24','hour duration is compact');
 await page.evaluate(()=>{const v=document.getElementById('viewport');v.scrollTop=v.scrollHeight;});
 await page.waitForFunction(()=>document.querySelector('[data-reading-percent]').textContent==='100%');
 check(await page.locator('[data-reading-page-label]').first().textContent()==='pag. 200 / 200','Bottom of document shows final OCR page even when its marker cannot reach the top');
 check(await page.locator('.crumb .reading-completion-disc').evaluate(node=>node.classList.contains('is-complete')&&getComputedStyle(node).backgroundImage==='none'),'100 percent uses uninterrupted solid fill');
 await page.evaluate(()=>document.getElementById('viewport').scrollTop=0);

 await button.click();await page.locator('#zen-outline a').first().click();await page.waitForFunction(()=>!document.querySelector('.zen-index-dialog'));
 check(true,'heading navigation closes panel');
 await page.locator('#zen-mode-toggle').click();await page.keyboard.press('Alt+KeyI');await page.locator('.zen-index-dialog[open]').waitFor();
 check(true,'zen shares index shortcut');await page.keyboard.press('Alt+KeyZ');await page.waitForFunction(()=>!document.body.classList.contains('zen-mode'));
 check(true,'zen exits with index open');return {checks};
 }catch(e){return {checks,failure:e.message};}
}
