// Hermetic layout regression: long prose, URLs, source newlines and resizing.
async page => {
 const checks=[],target='bibliografia/practica/guia_de_ejercicios.md';
 const prose='Este párrafo conserva su contenido y debe ajustarse al ancho disponible. '.repeat(45);
 const source='# Documento\n\n'+prose+'\n\nhttps://example.com/'+ 'segmento'.repeat(220)+'\n\n```txt\nprimera línea\n'+'x'.repeat(900)+'\núltima línea\n```\n';
 let writes=0;
 const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 const route=async h=>{
  const r=h.request(),u=new URL(r.url());
  if(u.pathname==='/api/file'&&r.method()==='GET'&&u.searchParams.get('path')===target)return h.fulfill({json:{repo:'12005',path:target,name:'guia_de_ejercicios.md',ext:'.md',content:source,base_revision:'r1'}});
  if(u.pathname==='/api/markdown-base')return h.fulfill({json:{available:true,tracked:true,commit:'12345678',content:source}});
  if(['POST','PUT','DELETE'].includes(r.method())){if(u.pathname==='/api/file')writes++;return h.abort();}
  return h.continue();
 };
 const unload=d=>d.type()==='beforeunload'?d.accept():d.dismiss();
 page.on('dialog',unload);await page.route('**/api/**',route);
 try{
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://127.0.0.1:8765/#/12005/'+target);await page.locator('#edit-md').click();
  const raw=page.locator('.markdown-editor-raw'),preview=page.locator('.markdown-editor-preview');
  await preview.waitFor();await page.keyboard.press('Alt+/');await raw.waitFor();
  check(await raw.evaluate(el=>ViewerMarkdownRaw.read(el))===source,'Entering raw preserves every physical newline and source character');
  check(await raw.evaluate(el=>getComputedStyle(el).whiteSpace==='pre-wrap'),'Raw explicitly enables soft wrapping');
  await page.waitForFunction(()=>{const el=document.querySelector('.markdown-editor-raw');return el.scrollHeight<=el.clientHeight+1;});
  check(await raw.evaluate(el=>el.clientHeight>=innerHeight-60),'Raw occupies the document rather than two input rows');
  check(await raw.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Long paragraphs URLs and code fit without horizontal scrolling');
  const desktop=await raw.evaluate(el=>el.clientHeight);
  await page.setViewportSize({width:720,height:900});
  await page.waitForFunction(()=>{const el=document.querySelector('.markdown-editor-raw');return el.scrollHeight<=el.clientHeight+1;});
  check(await raw.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Narrow layout wraps long unbroken tokens too');
  check(await raw.evaluate((el,height)=>el.clientHeight>height,desktop),'Raw grows when narrower lines need more space');
  check(await raw.evaluate(el=>ViewerMarkdownRaw.read(el))===source,'Visual wrapping never adds real newlines');
  const narrow=await raw.evaluate(el=>el.clientHeight),longDraft=source+'\n\n'+prose.repeat(3);
  await raw.fill(longDraft);
  check(await raw.evaluate((el,height)=>el.clientHeight>height,narrow),'Typing expands the raw field immediately');
  await page.keyboard.press('ControlOrMeta+z');
  check(await raw.evaluate(el=>ViewerMarkdownRaw.read(el))===source,'Undo restores the exact source');
  check(await raw.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Undo also recalculates raw height');
  await raw.fill(longDraft);await page.keyboard.press('Escape');await raw.waitFor({state:'detached'});
  await page.keyboard.press('Alt+e');await raw.waitFor();
  check(await raw.evaluate(el=>ViewerMarkdownRaw.read(el))===longDraft&&await raw.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Recovered raw draft keeps wrapping and full height');
  await page.setViewportSize({width:1440,height:1000});
  await page.waitForTimeout(250);
  check(await raw.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1),'Returning to desktop recomputes the document layout');
  check(writes===0,'Layout resizing typing undo and reopening never save implicitly');
  await page.screenshot({path:'/tmp/markdown-raw-fixed.png',fullPage:false});
  return {checks,writes};
 }catch(e){return {failure:e.message,checks,writes};}
 finally{await page.unroute('**/api/**',route);page.off('dialog',unload);}
}
