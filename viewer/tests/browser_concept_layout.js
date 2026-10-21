// Layout regression with read-only real content and in-memory annotations.
async page => {
  page.setDefaultTimeout(7000);
  const checks = [], errors = [];
  const check = (ok, label) => { if (!ok) throw Error(label); checks.push(label); };
  const origin = 'http://127.0.0.1:8765';
  const quotes = ['Ancla breve.', 'Selección a mitad de línea.', 'Cita filosófica.', 'Elemento de lista.', 'Último pasaje.', 'Otro segmento breve.', 'filosófica'];
  const markdown = '# Conceptos\n\n<!-- PAGE 1 -->\n\n1\n\n' + quotes[0] + '\n\nIntroducción al argumento. ' + quotes[1] + ' y ' + quotes[5] + '\n\n> ' + quotes[2] + '\n\n1. ' + quotes[3] + '\n\n<!-- PAGE 2 -->\n\n2\n\n42\n\n' + quotes[4];
  const annotations = quotes.map((quote, i) => ({id: 'layout-' + i, type: 'concept', quote, prefix: '', suffix: '', concept: i === 2 ? '> Una cita sin sangría adicional.' : i === 3 ? '- Primer argumento\n- Segundo argumento' : i === 4 ? 'Primera idea.\n\nSegunda idea con una explicación adicional.' : 'Un concepto suficientemente desarrollado para comprobar el espacio de los controles y la separación entre conceptos.'}));
  const route = async route => {
    const req = route.request(), url = new URL(req.url());
    if (['POST', 'PUT', 'DELETE'].includes(req.method())) return route.abort();
    if (url.searchParams.get('path') === 'concept-layout-fixture.md') {
      if (url.pathname === '/api/file') return route.fulfill({json: {content: markdown}});
      if (url.pathname === '/api/annotations') return route.fulfill({json: {version: 2, revision: 'fixture', annotations}});
    }
    return route.continue();
  };
  const measure = () => {
    const panels = [...document.querySelectorAll('.concept-panel')].sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top);
    return {
      count: panels.length,
      aligned: panels.every(p=>Math.abs(p.getBoundingClientRect().left-panels[0].getBoundingClientRect().left)<0.5),
      gap: Math.min(...panels.slice(1).map((p,i)=>p.getBoundingClientRect().top-panels[i].getBoundingClientRect().bottom)),
      maxGap: Math.max(...panels.slice(1).map((p,i)=>p.getBoundingClientRect().top-panels[i].getBoundingClientRect().bottom)),
      fullWidth: panels.every(p=>Math.abs(p.getBoundingClientRect().width-panels[0].getBoundingClientRect().width)<0.5),
      centered: panels.every(p=>{
        const b=p.querySelector('.concept-panel-body'), children=[...b.children].map(c=>c.getBoundingClientRect()), rect=p.getBoundingClientRect();
        const top=Math.min(...children.map(r=>r.top)), bottom=Math.max(...children.map(r=>r.bottom));
        return Math.abs((top+bottom-rect.top-rect.bottom)/2)<1 && [...b.querySelectorAll('p,li')].every(c=>getComputedStyle(c).textAlign==='center');
      }),
      clearHeader: panels.every(p=> {
        const body=p.querySelector('.concept-panel-body'), walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
        let node; while ((node=walker.nextNode()) && !node.textContent.trim()) {}
        if (!node) return true;
        const range=document.createRange();range.selectNodeContents(node);
        return range.getBoundingClientRect().top-p.querySelector('.concept-panel-head').getBoundingClientRect().bottom>=4;
      }),
      anchored: panels.every(p=>{
        const marks=[...document.querySelectorAll('mark.md-ann-concept')].filter(m=>m.dataset.annId===p.dataset.annId);
        const top=Math.min(...marks.flatMap(m=>[...m.getClientRects()].map(r=>r.top)));
        return Math.abs(p.getBoundingClientRect().top-top+2)<0.1;
      }),
      clipped: panels.some(p=>{const b=p.querySelector('.concept-panel-body');return b.scrollHeight>b.clientHeight+1;}),
      visiblePages: [...document.querySelectorAll('#viewport .ocr-page')].filter(p=>p.getClientRects().length).length,
      lastBottom: panels.at(-1)?.getBoundingClientRect().bottom,
      readerBottom: document.querySelector('#viewport > .reader').getBoundingClientRect().bottom,
    };
  };
  page.on('pageerror', error=>errors.push(error.stack));
  await page.route('**/api/**', route);
  try {
    await page.setViewportSize({width:1280,height:900});
    await page.goto(origin+'/?concept-layout='+Date.now()+'#/12001/bibliografia/teorico/unidad_4/FICHA_el_simil_de_la_caverna_2c_2026.md');
    await page.locator('mark.md-ann-concept').first().waitFor();
    check(await page.locator('#viewport .ocr-page').count()===20, 'Real caverna: recognize 20 legacy page markers');
    await page.keyboard.press('Alt+x');
    await page.locator('.concept-panel').first().waitFor();
    let layout=await page.evaluate(measure);
    check(layout.aligned && layout.fullWidth && layout.centered && layout.anchored && layout.visiblePages===0 && layout.gap>=16 && layout.maxGap<=250 && layout.clearHeader && !layout.clipped, 'Real caverna: centered full-width text, hidden pages, safe headers and exact source anchors without accumulating gaps');
    const realAnnotations=await page.request.get(origin+'/api/annotations?repo=12001&path=bibliografia/teorico/unidad_4/FICHA_el_simil_de_la_caverna_2c_2026.md').then(r=>r.json());
    check(await page.evaluate(annotations=>{
      const normalize=text=>text.replace(/\s+/g,' ').trim();
      const marked=[...document.querySelectorAll('mark.md-ann-concept')];
      return annotations.filter(a=>a.type==='concept').every(a=>{
        const marks=marked.filter(m=>m.dataset.annId===a.id);
        return !marks.length || normalize(marks.map(m=>m.textContent).join(''))===normalize(a.quote);
      });
    },realAnnotations.annotations), 'Every displayed real concept overlays its exact saved source quote');
    check(await page.locator('.concept-panel').filter({hasText:'Marcación de relectura:'}).evaluate(p=>Math.abs(p.clientWidth-document.querySelector('.concept-panel').clientWidth)<1), 'Real rereading concept uses the full panel width');
    // Repeated layout passes must keep source anchors and spacing stable.
    const stableHeight=await page.locator('#viewport > .reader').evaluate(r=>r.scrollHeight);
    await page.evaluate(()=>{for(let i=0;i<3;i++)window.dispatchEvent(new Event('resize'));});
    layout=await page.evaluate(measure);
    check(layout.anchored && Math.abs(await page.locator('#viewport > .reader').evaluate(r=>r.scrollHeight)-stableHeight)<1, 'Repeated refresh does not accumulate spacing or displace quotes');
    for (const width of [390,1280]) {
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      layout=await page.evaluate(measure);
      check(layout.anchored && layout.gap>=16 && layout.centered && !layout.clipped, `Real caverna/${width}: source anchors preserved after resize`);
    }
    const rereading=page.locator('.concept-panel').filter({hasText:'Marcación de relectura:'});
    await rereading.scrollIntoViewIfNeeded();
    await rereading.hover();
    const originalId=await rereading.getAttribute('data-ann-id');
    const source=page.locator(`mark.md-ann-concept[data-ann-id="${originalId}"]`);
    const panelCenter=await rereading.evaluate(p=>{const r=p.getBoundingClientRect();return r.top+r.height/2;});
    await page.keyboard.press('Alt+x');
    await page.waitForFunction(()=>document.getElementById('concept-mode-toggle').getAttribute('aria-pressed')==='false');
    const sourceCenter=await source.evaluate(m=>{const r=m.getBoundingClientRect();return r.top+r.height/2;});
    check((await source.textContent()).trim()==='Volvamos a nuestro texto:' && Math.abs(sourceCenter-panelCenter)<2, 'Exit X reveals the exact rereading quote at the same viewport position');
    await source.hover();
    await page.keyboard.press('Alt+x');
    await rereading.waitFor();
    const restoredCenter=await rereading.evaluate(p=>{const r=p.getBoundingClientRect();return r.top+r.height/2;});
    check(Math.abs(restoredCenter-panelCenter)<2, 'Enter X returns to the same concept and source context');
    await page.goto(origin+'/#/12001/concept-layout-fixture.md');
    await page.locator('mark.md-ann-concept').first().waitFor();
    for (const width of [1280,390]) for (const theme of ['light','dark']) for (const zen of [false,true]) {
      await page.setViewportSize({width,height:900});
      await page.evaluate(({theme,zen})=>{document.body.dataset.theme=theme;document.body.classList.toggle('zen-mode',zen);window.dispatchEvent(new Event('resize'));},{theme,zen});
      if (!await page.locator('#concept-mode-toggle').getAttribute('aria-pressed').then(v=>v==='true')) await page.keyboard.press('Alt+x');
      await page.locator('.concept-panel').first().waitFor();
      layout=await page.evaluate(measure);
      const label=`${width}/${theme}/${zen?'zen':'reader'}`;
      check(layout.count===7 && layout.aligned && layout.fullWidth && layout.centered && layout.anchored && layout.gap>=16 && layout.clearHeader && !layout.clipped && layout.visiblePages===0, label+': all layout requirements');
      check(layout.readerBottom>=layout.lastBottom, label+': final concept above document footer');
      check(await page.locator('.concept-panel-body blockquote p').evaluate(p=>Math.abs(p.getBoundingClientRect().left-p.closest('.concept-panel-body').getBoundingClientRect().left-parseFloat(getComputedStyle(p.closest('.concept-panel-body')).paddingLeft))<1),label+': blockquote has no extra indent');
      check(await page.locator('.concept-panel-body ul li').count()===2,label+': list items preserved');
      check(await page.locator('#viewport > .reader > p').filter({hasText:/^42$/}).isVisible(), label+': academic number stays visible');
      await page.locator('.concept-panel').first().hover();
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.concept-panel-head')).opacity==='1');
      check(await page.locator('.concept-panel-head').first().evaluate(el=>getComputedStyle(el).opacity==='1'),label+': hover controls visible');
      await page.screenshot({path:`output/playwright/concepts-${width}-${theme}-${zen?'zen':'reader'}.png`});
      await page.keyboard.press('Alt+x');
      await page.waitForFunction(()=>document.getElementById('concept-mode-toggle').getAttribute('aria-pressed')==='false');
      check(await page.locator('.concept-panel').count()===0 && await page.locator('#viewport .ocr-page:visible').count()===2,label+': exit restores page markers');
      check(await page.locator('[data-concept-reserved-space]').count()===0,label+': exit restores source spacing');
      check(await page.locator('[data-concept-ui=spacer]').count()===0,label+': exit removes inline spacers');
      check(await page.locator('#viewport > .reader').evaluate(r=>[...r.querySelectorAll('mark.md-ann-concept')].every(m=>m.textContent.trim().length>0)),label+': source text nodes preserved');
    }
    // Existing bookmark code still expects an SVG after the Iconoir migration.
    // Report that unrelated baseline error while failing on any other exception.
    const baselineErrors=errors.filter(error=>error.includes('at paintBookmark '));
    check(errors.length===baselineErrors.length, 'No concept or Markdown browser exceptions');
    return {checks, baselineErrors};
  } catch(error) { return {checks, failure:error.message, errors}; }
  finally { await page.unroute('**/api/**',route); }
}
