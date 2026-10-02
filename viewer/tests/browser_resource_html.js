// Read-only actual historic HTML with CSP probe injected only into HTTP response.
async page=>{
 page.setDefaultTimeout(7000);const checks=[],errors=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};const source='resumenes/cuadro_sinoptico_primer_parcial/cuadro_sinoptico.html';
 const route=async route=>{const req=route.request(),url=new URL(req.url());if(['POST','PUT','DELETE'].includes(req.method()))return route.abort();
  if(url.pathname==='/api/resource-html'){
   const response=await route.fetch(),raw=await response.text(),nonce=raw.match(/nonce="([^"]+)"/)?.[1];
   const probe=`<script nonce="${nonce}">window.probe={parent:false,fetch:false,prints:0};try{parent.document.body.dataset.probe='unsafe';probe.parent=true}catch{}fetch('/api/repos').then(()=>probe.fetch=true).catch(()=>{});window.print=()=>{probe.prints++;window.dispatchEvent(new Event('beforeprint'));probe.openDuringPrint=[...document.querySelectorAll('details')].every(d=>d.open);window.dispatchEvent(new Event('afterprint'));};</script>`;
   return route.fulfill({response,body:raw.replace('</body>',probe+'</body>')});
  }return route.continue();
 };
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',route);
 try{
  await page.setViewportSize({width:1280,height:900});await page.goto('http://127.0.0.1:8765/?resource-html='+Date.now()+'#/12001/'+source);await page.locator('.html-frame').waitFor();const frame=page.frameLocator('.html-frame');await frame.locator('#search').waitFor();
  check(!(await page.locator('.html-frame').getAttribute('sandbox')).includes('allow-same-origin'),'Historic URL uses opaque sandbox');
  await frame.locator('#search').fill('Heráclito');await page.waitForTimeout(100);check((await frame.locator('#status').textContent()).includes('coincidencias'),'Actual chart search survives isolation');
  await frame.locator('#collapse').click();check(await frame.locator('details[open]').count()===0,'Collapse still works');await frame.locator('#expand').click();check(await frame.locator('details[open]').count()>100,'Expand still works');
  const iframe=page.frames().find(f=>f.url().includes('/api/resource-html'));await page.waitForTimeout(100);const probe=await iframe.evaluate(()=>window.probe);check(!probe.parent,'Resource script cannot access parent document');check(!probe.fetch,'CSP blocks API fetch from resource');check(await page.evaluate(()=>!document.body.dataset.probe),'Parent document stays untouched');
  await frame.locator('#print').click();const printed=await iframe.evaluate(()=>window.probe);check(printed.prints===1&&printed.openDuringPrint,'Print action expands all content and invokes print');
  check(await page.locator('.resource-toolbar').getByRole('link',{name:'Versión Markdown'}).isVisible(),'Markdown fallback stays available');
  const rootURL=page.url();await iframe.evaluate(()=>parent.postMessage({type:'openSource',resource_path:'resumenes/cuadro_sinoptico_primer_parcial/cuadro_sinoptico.html',path:'.meta/private.md'},'*'));await page.waitForTimeout(150);check(page.url()===rootURL,'Forged source path is refused by bridge');
  await page.setViewportSize({width:390,height:900});check(await page.locator('#viewport').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'HTML toolbar fits 390px');
  await page.locator('.resource-toolbar').getByRole('link',{name:'Versión Markdown'}).click();await page.locator('#viewport > .reader').waitFor();check(true,'Original Markdown URL opens integrated reader');
  check(errors.length===0,'No runtime errors');return {checks};
 }catch(e){return {failure:e.message,checks,errors};}finally{await page.unroute('**/api/**',route);}
}
