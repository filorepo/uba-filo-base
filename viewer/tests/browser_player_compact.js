// Isolated CLI browser; only the existing first cached audio part is read.
async page => {
  const checks=[], errors=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  page.on('pageerror',e=>errors.push(e.message));
  await page.unrouteAll({behavior:'wait'});
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=req.url(),path=new URL(url).pathname;
    if(path==='/api/read-aloud') {
      const response=await route.fetch(),m=await response.json();
      check(m.durations?.[0]>45,'Existing audio fixture');
      return route.fulfill({json:{...m,parts:1,parts_text:m.parts_text.slice(0,1),durations:m.durations.slice(0,1)}});
    }
    if(req.method()==='POST')return route.fulfill({status:409,json:{error:'QA: no paid generation or writes'}});
    if(path==='/api/read-aloud-audio'||path==='/api/read-aloud-alignment')check(/[?&]part=0(?:&|$)/.test(url),'Cached part only');
    return route.continue();
  });
  await page.addInitScript(()=>{const Original=window.Audio;window.__compactAudio=[];window.Audio=function(...args){const a=new Original(...args);window.__compactAudio.push(a);return a;};window.Audio.prototype=Original.prototype;});
  await page.setViewportSize({width:1280,height:900});
  await page.goto('http://127.0.0.1:8765/#/12001/bibliografia/teorico-practico/ficha_de_clase_parmenides_1_20_08_26.md');
  await page.reload();
  await page.locator('#read-aloud-toggle:not([disabled])').waitFor();
  check(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w').trim()==='240px'),'Sidebar starts at minimum width');
  await page.locator('#read-aloud-toggle').click();
  await page.waitForFunction(()=>window.__compactAudio.at(-1)?.readyState>=2);
  await page.locator('#read-aloud-playback').click();
  check(await page.locator('#read-aloud-details').isHidden(),'Compact by default');
  const compact=(await page.locator('#read-aloud-player').boundingBox()).height;
  check(compact<70,'Single row with persistent timeline');
  check(await page.locator('#read-aloud-seek').isVisible(),'Timeline visible while collapsed');
  check(await page.locator('.read-aloud-caption').count()===0,'No visible IA caption');
  await page.locator('#read-aloud-expand').click();
  check(await page.locator('#read-aloud-details').isVisible(),'Expands details');
  check(await page.locator('#read-aloud-expand').getAttribute('aria-expanded')==='true','Accessible expansion state');
  await page.locator('#read-aloud-expand').click();
  await page.locator('#read-aloud-seek').evaluate(el=>{el.value='30';el.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(()=>Math.abs(window.__compactAudio.at(-1).currentTime-30)<.3);
  checks.push('Seek works while collapsed');
  await page.evaluate(()=>{window.qaNarrationResumes=0;document.addEventListener('viewer:audio-starting',()=>qaNarrationResumes++);ReadAloud.pause();});
  check(await page.evaluate(()=>__compactAudio.at(-1).paused&&Math.abs(__compactAudio.at(-1).currentTime-30)<.3),'Companion pause preserves narration position');
  await page.locator('#read-aloud-playback').click();
  await page.waitForFunction(()=>!__compactAudio.at(-1).paused&&qaNarrationResumes>0);
  check(await page.evaluate(()=>Math.abs(__compactAudio.at(-1).currentTime-30)<1),'Resuming preserved narration announces voice handoff');
  await page.evaluate(()=>ReadAloud.pause());
  await page.keyboard.down('ShiftRight');await page.keyboard.press('ArrowRight');await page.keyboard.up('ShiftRight');
  await page.waitForFunction(()=>Math.abs(window.__compactAudio.at(-1).currentTime-40)<.3);
  checks.push('Right Shift + right seeks 10s');
  await page.keyboard.down('ShiftRight');await page.keyboard.press('ArrowLeft');await page.keyboard.up('ShiftRight');
  await page.waitForFunction(()=>Math.abs(window.__compactAudio.at(-1).currentTime-30)<.3);
  await page.keyboard.down('ShiftLeft');await page.keyboard.press('ArrowRight');await page.keyboard.up('ShiftLeft');
  check(await page.evaluate(()=>Math.abs(window.__compactAudio.at(-1).currentTime-30)<.3),'Left Shift does not seek');
  await page.evaluate(()=>{const input=document.createElement('textarea');input.id='qa-editing';document.body.append(input);input.focus();});
  await page.keyboard.down('ShiftRight');await page.keyboard.press('ArrowRight');await page.keyboard.up('ShiftRight');
  check(await page.evaluate(()=>Math.abs(window.__compactAudio.at(-1).currentTime-30)<.3),'Editing does not seek');
  await page.evaluate(()=>document.getElementById('qa-editing').remove());
  await page.keyboard.press('h');
  await page.locator('#help-overlay').waitFor({state:'visible'});
  await page.keyboard.down('ShiftRight');await page.keyboard.press('ArrowRight');await page.keyboard.up('ShiftRight');
  check(await page.evaluate(()=>Math.abs(window.__compactAudio.at(-1).currentTime-30)<.3),'Modal does not seek');
  await page.keyboard.press('Escape');
  await page.locator('#zen-mode-toggle').click();
  await page.keyboard.down('ShiftRight');await page.keyboard.press('ArrowRight');await page.keyboard.up('ShiftRight');
  await page.waitForFunction(()=>Math.abs(window.__compactAudio.at(-1).currentTime-40)<.3);
  checks.push('Shortcut works in actual zen mode');
  await page.keyboard.press('Escape');
  for(const theme of ['light','dark']) for(const zen of [false,true]) {
    await page.evaluate(({theme,zen})=>{document.body.dataset.theme=theme;document.body.classList.toggle('zen-mode',zen);},{theme,zen});
    for(const width of [1280,390]) {
      await page.setViewportSize({width,height:900});
      const ids=['back','playback','forward','stop','recall','expand'];
      const boxes=await Promise.all(ids.map(id=>page.locator('#read-aloud-'+id).boundingBox()));
      check(boxes.every(b=>Math.abs(b.y-boxes[0].y)<3),`Controls aligned ${theme}/${zen}/${width}`);
      const player=await page.locator('#read-aloud-player').boundingBox();
      const timeline=await page.locator('.read-aloud-timeline').boundingBox();
      const speed=await page.locator('.audio-speed').boundingBox();
      check(timeline.x>=boxes[3].x+boxes[3].width && timeline.x+timeline.width<=speed.x && timeline.y>=boxes[0].y-4 && timeline.y<boxes[0].y+boxes[0].height,`Timeline between transport and speed ${width}`);
      check(await page.locator('#read-aloud-seek').isVisible(),`Timeline visible ${theme}/${zen}/${width}`);
      check(player.x>=0&&player.x+player.width<=width+1,`Player fits ${theme}/${zen}/${width}`);
      await page.locator('.audio-speed .repo-trigger').click();
      check(await page.getByRole('option',{name:'1.5×',exact:true}).isVisible(),'Styled options visible');
      if(zen)check(await page.locator('.audio-speed .repo-menu').evaluate(el=>getComputedStyle(el).backgroundColor==='rgb(255, 241, 229)'),'Zen menu uses FT palette');
      await page.screenshot({path:`output/playwright/player-${theme}-${zen?'zen':'normal'}-${width}.png`});
      await page.keyboard.press('Escape');
    }
  }
  await page.evaluate(()=>document.body.classList.remove('zen-mode'));
  await page.locator('#read-aloud-stop').click();
  check(errors.length===0,'No browser errors');
  await page.unrouteAll({behavior:'wait'});
  return {checks,compactHeight:compact};
}
