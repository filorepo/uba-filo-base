async(page)=>{
 const checks=[];let request=null;
 const check=(v,s)=>{if(!v)throw Error(s);checks.push(s);};
 const tex=String.raw`\forall x(Ex\to Lx),;Ea\models La`;
 await page.route('**/api/**',r=>{
 const u=new URL(r.request().url());
 if(u.pathname==='/api/file'&&u.searchParams.get('path')==='fixture.md')return r.fulfill({json:{content:'# Fórmula\n\n$'+tex+'$\n\nFinal.'}});
 if(u.pathname==='/api/annotations')return r.fulfill({json:{version:2,revision:'fixture',annotations:[]}});
 if(u.pathname==='/api/edit-md'){request=r.request().postDataJSON();return r.fulfill({json:{ok:true}});}
 return ['POST','PUT','DELETE'].includes(r.request().method())?r.abort():r.continue();
 });
 try{
 await page.goto('http://127.0.0.1:8765/#/12005/fixture.md');
 await page.locator('#viewport .katex-html').waitFor();
 await page.evaluate(()=>{window.originalReader=document.querySelector('#viewport .reader');const m=document.querySelector('#viewport .katex-html');const w=document.createTreeWalker(m,NodeFilter.SHOW_TEXT);const nodes=[];while(w.nextNode())if(w.currentNode.length)nodes.push(w.currentNode);const r=document.createRange();r.setStart(nodes[0],0);r.setEnd(nodes.at(-1),nodes.at(-1).length);getSelection().removeAllRanges();getSelection().addRange(r);document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));});
 await page.locator('#ann-edit').click();
 check(await page.locator('#ann-edit-input').inputValue()===tex,'formula editing opens original LaTeX');
 await page.locator('#ann-edit-input').fill(tex.replace(';',''));
 await page.locator('#ann-edit-save').click();await page.waitForFunction(()=>document.getElementById('ann-edit-overlay').hidden);
 check(request.quote===tex&&request.replacement===tex.replace(';',''),'save targets source LaTeX and removes only semicolon');
 check(await page.evaluate(()=>document.querySelector('#viewport .katex annotation').textContent.includes(',Ea')&&!document.querySelector('#viewport .katex-html').textContent.includes(';')),'formula is rendered after successful save');
 check(await page.evaluate(()=>window.originalReader===document.querySelector('#viewport .reader')),'reader identity is preserved');
 await page.evaluate(()=>{const m=document.querySelector('#viewport .katex-html');const w=document.createTreeWalker(m,NodeFilter.SHOW_TEXT);w.nextNode();const r=document.createRange();r.selectNodeContents(w.currentNode);getSelection().removeAllRanges();getSelection().addRange(r);document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));});
 await page.locator('#ann-edit').click();
 await page.locator('#ann-edit-input').fill('');
 await page.locator('#ann-edit-save').click();
 await page.waitForFunction(()=>document.getElementById('ann-edit-overlay').hidden);
 check(request.replacement===''&&request.math===true,'empty replacement is submitted as a formula deletion');
 check(await page.locator('#viewport .katex').count()===0,'empty formula is removed from the reader');
 return {checks};
 }catch(e){return {checks,failure:e.message};}
}
