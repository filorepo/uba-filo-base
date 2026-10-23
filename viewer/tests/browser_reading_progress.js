// Mock all TTS requests: verify modes and progress without paid generation.
async page => {
  const checks=[], requests=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const intercept=async route=>{
    const req=route.request(), pathname=req.url().split('8765')[1].split('?')[0];
    if(pathname==='/api/read-aloud') {
      requests.push({kind:'manifest', mode:req.postDataJSON().mode});
      await route.fulfill({json:{mode:req.postDataJSON().mode,parts:1,parts_text:['Comentario de prueba.'],paragraphs:['Comentario de prueba.'],durations:[2]}});
    } else if(pathname.startsWith('/api/read-aloud-')) {
      requests.push({kind:pathname,mode:(req.url().match(/[?&]mode=([^&]+)/)||[])[1]});
      await route.abort();
    } else if(['POST','PUT','DELETE'].includes(req.method())) await route.abort();
    else await route.continue();
  };
  await page.unroute('**/api/**');
  await page.route('**/api/**',intercept);
  try {
    await page.goto('http://127.0.0.1:8765/#/12005/bibliografia/practica/guia_de_ejercicios.md');
    await page.reload();
    await page.setViewportSize({width:1280,height:900});
    await page.waitForFunction(()=>!document.getElementById('comments-view-toggle').disabled);
    await page.evaluate(()=>{document.getElementById('viewport').scrollTop=0;});
    await page.waitForFunction(()=>document.querySelector('[data-reading-percent]').textContent==='0%');
    check(true,'Beginning is 0%');
    const desktopLayout=await page.locator('.crumb').evaluate(el=>{const barElement=el.closest('.topbar'),bar=barElement.getBoundingClientRect(),title=el.querySelector(':scope>strong').getBoundingClientRect(),icons=el.querySelector(':scope>.reading-progress-chips').getBoundingClientRect(),watch=el.querySelector('.reading-stopwatch').getBoundingClientRect(),disc=el.querySelector('.reading-completion-disc').getBoundingClientRect(),documentTitle=el.querySelector('.crumb-document').getBoundingClientRect(),center=rect=>(rect.top+rect.bottom)/2,barContentCenter=bar.top+barElement.clientHeight/2,borderGap=bar.bottom-documentTitle.bottom;return {ok:Math.abs(barContentCenter-center(title))<=.5&&Math.abs(barContentCenter-center(watch))<=.5&&Math.abs(center(watch)-center(disc))<=.5&&Math.abs(watch.top-disc.top)<=.5&&icons.left>=title.right&&documentTitle.top>=title.bottom-1&&borderGap>=3,centers:{barContent:barContentCenter,title:center(title),watch:center(watch),disc:center(disc)},documentTop:documentTitle.top,titleBottom:title.bottom,borderGap};});
    if(!desktopLayout.ok) throw Error(`Desktop indicator layout: ${JSON.stringify(desktopLayout)}`);
    check(true,'Title and both indicators sit exactly on the topbar vertical midpoint');
    await page.setViewportSize({width:390,height:900});
    await page.screenshot({path:'output/playwright/reading-progress-mobile.png'});
    const mobileLayout=await page.locator('.crumb').evaluate(el=>{const title=el.querySelector(':scope>strong').getBoundingClientRect(),icons=el.querySelector(':scope>.reading-progress-chips').getBoundingClientRect(),watch=el.querySelector('.reading-stopwatch').getBoundingClientRect(),disc=el.querySelector('.reading-completion-disc').getBoundingClientRect(),documentTitle=el.querySelector('.crumb-document').getBoundingClientRect(),center=rect=>(rect.top+rect.bottom)/2;return {ok:Math.abs(center(title)-center(watch))<=1&&Math.abs(center(watch)-center(disc))<=.5&&Math.abs(watch.top-disc.top)<=.5&&icons.left>=title.right&&documentTitle.top>=title.bottom-1&&el.scrollWidth<=el.clientWidth+1,title:{top:title.top,bottom:title.bottom,right:title.right},watch:{top:watch.top,bottom:watch.bottom},disc:{top:disc.top,bottom:disc.bottom},icons:{left:icons.left},documentTitle:{top:documentTitle.top},overflow:el.scrollWidth-el.clientWidth};});
    if(!mobileLayout.ok) throw Error(`Mobile indicator layout: ${JSON.stringify(mobileLayout)}`);
    check(true,'Mobile keeps indicators beside the title without horizontal overflow');
    await page.setViewportSize({width:1280,height:900});
    const initial=await page.locator('.topbar [data-reading-minutes]').textContent();
    await page.evaluate(()=>{const v=document.getElementById('viewport');v.scrollTop=(v.scrollHeight-v.clientHeight)/3;});
    await page.waitForFunction(()=>parseInt(document.querySelector('[data-reading-percent]').textContent)>=32);
    check(await page.locator('.topbar [data-reading-minutes]').textContent()!==initial,'Remaining minutes decrease with scroll');
    check(await page.locator('.topbar [data-reading-completion]').evaluate(el=>el.style.getPropertyValue('--reading-progress')===el.textContent.trim()),'Completion disc fill matches the displayed percentage');
    await page.screenshot({path:'output/playwright/reading-progress-partial.png'});
    await page.evaluate(()=>{const v=document.getElementById('viewport');v.scrollTop=v.scrollHeight;});
    await page.waitForFunction(()=>document.querySelector('[data-reading-percent]').textContent==='100%');
    check(await page.locator('.topbar [data-reading-minutes]').textContent()==='0m','End is 100%, zero remaining');
    check(await page.locator('.topbar [data-reading-completion]').evaluate(el=>el.style.getPropertyValue('--reading-progress')==='100%'),'Completion disc fill reaches 100%');
    await page.screenshot({path:'output/playwright/reading-progress.png'});
    await page.keyboard.press('Alt+z');
    check(await page.locator('.reading-progress-zen').isVisible(),'Zen indicators visible');
    for(const theme of ['light','dark']){
      await page.evaluate(value=>document.body.dataset.theme=value,theme);
      const ratios=await page.locator('.reading-progress-zen').evaluate(el=>{
        const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number),lum=color=>color.map(value=>{value/=255;return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;}).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0),ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        return [...el.querySelectorAll('.reading-stopwatch>span,.reading-completion-disc>span')].map(label=>ratio(lum(rgb(getComputedStyle(label).color)),lum(rgb(getComputedStyle(label).backgroundColor))));
      });
      check(ratios.every(value=>value>=4.5),`Zen ${theme} indicator labels meet 4.5:1 contrast`);
      await page.screenshot({path:`output/playwright/reading-progress-zen-${theme}.png`});
    }
    await page.keyboard.press('Alt+z');
    await page.locator('#read-aloud-toggle').dispatchEvent('click');
    await page.waitForFunction(()=>document.querySelector('#read-aloud-status').textContent!=='Preparando lectura…');
    await page.waitForTimeout(800);
    check(requests.some(r=>r.kind==='manifest'&&r.mode==='text'),'Text manifest uses text mode');
    await page.keyboard.press('Alt+8');
    check(await page.locator('#read-aloud-toggle').isEnabled(),'Comments audio button enabled');
    await page.locator('#read-aloud-toggle').click();
    await page.waitForTimeout(300);
    check(requests.some(r=>r.kind==='manifest'&&r.mode==='comments'),'Comments manifest uses comments mode');
    check(requests.some(r=>r.kind==='/api/read-aloud-audio'&&r.mode==='comments'),'Comments audio uses separate mode');
    check(requests.some(r=>r.kind==='/api/read-aloud-alignment'&&r.mode==='comments'),'Comments alignment uses separate mode');
    await page.keyboard.press('Alt+8');
    await page.locator('#read-aloud-toggle').click();
    await page.waitForTimeout(300);
    check(requests.filter(r=>r.kind==='manifest').at(-1).mode==='text','Returning to book selects original audio');
    await page.evaluate(()=>window.ReadAloud.stop());
    await page.evaluate(()=>{document.getElementById('viewport').scrollTop=0;});
    await page.keyboard.press('Alt+z');
    check(await page.locator('.reading-progress-zen').isVisible(),'Zen chips visible');
    check(await page.locator('.reading-progress-zen').evaluate(el=>getComputedStyle(el).position==='fixed'),'Zen chips fixed at upper right');
    check(await page.locator('.reading-progress-zen .reading-stopwatch').count()===1&&await page.locator('.reading-progress-zen .reading-completion-disc').count()===1,'Zen has stopwatch and filled progress icons');
    check(await page.locator('.reading-progress-zen').evaluate(el=>el.getBoundingClientRect().bottom < document.querySelector('#viewport > .reader').getBoundingClientRect().top + parseFloat(getComputedStyle(document.querySelector('#viewport > .reader')).paddingTop)),'Zen indicators clear the first text line');
    await page.keyboard.press('Alt+z');
    return {checks,requests};
  } catch(error) {return {checks,requests,failure:error.message};}
  finally {await page.unroute('**/api/**',intercept);}
}
