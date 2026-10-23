async page=>{
 const checks=[],errors=[],puts=[],posts=[];let fail=false,delay=0,revision=0;
 const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 let saved={voice:'cedar',profile:'academic',speed:1,omissions:{tables:true,footnotes:true,image_descriptions:false}};
 const settings=()=>({effective:saved,saved,revision:'r'+revision,overrides:{},voices:['cedar','marin'],profiles:{academic:{label:'Académico actual'},narrative:{label:'Narrativo sobrio'},low:{label:'Grave pausado'}}});
 const route=async r=>{const req=r.request(),url=new URL(req.url());if(url.pathname==='/api/audio-settings'){if(req.method()==='PUT'){const body=req.postDataJSON();puts.push(body);if(delay)await new Promise(resolve=>setTimeout(resolve,delay));if(fail)return r.fulfill({status:409,json:{error:'Conflicto: borrador conservado'}});saved=body.settings;revision++;}return r.fulfill({json:settings()});}
 if(url.pathname==='/api/audio-samples')return r.fulfill({json:{items:['cedar','marin'].flatMap(voice=>['academic','narrative','low'].map(profile=>({voice,profile,ready:true,generation_id:voice+'-'+profile})))}});
 if(url.pathname==='/api/audio-profile-sample-audio')return r.fulfill({body:Buffer.from('mock'),contentType:'audio/mpeg'});
 if(['POST','PUT','DELETE'].includes(req.method())){posts.push(url.pathname);return r.abort();}return r.continue();};
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',route);
 await page.addInitScript(()=>{HTMLMediaElement.prototype.play=async function(){window.__samplePlayed=this.src};HTMLMediaElement.prototype.pause=function(){window.__samplePaused=this.src};});
 const change=async(id,value)=>page.locator('#'+id).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));},value);
 const settled=()=>page.waitForFunction(()=>document.getElementById('audio-settings-status').dataset.saveState==='saved');
 try{
 await page.setViewportSize({width:1280,height:1000});await page.goto('http://127.0.0.1:8765/?audio-settings-qa='+Date.now()+'#/12001');await page.locator('#settings-open').click();
 await page.locator('#settings-dark-theme').hover();check(await page.locator('.ink-cursor').evaluate(el=>el.classList.contains('is-visible')&&!el.classList.contains('is-text'))&&await page.locator('#settings-dark-theme').evaluate(el=>getComputedStyle(el).cursor)==='none','Dark-mode switch uses the circular platform cursor');
 await page.locator('[data-tab="audio"]').click();await page.waitForFunction(()=>document.getElementById('audio-settings-voice').options.length>0);
 check(await page.locator('#audio-settings-save').count()===0,'No save button');check(puts.length===0,'Loading settings never saves or generates');
 await change('audio-settings-voice','marin');await change('audio-settings-profile','low');await settled();check(puts.length===1&&saved.voice==='marin'&&saved.profile==='low','Rapid changes coalesce and save automatically');
 delay=350;await change('audio-settings-speed','1.25');await page.waitForFunction(()=>document.getElementById('audio-settings-status').textContent==='Guardando…');await change('audio-settings-speed','1.5');await settled();check(saved.speed===1.5&&puts.length===3,'Changes during saving are queued with fresh revision');delay=0;
 await change('audio-settings-speed','1.75');await settled();check(saved.speed===1.75,'Speed dropdown selection persists');check(await page.locator('#audio-speed-wheel').count()===0,'Large wheel removed');check(await page.locator('#audio-settings-effective').count()===0,'Selection summary removed');check(await page.locator('#audio-settings-status').isHidden(),'Successful autosave is silent');
 await page.locator('#audio-sample-generate').click();await page.waitForFunction(()=>window.__samplePlayed?.includes('marin-low'));check(posts.length===0,'Prepared voice/profile plays from cache with no generation');check(await page.locator('#audio-sample-results audio').count()===1,'One sample player');
 await change('audio-settings-profile','narrative');check(await page.locator('#audio-sample-results').isHidden(),'Changing selection stops old sample');await settled();await page.locator('#audio-sample-generate').click();await page.waitForFunction(()=>window.__samplePlayed?.includes('marin-narrative'));check(await page.locator('#audio-sample-results audio').count()===1,'Selected combination replaces previous sample');
 fail=true;await change('audio-settings-speed','2');await page.locator('#audio-settings-error').waitFor();check(await page.locator('#audio-settings-speed').inputValue()==='2','Conflict preserves unsaved draft');fail=false;await page.locator('#audio-settings-retry').click();await settled();check(saved.speed===2,'Explicit retry saves preserved draft');
 const count=puts.length;await page.locator('#audio-settings-reload').click();await page.waitForTimeout(400);check(puts.length===count,'Reload does not trigger auto-save');
 check(await page.locator('#audio-settings-reload').evaluate(el=>el.offsetWidth<el.closest('form').offsetWidth*.7),'Reload button stays compact');
 for(const width of [1280,390]){await page.setViewportSize({width,height:1000});check(await page.locator('#settings-overlay [role="dialog"]').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Layout fits '+width);}
 await page.locator('#audio-sample-generate').click();await page.waitForFunction(()=>document.querySelector('#audio-sample-results audio'));await page.locator('#settings-close').click();check(await page.locator('#audio-sample-results audio').count()===0,'Closing settings stops and clears playback');check(errors.length===0,'No browser runtime errors');check(posts.length===0,'Preference changes never generate document audio');return {checks};
 }catch(e){return {failure:e.message,checks,errors,puts,posts};}finally{await page.unroute('**/api/**',route);}
}
