async (page) => {
  const checks=[],errors=[];let saved=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const markdown='# Selección\n\nAntes del pie.\n\n<!-- FOOTNOTE START id="p1-n1" -->\n<sup>1</sup> Primera nota.\n\nSegundo párrafo de nota.\n<!-- FOOTNOTE END id="p1-n1" -->\n\nDespués del pie.\n\n<!-- PAGE 2 -->\n\nTexto de la página siguiente.\n\n<!-- FOOTNOTE START id="p1-n2" -->\n<sup>2</sup> Otra nota distinta.\n<!-- FOOTNOTE END id="p1-n2" -->\n\nFinal del cuerpo.';
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==='/api/file' && url.searchParams.get('path')==='fixture.md')return route.fulfill({json:{content:markdown}});
    if(url.pathname==='/api/annotations' && url.searchParams.get('path')==='fixture.md'){
      if(req.method()==='PUT')saved=req.postDataJSON().annotations;
      return route.fulfill({json:{version:2,revision:'fixture',annotations:saved}});
    }
    if(['POST','PUT','DELETE'].includes(req.method()))return route.abort();
    return route.continue();
  });
  try {
    await page.goto('http://127.0.0.1:8765/?fixture='+Date.now()+'#/12001/fixture.md');
    await page.waitForFunction(()=>!document.getElementById('comments-view-toggle').disabled);
    check(await page.locator('#viewport [data-footnote-id="p1-n1"] p').count()===2,'Explicit note keeps both rendered Markdown paragraphs');
    async function select(a,b,backward=false) {
      await page.evaluate(({a,b,backward})=>{
        const root=document.querySelector('#viewport .reader');
        const find=text=>{const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);while(w.nextNode())if(w.currentNode.textContent.trim()===text)return w.currentNode;throw Error('Missing text '+text);};
        const first=find(a),last=find(b),sel=getSelection();sel.removeAllRanges();
        const anchor=backward?last:first,focus=backward?first:last;
        window.ViewerFootnotes.begin(root,anchor);
        sel.setBaseAndExtent(anchor,backward?anchor.length:0,focus,backward?0:focus.length);
        document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
      },{a,b,backward});
      await page.waitForFunction(()=>!document.getElementById('ann-menu').hidden);
      await page.locator('#ann-highlight').click();
      await page.waitForTimeout(150);
    }
    const start=await page.locator('#viewport .reader > p').filter({hasText:'Antes del pie.'}).boundingBox();
    const finish=await page.locator('#viewport .reader > p').filter({hasText:'Después del pie.'}).boundingBox();
    await page.mouse.move(start.x+2,start.y+start.height/2);
    await page.mouse.down();
    await page.mouse.move(finish.x+finish.width/2,finish.y+finish.height/2,{steps:12});
    await page.mouse.up();
    check(await page.locator('#viewport [data-footnote-id="p1-n1"]').evaluate(el=>getComputedStyle(el).userSelect==='none'),'Real mouse drag excludes footnote from native selection styling');
    await select('Antes del pie.','Después del pie.');
    check(saved.length===2 && saved.every(a=>!a.quote.includes('nota')),'Main selection saves two anchors and skips the whole note');
    check(await page.locator('#viewport [data-footnote-id] .md-ann-highlight').count()===0,'Footnotes remain visually unhighlighted');
    await select('Después del pie.','Texto de la página siguiente.');
    check(saved.every(a=>!a.quote.includes('pag.')&&!/(^|\n)2(\n|$)/.test(a.quote)),'OCR page labels never enter persisted highlights');
    check(await page.locator('#viewport .ocr-page .md-ann-highlight').count()===0,'OCR page labels are never highlighted');
    await select('Primera nota.','Final del cuerpo.');
    check(saved.filter(a=>a.quote.includes('Primera nota')).length===1,'Selection starting in a note keeps that note');
    check(saved.every(a=>!a.quote.includes('Final del cuerpo')&&!a.quote.includes('Otra nota distinta')),'Note selection cannot escape to main text or another note');
    await select('Antes del pie.','Final del cuerpo.',true);
    check(saved.every(a=>!a.quote.includes('Otra nota distinta')),'Backward selection uses anchor domain and skips other notes');
    check(await page.evaluate(()=>{
      const root=document.createElement('div');
      root.innerHTML='<p class="ocr-page">1</p><p>Cuerpo.</p><hr><p>¹ Nota vieja.</p><p>Continuación.</p><p class="ocr-page">2</p><p>Más cuerpo.</p>';
      ViewerFootnotes.mark(root);
      return root.children[4].dataset.footnoteId===root.children[3].dataset.footnoteId &&
        !!root.children[3].dataset.footnoteId && !root.children[6].dataset.footnoteId;
    }),'Legacy note paragraphs share a domain without consuming next-page prose');
    check(errors.length===0,'No browser runtime errors');
    return {checks,saved:saved.map(a=>a.quote)};
  } catch(error) {return {failure:error.message,checks,errors};}
  finally {await page.unroute('**/api/**');}
}
