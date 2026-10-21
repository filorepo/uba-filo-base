// The actual editable hosts are exercised; all file writes are intercepted.
async page => {
 const checks=[],target='bibliografia/practica/guia_de_ejercicios.md';
 const source='# Documento\n\n'+Array.from({length:100},(_,i)=>`Párrafo ${i+1}: la **casa** de al lado tiene un jardín.`).join('\n\n')+'\n';
 let saved=source,writes=0;
 const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 const route=async h=>{
  const r=h.request(),u=new URL(r.url());
  if(u.pathname==='/api/file'&&(u.searchParams.get('path')===target||r.method()==='PUT')){
   if(r.method()==='PUT'){saved=r.postDataJSON().content;writes++;return h.fulfill({json:{base_revision:'r'+(writes+1),content:saved}});}
   return h.fulfill({json:{repo:'12005',path:target,name:'guia_de_ejercicios.md',ext:'.md',content:source,base_revision:'r1'}});
  }
  if(u.pathname==='/api/markdown-base')return h.fulfill({json:{available:true,tracked:true,content:source,commit:'12345678'}});
  if(['POST','PUT','DELETE'].includes(r.method()))return h.abort();return h.continue();
 };
 const unload=d=>d.type()==='beforeunload'?d.accept():d.dismiss();await page.route('**/api/**',route);page.on('dialog',unload);
 try{
  await page.setViewportSize({width:1440,height:1000});await page.goto('http://127.0.0.1:8765/#/12005/'+target);
  await page.locator('#edit-md').click();const preview=page.locator('.markdown-editor-preview'),raw=page.locator('.markdown-editor-raw'),buffer=page.locator('.markdown-editor-source');
  await preview.waitFor();const word=preview.locator('p').nth(70).locator('strong');
  await word.evaluate(el=>{el.scrollIntoView({block:'center'});el.closest('[contenteditable]').focus();const r=document.createRange();r.selectNodeContents(el);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r);});
  await page.keyboard.press("Alt+'");check(await preview.evaluate(el=>el.isContentEditable),'Rendered changes remain on an editable host');
  await page.keyboard.type('l');await page.waitForTimeout(200);
  check(await word.textContent()==='casal'&&(await buffer.inputValue()).includes('**casal**'),'Typing works with rendered changes enabled');
  check(await preview.locator('.markdown-inline-add').textContent()==='l','Rendered additions highlight only the inserted character');
  await page.keyboard.type('x');await page.waitForTimeout(200);check(await word.textContent()==='casalx','Typing continues after diff repaint without losing caret');
  await page.keyboard.press('ControlOrMeta+z');check(await word.textContent()==='casa','Undo groups typing across diff repaints');
  await page.keyboard.press('ControlOrMeta+Shift+z');await page.waitForTimeout(200);check(await word.textContent()==='casalx','Redo preserves editable marked content');
  const content=await buffer.inputValue(),expected=content.indexOf('casalx')+'casalx'.length;
  const y=await word.evaluate(el=>{const r=getSelection().getRangeAt(0);return r.getBoundingClientRect().top;});
  await page.keyboard.press('Alt+/');await raw.waitFor();
  check(await raw.evaluate(el=>el.isContentEditable),'Raw source remains editable');
  const caret=await raw.evaluate(el=>ViewerMarkdownRaw.position(el));
  check(caret.start===expected&&caret.end===expected,'Switching to raw restores the exact source character position '+JSON.stringify({caret,expected}));
  check(await page.locator('.markdown-review-minimap').isVisible(),'Raw opens its minimap automatically');
  check(await raw.locator('.markdown-inline-add').textContent()==='lx','Raw also paints source additions');
  const rawY=await raw.evaluate(()=>getSelection().getRangeAt(0).getBoundingClientRect().top);
  check(Math.abs(rawY-y)<35,'Raw opens at the same passage in the viewport '+JSON.stringify({y,rawY}));
  await page.keyboard.press('Backspace');await page.waitForTimeout(200);
  check((await buffer.inputValue()).includes('**casal**'),'Raw Backspace modifies canonical Markdown without diff markup');
  await page.keyboard.type('q');await page.waitForTimeout(200);
  check((await buffer.inputValue()).includes('**casalq**')&&await raw.locator('.markdown-inline-add').textContent()==='lq','Raw typing stays live through repaint');
  await page.keyboard.press('ControlOrMeta+s');for(let n=0;n<50&&!writes;n++)await page.waitForTimeout(20);
  check(writes===1&&saved.includes('**casalq**')&&!saved.includes('markdown-inline'),'Manual save writes only clean Markdown');
  await page.keyboard.press('Alt+/');await preview.waitFor();
  check(await word.textContent()==='casalq','Returning to rendered view retains raw changes');
  await page.keyboard.press('Backspace');await page.waitForTimeout(200);
  check(await word.textContent()==='casal','Returning from raw restores a usable rendered caret');
  await page.keyboard.press('Alt+/');await raw.waitFor();
  await raw.evaluate(el=>ViewerMarkdownRaw.select(el,el.textContent.indexOf('casal')+3,el.textContent.indexOf('casal')+5));
  await page.keyboard.press('Backspace');await page.waitForTimeout(200);
  check(await raw.locator('.markdown-inline-remove').count()>0,'Raw source shows deleted characters in red');
  check(!(await buffer.inputValue()).includes('markdown-inline')&&writes===1,'Inline removals never enter source or trigger autosave');
  await page.screenshot({path:'/tmp/markdown-editable-raw.png',fullPage:false});
  const beforeNewline=await buffer.inputValue();
  await raw.evaluate(el=>ViewerMarkdownRaw.select(el,ViewerMarkdownRaw.read(el).length));
  await page.keyboard.press('Enter');await page.waitForTimeout(150);
  check(await buffer.inputValue()===beforeNewline+'\n','Raw Enter adds exactly one physical newline with marks enabled');
  await page.keyboard.press('Backspace');await page.waitForTimeout(150);
  check(await buffer.inputValue()===beforeNewline,'Raw Backspace rejoins lines without changing earlier source');
  await page.keyboard.press('ControlOrMeta+a');await page.keyboard.press('Backspace');await page.waitForTimeout(200);
  check(await buffer.inputValue()===''&&await raw.locator('.markdown-inline-remove').count()>0,'Deleting all raw content leaves only visual removal marks');
  await page.keyboard.type('Texto nuevo');await page.waitForTimeout(200);
  check(await buffer.inputValue()==='Texto nuevo','Raw remains writable after deleting the whole document');
  return {checks,writes};
 }catch(e){return {failure:e.message,checks,writes};}
 finally{await page.unroute('**/api/**',route);page.off('dialog',unload);}
}
