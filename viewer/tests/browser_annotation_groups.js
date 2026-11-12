// Hermetic UI fixture: annotations live in this process; paid generation is blocked.
async (page) => {
  page.setDefaultTimeout(5000);
  const checks=[], errors=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const origin='http://127.0.0.1:8765';
  const paragraphs=Array.from({length:24},(_,i)=>`Párrafo ${i+1}: filosofía, argumento y lectura de un pasaje suficientemente largo para comprobar el desplazamiento.`);
  const markdown='# Prueba de comentarios\n\n'+paragraphs.join('\n\n');
  let revision='fixture-1', conflict=false, saved=[], editRequests=[];
  let annotations=[
    {id:'a',type:'comment',quote:paragraphs[0],prefix:'',suffix:'',comment:'Primera nota.',title:'La tesis',tags:['resumen'],group_id:'g',order:0},
    {id:'b',type:'comment',quote:paragraphs[0],prefix:'',suffix:'',comment:'Otra lectura.',title:'',tags:['argumento'],group_id:'g',order:1},
    {id:'c',type:'comment',quote:paragraphs[8],prefix:'',suffix:'',comment:'Nota final.',title:'Apertura',tags:['resumen'],group_id:'other',order:0,pinned:true},
    {id:'hl',type:'highlight',quote:paragraphs[2],prefix:'',suffix:''},
  ];
  const audioSettings={saved:{voice:'cedar',profile:'academic',speed:1},effective:{voice:'cedar',profile:'academic',speed:1},config_hash:'fixture-cache',revision:'fixture',overrides:{},voices:['cedar'],profiles:{academic:{label:'Académico'}}};
  const audioManifest={generation_id:'legacy',voice:'cedar',mode:'text',parts:1,parts_text:[paragraphs[0]],durations:[100],paragraphs:[{text:paragraphs[0],start:0,end:paragraphs[0].length}]};
  const conversationRecording={id:'00000000-0000-4000-8000-000000000001',anchor:paragraphs[2],mime:'audio/webm',complete:true,bytes:128};
  await page.addInitScript(()=>{window.__integrationAudio=[];window.Audio=class{constructor(){this.paused=true;this.duration=100;this.currentTime=0;this.readyState=4;window.__integrationAudio.push(this);}set src(v){this._src=v;setTimeout(()=>this.onloadedmetadata?.(),0);}get src(){return this._src;}async play(){this.paused=false;this.onplay?.();}pause(){this.paused=true;this.onpause?.();}removeAttribute(){this._src='';}load(){}addEventListener(){}removeEventListener(){}};});
  const route=async route=>{
    const request=route.request(), url=new URL(request.url());
    if(url.pathname==='/api/audio-settings')return route.fulfill({json:audioSettings});
    if(url.pathname==='/api/read-aloud-generations')return route.fulfill({json:{items:[{generation_id:'legacy',voice:'cedar',config_hash:'fixture-cache',prepared_parts:1,parts:1,ready:true,source_changed:false}],active_generation_id:'legacy',settings:audioSettings,source_hash:'fixture-source'}});
    if(url.pathname==='/api/read-aloud')return route.fulfill({json:audioManifest});
    if(url.pathname==='/api/read-aloud-audio')return route.fulfill({body:Buffer.from('cached-fixture'),contentType:'audio/mpeg'});
    if(url.pathname==='/api/read-aloud-alignment')return route.fulfill({json:{words:[{word:'Párrafo',start:0,end:1},{word:'1',start:1,end:2}]}});
    if(url.pathname==='/api/conversations')return route.fulfill({json:{version:1,chats:[],recordings:[conversationRecording,{...conversationRecording,id:"00000000-0000-4000-8000-000000000003",reading_mode:"comments",comment_id:"c",anchor:paragraphs[8]}]}});
    if(url.pathname==='/api/edit-md' && request.method()==='POST') {
      editRequests.push(request.postDataJSON());
      return route.fulfill({json:{ok:true}});
    }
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
    await page.waitForFunction(()=>document.querySelectorAll('.conversation-marker').length===1);
    check(await page.locator('.conversation-marker').count()===1,'Saved conversation icon appears in normal text mode');
    check(await page.locator('#viewport mark.md-ann-comment').count()===2,'One marker per comment group');
    await page.locator('#viewport mark[data-ann-id=a]').focus();
    await page.keyboard.press('Enter');
    check(await page.locator('.ann-group-picker button').count()===2,'Popup lists both group members');
    await page.locator('#ann-hover-add').click();
    await page.locator('#ann-comment-name').fill('Nueva nota');
    await page.locator('#ann-comment-tags').fill('resumen, comparación');
    await page.locator('#ann-comment-input').fill('Un comentario adicional.');
    check(await page.locator('#ann-comment-input').evaluate(el=>getComputedStyle(el).cursor)==='text','Comment editor uses the native text cursor');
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
    await page.locator('#read-aloud-toggle').click();
    await page.waitForFunction(()=>window.__integrationAudio.some(a=>!a.paused));
    await page.evaluate(()=>{
      window.editReader=document.querySelector('#viewport>.reader');
      window.editAudio=window.__integrationAudio.find(a=>!a.paused);window.editAudio.currentTime=23;
      const viewport=document.getElementById('viewport');viewport.scrollTop=180;window.editScroll=viewport.scrollTop;
      const node=document.querySelector('#viewport h1').firstChild;
      const range=document.createRange();range.setStart(node,0);range.setEnd(node,node.data.length);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
    });
    await page.locator('#ann-edit').click();
    await page.locator('#ann-edit-input').fill('Prueba corregida sin recargar');
    await page.locator('#ann-edit-save').click();
    await page.waitForFunction(()=>document.getElementById('ann-edit-overlay').hidden);
    check(editRequests.length===1&&editRequests[0].replacement==='Prueba corregida sin recargar','Contextual text edit persists the replacement');
    check(await page.evaluate(()=>window.editReader===document.querySelector('#viewport>.reader')&&document.getElementById('viewport').scrollTop===window.editScroll),'Contextual text edit preserves reader and scroll');
    check(await page.evaluate(()=>window.editAudio===window.__integrationAudio.find(a=>!a.paused)&&window.editAudio.currentTime===23),'Contextual text edit preserves active audio and listening position');
    await page.locator('#read-aloud-toggle').click();
    await page.locator('#comments-view-toggle').click();
    check(await page.locator('.comments-summary-segment').count()===4,'Main toggle opens the complete comments reading view');
    await page.keyboard.press('Alt+z');await page.locator('#zen-tools-open').click();
    check(await page.locator('#zen-outline a').allTextContents().then(items=>items.length===4&&items.includes('Otra lectura.')),'Mode 8 index lists comments and falls back to the first content line');
    await page.locator('#zen-outline a').first().hover();
    check(await page.locator('.zen-drawer > .ink-cursor.is-visible').count()===1&&await page.locator('#zen-outline a').first().evaluate(el=>getComputedStyle(el).cursor)==='none','Zen index keeps the platform cursor above the modal layer');
    await page.locator('#zen-drawer-close').click();await page.keyboard.press('Alt+z');
    check(await page.locator('.conversation-marker').evaluate(el=>Boolean(el._anchor?.closest('.comments-summary-segment'))&&!el.hidden),'Mode 8 displays its own saved conversation at its comment');
    await page.evaluate(recording=>document.dispatchEvent(new CustomEvent('viewer:conversation-saved',{detail:{repoId:'12001',path:'fixture.md',recording}})),{
      id:'00000000-0000-4000-8000-000000000002',reading_mode:'comments',comment_id:'c',anchor:paragraphs[8],mime:'audio/webm',complete:true,bytes:256
    });
    const freshMarker=page.locator('.conversation-marker[data-recording-id="00000000-0000-4000-8000-000000000002"]');
    check(await page.locator('.conversation-marker').count()===2&&await freshMarker.evaluate(el=>Boolean(el._anchor?.closest('.comments-summary-segment'))&&!el.hidden),'A recording completed in mode 8 gets a visible draggable icon immediately');
    await page.evaluate(()=>document.body.classList.add('ann-popups-off'));
    check(await freshMarker.isVisible(),'Turning annotation popups off does not hide saved recording controls');
    await page.evaluate(()=>document.body.classList.remove('ann-popups-off'));
    const savedMarker=freshMarker;
    // Leaving fullscreen restores the sidebar with a CSS transition. Measure after it settles.
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(animation=>animation instanceof CSSTransition).map(animation=>animation.finished.catch(()=>{}))));
    const markerBox=await savedMarker.boundingBox();
    await page.mouse.move(markerBox.x+markerBox.width/2,markerBox.y+markerBox.height/2);
    await page.mouse.down();await page.mouse.move(markerBox.x+110,markerBox.y+125,{steps:4});await page.mouse.up();
    const draggedOffset=await savedMarker.evaluate(el=>{const marker=el.getBoundingClientRect(),anchor=el._anchor.getBoundingClientRect();return {x:marker.left-anchor.left,y:marker.top-anchor.top};});
    check(await savedMarker.evaluate(el=>el.parentElement===document.getElementById('viewport')&&getComputedStyle(el).position==='absolute'),'Dragged mode 8 conversation icon uses native document anchoring');
    await page.evaluate(()=>{const viewport=document.getElementById('viewport');viewport.scrollTop+=180;viewport.dispatchEvent(new Event('scroll'));});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const scrolledOffset=await savedMarker.evaluate(el=>{const marker=el.getBoundingClientRect(),anchor=el._anchor.getBoundingClientRect();return {x:marker.left-anchor.left,y:marker.top-anchor.top};});
    check(Math.abs(draggedOffset.x-scrolledOffset.x)<2&&Math.abs(draggedOffset.y-scrolledOffset.y)<2,'Dragged mode 8 conversation icon keeps its placement while scrolling');
    await page.keyboard.press('Alt+8');
    await page.evaluate(()=>{window.reader=document.querySelector('#viewport .reader');window.nodes=[...reader.childNodes];document.getElementById('viewport').scrollTop=450;window.before=document.getElementById('viewport').scrollTop;});
    await page.locator('#comments-view-toggle').click();
    check(await page.locator('.comments-summary-segment').first().getAttribute('data-ann-id')==='c','Opening first and exactly once');
    await page.keyboard.press('Alt+8');
    check(await page.evaluate(()=>document.getElementById('viewport').scrollTop===window.before),'Enter/exit without moving preserves source scroll');
    check(await page.evaluate(()=>nodes.every((node,i)=>reader.childNodes[i]===node)),'Original source nodes preserved');
    await page.keyboard.press('Alt+8');
    await page.locator('select[aria-label="Filtrar comentarios por etiqueta"]').selectOption('argumento',{force:true});
    check(await page.locator('.comments-summary-segment').count()===1,'Tag filter shows only matching notes');
    check(await page.locator('#read-aloud-toggle').isDisabled(),'Filtered audio cannot read hidden notes');
    await page.getByRole('button',{name:'Limpiar',exact:true}).click();
    check(await page.locator('.comments-summary-segment').count()===4,'Clear restores all notes');
    check(await page.locator('#read-aloud-toggle').isEnabled(),'Unfiltered comments retain audio access');
    await page.keyboard.press('Alt+8');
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
      check(await page.locator('#ann-comment-input').evaluate(el=>getComputedStyle(el).cursor)==='text',`${theme}/${width}: comment editor uses the native text cursor`);
      await page.screenshot({path:`output/playwright/comment-editor-${theme}-${width}.png`});
      await page.locator('#ann-comment-cancel').click();
    }
    await page.setViewportSize({width:1280,height:900});
    await page.keyboard.press('Escape');
    await page.locator('#viewport h1').click();
    await page.locator('#read-aloud-toggle').click();
    await page.waitForFunction(()=>window.__integrationAudio.some(a=>!a.paused));
    await page.evaluate(()=>window.integratedReader=document.querySelector('#viewport>.reader'));
    await page.keyboard.press('Alt+z');
    await page.waitForFunction(()=>document.body.classList.contains('zen-mode'));
    await page.locator('#zen-tools-open').click();
    check(await page.locator('#zen-outline a').count()===1,'Zen index includes the fixture title');
    check(await page.evaluate(()=>window.__integrationAudio.some(a=>!a.paused)&&window.integratedReader===document.querySelector('#viewport>.reader')),'Full flow: cached audio continues while Zen index preserves reader');
    await page.locator('#zen-drawer-close').click();await page.keyboard.press('Escape');await page.goto(origin+'#/12001/__examenes__');await page.locator('.examenes-page').waitFor();check(await page.locator('#read-aloud-player').isHidden(),'Full flow: leaving source stops audio at partial');await page.goto(origin+'#/12001');await page.locator('.home').waitFor();check(true,'Full flow returns to HOME after comments, mode 8, Zen, audio and partial');
    check(errors.length===0,'No browser exceptions');
    return {checks};
  }catch(error){return {checks,failure:error.message,errors};}
  finally{await page.unroute('**/api/**',route);}
}
