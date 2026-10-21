// Isolated Option commands: no source writes or paid/network actions.
async page => {
  const checks=[],target='bibliografia/practica/guia_de_ejercicios.md';
  const source='# Documento\n\n## Capítulo\n\nTexto original.\n';let writes=0;const mutations=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const route=async h=>{
    const r=h.request(),u=new URL(r.url());
    if(u.pathname==='/api/file'&&u.searchParams.get('path')===target)return h.fulfill({json:{repo:'12005',path:target,name:'guia_de_ejercicios.md',ext:'.md',content:source,base_revision:'r1'}});
    if(u.pathname==='/api/markdown-base')return h.fulfill({json:{available:true,tracked:true,commit:'12345678',content:source}});
    if(['POST','PUT','DELETE'].includes(r.method())){mutations.push(u.pathname);if(u.pathname==='/api/file'||u.pathname==='/api/markdown-publish'||u.pathname.startsWith('/api/philosopher/')||u.pathname==='/api/generate')writes++;return h.abort();}
    return h.continue();
  };
  const unload=d=>d.type()==='beforeunload'?d.accept():d.dismiss();page.on('dialog',unload);await page.route('**/api/**',route);
  try{
    await page.goto('http://127.0.0.1:8765/#/12005/'+target);await page.locator('#edit-md').waitFor();
    await page.keyboard.press('e');await page.keyboard.press('z');await page.keyboard.press('h');
    check(await page.locator('.markdown-editor-shell').count()===0&&!await page.locator('#help-overlay').isVisible()&&!await page.evaluate(()=>document.body.classList.contains('zen-mode')),'Plain letters never execute reading commands');
    await page.keyboard.press('Alt+h');await page.locator('#help-overlay').waitFor();
    check((await page.locator('#help-overlay').textContent()).includes('Option/Alt'),'Help displays Option combinations');
    await page.keyboard.press('Alt+h');await page.locator('#help-overlay').waitFor({state:'hidden'});
    await page.keyboard.press('Alt+e');const preview=page.locator('.markdown-editor-preview'),raw=page.locator('.markdown-editor-raw');await preview.waitFor();
    await preview.locator('p').click();await page.keyboard.press('End');
    const before=await page.locator('.markdown-editor-source').inputValue();await page.keyboard.type("zorzal / ' exivbnh");
    check((await page.locator('.markdown-editor-source').inputValue()).includes("zorzal / ' exivbnh")&&await preview.isVisible(),'All unmodified command letters and punctuation type normally');
    const draft=await page.locator('.markdown-editor-source').inputValue();
    await page.keyboard.press('Alt+z');await page.waitForFunction(()=>document.body.classList.contains('zen-mode'));
    check(await preview.isVisible()&&await page.locator('.markdown-editor-source').inputValue()===draft,'Option+Z enters Zen while editing without inserting text');
    await page.keyboard.press('Alt+i');await page.locator('.zen-drawer[open]').waitFor();
    check((await page.locator('#zen-outline').textContent()).includes('Capítulo'),'Option+I opens the index for the editing document');
    await page.keyboard.press('Alt+z');await page.waitForFunction(()=>!document.body.classList.contains('zen-mode'));
    check(!await page.locator('.zen-drawer[open]').count()&&await page.locator('.markdown-editor-source').inputValue()===draft,'Option+Z closes index and Zen without changing draft');
    await preview.focus();await page.keyboard.press('Alt+/');await raw.waitFor();check(await page.locator('.markdown-editor-source').inputValue()===draft,'Option+/ switches to raw without inserting a slash');
    await page.keyboard.press("Alt+'");await page.locator('.markdown-inline-diff').waitFor({state:'hidden'});
    await page.keyboard.press("Alt+'");await raw.waitFor();check(await page.locator('.markdown-editor-source').inputValue()===draft,'Option+quote toggles review and restores exact text');
    await page.keyboard.press('Alt+h');await page.locator('#help-overlay').waitFor();await page.keyboard.press('Alt+h');await raw.waitFor();
    check(await page.locator('.markdown-editor-source').inputValue()===draft,'Option+H works from editing and closes with the same gesture');
    await page.keyboard.press('Alt+b');await page.locator('#search-input').waitFor();await page.locator('#search-input').fill('zorzal');
    await page.keyboard.press('Alt+z');check(!await page.evaluate(()=>document.body.classList.contains('zen-mode')),'Commands do not escape a search form');
    await page.keyboard.press('Escape');await raw.waitFor();check(await page.locator('.markdown-editor-source').inputValue()===draft,'Closing search keeps the editor draft');
    await page.keyboard.press('Alt+e');await preview.waitFor({state:'detached'});check(writes===0,'Option+E exits without saving');
    await page.keyboard.press('Alt+e');await raw.waitFor();check(await page.locator('.markdown-editor-source').inputValue()===draft,'Same Option+E gesture recovers editing');
    const original=await page.locator('.markdown-editor-source').inputValue();await raw.dispatchEvent('keydown',{key:'Ω',code:'KeyZ',altKey:true});await page.waitForFunction(()=>document.body.classList.contains('zen-mode'));
    await raw.dispatchEvent('keydown',{key:'Ω',code:'KeyZ',altKey:true});await page.waitForFunction(()=>!document.body.classList.contains('zen-mode'));
    check(await page.locator('.markdown-editor-source').inputValue()===original,'Option symbols resolve by physical key on Mac');
    check(writes===0&&before.includes('Texto original.'),'No implicit writes or paid actions');
    return {checks,writes,mutations};
  }catch(e){return {failure:e.message,checks,writes,mutations};}
  finally{await page.unroute('**/api/**',route);page.off('dialog',unload);}
}
