async(page)=>{
 const checks=[];const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 let grades={revision:'v1',pass_mark:4,items:[{instance:'Primer parcial',type:'parcial',date:'Mié 04/11/26',grade:'8/10',graded:true,observations:'Docente'},{instance:'Final',type:'final',date:'TBD',grade:'Desaprobado',graded:true,observations:''},{instance:'TP 1',type:'tp',date:'TBD',grade:'Aprobado',graded:true,observations:''}]};
 let resources={revision:'r1',types:{synthesis:'Síntesis'},items:[{id:'r1',path:'resumenes/prueba.md',title:'Recurso de prueba',type:'synthesis',deletion_files:[{path:'resumenes/prueba.md',sha256:'fake'}],exam_ids:[],topics:[]}]};
 let posts=[],fail=false;
 await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.pathname==='/api/academic-grades'){
    if(req.method()==='POST'){const b=req.postDataJSON();posts.push(b);if(fail)return route.fulfill({status:409,json:{error:'Cambió la fuente; recargá conservando tu borrador'}});if(b.action==='configure')grades.pass_mark=b.pass_mark;else if(b.action==='remove')grades.items.splice(b.index,1);else{const row={...b.item,graded:true};if(b.index===null)grades.items.push(row);else grades.items[b.index]=row;}grades.revision+='x';}
    return route.fulfill({json:grades});
   }
   if(url.pathname==='/api/resources'){
    if(req.method()==='POST'){posts.push(req.postDataJSON());resources={...resources,revision:'r2',items:[]};}
    return route.fulfill({json:resources});
   }
   if(url.pathname==='/api/file'&&url.searchParams.get('path')==='fixture-title.md')return route.fulfill({json:{content:'# Libro de prueba\n\nTexto.'}});
   if(req.method()!=='GET')return route.abort();
   return route.continue();
 });
 try{
  await page.goto('http://127.0.0.1:8766/#/12001/__progress__');
  await page.locator('.grade-tile').first().waitFor();
  check(await page.locator('.grade-tile').first().evaluate(n=>getComputedStyle(n).borderTopWidth==='4px'&&getComputedStyle(n).display==='flex'),'Grade tiles retain their visual accent over shared button styles');
  check(await page.locator('.grade-passed').first().evaluate(n=>getComputedStyle(n).getPropertyValue('--grade-accent').trim()==='#24965c'),'Favorable grades retain the green accent');
  check(await page.locator('.grade-passed').count()===2&&await page.locator('.grade-failed').count()===1,'Grades support numeric and textual outcomes with separate colors');
  check(await page.locator('.academic-grades').evaluate(n=>n.getBoundingClientRect().top<document.querySelector('.progress-kpis').getBoundingClientRect().top),'Grade tiles appear above AI practice metrics');
  await page.locator('[data-grade="0"]').click();await page.locator('[name=numeric_grade]').fill('9');
  fail=true;await page.locator('.grade-editor [type=submit]').click();await page.locator('.grade-error').filter({hasText:'Cambió'}).waitFor();
  check(await page.locator('[name=numeric_grade]').inputValue()==='9','Conflicts preserve the grade draft');
  check(await page.locator('.grade-confetti').count()===0,'Failed saves never trigger confetti');
  fail=false;await page.locator('.grade-editor [type=submit]').click();await page.locator('.grade-value').filter({hasText:'9/10'}).waitFor();
  check(posts.some(p=>p.item?.grade==='9/10'&&p.base_revision),'Grade writes include optimistic revision');
  check(await page.locator('.grade-confetti').count()===1,'Successful numeric grade above seven triggers confetti');
  check(await page.locator('.grade-confetti').evaluate(n=>getComputedStyle(n).pointerEvents==='none'),'Confetti never blocks interaction');
  await page.locator('.grade-confetti').waitFor({state:'detached'});
  await page.locator('[data-grade="0"]').click();await page.locator('[data-score="7"]').click();
  check(await page.locator('[name=numeric_grade]').inputValue()==='7','Numeric buttons update the grade field');
  await page.locator('.grade-editor [type=submit]').click();await page.locator('.grade-value').filter({hasText:'7/10'}).waitFor();
  check(await page.locator('.grade-confetti').count()===0,'A grade of exactly seven does not trigger confetti');
  await page.locator('[data-grade="0"]').click();
  await page.locator('.grade-choice').filter({has:page.locator('[name=grade_mode][value=outcome]')}).click();
  await page.screenshot({path:'/tmp/grade-outcome-picker.png'});
  check(await page.locator('.grade-outcome-panel').isVisible()&&await page.locator('.grade-numeric-panel').isHidden(),'Outcome mode displays selectable result cards');
  await page.locator('[data-outcome="Aprobado"]').click();await page.locator('.grade-editor [type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('[data-grade="0"] .grade-value').textContent==='Aprobado');
  check(await page.locator('.grade-confetti').count()===1&&posts.at(-1).item.grade==='Aprobado','Approved selection persists the textual grade and celebrates');
  await page.locator('.grade-confetti').waitFor({state:'detached'});
  await page.locator('[data-grade="0"]').click();await page.locator('[data-outcome="Desaprobado"]').click();await page.locator('.grade-editor [type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('[data-grade="0"] .grade-value').textContent==='Desaprobado');
  check(await page.locator('.grade-confetti').count()===0,'Failed outcome never celebrates');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('[data-grade="0"]').click();await page.locator('[data-outcome="Aprobado"]').click();await page.locator('.grade-editor [type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('[data-grade="0"] .grade-value').textContent==='Aprobado');
  check(await page.locator('.grade-confetti').count()===0,'Reduced motion saves approved grades without animation');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('[data-grade="0"]').click();await page.locator('.grade-choice').filter({has:page.locator('[name=grade_mode][value=numeric]')}).click();await page.locator('[data-score="9"]').click();await page.locator('.grade-editor [type=submit]').click();await page.waitForFunction(()=>document.querySelector('[data-grade="0"] .grade-value').textContent==='9/10');

  await page.locator('.grade-settings summary').click();await page.locator('[name=pass_mark]').fill('10');await page.locator('.grade-settings [type=submit]').click();await page.waitForFunction(()=>document.querySelectorAll('.grade-failed').length===2);
  check(true,'Visual threshold can be configured independently of academic status');
  await page.setViewportSize({width:390,height:844});
  check(await page.locator('.academic-grades').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Grade tiles fit mobile widths');
  await page.locator('[data-grade="0"]').click();
  await page.locator('[name=numeric_grade]').fill('8.5');
  await page.locator('.grade-choice').filter({has:page.locator('[name=grade_mode][value=outcome]')}).click();
  await page.locator('.grade-choice').filter({has:page.locator('[name=grade_mode][value=numeric]')}).click();
  check(await page.locator('[name=numeric_grade]').inputValue()==='8.5','Switching grade type preserves decimal drafts');
  await page.screenshot({path:'/tmp/grade-numeric-mobile.png'});
  check(await page.locator('.grade-editor').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Visual grade picker fits mobile widths');
  await page.locator('.grade-cancel').click();
  await page.setViewportSize({width:1440,height:900});
  await page.goto('http://127.0.0.1:8766/#/12001/__recursos__');await page.locator('.resource-delete').waitFor();
  check(await page.evaluate(()=>document.body.classList.contains('sidebar-collapsed')),'Resources automatically collapses the sidebar');
  page.once('dialog',d=>d.dismiss());await page.locator('.resource-delete').click();check(resources.items.length===1,'Canceling resource deletion preserves the item');
  page.once('dialog',d=>d.accept());await page.locator('.resource-delete').click();await page.locator('.screen-empty').filter({hasText:'Sin resultados'}).waitFor();
  check(posts.some(p=>p.action==='remove'&&p.files?.[0].path==='resumenes/prueba.md'&&p.confirm),'Resource deletion confirms the exact file list');
  await page.goto('http://127.0.0.1:8766/#/12001/fixture-title.md');await page.locator('.crumb-document').waitFor();
  check(await page.locator('.crumb > strong').count()===0,'Reader header omits the subject name');
  check(await page.locator('.crumb-document').evaluate(n=>getComputedStyle(n).borderRadius==='9px'),'Document title uses a rounded rectangle');
  await page.goto('http://127.0.0.1:8766/#/12001/__examenes__');await page.locator('h1').filter({hasText:'Material Exámenes'}).waitFor();
  await page.waitForFunction(()=>!!document.querySelector('.reading-list select'));
  check(await page.locator('.reading-list select').first().evaluate(n=>[...n.options].some(o=>o.text==='Completo'&&o.value==='Aprendido')),'Completo retains the historical persisted reading state');
  await page.goto('http://127.0.0.1:8766/#/12001/__progress__');await page.locator('.grade-tile').first().waitFor();
  await page.screenshot({path:'/tmp/grade-tiles-desktop.png'});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/grade-tiles-mobile.png'});
  return {checks};
 }catch(e){return {checks,failure:e.message};}
}
