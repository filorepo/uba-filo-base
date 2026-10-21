// Native selection/deletion regression; no source files are written.
async page => {
  const checks=[],target='bibliografia/practica/guia_de_ejercicios.md';
  const source='# Título\n\nPrimer **párrafo** con texto.\n\nSegundo párrafo completo.\n\nTercer párrafo sin cambios.\n\n<!-- conservar comentario -->\n\nUn [enlace][ref].\n\n[ref]: https://example.com "Referencia"\n';
  let saved=source,writes=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const route=async handler=>{
    const req=handler.request(),url=new URL(req.url());
    if(url.pathname==='/api/file'&&(url.searchParams.get('path')===target||req.method()==='PUT')){
      if(req.method()==='PUT'){saved=req.postDataJSON().content;writes++;return handler.fulfill({json:{base_revision:'r'+(writes+1),content:saved}});}
      return handler.fulfill({json:{repo:'12005',path:target,name:'guia_de_ejercicios.md',ext:'.md',content:saved,base_revision:'r1'}});
    }
    if(url.pathname==='/api/markdown-base')return handler.fulfill({json:{available:true,tracked:true,commit:'1234567890',content:'# Versión Git\n\nTexto anterior.\n'}});
    if(['POST','PUT','DELETE'].includes(req.method()))return handler.abort();
    return handler.continue();
  };
  const acceptUnload=d=>d.type()==='beforeunload'?d.accept():d.dismiss();
  page.on('dialog',acceptUnload);await page.route('**/api/**',route);
  try{
    await page.goto('about:blank');await page.goto('http://127.0.0.1:8765/#/12005/'+target);
    await page.locator('#edit-md').click();
    const preview=page.locator('.markdown-editor-preview'),raw=page.locator('.markdown-editor-raw');
    const value=()=>page.locator('.markdown-editor-source').inputValue();
    const caret=async(locator,end)=>locator.evaluate((el,end)=>{el.closest('[contenteditable]').focus();const r=document.createRange();r.selectNodeContents(el);r.collapse(!end);const s=getSelection();s.removeAllRanges();s.addRange(r);},end);
    const reset=async()=>{await page.keyboard.press('Alt+/');await raw.waitFor();await raw.fill(source);await page.keyboard.press('Alt+/');await preview.waitFor();};
    const point=async(locator,end)=>locator.evaluate((el,end)=>{
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),texts=[];let node;
      while(node=walker.nextNode())texts.push(node);
      const text=end?texts.at(-1):texts[0],r=document.createRange();
      const offset=end?text.length-1:0;r.setStart(text,offset);r.setEnd(text,offset+1);
      const b=r.getBoundingClientRect();return {x:end?b.right-.1:b.left+.1,y:b.top+b.height/2};
    },end);
    check(await page.evaluate(source=>{const s={textarea:{value:source},preview:document.createElement('article')};ViewerMarkdownEditor.render(s);return ViewerMarkdownEditor.read(s)===source;},source),'Rendering and reading an untouched document preserves its exact Markdown');
    check(await preview.evaluate(el=>el.isContentEditable&&el.querySelectorAll('[contenteditable]').length===0),'All paragraphs share a single native editing host');
    const start=await point(preview.locator('p').nth(0),false),end=await point(preview.locator('p').nth(1),true);
    await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:12});await page.mouse.up();
    check(await page.evaluate(()=>getSelection().toString().includes('Primer')&&getSelection().toString().includes('Segundo')),'Mouse drag selects across paragraph boundaries');
    await page.keyboard.insertText('UNIÓN');
    check((await value()).includes('UNIÓN')&&!(await value()).includes('Segundo párrafo'),'Typing replaces a selection spanning paragraphs');
    check((await value()).includes('Tercer párrafo sin cambios.\n\n<!-- conservar comentario -->'),'Untouched paragraph and HTML comment keep their original source');
    check((await value()).includes('[ref]: https://example.com "Referencia"'),'Invisible link definitions survive structural editing');
    await page.keyboard.press('ControlOrMeta+z');
    check((await preview.textContent()).includes('Primer párrafo con texto.')&&(await preview.textContent()).includes('Segundo párrafo completo.'),'Native undo restores the paragraphs removed by a selection');
    await reset();
    await preview.locator('p').nth(1).fill('');
    check(await preview.locator('p').nth(1).evaluate(el=>el.textContent===''),'Deleting paragraph text leaves an editable empty paragraph');
    await page.keyboard.press('Backspace');await page.keyboard.type('X');
    check((await preview.locator('p').first().textContent()).endsWith('X'),'Backspace from an empty paragraph moves into the preceding paragraph');
    check(!(await value()).includes('Segundo párrafo'),'The removed empty paragraph is removed from the source');
    await reset();
    await caret(preview.locator('p').nth(1),false);await page.keyboard.press('Backspace');
    check((await preview.locator('p').first().textContent()).includes('Primer párrafo con texto.Segundo párrafo completo.'),'Backspace at a nonempty paragraph start joins it to the previous paragraph');
    check((await value()).includes('**párrafo**'),'Joining paragraphs preserves inline formatting');
    await reset();
    await caret(preview.locator('p').first(),true);await page.keyboard.press('Delete');
    check((await preview.locator('p').first().textContent()).includes('Segundo párrafo completo.'),'Delete at a paragraph end joins the following paragraph');
    await reset();
    await caret(preview.locator('p').first(),false);
    await page.keyboard.press('Shift+ArrowDown');await page.keyboard.press('Shift+ArrowDown');
    check(await page.evaluate(()=>getSelection().toString().includes('Segundo')),'Keyboard selection crosses paragraph boundaries');
    await page.keyboard.press('ControlOrMeta+a');
    check(await page.evaluate(()=>getSelection().toString().includes('Título')&&getSelection().toString().includes('enlace')),'Select all includes the entire rendered document');
    await page.keyboard.type('Documento reemplazado.');
    check(!(await value()).includes('Tercer párrafo')&&(await value()).includes('Documento reemplazado.'),'Replacing the complete selection removes all visible original paragraphs');
    check(writes===0,'Selection and structural edits never autosave');
    await page.keyboard.press('ControlOrMeta+s');
    for(let n=0;n<60&&writes===0;n++)await page.waitForTimeout(25);
    check(writes===1&&saved.includes('Documento reemplazado.'),'Explicit save persists the edited document');
    return {checks,writes};
  }catch(error){return {failure:error.message,checks,writes};}
  finally{await page.unroute('**/api/**',route);page.off('dialog',acceptUnload);}
}
