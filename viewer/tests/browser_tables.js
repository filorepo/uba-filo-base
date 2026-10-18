// Run with run_browser_smoke.cjs in an isolated Playwright CLI session.
// Read-only routes; synthetic tables exist only in the test browser DOM.
async (page) => {
  const checks = [];
  const check = (ok, label) => { if (!ok) throw new Error(label); checks.push(label); };
  const block = route => ['POST','PUT','DELETE'].includes(route.request().method()) ? route.abort() : route.continue();
  const size = page.viewportSize();
  await page.route('**/api/**', block);
  try {
    await page.goto('http://127.0.0.1:8765/#/12005/bibliografia/practica/guia_de_ejercicios.md');
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll('mark.md-ann-comment').length === 54);
    for (const width of [1280, 390]) {
      await page.setViewportSize({width, height:844});
      const mark = page.locator('mark.md-ann-comment').filter({hasText:/^Ejercicio 1\.4\.1$/});
      await page.mouse.move(1,1);
      await mark.evaluate(e => e.scrollIntoView({block:'center'}));
      await page.waitForTimeout(200); // Scroll temporarily suppresses new hover popups.
      await mark.hover({force:true, timeout:3000});
      await page.locator('#ann-hover').waitFor({state:'visible',timeout:3000});
      const actual = await page.locator('#ann-hover-body').evaluate(body => {
        const table = body.querySelector('table');
        body.scrollTop += table.getBoundingClientRect().top - body.getBoundingClientRect().top;
        return {
          headers:[...table.querySelectorAll('th')].every(th => {
            const range=document.createRange();range.selectNodeContents(th);
            const rects=[...range.getClientRects()];
            return getComputedStyle(th).whiteSpace==='nowrap' && rects.every(r => Math.abs(r.top-rects[0].top)<1);
          }),
          contained:body.scrollWidth<=body.clientWidth+2,
          tableRole:table.tagName,
        };
      });
      check(actual.headers, `Comentario real: encabezados completos (${width}px)`);
      check(actual.contained, `Comentario real: sin desborde del popup (${width}px)`);
      check(await page.locator('#ann-hover-body').getByRole('table').count() > 0, `Semántica accesible de tabla conservada (${width}px)`);
      await page.screenshot({path:`output/playwright/table-headers-${width}.png`});
    }
    await page.mouse.move(1,1);
    for (const theme of ['light','dark']) {
      for (const zen of [false,true]) {
        const result=await page.evaluate(({theme,zen}) => {
          document.body.dataset.theme=theme;
          document.body.classList.toggle('zen-mode',zen);
          const host=document.createElement('div');
          host.id='table-qa';host.className='reader';
          Object.assign(host.style,{position:'fixed',top:'0',left:'0',width:'330px',maxWidth:'330px',padding:'0',zIndex:'200'});
          const long='Una explicación extensa con demostración que debe poder ajustarse dentro de la celda para mantener la lectura cómoda. '.repeat(4);
          host.innerHTML=`<table id="qa-short"><thead><tr><th>Regla</th><th><strong>Datos</strong></th><th>Resultado</th></tr></thead><tbody><tr><td>I∧</td><td>A y B</td><td>${long}</td></tr></tbody></table>
            <table id="qa-wide"><thead><tr>${['Nombre completo de la regla','Condición necesaria y suficiente','Resultado esperado de la aplicación','Referencia bibliográfica del ejemplo'].map(h=>`<th><em>${h}</em></th>`).join('')}</tr></thead><tbody><tr><td>A</td><td>B</td><td>C</td><td>D</td></tr></tbody></table>`;
          document.body.append(host);
          const small=host.querySelector('#qa-short'),wide=host.querySelector('#qa-wide');
          const cell=small.querySelector('td:last-child'),range=document.createRange();range.selectNodeContents(cell);
          const wordStart=cell.firstChild.data.indexOf('demostración'),wordRange=document.createRange();
          wordRange.setStart(cell.firstChild,wordStart);wordRange.setEnd(cell.firstChild,wordStart+'demostración'.length);
          const headers=[...host.querySelectorAll('th')].every(th=>{
            const r=document.createRange();r.selectNodeContents(th);
            const rects=[...r.getClientRects()];
            // Inline emphasis has nested boxes; compare line tops, not their count.
            return getComputedStyle(th).whiteSpace==='nowrap' && rects.every(x=>Math.abs(x.top-rects[0].top)<2)
              && rects.every(x=>x.right<=th.getBoundingClientRect().right+1);
          });
          wide.scrollLeft=wide.scrollWidth;
          const result={headers,shortFits:small.scrollWidth<=small.clientWidth+2,bodyWraps:range.getClientRects().length>1,
            wholeWords:wordRange.getClientRects().length===1 && getComputedStyle(cell).overflowWrap==='normal' && getComputedStyle(cell).wordBreak==='normal',
            wideScrolls:wide.scrollWidth>wide.clientWidth && wide.scrollLeft>0,contained:host.scrollWidth<=host.clientWidth+2};
          host.remove();return result;
        },{theme,zen});
        for(const [name,ok] of Object.entries(result)) check(ok,`${theme}/${zen?'zen':'normal'}: ${name}`);
      }
    }
    await page.evaluate(()=>document.body.classList.remove('zen-mode'));
    await page.goto('http://127.0.0.1:8765/#/12001');
    await page.locator('.home-annotations-table').first().waitFor({state:'attached'});
    await page.locator('.home-annotations-table').first().evaluate(e=>{const details=e.closest('details');if(details)details.open=true;});
    await page.locator('.home-annotations-table th').first().waitFor();
    check(await page.locator('.home-annotations-table th').evaluateAll(els=>els.every(e=>getComputedStyle(e).whiteSpace==='nowrap')), 'HOME: encabezados comparten política');
    return {checks};
  } catch(e) { return {checks,failure:e.message}; }
  finally {
    await page.evaluate(()=>{document.getElementById('table-qa')?.remove();document.body.classList.remove('zen-mode');delete document.body.dataset.theme;});
    await page.unroute('**/api/**',block);
    if(size)await page.setViewportSize(size);
  }
}
