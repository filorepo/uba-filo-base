// Hermetic UI fixture: annotations live in this process; paid generation is blocked.
async (page) => {
  page.setDefaultTimeout(5000);
  const checks=[], errors=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const origin='http://127.0.0.1:8765';
  const paragraphs=Array.from({length:24},(_,i)=>`Párrafo ${i+1}: filosofía, argumento y lectura de un pasaje suficientemente largo para comprobar el desplazamiento.`);
  const markdown='# Prueba de comentarios\n\n'+paragraphs.join('\n\n');
  let revision='fixture-1', conflict=false, saved=[];
  let annotations=[
    {id:'a',type:'comment',quote:paragraphs[0],prefix:'',suffix:'',comment:'Primera nota.',title:'La tesis',tags:['resumen'],group_id:'g',order:0},
    {id:'b',type:'comment',quote:paragraphs[0],prefix:'',suffix:'',comment:'Otra lectura.',title:'El argumento',tags:['argumento'],group_id:'g',order:1},
    {id:'c',type:'comment',quote:paragraphs[8],prefix:'',suffix:'',comment:'Nota final.',title:'Apertura',tags:['resumen'],group_id:'other',order:0,pinned:true},
    {id:'hl',type:'highlight',quote:paragraphs[2],prefix:'',suffix:''},
  ];
  const audioSettings={saved:{voice:'cedar',profile:'academic',speed:1},effective:{voice:'cedar',profile:'academic',speed:1},config_hash:'fixture-cache',revision:'fixture',overrides:{},voices:['cedar'],profiles:{academic:{label:'Académico'}}};
  const audioManifest={generation_id:'legacy',voice:'cedar',mode:'text',parts:1,parts_text:[paragraphs[0]],durations:[100],paragraphs:[{text:paragraphs[0],start:0,end:paragraphs[0].length}]};
  await page.addInitScript(()=>{window.__integrationAudio=[];window.Audio=class{constructor(){this.paused=true;this.duration=100;this.currentTime=0;this.readyState=4;window.__integrationAudio.push(this);}set src(v){this._src=v;setTimeout(()=>this.onloadedmetadata?.(),0);}get src(){return this._src;}async play(){this.paused=false;this.onplay?.();}pause(){this.paused=true;this.onpause?.();}removeAttribute(){this._src='';}load(){}addEventListener(){}removeEventListener(){}};});
  const route=async route=>{
    const request=route.request(), url=new URL(request.url());
    if(url.pathname==='/api/audio-settings')return route.fulfill({json:audioSettings});
    if(url.pathname==='/api/read-aloud-generations')return route.fulfill({json:{items:[{generation_id:'legacy',voice:'cedar',config_hash:'fixture-cache',prepared_parts:1,parts:1,ready:true,source_changed:false}],active_generation_id:'legacy',settings:audioSettings,source_hash:'fixture-source'}});
    if(url.pathname==='/api/read-aloud')return route.fulfill({json:audioManifest});
    if(url.pathname==='/api/read-aloud-audio')return route.fulfill({body:Buffer.from('cached-fixture'),contentType:'audio/mpeg'});
    if(url.pathname==='/api/read-aloud-alignment')return route.fulfill({json:{words:[{word:'Párrafo',start:0,end:1},{word:'1',start:1,end:2}]}});
    if(url.pathname==='/api/file' && url.searchParams.get('path')==='fixture.md') return route.fulfill({json:{content:markdown}});
    if(url.pathname==='/api/annotations' && url.searchParams.get('path')==='fixture.md') {
      if(request.method()==='PUT') {
        const body=request.postDataJSON(); saved.push(body);
        if(conflict || body.base_revision!==revision) return route.fulfill({status:409,json:{error:'Conflicto simulado',code:'annotation_conflict'}});
        annotations=body.annotations; revision='fixture-'+saved.length;
      }
      return route.fulfill({json:{version:2,annotations,revision}});
    }
    if(['POST','PUT','DELETE'].includes(request.method())) return route.abort();
    return route.continue();
  };
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.dismiss());
  await page.route('**/api/**',route);
  try {
    await page.setViewportSize({width:1280,height:900});
    await page.goto(origin+'/?fixture='+Date.now()+'#/12001/fixture.md');
    await page.waitForFunction(()=>!document.getElementById('comments-view-toggle').disabled);
    check(await page.locator('#viewport mark.md-ann-comment').count()===2,'One marker per comment group');
    await page.locator('#viewport mark[data-ann-id=a]').focus();
    await page.keyboard.press('Enter');
    check(await page.locator('.ann-group-picker button').count()===2,'Popup lists both group members');
    await page.locator('#ann-hover-add').click();
    await page.locator('#ann-comment-name').fill('Nueva nota');
    await page.locator('#ann-comment-tags').fill('resumen, comparación');
    await page.locator('#ann-comment-input').fill('Un comentario adicional.');
    await page.locator('#ann-comment-save').click();
    await page.waitForFunction(()=>document.getElementById('ann-comment-overlay').hidden);
    check(annotations.length===5 && annotations.at(-1).group_id==='g','Add another preserves captured group anchor');
    check(saved[0].base_revision==='fixture-1','PUT carries loaded revision');
    check(await page.locator('#viewport mark.md-ann-comment').count()===2,'Adding a note does not nest another marker');
    await page.locator('#viewport mark[data-ann-id=a]').focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button',{name:'Nueva nota',exact:true}).click();
    await page.locator('#ann-hover-edit').click();
    await page.locator('#ann-comment-input').fill('Borrador que debe conservarse.');
    conflict=true; revision="external"; annotations.at(-1).comment="Cambio externo";
    await page.locator('#ann-comment-save').click();
    check(await page.locator('#ann-comment-input').inputValue()==='Borrador que debe conservarse.','Conflict preserves draft');
    check(await page.locator('#ann-comment-overlay').isVisible(),'Conflict leaves editor open');
    await page.getByRole('button',{name:'Cargar versión actual para comparar'}).click();
    await page.locator('#ann-comment-error pre').waitFor();
    check((await page.locator('#ann-comment-error').textContent()).includes('Cambio externo'),'Conflict recovery shows current saved note');
    check(await page.locator('#ann-comment-input').inputValue()==='Borrador que debe conservarse.','Loading current revision preserves draft fields');
    conflict=false;
    await page.locator('#ann-comment-save').click();
    await page.waitForFunction(()=>document.getElementById('ann-comment-overlay').hidden);
    await page.locator('#viewport mark[data-ann-id=a]').focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button',{name:'Nueva nota',exact:true}).click();
    await page.keyboard.press('Escape');
    await page.locator('#comments-view-toggle').click();
    check(await page.locator('.comments-summary-segment').count()===4,'Main toggle opens the complete comments reading view');
    await page.keyboard.press('8');
    await page.evaluate(()=>{window.reader=document.querySelector('#viewport .reader');window.nodes=[...reader.childNodes];document.getElementById('viewport').scrollTop=450;window.before=document.getElementById('viewport').scrollTop;});
    await page.locator('#comments-view-toggle').click();
    check(await page.locator('.comments-summary-segment').first().getAttribute('data-ann-id')==='c','Opening first and exactly once');
    await page.keyboard.press('8');
    check(await page.evaluate(()=>document.getElementById('viewport').scrollTop===window.before),'Enter/exit without moving preserves source scroll');
    check(await page.evaluate(()=>nodes.every((node,i)=>reader.childNodes[i]===node)),'Original source nodes preserved');
    await page.keyboard.press('8');
    await page.locator('select[aria-label="Filtrar comentarios por etiqueta"]').selectOption('argumento',{force:true});
    check(await page.locator('.comments-summary-segment').count()===1,'Tag filter shows only matching notes');
    check(await page.locator('#read-aloud-toggle').isDisabled(),'Filtered audio cannot read hidden notes');
    await page.getByRole('button',{name:'Limpiar',exact:true}).click();
    check(await page.locator('.comments-summary-segment').count()===4,'Clear restores all notes');
    check(await page.locator('#read-aloud-toggle').isEnabled(),'Unfiltered comments retain audio access');
    await page.keyboard.press('8');
    // Partial removal across inline/text nodes must keep both outside fragments.
    await page.evaluate(()=>{
      const mark=document.querySelector('mark[data-ann-id=hl]'), node=mark.firstChild;
      const range=document.createRange();range.setStart(node,8);range.setEnd(node,30);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
    });
    await page.locator('#ann-generate').click();
    const configured=await page.request.get(origin+'/api/generate-prompts?repo=12001').then(response=>response.json());
    check(await page.locator('#ann-generate-menu [role=menuitem]').count()===configured.items.length,'Generate menu preserves every configured action');
    await page.locator('#ann-generate').click();
    await page.locator('#ann-remove').click();
    await page.waitForFunction(()=>document.getElementById('ann-menu').hidden);
    check(annotations.filter(a=>a.type==='highlight').length===2,'Partial removal splits highlight into two preserved fragments');
    check(annotations.filter(a=>a.type==='comment').length===4,'Removing highlight preserves all comments');
    for(const theme of ['light','dark']) for(const width of [1280,390]) {
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await page.evaluate(theme=>document.body.dataset.theme=theme,theme);
      await page.locator('#viewport mark.md-ann-comment').first().focus();
      await page.keyboard.press('Enter');
      check(await page.locator('#ann-hover').isVisible(),`${theme}/${width}: group popup opens`);
      await page.locator('#ann-hover-edit').click();
      check(await page.locator('#ann-comment-name').isVisible(),`${theme}/${width}: metadata editor visible`);
      await page.screenshot({path:`output/playwright/comment-editor-${theme}-${width}.png`});
      await page.locator('#ann-comment-cancel').click();
    }
    await page.setViewportSize({width:1280,height:900});await page.keyboard.press('Escape');await page.locator('#viewport h1').click();await page.locator('#read-aloud-toggle').click();await page.waitForFunction(()=>window.__integrationAudio.some(a=>!a.paused));await page.evaluate(()=>window.integratedReader=document.querySelector('#viewport>.reader'));await page.keyboard.press('z');await page.waitForFunction(()=>document.body.classList.contains('zen-mode'));await page.locator('#zen-tools-open').click();check(await page.locator('#zen-outline a').count()===1,'Zen index includes the fixture title');check(await page.evaluate(()=>window.__integrationAudio.some(a=>!a.paused)&&window.integratedReader===document.querySelector('#viewport>.reader')),'Full flow: cached audio continues while Zen index preserves reader');await page.locator('#zen-drawer-close').click();await page.keyboard.press('Escape');await page.goto(origin+'#/12001/__examenes__');await page.locator('.examenes-page').waitFor();check(await page.locator('#read-aloud-player').isHidden(),'Full flow: leaving source stops audio at partial');await page.goto(origin+'#/12001');await page.locator('.home').waitFor();check(true,'Full flow returns to HOME after comments, mode 8, Zen, audio and partial');
    check(errors.length===0,'No browser exceptions');
    return {checks};
  }catch(error){return {checks,failure:error.message,errors};}
  finally{await page.unroute('**/api/**',route);}
}
