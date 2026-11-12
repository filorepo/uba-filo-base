// In-memory book and annotations; all writes and paid APIs are blocked.
async page => {
  page.setDefaultTimeout(7000);
  const checks=[],errors=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const count=650, path='bibliografia/long-performance-fixture.md';
  const paragraphs=Array.from({length:count},(_,i)=>`Pasaje único ${i+1}: Platón examina una cuestión extensa. `+'El argumento necesita una lectura cuidadosa. '.repeat(12));
  const multiline='Primera línea de la selección.\n \nSegunda línea de la selección.';
  const markdown='# Libro de prueba\n\n$\\forall x (Px \\to Qx)$ y $\\frac{a}{b}$.\n\n$$\\begin{aligned}p &\\to q \\\\ q &\\to r\\end{aligned}$$\n\n'+paragraphs.map((p,i)=>`## Capítulo ${i+1}\n\n<p class="ocr-page"><strong>${i+1}</strong></p>\n\n${p}`).join('\n\n')+`\n\n<p id="qa-multiline">${multiline}</p>\n\nFinal buscable irrepetible Ω.`;
  const annotations=paragraphs.map((p,i)=>({id:'h'+i,type:'highlight',quote:p.slice(0,45),prefix:'',suffix:''}));
  annotations.push({id:'overlap',type:'comment',quote:paragraphs[320].slice(9,70),prefix:paragraphs[320].slice(0,9),suffix:'',comment:'Comentario superpuesto',title:'Nota intermedia',group_id:'g'});
  annotations.push({id:'inline',type:'highlight',quote:'buscable irrepetible',prefix:'Final ',suffix:' Ω.'});
  annotations.push({id:'multiline',type:'highlight',quote:multiline,prefix:'',suffix:''});
  annotations.push({id:'after-split',type:'comment',quote:'Segunda línea de la selección.',prefix:'',suffix:'',comment:'Nota tras separar líneas',group_id:'split'});
  const handler=route=>{
    const req=route.request(),url=new URL(req.url());
    if(['POST','PUT','DELETE'].includes(req.method()))return route.abort();
    if(url.pathname==='/api/file'&&url.searchParams.get('path')===path)return route.fulfill({json:{content:markdown}});
    if(url.pathname==='/api/annotations'&&url.searchParams.get('path')===path)return route.fulfill({json:{annotations,revision:'fixture',version:2}});
    if(url.pathname==='/api/authors')return route.fulfill({json:{items:[{id:'platon',name:'Platón',aliases:['Platon'],review_status:'reviewed'}]}});
    return route.continue();
  };
  const errorHandler=error=>errors.push(error.message);page.on('pageerror',errorHandler);
  await page.route('**/api/**',handler);
  try {
    await page.goto('http://127.0.0.1:8765/?long-fixture='+Date.now()+'#/12001');
    await page.waitForFunction(()=>document.querySelector('.home'));
    await page.evaluate(()=>{
      const original=document.createTreeWalker.bind(document);window.longBookWalks=0;
      document.createTreeWalker=(root,...args)=>{if(root.matches?.('article.reader'))window.longBookWalks++;return original(root,...args);};
    });
    const started=Date.now();
    await page.evaluate(path=>{location.hash='#/12001/'+path;},path);
    await page.waitForFunction(()=>document.querySelector('mark[data-ann-id="inline"]')&&document.querySelectorAll('.syn-author').length===650);
    const readyMs=Date.now()-started;
    await page.waitForTimeout(300);
    const metrics=await page.evaluate(()=>({walks:window.longBookWalks,nodes:document.querySelectorAll('.reader *').length}));
    metrics.readyMs=readyMs;
    check(metrics.walks<20,'Hundreds of annotations share a text map instead of traversing the whole book twice each');
    check(await page.locator('#viewport > article.reader').count()===1,'One continuous reader');
    check(await page.locator('.ocr-page').count()===count,'All 650 pages stay in the document');
    check(await page.locator('mark.md-ann-highlight').count()>=651,'Every highlight including the final page is applied');
    check(await page.locator('mark[data-ann-id="overlap"]').evaluateAll(nodes=>nodes.map(n=>n.textContent).join(''))===paragraphs[320].slice(9,70),'Overlapping comment keeps original offsets');
    check(await page.locator('mark[data-ann-id="inline"]').textContent()==='buscable irrepetible','Later annotation in a split text node keeps offsets');
    check(await page.locator('#qa-multiline mark.md-ann-highlight').evaluateAll(nodes=>nodes.every(n=>n.textContent.trim())), 'Multiline highlight preserves blank lines outside marks');
    check(await page.locator('mark[data-ann-id="after-split"]').textContent()==='Segunda línea de la selección.', 'Shared map stays correct after several splits of the same text node');
    check(await page.locator('.reader.native-math').count()===1,'Large book uses native MathML');
    check(await page.locator('.reader .katex-html').count()===0,'Large formulas do not duplicate positioned HTML trees');
    check(await page.locator('.reader math mfrac').count()===1,'Native formula preserves fraction structure');
    check(await page.locator('.reader math mtable').count()>=1,'Aligned derivation preserves mathematical rows');
    check(await page.locator('.ink-cursor').count()===0,'Pointer does not allocate animated overlays');
    check(await page.evaluate(()=>window.find('Final buscable irrepetible Ω.',false,false,true)),'Native browser find reaches the end of the full book');
    await page.evaluate(()=>window.getSelection().removeAllRanges());
    await page.locator('#zen-mode-toggle').click();
    await page.locator('#zen-tools-open').click();
    check(await page.locator('#zen-outline a').count()===651,'Zen index includes every chapter');
    await page.locator('#zen-outline a').last().click();
    check(await page.evaluate(()=>{const h=[...document.querySelectorAll('.reader h2')].at(-1),vp=document.getElementById('viewport'),r=h.getBoundingClientRect();return r.top>=vp.getBoundingClientRect().top-2&&r.top<innerHeight;}),'Index jumps directly to the last chapter');
    await page.keyboard.press('Alt+z');
    await page.evaluate(()=>{
      const top=document.getElementById('viewport').getBoundingClientRect().top;
      window.expectedCurrentPage=[...document.querySelectorAll('.ocr-page strong')].filter(mark=>mark.getBoundingClientRect().top-top<=96).at(-1)?.textContent.trim() || '';
      window.pageGeometryReads=0;
      window.originalBookRect=Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect=function(...args){if(this.matches('.ocr-page strong'))window.pageGeometryReads++;return window.originalBookRect.apply(this,args);};
    });
    await page.keyboard.press('Alt+p');
    check(await page.locator('#goto-page-input').inputValue()===await page.evaluate(()=>window.expectedCurrentPage),'OCR page dialog matches the original position semantics');
    metrics.pageGeometryReads=await page.evaluate(()=>{Element.prototype.getBoundingClientRect=window.originalBookRect;return window.pageGeometryReads;});
    check(metrics.pageGeometryReads<=12,'Page lookup measures only logarithmically many OCR positions');
    await page.locator('#goto-page-input').fill('400');
    await page.locator('#goto-page-input').press('Enter');
    check(await page.evaluate(()=>{const p=[...document.querySelectorAll('.ocr-page')][399],vp=document.getElementById('viewport');return Math.abs(p.getBoundingClientRect().top-vp.getBoundingClientRect().top)<100;}),'Direct page jump reaches any page of the book');
    await page.locator('#viewport mark[data-ann-id="overlap"]').first().evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.locator('#viewport mark[data-ann-id="overlap"]').first().focus();
    await page.keyboard.press('Enter');
    await page.locator('#ann-hover').waitFor({state:'visible'});
    check((await page.locator('#ann-hover-body').textContent()).includes('Comentario superpuesto'),'Comment remains usable inside a large book');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Alt+8');
    await page.waitForFunction(()=>document.querySelector('[data-reader-ui="comments"]'));
    await page.keyboard.press('Alt+8');
    await page.waitForFunction(()=>document.querySelectorAll('.ocr-page').length===650);
    check(await page.locator('mark[data-ann-id="inline"]').textContent()==='buscable irrepetible','Comments view restores full book and annotations');
    check(errors.length===0,'No JavaScript errors');
    return {checks,metrics};
  } catch(error){return {checks,errors,diagnostics:await page.evaluate(()=>({walks:window.longBookWalks})),failure:error.message};}
  finally {await page.unroute('**/api/**',handler);page.off('pageerror',errorHandler);}
}
