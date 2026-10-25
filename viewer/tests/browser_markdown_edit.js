// Hermetic editor regression: all source-file writes are intercepted.
async page => {
  const checks=[];
  let content='# Ensayo\n\n## Resumen\n\nTexto **original**.\n\n![Diagrama](../assets/diagrama.png)\n\nOtro párrafo.\n';
  let revision='r1',writes=0,attempts=0,conflict=false,holdSave=false,releaseSave,ready=false,htmlError=false;
  const check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  const target='bibliografia/practica/guia_de_ejercicios.md';
  const imageRoute=handler=>handler.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="red"/></svg>'});
  const route=async handler=>{
    const request=handler.request(),url=new URL(request.url());
    if(url.pathname==='/api/file'&&(url.searchParams.get('path')===target||request.method()==='PUT')){
      if(request.method()==='PUT'){
        if(!ready)return handler.abort();
        attempts++;
        const body=request.postDataJSON();
        if(holdSave)await new Promise(resolve=>{releaseSave=resolve;});
        if(htmlError)return handler.fulfill({status:502,contentType:'text/html',body:'<html>Error del servidor</html>'});
        if(conflict)return handler.fulfill({status:409,json:{error:'El Markdown cambió en otra pestaña. Tu borrador se conserva.',code:'markdown_conflict'}});
        content=body.content;revision='r'+(++writes+1);
        return handler.fulfill({json:{repo:'12005',path:target,content,base_revision:revision,changed:true}});
      }
      return handler.fulfill({json:{repo:'12005',path:target,name:'guia_de_ejercicios.md',ext:'.md',size:content.length,content,base_revision:revision}});
    }
    if(url.pathname==='/api/markdown-base')return handler.fulfill({json:{available:true,tracked:true,commit:'1234567890',content:'# Versión Git\n\nTexto anterior.\n'}});
    if(['POST','PUT','DELETE'].includes(request.method()))return handler.abort();
    return handler.continue();
  };
  const acceptUnload=dialog=>dialog.type()==='beforeunload'?dialog.accept():dialog.dismiss();
  page.on('dialog',acceptUnload);
  await page.route('**/api/**',route);
  await page.route('**/raw/12005/bibliografia/assets/diagrama.png',imageRoute);
  const waitFor=async predicate=>{
    for(let n=0;n<80;n++){if(predicate())return;await page.waitForTimeout(25);}
    throw Error('Timed out waiting for a mocked write');
  };
  try{
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto('about:blank');
    ready=true;
    await page.goto('http://127.0.0.1:8765/#/12005/'+target);
    const button=page.locator('#edit-md');
    await button.waitFor();
    check(await button.locator('.iconoir-edit-pencil').count()===1,'Pencil identifies the editor');
    await page.keyboard.press('Alt+h');
    check((await page.locator('#help-overlay').textContent()).includes('Entrar / salir de la edición'),'Help documents the edit toggle');
    await page.keyboard.press('Alt+h');
    if(await page.evaluate(()=>document.body.classList.contains('sidebar-collapsed')))await page.keyboard.press('Alt+v');
    await page.keyboard.press('Alt+v');await page.keyboard.press('Alt+e');
    const preview=page.locator('.markdown-editor-preview');await preview.waitFor();
    const paragraph=preview.locator('p').first(), raw=page.locator('.markdown-editor-raw');
    await page.waitForTimeout(250);
    const editorialBounds=await page.locator('#editorial-bar').evaluate(el=>{const bar=el.getBoundingClientRect(),top=document.querySelector('.topbar').getBoundingClientRect();return {barLeft:bar.left,barRight:bar.right,topLeft:top.left,viewport:innerWidth,collapsed:document.body.classList.contains('sidebar-collapsed')};});
    check(editorialBounds.collapsed&&Math.abs(editorialBounds.barLeft-editorialBounds.topLeft)<1&&Math.abs(editorialBounds.barRight-editorialBounds.viewport)<1,'Collapsed sidebar lets the editorial bar use all available width');
    check(await preview.locator('h1').textContent()==='Ensayo','E opens rendered editing');
    const image=preview.locator('img[alt="Diagrama"]');await image.waitFor();
    check(await image.getAttribute('src')==='/raw/12005/bibliografia/assets/diagrama.png'&&await image.evaluate(el=>el.complete&&el.naturalWidth>0),'Rendered editing resolves and displays relative images');
    check((await page.locator('.markdown-editor-source').inputValue()).includes('![Diagrama](../assets/diagrama.png)'),'Displaying an image keeps its original Markdown path');
    check(await page.locator('.markdown-editor-head').count()===0,'Editing adds no header');
    await preview.locator('h1').click();await page.keyboard.press('ArrowDown');
    check(await preview.locator('h2').evaluate(el=>el.contains(getSelection().anchorNode)),'ArrowDown crosses single-line headings');
    await page.keyboard.press('e');
    check((await preview.locator('h2').textContent())!=='Resumen'&&await button.getAttribute('aria-pressed')==='true','Typing e inserts text without exiting edit mode');
    await page.keyboard.press('Backspace');
    const strong=paragraph.locator('strong');
    await strong.hover();
    check(await strong.evaluate(el=>getComputedStyle(el).cursor)==='text','Nested formatted text keeps a visible native pointer');
    check(!await page.locator('.ink-cursor').evaluate(el=>el.classList.contains('is-visible')),'Custom pointer yields to the native editing pointer');
    const clickPoint=await strong.evaluate(el=>{const r=document.createRange();r.setStart(el.firstChild,3);r.setEnd(el.firstChild,4);const b=r.getBoundingClientRect();return {x:b.left+.25,y:b.top+b.height/2};});
    await page.mouse.click(clickPoint.x,clickPoint.y);await page.keyboard.type('|');
    check((await strong.textContent())==='ori|ginal','Clicking formatted text inserts exactly at the clicked character');
    await page.keyboard.press('Backspace');
    await paragraph.fill('Texto editado.');await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    check(await paragraph.evaluate(el=>el.contains(getSelection().anchorNode)),'ArrowUp from a new empty line stays in the same paragraph');
    await page.keyboard.press('ArrowDown');await page.keyboard.type('Segunda línea.');
    check(await preview.evaluate(el=>Array.from(el.querySelectorAll('p')).some(p=>p!==el.querySelector('p')&&p.textContent.includes('Segunda línea.'))),'ArrowDown returns to the newly inserted line');
    await page.waitForTimeout(850);await button.focus();await page.waitForTimeout(100);
    check(writes===0&&attempts===0,'Typing and blur never save the source');
    check(await button.getAttribute('data-dirty')==='true','Pencil indicates unsaved changes');
    await button.focus();await page.keyboard.press('Escape');await preview.waitFor({state:'detached'});
    check(writes===0,'Leaving edit mode never saves implicitly');
    await button.click();await preview.waitFor();
    check((await preview.textContent()).includes('Segunda línea.'),'Reopening keeps the unsaved draft');
    await page.keyboard.press('Alt+/');await raw.waitFor();
    check((await raw.evaluate(el=>ViewerMarkdownRaw.read(el))).includes('Texto editado.\n\nSegunda línea.'),'Raw preserves line containers inserted with Enter');
    check(await raw.evaluate(el=>getComputedStyle(el).borderTopWidth)==='0px','Raw has no border');
    check(await raw.evaluate(el=>el.clientHeight>100),'Raw keeps a document-height multiline area');
    await page.waitForTimeout(700);
    await page.keyboard.press('ControlOrMeta+S');await waitFor(()=>writes===1);
    check(await page.locator('#markdown-edit-toast:visible').count()===0,'Successful save shows no toast');
    const burst=page.locator('.click-spark').last();await burst.waitFor();
    check(await burst.evaluate(el=>{const b=document.querySelector('#edit-md').getBoundingClientRect();return Math.abs(parseFloat(el.style.left)-(b.left+b.width/2))<1&&Math.abs(parseFloat(el.style.top)-(b.top+b.height/2))<1;}),'Saving triggers sparks centered on the floating pencil');
    check(await button.getAttribute('data-dirty')==='false','Successful save clears the pending marker');
    await page.keyboard.press('Alt+/');await preview.waitFor();
    check((await preview.textContent()).includes('Segunda línea.'),'Rendered mode retains the saved line break');
    await page.keyboard.press('Alt+/');await raw.waitFor();
    holdSave=true;const snapshot=content+'\nSnapshot solicitado.\n';await raw.fill(snapshot);
    await page.keyboard.press('Control+s');await waitFor(()=>attempts===2&&Boolean(releaseSave));
    await raw.fill(snapshot+'Edición posterior.\n');holdSave=false;releaseSave();await waitFor(()=>writes===2);
    await page.waitForTimeout(850);
    check(content===snapshot&&writes===2,'Edits made during a save remain unsaved until another shortcut');
    check(await button.getAttribute('data-dirty')==='true','New edits remain visibly pending after an earlier snapshot saves');
    await page.keyboard.press('Meta+s');await waitFor(()=>writes===3);
    check(content.includes('Edición posterior.'),'Both Ctrl+S and Command+S save explicitly');
    htmlError=true;const failedDraft=content+'\nBorrador ante respuesta HTML.\n';await raw.fill(failedDraft);await page.keyboard.press('ControlOrMeta+S');
    await waitFor(()=>attempts===4);await page.waitForTimeout(100);
    check((await raw.evaluate(el=>ViewerMarkdownRaw.read(el)))===failedDraft,'An HTML error response preserves the draft');
    check((await page.locator('#markdown-edit-toast').textContent()).includes('HTTP 502'),'Non-JSON errors show an actionable status instead of a JSON parse exception');
    htmlError=false;await page.keyboard.press('ControlOrMeta+S');await waitFor(()=>writes===4);
    check(content===failedDraft,'The draft can be saved after a server error');
    conflict=true;await raw.fill(content+'\nCambio en conflicto.');await page.keyboard.press('ControlOrMeta+S');
    await waitFor(()=>attempts===6);await page.waitForTimeout(100);
    check((await raw.evaluate(el=>ViewerMarkdownRaw.read(el))).includes('Cambio en conflicto'),'Conflict keeps the visible draft');
    check(await button.getAttribute('aria-pressed')==='true','Editor stays open after a conflict');
    check((await page.locator('#markdown-edit-toast').textContent()).includes('otra pestaña'),'Conflict is announced visibly');
    await page.waitForTimeout(850);check(attempts===6,'A failed save never starts an automatic retry loop');
    await page.evaluate(()=>{location.hash='#/12005/__home__';});
    await raw.waitFor({state:'detached'});check(attempts===6,'Navigation does not save');
    await page.goBack();await button.waitFor();await button.click();await raw.waitFor();
    check((await raw.evaluate(el=>ViewerMarkdownRaw.read(el))).includes('Cambio en conflicto'),'Navigation back recovers the unsaved draft');
    return {checks,writes,attempts};
  }catch(error){return {failure:error.message,checks,writes,attempts};}
  finally{releaseSave?.();await page.unroute('**/api/**',route);await page.unroute('**/raw/12005/bibliografia/assets/diagrama.png',imageRoute);page.off('dialog',acceptUnload);}
}
