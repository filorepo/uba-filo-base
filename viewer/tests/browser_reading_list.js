async (page) => {
  const checks=[]; const assert=(v,m)=>{if(!v)throw Error(m);checks.push(m);};
  const base='http://127.0.0.1:8765';
  const progress={}; let savedOrder=[]; let fail=false, bookmarks=[{path:'bibliografia/teorico/unidad_1/platon_ion.md',title:'Ion'}];
  await page.route('**/api/reading-progress',async route=>{
    const b=route.request().postDataJSON();
    if(fail) return route.fulfill({status:500,json:{error:'Fallo simulado'}});
    progress[b.path]={...progress[b.path],...(b.state?{state:b.state}:{}),...(b.priority?{priority:b.priority}:{})};
    await route.fulfill({json:{item:progress[b.path]}});
  });
  await page.route('**/api/reading-list?*',async route=>{
    const response=await route.fetch(); const data=await response.json(); data.progress=progress; data.order=savedOrder;
    await route.fulfill({json:data});
  });
  await page.route('**/api/reading-order',async route=>{
    const body=route.request().postDataJSON(); savedOrder=body.order;
    await route.fulfill({json:{tag:body.tag,order:savedOrder}});
  });
  await page.route('**/api/bookmarks*',async route=>{
    if(route.request().method()==='POST') bookmarks=[];
    await route.fulfill({json:{items:bookmarks}});
  });
  await page.goto(base+'/#/12012/__tag__/primer_parcial');
  await page.locator('.reading-row').first().waitFor();
  assert(await page.locator('.reading-row').count()===8,'Fundamentos: 8 materiales');
  assert(await page.locator('.reading-list h2').count()===1,'Fundamentos: una sola lista');
  assert(await page.locator('.reading-priority').first().evaluate(el=>getComputedStyle(el).justifyContent)==='center','Estrellas centradas entre el dropdown y el borde derecho');
  const draggedTitle=await page.locator('.reading-row>a').first().textContent();
  const sourceRow=page.locator('.reading-row').first(),targetRow=page.locator('.reading-row').nth(1);
  assert(await sourceRow.locator('a').getAttribute('draggable')!=='false','El título no anula el arrastre de la tarjeta');
  const targetBox=await targetRow.boundingBox();
  await sourceRow.dragTo(targetRow,{targetPosition:{x:12,y:targetBox.height-2},force:true});
  await page.getByText('Orden guardado',{exact:true}).waitFor();
  assert((await page.locator('.reading-row>a').nth(1).textContent())===draggedTitle,'La tarjeta completa se arrastra y reordena');
  await page.reload(); await page.locator('.reading-row').first().waitFor();
  assert((await page.locator('.reading-row>a').nth(1).textContent())===draggedTitle,'Orden arrastrado persiste al recargar');
  await page.getByRole('button',{name:'Estado: Por leer',exact:true}).first().click();
  await page.getByRole('option',{name:'Aprendido',exact:true}).click();
  await page.getByText('Guardado',{exact:true}).waitFor();
  await page.reload(); await page.getByRole('button',{name:'Estado: Aprendido',exact:true}).waitFor();
  checks.push('Estado conservado al recargar');
  fail=true;
  await page.getByRole('button',{name:'Estado: Aprendido',exact:true}).click();
  await page.getByRole('option',{name:'Iniciado',exact:true}).click();
  await page.getByText('Fallo simulado',{exact:true}).waitFor();
  assert(await page.getByRole('button',{name:'Estado: Aprendido',exact:true}).count()===1,'Error visible y rollback');
  fail=false;
  await page.getByRole('button',{name:'Estado: Aprendido',exact:true}).click();
  await page.getByRole('option',{name:'Omitido',exact:true}).click();
  await page.locator('.reading-row[data-reading-state="5"]').first().waitFor();
  await page.reload();
  await page.getByRole('button',{name:'Estado: Omitido',exact:true}).first().waitFor();
  checks.push('Omitido se guarda y muestra gris');
  await page.locator('.reading-priority').first().locator('.reading-star').nth(2).click();
  await page.getByText('Guardado',{exact:true}).waitFor();
  await page.keyboard.press("Alt+'"); await page.getByRole('dialog',{name:'Bookmarks de la materia'}).waitFor();
  await page.getByRole('button',{name:'Quitar bookmark Ion',exact:true}).click();
  await page.getByText('Sin documentos guardados en esta materia.',{exact:true}).waitFor();
  checks.push('Atajo y quitar bookmark');
  await page.keyboard.press('Escape');
  assert(await page.locator('#bookmarks-overlay').isHidden(),'Escape cierra popup');
  await page.goto(base+'/#/12012/__tag__/segundo_parcial');
  await page.locator('.reading-row').first().waitFor();
  assert(await page.locator('.reading-row').count()===19,'Fundamentos: 19 materiales del segundo parcial');
  for(const title of ['Fenomenología del Espíritu - Hegel','Modest_Witness@Second_Millennium.FemaleMan©_Meets_OncoMouse - Haraway','Seguir con el problema - Haraway','Adicción, salud y autonomía - Puga Gonzalez']) {
    assert(await page.locator('.reading-list a').filter({hasText:title}).count()===1,`Título corregido: ${title}`);
  }
  await page.goto(base+'/#/12001/__tag__/primer_parcial');
  await page.locator('.reading-row').first().waitFor();
  assert(await page.locator('.reading-row').count()>5,'Antigua: lista de materiales visible');
  for(const width of [1280,390]) {
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({colorScheme:'dark'});
    await page.evaluate(()=>document.body.setAttribute('data-theme','dark'));
    await page.getByRole('button',{name:'Estado: Por leer',exact:true}).first().click();
    assert(await page.getByRole('option',{name:'Omitido',exact:true}).isVisible(),`Opciones visibles ${width}`);
    assert(await page.locator('.reading-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1),`Sin desborde ${width}`);
    await page.screenshot({path:`output/playwright/reading-list-${width}.png`});
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width:1280,height:900});
  await page.locator('.tag-pack-head h1').click();
  await page.keyboard.press('Alt+z');
  await page.locator('body.zen-mode').waitFor();
  assert(await page.locator('body').evaluate(el=>el.classList.contains('zen-mode')),'Zen disponible');
  await page.keyboard.press("Alt+'"); await page.getByRole('dialog',{name:'Bookmarks de la materia'}).waitFor();
  await page.keyboard.press('Escape');
  assert(await page.locator('body').evaluate(el=>el.classList.contains('zen-mode')),'Escape de popup preserva zen');
  await page.keyboard.press('Alt+z');
  await page.unrouteAll({behavior:'wait'});
  return {checks};
}
