async page => {
  const checks=[];
  const check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  await page.route('**/api/**',async route=>{
    const req=route.request(),raw=req.url(),pathname=raw.split('8765')[1].split('?')[0];
    if(pathname==='/api/read-aloud') {
      const res=await route.fetch(), data=await res.json();
      check(data.durations?.[0]>0 && data.durations?.[1]>0,'Dos partes cacheadas');
      return route.fulfill({json:{...data,parts:2,parts_text:data.parts_text.slice(0,2),durations:data.durations.slice(0,2)}});
    }
    if(req.method()==='POST') return route.fulfill({status:409,json:{error:'QA: no generation'}});
    if(pathname==='/api/read-aloud-audio'||pathname==='/api/read-aloud-alignment') check(Number(raw.match(/[?&]part=(\d+)/)?.[1])<2,'Sólo partes existentes');
    return route.continue();
  });
  await page.addInitScript(()=>{const Original=window.Audio; window.__speedAudios=[]; window.Audio=function(...args){const a=new Original(...args); window.__speedAudios.push(a);return a;};window.Audio.prototype=Original.prototype;});
  await page.goto('about:blank');
  await page.goto('http://127.0.0.1:8765/#/12001/bibliografia/teorico-practico/ficha_de_clase_parmenides_1_20_08_26.md');
  await page.locator('#read-aloud-toggle:not([disabled])').waitFor();
  await page.locator('#read-aloud-toggle').click();
  await page.waitForFunction(()=>window.__speedAudios.at(-1)?.readyState>=1);
  await page.locator('.audio-speed .repo-trigger').click();
  await page.getByRole('option',{name:'1.5×',exact:true}).click();
  check(await page.evaluate(()=>window.__speedAudios.at(-1).playbackRate===1.5),'1.5× inmediato');
  await page.locator('.audio-speed .repo-trigger').click();
  await page.getByRole('option',{name:'2×',exact:true}).click();
  check(await page.evaluate(()=>window.__speedAudios.at(-1).playbackRate===2),'2× inmediato');
  await page.evaluate(()=>{const a=window.__speedAudios.at(-1);a.pause();a.currentTime=a.duration; a.dispatchEvent(new Event('ended'));});
  await page.waitForFunction(()=>window.__speedAudios.length>=2 && window.__speedAudios.at(-1).readyState>=1);
  check(await page.evaluate(()=>window.__speedAudios.at(-1).playbackRate===2),'2× conservado entre partes');
  await page.locator('#read-aloud-stop').click();
  await page.reload();
  await page.waitForFunction(()=>document.getElementById('read-aloud-speed')?.value==='2');
  checks.push('Preferencia conservada al recargar');
  await page.unrouteAll({behavior:'wait'});
  return {checks};
}
