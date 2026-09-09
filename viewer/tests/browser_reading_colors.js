async (page) => {
  await page.goto('http://127.0.0.1:8765/#/12001/__tag__/primer_parcial');
  await page.locator('.reading-row').first().waitFor();
  const results=[];
  for(const theme of ['light','dark','zen']) {
    await page.evaluate(theme=>{
      document.body.dataset.theme=theme==='light'?'light':'dark';
      document.body.classList.toggle('zen-mode',theme==='zen');
      document.querySelectorAll('.reading-row').forEach((r,i)=>{ r.hidden=i>4; r.dataset.readingState=String(i%5); });
    },theme);
    await page.setViewportSize({width:1280,height:1300});
    await page.locator('.reading-row').first().scrollIntoViewIfNeeded();
    const contrasts=await page.evaluate(()=>{
      const lum=rgb=>rgb.map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
      return [...document.querySelectorAll('.reading-row')].slice(0,5).map(row=>{
        const ink=getComputedStyle(row.querySelector('a')).color.match(/[\d.]+/g).slice(0,3).map(Number);
        const colors=getComputedStyle(row).getPropertyValue('--reading-background').match(/#[0-9a-f]{6}/gi);
        return Math.min(...colors.map(hex=>{const bg=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));const a=lum(ink),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);}));
      });
    });
    if(contrasts.some(c=>c<4.5)) throw Error(theme+' contraste insuficiente: '+contrasts);
    results.push({theme,contrasts});
    await page.screenshot({path:`output/playwright/reading-colors-${theme}.png`});
  }
  await page.reload();
  return {checks:results};
}
