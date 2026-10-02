// Hermetic browser fixture. Provider calls, preferences and documents stay in memory.
async page=>{
  page.setDefaultTimeout(7000);
  const checks=[],errors=[],requests=[];let failed=false,conflict=false,active='legacy',revision='r1',voice='marin',delayAudio=false;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const config=()=>({voice,profile:'academic',speed:1,omissions:{tables:true,footnotes:true,image_descriptions:false}});
  const settings=()=>({saved:config(),effective:config(),revision,config_hash:voice,overrides:{},voices:['cedar','marin'],profiles:{academic:{label:'Académico'},narrative:{label:'Narrativo'},low:{label:'Grave'}}});
  const item=id=>({generation_id:id,voice:id==='legacy'?'cedar':'marin',profile:'academic',parts:1,prepared_parts:1,ready:true,legacy:id==='legacy',source_changed:false,config_hash:id==='legacy'?'cedar':'marin',created_at:'2026-10-02T00:00:00Z'});
  const manifest=id=>({generation_id:id,voice:id==='legacy'?'cedar':'marin',mode:'text',created_at:'2026-10-02T00:00:00Z',parts:1,parts_text:['Una tesis que se conserva.'],durations:[100],paragraphs:[{text:'Una tesis que se conserva.',start:0,end:26}]});
  const preview={text:'Una tesis que se conserva.',paragraphs:['Una tesis que se conserva.'],skipped_blocks:[{type:'table',ref:'block-2',reason:'Tabla omitida'}]};
  const route=async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;requests.push({path,method:req.method(),body:req.postDataJSON?.()||null,id:url.searchParams.get('generation_id')});
    if(path==='/api/file'&&url.searchParams.get('path')==='audio-fixture.md')return route.fulfill({json:{content:'# Audio\n\nUna tesis que se conserva.\n\n| Tabla | Valor |\n| --- | --- |\n| Excluido | 70 |'}});
    if(path==='/api/annotations'&&url.searchParams.get('path')==='audio-fixture.md')return route.fulfill({json:{version:2,revision:'a1',annotations:[]}});
    if(path==='/api/audio-settings'){
      if(req.method()==='PUT'){if(conflict)return route.fulfill({status:409,json:{error:'Conflicto de ajustes: el borrador se conserva'}});voice=req.postDataJSON().settings.voice;revision='r2';}
      return route.fulfill({json:settings()});
    }
    if(path==='/api/read-aloud-generations')return route.fulfill({json:{items:active?[item(active)]:[],active_generation_id:active,settings:settings(),source_hash:'source'}});
    if(path==='/api/read-aloud-reset'){active=null;return route.fulfill({json:{deleted:true}});}
    if(path==='/api/read-aloud-preview')return route.fulfill({json:preview});
    if(path==='/api/read-aloud-generation'){if(failed)return route.fulfill({status:502,json:{error:'Proveedor simulado caído'}});active='11111111-1111-4111-8111-111111111111';return route.fulfill({json:manifest(active)});}
    if(path==='/api/read-aloud')return route.fulfill({json:manifest(req.postDataJSON().generation_id)});
    if(path==='/api/read-aloud-audio'&&delayAudio)await new Promise(resolve=>setTimeout(resolve,250));
    if(path==='/api/read-aloud-audio')return route.fulfill({body:Buffer.from('simulated-audio'),contentType:'audio/mpeg'});
    if(path==='/api/read-aloud-alignment')return route.fulfill({json:{words:[{word:'Una',start:0,end:1},{word:'tesis',start:1,end:2}]}});
    if(path==='/api/audio-sample')return route.fulfill({json:{voice,generation_id:'sample'}});
    if(['POST','PUT','DELETE'].includes(req.method()))return route.abort();
    return route.continue();
  };
  page.on('pageerror',error=>errors.push(error.message));await page.route('**/api/**',route);
  await page.addInitScript(()=>{
    window.__qaAudios=[];
    window.Audio=class{
      constructor(){this.paused=true;this.duration=100;this.currentTime=0;this.readyState=4;window.__qaAudios.push(this);}
      set src(value){this._src=value;setTimeout(()=>this.onloadedmetadata?.(),0);}
      get src(){return this._src;}
      async play(){this.paused=false;this.onplay?.();}
      pause(){this.paused=true;this.onpause?.();}
      removeAttribute(){this._src='';}load(){}addEventListener(){}removeEventListener(){}
    };
  });
  const generations=()=>requests.filter(r=>r.path==='/api/read-aloud-generation').length;
  try{
    await page.setViewportSize({width:1280,height:900});await page.goto('http://127.0.0.1:8765/?audio-direct='+Date.now()+'#/12001/audio-fixture.md');
    await page.locator('#audio-regenerate').waitFor();
    check(await page.locator('#audio-regenerate').evaluate(el=>el.previousElementSibling.id==='open-editor'),'Reset sits to the right of Cursor');
    await page.locator('#read-aloud-toggle').click();await page.waitForFunction(()=>window.__qaAudios.some(a=>!a.paused));
    check(await page.locator('#audio-choice-overlay').isHidden(),'Existing audio plays without popup even when settings differ');
    check(generations()===0,'Existing audio never regenerates implicitly');
    check(requests.filter(r=>r.path==='/api/read-aloud').every(r=>r.body.generation_id==='legacy'),'Existing manifest is retained');
    await page.locator('#audio-regenerate').click();await page.waitForFunction(()=>document.getElementById('audio-regenerate').hidden);
    check(generations()===0,'Reset does not generate implicitly');
    check(await page.locator('#read-aloud-player').isHidden(),'Reset stops current session');
    await page.locator('#read-aloud-toggle').click();await page.waitForFunction(()=>window.__qaAudios.some(a=>!a.paused));
    await page.locator('#audio-regenerate').waitFor();
    check(generations()===1,'Click generates directly after reset');
    check(await page.locator('#audio-choice-overlay').isHidden(),'New audio has no popup');
    check(await page.locator('#read-aloud-versions').isHidden(),'Versions menu removed from player');
    await page.locator('#read-aloud-stop').click();await page.locator('#read-aloud-toggle').click();await page.waitForFunction(()=>window.__qaAudios.some(a=>!a.paused));
    check(generations()===1,'Generated audio is reused');
    await page.locator('#audio-regenerate').click();await page.waitForFunction(()=>document.getElementById('audio-regenerate').hidden);
    failed=true;await page.locator('#read-aloud-toggle').click();await page.waitForFunction(()=>document.getElementById('read-aloud-status').classList.contains('is-error'));
    check(await page.locator('#audio-regenerate').isHidden(),'Failed generation does not show reset');
    check((await page.locator('#read-aloud-status').textContent()).includes('Proveedor'),'Generation errors stay visible');
    check(errors.length===0,'No runtime errors');return {checks};
  }catch(error){return {failure:error.message,checks,errors};}finally{await page.unroute('**/api/**',route);}
}
