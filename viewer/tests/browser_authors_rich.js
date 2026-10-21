// Hermetic fixture: all writes and generation are mocked; no user documents change.
async page=>{
  page.setDefaultTimeout(7000);
  const checks=[],errors=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const origin='http://127.0.0.1:8765';
  const cards={platon:{version:1,id:'platon',name:'Platón',aliases:['Platon'],review_status:'reviewed',revision:'p1',body_md:'Una ficha global de Platón.',sources:[{kind:'url',label:'Fuente comprobada','ref':'https://example.org/source'}]}};
  const graph={nodes:[{id:'razon',label:'Razón'},{id:'tesis',label:'Tesis'}],edges:[{from:'razon',to:'tesis',label:'fundamenta'}]};
  const paragraph='Platón presenta una tesis que debe examinarse.';
  const markdown='# Autores y contenido rico\n\n'+paragraph+'\n\nPLAtoN, Plato\u0301n y Pla<strong>tón</strong>.\n\n`Platón` y [Platón](https://example.org/link).\n\n$\\text{Platón}$\n\n'+Array(300).fill('Platón').join(' ')+'\n\n<details><summary>Ver respuesta</summary>Una respuesta oculta.</details>\n\n| Premisa | Resultado |\n| --- | --- |\n| Razón | Tesis |\n\n![Figura fallida](missing-fixture.png)\n\n<img src="/missing.png" onerror="window.fixtureXSS=1"><script>window.fixtureXSS=2</script><a href="javascript:alert(1)">Unsafe</a>';
  let conflict=false,revision='a1',writes=0,annotations=[{id:'personal',type:'comment',quote:paragraph,prefix:'',suffix:'',comment:'Una nota personal sobre Platón.\n\n$P\\to Q$',group_id:'g',order:0},{id:'concept',type:'concept',quote:paragraph,prefix:'',suffix:'',concept:'Platón examina la tesis mediante una pregunta.'}];
  const route=async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.pathname==='/api/file'&&url.searchParams.get('path')==='bibliografia/authors-fixture.md')return route.fulfill({json:{content:markdown}});
    if(url.pathname==='/api/authors')return route.fulfill({json:{items:Object.values(cards).map(({id,name,aliases,review_status,revision})=>({id,name,aliases,review_status,revision})),revision:cards.platon.revision}});
    if(url.pathname==='/api/author'){
      if(request.method()==='PUT'){const payload=request.postDataJSON();if(conflict||payload.base_revision!==cards[payload.id].revision)return route.fulfill({status:409,json:{error:'Conflicto de autor'}});cards[payload.id]={...payload.body,revision:'p'+Date.now()};writes++;}
      return route.fulfill({json:cards[url.searchParams.get('id')||'platon']});
    }
    if(url.pathname==='/api/author-occurrences'){const offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||20);return route.fulfill({json:{total:21,offset,limit,skipped_large_files:0,items:Array.from({length:21},(_,i)=>({repo:'12001',path:'bibliografia/authors-fixture.md',count:i+1})).slice(offset,offset+limit)}});}
    if(url.pathname==='/api/annotations'&&url.searchParams.get('path')==='bibliografia/authors-fixture.md'){
      if(request.method()==='PUT'){const payload=request.postDataJSON();check(payload.base_revision===revision,'Comment save carries revision');annotations=payload.annotations;revision='a'+Date.now();writes++;}
      return route.fulfill({json:{version:2,annotations,revision}});
    }
    if(url.pathname==='/api/generate'&&request.method()==='POST')return route.fulfill({json:{markdown:'La razón fundamenta la tesis.\n\n<details><summary>Ver respuesta</summary>Una razón.</details>',concept_map:graph,prompt_version:1,source_hash:'source',config_hash:'config'}});
    if(['POST','PUT','DELETE'].includes(request.method()))return route.abort();
    return route.continue();
  };
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/**',route);
  try{
    await page.setViewportSize({width:1280,height:900});
    await page.goto(origin+'/?authors-fixture='+Date.now()+'#/12001/bibliografia/authors-fixture.md');
    await page.evaluate(()=>{localStorage.setItem('uba-viewer-ann-popups','1');window.AnnPopups.setEnabled(true);});
    await page.waitForFunction(()=>document.querySelectorAll('.syn-author').length>=304);
    check(await page.locator('.syn-author').count()===305,'300 occurrences plus case, accent and split-inline names');
    check(await page.locator('code .syn-author,a .syn-author,.katex .syn-author,[data-reader-ui] .syn-author').count()===0,'Code, links, formulas and reader UI excluded');
    check(await page.locator('.syn-author[tabindex]').count()===0,'Occurrences do not create hundreds of tab stops');
    check(await page.evaluate(()=>!window.fixtureXSS&&!document.querySelector('#viewport script,#viewport [onerror],#viewport a[href^="javascript:"]')),'Source scripts, handlers and unsafe protocols sanitized');
    check(await page.locator('#viewport details').filter({hasText:'Una respuesta oculta.'}).evaluate(el=>!el.open),'Practice answer stays collapsed');
    await page.waitForFunction(()=>document.querySelector('.rich-image-failure:not([hidden])'));
    check(await page.locator('#viewport img').first().getAttribute('src')==='/raw/12001/bibliografia/missing-fixture.png','Relative image resolves against source');
    check(await page.locator('.rich-image-frame').first().evaluate(el=>el.getBoundingClientRect().height>50),'Failed image keeps reserved dimensions');
    check(await page.locator('#viewport .katex').count()>0,'KaTeX survives shared renderer');
    await page.evaluate(()=>document.activeElement.blur());await page.keyboard.press('Alt+x');
    await page.locator('.concept-panel').waitFor();
    check(await page.locator('.concept-panel .syn-author').count()===0,'Concept overlay excludes derived author names');
    check(await page.locator('.md-ann-concept .syn-author').first().evaluate(el=>getComputedStyle(el).backgroundImage==='none'&&getComputedStyle(el).pointerEvents==='none'),'Concept mask suppresses underlying author interaction');
    await page.keyboard.press('Alt+x');
    await page.waitForFunction(()=>!document.querySelector('#viewport .reader').classList.contains('concept-mode'));
    await page.locator('mark.md-ann-comment .syn-author').click();
    check(await page.locator('#ann-hover .author-in-personal').isVisible(),'Personal overlap provides author choice');
    await page.locator('#ann-hover .author-in-personal').click();
    await page.locator('#author-popup-body h2').waitFor();
    check((await page.locator('#author-popup-body').textContent()).includes('Una ficha global'),'Author popup reads canonical card');
    check(await page.locator('#author-popup button').count()===2,'Author popup only offers global edit and close');
    await page.locator('#author-popup-edit').click();
    await page.waitForFunction(()=>!document.getElementById('author-body').disabled);
    await page.locator('#author-body').fill('Una ficha global editada.');
    conflict=true;cards.platon={...cards.platon,revision:'external',body_md:'Cambio externo.'};
    await page.locator('#author-save').click();
    await page.locator('#author-error').waitFor();
    check(await page.locator('#author-body').inputValue()==='Una ficha global editada.','Author conflict retains draft');
    await page.getByRole('button',{name:'Cargar versión actual para comparar',exact:true}).click();
    await page.locator('#author-error pre').waitFor();
    check((await page.locator('#author-error').textContent()).includes('Cambio externo.'),'Author conflict displays current card');
    conflict=false;await page.locator('#author-save').click();
    await page.waitForFunction(()=>document.getElementById('author-overlay').hidden);
    check(cards.platon.body_md==='Una ficha global editada.','Global save updates canonical card');
    await page.locator('#viewport p').nth(1).locator('.syn-author').first().click();
    await page.waitForFunction(()=>document.getElementById('author-popup-body').textContent.includes('editada'));
    check(true,'Another occurrence reflects global edit');
    await page.locator('#author-popup-close').click();
    cards.platon={...cards.platon,revision:'cross-tab',body_md:'Cambio desde otra pestaña.'};
    await page.evaluate(()=>{const sender=new BroadcastChannel('uba-canonical-authors');sender.postMessage({id:'platon'});setTimeout(()=>sender.close(),100);});
    await page.waitForTimeout(150);
    await page.locator('#viewport p').nth(1).locator('.syn-author').first().click();
    await page.waitForFunction(()=>document.getElementById('author-popup-body').textContent.includes('otra pestaña'));
    check(true,'BroadcastChannel invalidates canonical card cache');
    await page.locator('#author-popup-close').click();
    cards.platon={...cards.platon,revision:'focus',body_md:'Cambio externo recuperado al enfocar.'};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.locator('#viewport p').nth(1).locator('.syn-author').first().click();
    await page.waitForFunction(()=>document.getElementById('author-popup-body').textContent.includes('al enfocar'));
    check(true,'Focus refresh invalidates stale card cache');
    await page.locator('#author-popup-close').click();
    await page.evaluate(()=>document.activeElement.blur());await page.keyboard.press('Alt+t');
    check(await page.evaluate(()=>document.body.classList.contains('ann-popups-off')),'t shares author popup preference');
    check(await page.locator('mark.md-ann-comment').evaluateAll(els=>els.every(e=>e.dataset.annId==='personal')&&els.map(e=>e.textContent).join('')==='Platón presenta una tesis que debe examinarse.'),'t preserves all fragments of personal mark');
    check(await page.locator('.syn-author').first().evaluate(el=>getComputedStyle(el).backgroundImage==='none'),'t removes rainbow underline');
    await page.keyboard.press('Alt+t');
    await page.evaluate(()=>{window.originalReader=document.querySelector('#viewport .reader');window.originalText=originalReader.textContent;});
    await page.keyboard.press('Alt+8');
    check(await page.locator('#viewport .syn-author,#viewport .reader-authors').count()===0,'Mode 8 does not repeat author cards');
    check(await page.locator('.comments-summary .syn-author').count()===1,'Mode 8 marks synthetic authors inside comment bodies');
    await page.keyboard.press('Alt+t');
    check(await page.locator('.comments-summary .syn-author').first().evaluate(el=>getComputedStyle(el).backgroundImage==='none'),'t hides synthetic author markers in mode 8');
    await page.keyboard.press('Alt+t');
    check(await page.locator('.comments-summary .syn-author').first().evaluate(el=>getComputedStyle(el).backgroundImage!=='none'),'t restores synthetic author markers in mode 8');
    await page.locator('.comments-summary .syn-author').first().click();
    await page.locator('#author-popup-body h2').waitFor();
    const authorPopupBefore=await page.locator('#author-popup').boundingBox();
    await page.mouse.move(authorPopupBefore.x+authorPopupBefore.width/2,authorPopupBefore.y+authorPopupBefore.height/2);
    await page.mouse.down();await page.mouse.move(authorPopupBefore.x+authorPopupBefore.width/2+40,authorPopupBefore.y+authorPopupBefore.height/2+30);await page.mouse.up();
    const authorPopupAfter=await page.locator('#author-popup').boundingBox();
    check(authorPopupAfter.x!==authorPopupBefore.x&&authorPopupAfter.y!==authorPopupBefore.y,'Synthetic author popup is draggable');
    await page.locator('#author-popup-close').click();
    await page.keyboard.press('Alt+8');
    check(await page.evaluate(()=>originalReader===document.querySelector('#viewport .reader')&&originalReader.textContent===originalText),'Mode 8 restores same source reader and text');
    await page.evaluate(()=>{const p=[...document.querySelectorAll('#viewport p')].find(p=>p.textContent.startsWith('PLAtoN'));const range=document.createRange();range.selectNodeContents(p);window.getSelection().removeAllRanges();window.getSelection().addRange(range);document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));});
    await page.locator('#ann-generate').click();
    check(await page.locator('.ann-generate-group').count()===4,'Generation menu organizes four action groups');
    await page.getByRole('menuitem',{name:'Mapa conceptual',exact:true}).click();
    await page.locator('.generated-preview summary').click();
    await page.locator('.generated-preview .rich-concept-map').waitFor();
    check(await page.locator('.generated-preview .rich-concept-map').count()===1,'Generated map preview built from validated data');
    await page.locator('#ann-generate-as-comment').click();
    await page.waitForFunction(()=>document.getElementById('ann-generate-overlay').hidden);
    check(annotations.at(-1).concept_map.nodes.length===2&&annotations.at(-1).provenance.config_hash==='config','Generated comment persists map and provenance');
    await page.keyboard.press('Alt+8');
    await page.locator('.rich-concept-map summary').click();
    check((await page.locator('.rich-concept-map').textContent()).includes('fundamenta'),'Map supplies explicit textual relation fallback');
    check(await page.locator('.rich-concept-map svg').count()===1,'Map uses safe locally constructed SVG');
    await page.keyboard.press('Alt+8');
    // Rich-note media are user-supplied links with metadata; no inline playback.
    const rich=await page.evaluate(()=>{const host=document.createElement('div');host.id='rich-fixture';host.className='reader';document.getElementById('viewport').append(host);window.ViewerMarkdown.render(host,'<svg onload="window.fixtureXSS=3"></svg><iframe src="https://example.org"></iframe>\n\n| Datos | Resultado |\n| --- | --- |\n| A | B |\n\n$$P \\to Q$$');window.ViewerMarkdown.media(host,[{kind:'video',title:'Video de la fuente',url:'https://example.org/video',source_url:'https://example.org/source',reason:'Aclara una relación.'}]);return {safe:!host.querySelector('iframe,video,[onload]'),math:!!host.querySelector('.katex'),video:host.querySelector('.rich-media-card a').target==='_blank'};});
    check(rich.safe&&rich.math&&rich.video,'Rich notes sanitize SVG/iframe, preserve math and open video by click');
    for(const theme of ['light','dark'])for(const width of [1280,390]){
      await page.setViewportSize({width,height:900});await page.evaluate(theme=>document.body.dataset.theme=theme,theme);await page.waitForTimeout(250); // Let resize dismiss the previous popup before reopening with the keyboard.
      await page.locator('mark.md-ann-comment').first().focus();await page.keyboard.press('Enter');
      check(await page.locator('#ann-hover').isVisible(),`${theme}/${width}: rich personal popup works`);
      await page.locator('#ann-hover-edit').click();
      if(!await page.locator('.ann-media-editor').evaluate(el=>el.open))await page.locator('.ann-media-editor summary').click();
      if(!await page.locator('.ann-media-row').count())await page.locator('#ann-media-add').click();
      check(await page.locator('.ann-media-row').count()===1,`${theme}/${width}: media editor fits`);
      await page.screenshot({path:`output/playwright/rich-editor-${theme}-${width}.png`});
      if(theme==='light'&&width===1280){
        const row=page.locator('.ann-media-row');await row.locator('select').selectOption('video',{force:true});
        await row.getByLabel('Título',{exact:true}).fill('Video revisado');await row.getByLabel('URL del medio',{exact:true}).fill('https://example.org/video');await row.getByLabel('Procedencia',{exact:true}).fill('https://example.org/source');await row.getByLabel('Por qué ayuda',{exact:true}).fill('Aclara el argumento.');
        await page.locator('#ann-comment-save').click();await page.waitForFunction(()=>document.getElementById('ann-comment-overlay').hidden);
        check(annotations.find(a=>a.id==='personal').media[0].source_url==='https://example.org/source','Manual video reference persists with provenance');
      }else await page.locator('#ann-comment-cancel').click();
    }
    await page.setViewportSize({width:1280,height:900});
    cards.platon={...cards.platon,revision:'catalog-long',body_md:('Un análisis filosófico de las ideas y los argumentos. '.repeat(40)+'\n\n').repeat(8)};
    await page.goto(origin+'/?catalog-fixture='+Date.now()+'#/base/__autores__');
    await page.locator('.author-list-card').first().click();
    await page.locator('.author-content').waitFor();
    await page.locator('.author-expand').first().waitFor();
    const preview=await page.locator('.author-content').first().evaluate(el=>({height:el.clientHeight,full:el.scrollHeight}));
    check(preview.height<preview.full,'Author biography starts at bounded preview height');
    await page.locator('.author-expand').first().click();
    check(await page.locator('.author-profile-section').filter({has:page.locator('.author-content')}).evaluate(el=>el.classList.contains('is-expanded')),'Ellipsis expands full author biography');
    await page.locator('.author-expand').first().click();
    check(await page.locator('.author-content').first().evaluate(el=>el.clientHeight)===preview.height,'Collapse restores preview height');
    await page.waitForFunction(()=>document.querySelectorAll('.author-appearances .author-occurrence-item').length===21);
    check(await page.locator('.author-appearances .author-occurrence-item').count()===21,'Catalog displays every source occurrence without pagination');
    const offline=await page.evaluate(()=>{const host=document.createElement('div'),original=window.renderMathInElement,purify=window.DOMPurify;window.renderMathInElement=undefined;window.ViewerMarkdown.render(host,'**Texto sin red** y $P \to Q$.\n\n<details><summary>Respuesta</summary>Oculta</details>');const readable=host.querySelector('strong')?.textContent==='Texto sin red'&&host.querySelector('details')?.open===false;window.DOMPurify=undefined;window.ViewerMarkdown.render(host,'<script>window.fixtureXSS=10</script>');const closed=!host.querySelector('script')&&host.textContent.includes('<script>');window.DOMPurify=purify;window.renderMathInElement=original;return readable&&closed;});
    check(offline,'No math CDN preserves readable Markdown; missing sanitizer fails closed');
    check(errors.length===0,'No browser exceptions');return {checks,writes};
  }catch(error){return {checks,failure:error.message,errors};}
  finally{await page.unroute('**/api/**',route);await page.evaluate(()=>{document.getElementById('rich-fixture')?.remove();delete document.body.dataset.theme;document.body.classList.remove('zen-mode');});}
}
