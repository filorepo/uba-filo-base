// Read-only regression: actual comment popup with temporary Markdown fixtures.
async (page) => {
  const checks = [];
  const check = (ok, label) => { if (!ok) throw new Error(label); checks.push(label); };
  const block = route => route.request().method() === 'POST' ? route.abort() : route.continue();
  await page.route('**/api/**', block);
  try {
    await page.goto('http://127.0.0.1:8765/#/12005/bibliografia/practica/guia_de_ejercicios.md');
    await page.reload();
    const mark = page.locator('mark.md-ann-comment').filter({hasText:/^Ejercicio 1\.4\.1$/});
    await mark.waitFor();
    await page.mouse.move(1, 1);
    await mark.evaluate(el => el.scrollIntoView({block:'center'}));
    // Scrolling intentionally suppresses automatic hover for 180 ms.
    await page.waitForTimeout(200);
    await mark.hover({force:true});
    await mark.dispatchEvent('mouseover');
    await page.locator('#ann-hover-body .reader').waitFor({state:'attached'});
    for (const theme of ['light', 'dark']) {
      for (const zen of [false, true]) {
        const result = await page.evaluate(({theme, zen}) => {
          document.body.dataset.theme = theme;
          document.body.classList.toggle('zen-mode', zen);
          const reader = document.querySelector('#ann-hover-body .reader');
          const fixture = document.createElement('section');
          fixture.innerHTML = '<h3>Contraste de comentarios</h3><p>Texto <strong>en negrita</strong> y <a href="#">enlace</a>.</p><blockquote>Una cita legible.</blockquote><p><code>p → q</code></p><table><thead><tr><th>Regla</th><th>Resultado</th></tr></thead><tbody><tr><td>E→</td><td>q</td></tr><tr><td>I∧</td><td>p ∧ q</td></tr></tbody></table>';
          reader.append(fixture);
          const rgb = color => (color.match(/[\d.]+/g) || []).map(Number);
          const luminance = color => color.slice(0,3).map(v => v/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4).reduce((s,v,i) => s+v*[.2126,.7152,.0722][i],0);
          const background = el => {
            const layers=[];
            for(let n=el;n;n=n.parentElement)layers.push(rgb(getComputedStyle(n).backgroundColor));
            return layers.reverse().reduce((base,c) => {const a=c[3]??1;return base.map((v,i)=>(c[i]??0)*a+v*(1-a));},[255,255,255]);
          };
          const ratios = [...fixture.querySelectorAll('h3,p,strong,a,blockquote,code,th,td')].map(el => {
            const fg=luminance(rgb(getComputedStyle(el).color)),bg=luminance(background(el));
            return {element:el.tagName,ratio:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)};
          });
          const main = getComputedStyle(document.querySelector('#viewport > .reader'));
          fixture.remove();
          return {ratios,mainBackground:main.backgroundColor};
        }, {theme, zen});
        check(result.ratios.every(x=>x.ratio>=4.5), `${theme}/${zen?'zen':'normal'}: comment contrast >= 4.5:1 (${Math.min(...result.ratios.map(x=>x.ratio)).toFixed(2)})`);
        if(zen)check(result.mainBackground==='rgb(255, 241, 229)', `${theme}/zen: FT Pink preserved`);
      }
    }
    return {checks};
  } catch(e) { return {checks,failure:e.message}; }
  finally {
    await page.evaluate(()=>{document.body.classList.remove('zen-mode');delete document.body.dataset.theme;});
    await page.unroute('**/api/**',block);
  }
}
