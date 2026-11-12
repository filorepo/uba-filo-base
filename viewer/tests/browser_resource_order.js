async(page)=>{
 const checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 const make=(id,title,extra={})=>({id,title,path:`resumenes/${id}.md`,type:'synthesis',topics:[],exam_ids:[],deletion_files:[{path:`resumenes/${id}.md`,sha256:'fixture'}],...extra});
 let data={revision:'r1',types:{synthesis:'Síntesis',interactive:'Interactivo'},items:[make('a','Alfa visible'),make('b','Beta oculto',{description:'Una descripción más larga para comprobar la alineación del control de borrado sin afectar la lectura del texto.'}),make('c','Gamma visible')],order:[]};
 let posts=[],fail=false,delay=false;
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/resources'){
   if(req.method()==='POST'){
    const body=req.postDataJSON();posts.push(body);
    if(fail)return route.fulfill({status:409,json:{error:'El catálogo cambió'}});
    if(delay)await new Promise(resolve=>setTimeout(resolve,150));
    if(body.action==='reorder'){data={...data,revision:data.revision+'x',order:body.ids};}
    else if(body.action==='remove')data={...data,revision:data.revision+'x',items:data.items.filter(i=>i.id!==body.id)};
   }
   return route.fulfill({json:data});
  }
  if(req.method()!=='GET')return route.abort();
  return route.continue();
 });
 const order=()=>page.locator('.resource-card').evaluateAll(cards=>cards.map(card=>card.dataset.resourceId));
 const card=id=>page.locator(`.resource-card[data-resource-id="${id}"]`);
 const waitSaved=()=>page.locator('#resource-order-status').filter({hasText:'Orden guardado.'}).waitFor();
 try{
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://127.0.0.1:8765/#/12005/__recursos__');await page.reload();await card('a').waitFor();
  check(await page.locator('#resource-add-open').innerText()==='Agregar','Agregar label and plus replace Añadir material');
  check(await page.locator('#resource-add-open .iconoir-plus').count()===1,'Add control uses Iconoir plus');
  check(await page.locator('#resource-add-open').evaluate(n=>getComputedStyle(n).fontWeight==='700'&&getComputedStyle(n.querySelector('.iconoir-plus')).width==='26px'),'Agregar uses bold label and prominent 26px icon');
  check(await page.locator('.resource-drag').count()===0,'Cards have no drag handle');
  check(await page.locator('.resource-delete .iconoir-trash').count()===3,'Delete controls use recognizable trash icon');
  check(await page.locator('.resource-card').evaluateAll(cards=>cards.every(card=>{const c=card.getBoundingClientRect(),b=card.querySelector('.resource-delete').getBoundingClientRect(),s=getComputedStyle(card);return Math.abs(c.right-b.right-parseFloat(s.paddingRight)-1)<1&&Math.abs(c.bottom-b.bottom-parseFloat(s.paddingBottom)-1)<1;})),'Trash stays at the bottom-right with matching padding on uneven cards');
  const exercise=page.getByRole('button',{name:'EJERCICIOS',exact:true});
  const geometry=()=>exercise.evaluate(button=>{const b=button.getBoundingClientRect(),i=button.querySelector('.iconoir-icon').getBoundingClientRect();return {w:b.width,h:b.height,iw:i.width,ih:i.height,padding:(b.width-i.width)/2,transform:getComputedStyle(button).transform};});
  const normal=await geometry();await exercise.hover();const hover=await geometry();
  check(normal.w===40&&normal.iw===22&&hover.w===40&&hover.padding>=9&&hover.transform==='none','Compact sidebar keeps 40px target and 22px exercises icon on hover');
  await card('a').dragTo(card('c'),{sourcePosition:{x:12,y:12},targetPosition:{x:100,y:80}});await waitSaved();
  check((await order()).join()!==['a','b','c'].join(),'Native drag and drop changes order');
  const previousPosts=posts.length,source=await card('a').boundingBox();
  await page.mouse.move(source.x+12,source.y+12);await page.mouse.down();await page.mouse.move(source.x+45,source.y+35,{steps:6});
  check(await page.locator('.resource-grid.is-sorting').count()===1,'Body drag exposes dotted grid');
  check(await card('a').evaluate(n=>getComputedStyle(n).borderTopStyle==='dotted'),'Drag uses dotted card borders');
  await page.keyboard.press('Escape');await page.mouse.up();
  check(posts.length===previousPosts&&await page.locator('.resource-grid.is-sorting').count()===0,'Escape cancels without saving and clears feedback');
  const saved=await order();await page.reload();await card('a').waitFor();
  check((await order()).join()===saved.join(),'Order survives reload');
  const current=await order(),last=current.at(-1);await card(last).press('Alt+ArrowUp');await waitSaved();
  check((await order()).indexOf(last)===1,'Keyboard reorder moves one position');
  await page.locator('#resource-topic').fill('visible');
  const before=data.order.slice(),visible=await order();await card(visible[0]).press('Alt+ArrowDown');await waitSaved();
  check(data.order.indexOf('b')===before.indexOf('b'),'Filtered reorder preserves hidden item position');
  await page.locator('#resource-clear').click();
  fail=true;const beforeFailure=await order();await card(beforeFailure[0]).press('Alt+ArrowDown');
  await page.locator('#resource-order-status').filter({hasText:'orden anterior'}).waitFor();
  check((await order()).join()===beforeFailure.join(),'Conflict preserves previous order and displays recovery');
  check(await page.locator('#resource-order-reload').isVisible(),'Conflict offers refresh without discarding form');
  fail=false;await page.locator('#resource-order-reload').click();
  await page.locator('#resource-order-status').filter({hasText:'Catálogo actualizado.'}).waitFor();
  const postCount=posts.length;await page.evaluate(()=>{window.confirm=()=>false;});await card('a').locator('.resource-delete').click();
  check(posts.length===postCount,'Cancel deletion preserves files and does not POST');
  await page.locator('#resource-add-open').click();
  check(await page.locator('#resource-add').evaluate(d=>d.open),'Agregar opens existing form');
  await page.locator('#resource-add > summary').click();
  await page.evaluate(()=>{document.querySelector('.viewport').scrollTop=0;document.body.dataset.theme='dark';});
  await page.screenshot({path:'output/playwright/resources-order-dark.png'});
  await page.evaluate(()=>document.body.dataset.theme='light');
  await page.screenshot({path:'output/playwright/resources-order-light.png'});
  await page.setViewportSize({width:390,height:844});
  check(await page.locator('.resources-page').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Resource layout fits 390px without horizontal overflow');
  await page.screenshot({path:'output/playwright/resources-order-mobile.png'});
  await page.setViewportSize({width:390,height:1200});
  const first=(await order())[0],next=(await order())[1];await card(next).dragTo(card(first),{sourcePosition:{x:12,y:12},targetPosition:{x:100,y:20}});await waitSaved();
  check(posts.at(-1).action==='reorder','Single-column drag also persists');
  await page.setViewportSize({width:1440,height:1000});
  delay=true;const firstId=(await order())[0];await card(firstId).press('Alt+ArrowDown');
  await page.getByRole('button',{name:'HOME',exact:true}).click();await page.locator('.home').waitFor();
  await page.waitForTimeout(250);
  check(await page.locator('.home .resource-drag').count()===0&&await page.locator('.resources-page').count()===0,'Navigation during save stays on HOME and adds no home dragging');
  return {checks};
 }catch(error){return {checks,failure:error.message};}
}
