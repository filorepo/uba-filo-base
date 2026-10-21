// User examples and presentation regression. All writes/pushes are intercepted.
async page => {
  const checks=[],target='bibliografia/practica/guia_de_ejercicios.md';
  const original='# Ensayo\n\nla **casa** de al lado.\n\nSegundo *párrafo*.\n\n- Uno\n- Dos\n';
  let content=original,base=original,revision='r1',writes=0,pushes=0,tracked=true,gitAvailable=true,failPush=false;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const route=async handler=>{
    const req=handler.request(),url=new URL(req.url());
    if(url.pathname==='/api/file'&&(url.searchParams.get('path')===target||req.method()==='PUT')){
      if(req.method()==='PUT'){content=req.postDataJSON().content;revision='r'+(++writes+1);return handler.fulfill({json:{content,base_revision:revision}});}
      return handler.fulfill({json:{repo:'12005',path:target,name:'guia_de_ejercicios.md',ext:'.md',content,base_revision:revision}});
    }
    if(url.pathname==='/api/markdown-base')return handler.fulfill({json:gitAvailable?{available:true,tracked,commit:'1234567890',content:tracked?base:''}:{available:false,reason:'Sin repositorio Git'}});
    if(url.pathname==='/api/markdown-publish'){
      const body=req.postDataJSON();check(body.repo==='12005'&&body.path===target&&body.base_revision===revision,'Publish scopes the saved file');pushes++;
      if(failPush)return handler.fulfill({status:502,json:{ok:false,error:'Commit local. Falló el push; podés reintentar.'}});
      base=content;tracked=true;return handler.fulfill({json:{ok:true,commit:'abcdef123',pushed:true,message:'Publicado · abcdef12'}});
    }
    if(['POST','PUT','DELETE'].includes(req.method()))return handler.abort();
    return handler.continue();
  };
  const unload=d=>d.type()==='beforeunload'?d.accept():d.dismiss();
  page.on('dialog',unload);await page.route('**/api/**',route);
  const pause=()=>page.waitForTimeout(250);
  try{
    await page.setViewportSize({width:1440,height:1000});
    await page.goto('http://127.0.0.1:8765/#/12005/'+target);
    const pencil=page.locator('#edit-md'),push=page.locator('#publish-md'),badge=page.locator('#markdown-edit-badge');
    await pencil.waitFor();await page.keyboard.press('Alt+e');
    const preview=page.locator('.markdown-editor-preview'),raw=page.locator('.markdown-editor-raw'),diff=page.locator('.markdown-inline-diff');
    const marks=()=>diff.locator('.markdown-inline-add,.markdown-inline-remove');
    await preview.waitFor();await pause();
    check(await push.evaluate(el=>{const a=el.getBoundingClientRect(),b=document.querySelector('#markdown-edit-badge').getBoundingClientRect();return !!el.closest('.topbar')&&a.left-b.right<10;}),'Push stays next to Editando');
    check(await push.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return r.width===r.height&&s.borderRadius==='50%'&&s.backgroundColor==='rgb(255, 255, 255)'&&s.color!=='rgb(255, 255, 255)';}),'Push has a contrasting white circle and green icon');
    check(await page.locator('.markdown-editor-diff').count()===0&&!await diff.isVisible()&&!await page.locator('.markdown-review-minimap').isVisible(),'No diff or minimap before toggle');
    const heading=await preview.locator('h1').evaluate(el=>({top:el.getBoundingClientRect().top,font:getComputedStyle(el).font}));
    await preview.locator('strong').click();await page.keyboard.press("Alt+'");await diff.waitFor();
    check(await marks().count()===0,'Identical Git text has no colored characters');
    check(await diff.locator('h1').textContent()==='Ensayo'&&await diff.locator('strong').textContent()==='casa'&&await diff.locator('li').count()===2,'Review preserves rendered headings bold and lists');
    check(await diff.locator('h1').evaluate((el,h)=>getComputedStyle(el).font===h.font&&Math.abs(el.getBoundingClientRect().top-h.top)<1,heading),'Review retains normal typography and position');
    check(await diff.locator('.markdown-inline-code').count()===0,'Review never switches to raw Markdown');
    await page.waitForFunction(()=>document.querySelector('.markdown-minimap-canvas')?.dataset.changedLines==='0');
    check(await page.locator('.markdown-review-minimap').isVisible(),'Toggle opens the text minimap on the right');
    await page.keyboard.press("Alt+'");await preview.waitFor();
    await preview.locator('strong').fill('cas');
    const deletedDraft=await page.locator('.markdown-editor-source').inputValue();await page.keyboard.press("Alt+'");await diff.waitFor();
    check(await diff.locator('.markdown-inline-remove').textContent()==='a'&&await diff.locator('.markdown-inline-add').count()===0,'Removing last a from casa strikes through only a');
    check((await diff.locator('p').filter({hasText:'la casa de al lado.'}).count())===1,'Removed letter stays inline in the rendered sentence');
    check(await diff.locator('.markdown-inline-remove').evaluate(el=>{const s=getComputedStyle(el);return s.backgroundImage.includes('linear-gradient')&&s.backgroundPositionY==='56%'&&s.textDecorationLine==='none';}),'Deletion uses a centered custom strike instead of the high font strike');
    await page.waitForFunction(()=>Number(document.querySelector('.markdown-minimap-canvas')?.dataset.changedLines)>0);
    check(Number(await page.locator('.markdown-minimap-canvas').getAttribute('data-changed-lines'))===1,'Deleted character marks exactly one visual line in minimap');
    await page.screenshot({path:'/tmp/markdown-delete-minimap.png',fullPage:false});
    check(await page.locator('.markdown-editor-source').inputValue()===deletedDraft&&writes===0,'Showing deletions does not modify or save source');
    await page.keyboard.press("Alt+'");await preview.waitFor();await preview.locator('strong').fill('casal');
    await page.keyboard.press("Alt+'");await diff.waitFor();
    check(await diff.locator('.markdown-inline-add').textContent()==='l'&&await diff.locator('.markdown-inline-remove').count()===0,'Adding l to casa highlights only l');
    check(await diff.locator('strong').textContent()==='casal','Added character retains bold formatting');
    check(await diff.locator('.markdown-inline-add').evaluate(el=>getComputedStyle(el).backgroundColor==='rgb(124, 255, 0)'),'Additions have a fluorescent green background');
    await page.waitForFunction(()=>Number(document.querySelector('.markdown-minimap-canvas')?.dataset.changedLines)>0);
    check(await page.locator('.markdown-minimap-canvas').evaluate(el=>{const data=el.getContext('2d').getImageData(0,0,el.width,el.height).data;for(let n=0;n<data.length;n+=4)if(data[n+1]>240&&data[n]<160&&data[n+2]<50&&data[n+3]>150)return true;return false;}),'Minimap actually paints the modified line green');
    check(!(await diff.textContent()).includes('**')&&!(await diff.textContent()).includes('# Ensayo'),'Markdown syntax stays hidden');
    await page.screenshot({path:'/tmp/markdown-rendered-chars.png',fullPage:false});
    await page.evaluate(()=>document.body.dataset.theme='dark');
    await page.locator('#zen-mode-toggle').click();await page.waitForFunction(()=>document.body.classList.contains('zen-mode'));
    check(await diff.evaluate(el=>{const s=getComputedStyle(el);return s.backgroundColor==='rgb(255, 241, 229)'&&s.color==='rgb(32, 32, 32)';}),'Dark Zen review has FT Pink paper and dark text');
    check(await page.locator('.markdown-editor-shell').evaluate(el=>getComputedStyle(el).backgroundColor==='rgb(255, 241, 229)'),'Dark Zen editor shell has no black rectangle');
    await page.screenshot({path:'/tmp/markdown-zen-minimap.png',fullPage:false});
    await page.keyboard.press("Alt+'");await preview.waitFor();
    check(await preview.evaluate(el=>getComputedStyle(el).backgroundColor==='rgb(255, 241, 229)'),'Dark Zen editing surface has the same paper color');
    await page.keyboard.press('Alt+/');await raw.waitFor();
    check(await raw.evaluate(el=>getComputedStyle(el).color==='rgb(37, 37, 37)'),'Raw text also stays legible in dark Zen');
    await page.keyboard.press('Alt+/');await preview.waitFor();await page.keyboard.press("Alt+'");await diff.waitFor();
    await page.keyboard.press('Alt+z');await page.waitForFunction(()=>!document.body.classList.contains('zen-mode'));
    await page.evaluate(()=>document.body.dataset.theme='light');

    await page.keyboard.press("Alt+'");await preview.waitFor();check(await preview.locator('ins,del').count()===0,'Editable DOM is free of review marks');
    check(await push.isDisabled(),'Unsaved edits disable push');
    await page.keyboard.press('ControlOrMeta+s');await page.waitForFunction(()=>!document.querySelector('#publish-md').disabled);
    await page.keyboard.press("Alt+'");await diff.waitFor();check(await diff.locator('.markdown-inline-add').textContent()==='l','Saving retains Git checkpoint');
    await page.keyboard.press("Alt+'");await push.click();await page.waitForFunction(()=>document.querySelector('#publish-md').title.includes('Publicado'));await pause();
    await page.keyboard.press("Alt+'");await diff.waitFor();check(await marks().count()===0,'Publish refreshes HEAD and clears all paint');
    await page.keyboard.press("Alt+'");await page.keyboard.press('Alt+/');await raw.waitFor();
    const before=await raw.evaluate(el=>ViewerMarkdownRaw.read(el));await diff.waitFor();
    check((await raw.evaluate(el=>ViewerMarkdownRaw.read(el))).startsWith('# Ensayo')&&await raw.evaluate(el=>el.isContentEditable),'Raw comparison preserves editable Markdown syntax');
    await page.keyboard.press("Alt+'");await raw.waitFor();check(await raw.evaluate(el=>ViewerMarkdownRaw.read(el))===before,'Return to raw preserves source');
    failPush=true;await push.click();await page.waitForFunction(()=>document.querySelector('#publish-md').title.includes('Commit local'));
    check((await push.getAttribute('title')).includes('reintentar'),'Publish errors remain visible');
    await page.keyboard.press('Escape');await raw.waitFor({state:'detached'});
    check(!await badge.isVisible()&&!await push.isVisible()&&writes===1,'Escape exits without saving');
    tracked=false;await page.keyboard.press('Alt+e');await preview.waitFor();await pause();
    await page.keyboard.press("Alt+'");await diff.waitFor();
    check(await marks().count()===0,'Untracked existing text is not treated as an entirely new document');
    check((await page.locator('.markdown-inline-status').textContent()).includes('texto al abrir'),'Untracked fallback baseline is explicit');
    await page.keyboard.press("Alt+'");await preview.waitFor();await preview.locator('strong').fill('casalx');
    await page.keyboard.press("Alt+'");await diff.waitFor();
    check(await diff.locator('.markdown-inline-add').textContent()==='x'&&await diff.locator('.markdown-inline-remove').count()===0,'Untracked file marks only the new character since opening');
    await page.evaluate(()=>document.body.dataset.theme='dark');await page.setViewportSize({width:800,height:900});
    check(await diff.evaluate(el=>el.getBoundingClientRect().right<=innerWidth),'Rendered review fits a narrow dark viewport');
    await page.screenshot({path:'/tmp/markdown-rendered-chars-dark.png',fullPage:false});
    await page.keyboard.press("Alt+'");await preview.waitFor();
    check(!await page.locator('.markdown-review-minimap').isVisible(),'Rendered view hides its minimap with colors disabled');
    await page.keyboard.press('Alt+/');await raw.waitFor();
    const longDraft=(await raw.evaluate(el=>ViewerMarkdownRaw.read(el)))+'\n'+Array.from({length:90},(_,n)=>`Párrafo ${n+1} para recorrer el documento y verificar el minimapa.`).join('\n\n');
    await raw.fill(longDraft);if(!await diff.isVisible())await page.keyboard.press("Alt+'");await diff.waitFor();
    await page.waitForFunction(()=>Number(document.querySelector('.markdown-minimap-canvas')?.dataset.changedLines)>20);
    const map=page.locator('.markdown-minimap-canvas');
    await map.click({position:{x:20,y:(await map.boundingBox()).height*.85}});
    check(await page.locator('#viewport').evaluate(el=>el.scrollTop>1000),'Clicking minimap navigates to a later passage');
    await map.press('Home');check(await page.locator('#viewport').evaluate(el=>el.scrollTop<100),'Minimap supports keyboard navigation');
    await map.click({position:{x:20,y:(await map.boundingBox()).height*.4}});
    const indicator=page.locator('.markdown-minimap-visible'),box=await indicator.boundingBox();
    const point={x:box.x+box.width/2,y:box.y+box.height*.25};
    const initial=await page.locator('#viewport').evaluate(el=>el.scrollTop);
    await page.mouse.move(point.x,point.y);await page.mouse.down();
    check(Math.abs(await page.locator('#viewport').evaluate(el=>el.scrollTop)-initial)<1,'Grabbing current passage never recenters or jumps');
    const scale=await map.evaluate(el=>document.querySelector('.markdown-editor-raw:not([hidden]),.markdown-editor-preview:not([hidden])').getBoundingClientRect().height/el.clientHeight);
    await page.mouse.move(point.x,point.y+35,{steps:10});
    const dragged=await page.locator('#viewport').evaluate(el=>el.scrollTop);
    check(Math.abs(dragged-initial-35*scale)<3,'Dragging preserves the grabbed position and scrolls proportionally');
    await page.mouse.move(point.x-180,point.y+65,{steps:5});
    const outside=await page.locator('#viewport').evaluate(el=>el.scrollTop);
    check(outside>dragged+100,'Pointer capture keeps dragging outside the minimap');
    await page.mouse.up();
    check(Math.abs(await page.locator('#viewport').evaluate(el=>el.scrollTop)-outside)<1,'Releasing a drag never triggers a second click jump');
    await page.mouse.move(point.x-180,point.y+100);
    check(Math.abs(await page.locator('#viewport').evaluate(el=>el.scrollTop)-outside)<1,'Pointer movement stops scrolling after release');
    await map.press('Home');
    check(await raw.evaluate(el=>ViewerMarkdownRaw.read(el))===longDraft&&writes===1,'Minimap navigation never changes or saves the draft');

    return {checks,writes,pushes};
  }catch(error){return {failure:error.message,checks,writes,pushes};}
  finally{await page.unroute('**/api/**',route);page.off('dialog',unload);}
}
