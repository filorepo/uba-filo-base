// Intercepts every write; verifies comment marks without changing study metadata.
async(page)=>{
 page.setDefaultTimeout(10000);
 const checks=[];const check=(v,s)=>{if(!v)throw Error(s);checks.push(s);};
 let annotations=[];
 const content=String.raw`# Comentarios y fórmulas

Texto anterior $\\frac{p_1}{\\widehat{q}} \\to r$ texto posterior.

Otro pasaje <svg xmlns="http://www.w3.org/2000/svg" width="140" height="40"><text x="0" y="22">Gráfico</text></svg> con gráfico.

Una fórmula $\\frac{p_1}{\\widehat{q}} \\to r$ repetida.`.replaceAll('\\\\','\\');
 await page.route('**/api/**',r=>{
  const u=new URL(r.request().url());
  if(['POST','PUT','DELETE'].includes(r.request().method()))return r.abort();
  if(u.pathname==='/api/file'&&u.searchParams.get('path')==='fixture.md')return r.fulfill({json:{content}});
  if(u.pathname==='/api/annotations')return r.fulfill({json:{version:2,revision:'fixture',annotations}});
  return r.continue();
 });
 try{
  await page.goto('http://127.0.0.1:8765/#/12005/fixture.md',{waitUntil:'domcontentloaded'});
  await page.locator('#viewport .katex-html').first().waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const before=await page.evaluate(()=>{
   const reader=document.querySelector('#viewport .reader');
   const rects=[...reader.querySelectorAll('.katex-html, svg')].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
   const p=reader.querySelector('p');const m=reader.querySelectorAll('.katex')[1];
   const w=document.createTreeWalker(m.querySelector('.katex-html'),NodeFilter.SHOW_TEXT);w.nextNode();const node=w.currentNode;
   const all=document.createTreeWalker(reader,NodeFilter.SHOW_TEXT);let text='',offset=0;
   while(all.nextNode()){if(all.currentNode===node)offset=text.length;text+=all.currentNode.textContent;}
   return {rects,quote:p.textContent,partial:{quote:node.textContent,prefix:text.slice(Math.max(0,offset-96),offset),suffix:text.slice(offset+node.length,offset+node.length+96)}};
  });
  annotations=[{id:'comment-full',type:'comment',quote:before.quote,prefix:'',suffix:'',comment:'Nota de prueba.'},{id:'comment-partial',type:'comment',...before.partial,comment:'Nota parcial.'}];
  await page.reload({waitUntil:"domcontentloaded"});await page.locator('#viewport mark.md-ann-rendered-comment').first().waitFor();await page.evaluate(()=>document.fonts.ready);
  const after=await page.evaluate(()=>{
   const reader=document.querySelector('#viewport .reader');
   return {rects:[...reader.querySelectorAll('.katex-html, svg')].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}),internal:reader.querySelectorAll('.katex mark.md-ann-comment, svg mark').length,css:[...reader.querySelectorAll('mark.md-ann-comment')].map(e=>{const s=getComputedStyle(e);return {line:s.textDecorationLine,offset:s.textUnderlineOffset,border:s.borderBottomWidth,font:s.fontSize};})};
  });
  check(await page.locator('#viewport mark.md-ann-rendered-comment').count()===2,'Full and partial formula selections both retain their comments');
  check(after.internal===0,'Comment marks stay outside rendered glyphs');
  check(before.rects.length===after.rects.length&&before.rects.every((r,i)=>Object.keys(r).every(k=>Math.abs(r[k]-after.rects[i][k])<0.1)),'Comments preserve formula and graphic geometry');
  check(after.css.every(s=>s.border==='2px'),'Comment lines use one border outside each formula');
  check(new Set(after.css.map(s=>s.font)).size===1,'Text and formula comment markers share the surrounding font metrics');
  await page.screenshot({path:'/tmp/uba-comment-rendered.png'});
  await page.locator('#viewport mark.md-ann-rendered-comment .katex-html').first().hover();
  await page.locator('#ann-hover').waitFor({state:'visible'});
  check(true,'Formula comment keeps its hover popup');
  return {checks,before,after};
 }catch(e){return {checks,failure:e.message};}
}
