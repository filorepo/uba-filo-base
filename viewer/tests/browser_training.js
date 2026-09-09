// UI regression only: every new API is a local fixture; all other POSTs blocked.
async page => {
  await page.unroute("**/api/**");
  const checks=[], errors=[], plans=[], sims=[], requests=[];
  const check=(ok,label)=>{if(!ok)throw new Error(label);checks.push(label);};
  const err=e=>errors.push(e.message); page.on("pageerror",err);
  const cfg={simulation:{default_questions:2,max_questions:6,default_minutes:40},planning:{default_daily_minutes:40},audio:{default_every_parts:2}};
  const route=async route=>{
    const req=route.request(),path=req.url().split("8765")[1].split("?")[0];
    if(path==="/api/training")return route.fulfill({json:{plans:plans.map(p=>({...p,agenda:{valid:true,notice:"Plan confirmado",days:[{date:p.date,tasks:[{topic:"Tema",skill:"Explicar",topic_id:"u1",skill_id:"explain",minutes:20}],completed:0,exam_day:true}]}})),simulations:sims,config:cfg}});
    if(req.method()!=="POST")return route.continue();
    const b=req.postDataJSON();requests.push({path,body:b});let payload;
    if(path==="/api/study-plan") {payload={...b,id:"plan-fixture",revision:1};plans.push(payload);}
    else if(path==="/api/simulation-create"){payload={id:"sim-fixture",repo:b.repo,plan_id:b.plan_id,plan_snapshot:plans[0],count:b.count,minutes:b.minutes,status:"generating",attempt_ids:[],questions:[],answers:{},revision:1,created_at:new Date().toISOString(),graded:0};sims.push(payload);}
    else if(path==="/api/simulation") {
      payload=sims[0];
      if(b.action==="step"&&payload.status==="generating") {payload.attempt_ids.push(`q${payload.attempt_ids.length+1}`);if(payload.attempt_ids.length===payload.count)payload.status="ready";}
      else if(b.action==="start") {payload.status="running";payload.started_at=new Date().toISOString();payload.questions=payload.attempt_ids.map(id=>({id,repo:b.repo,question:`Consigna ${id}: explicá la distinción.`,status:"pending"}));}
      else if(b.action==="draft")payload.answers=b.answers;
      else if(b.action==="submit"){payload.answers=b.answers;payload.status="grading";payload.elapsed_seconds=90;}
      else if(b.action==="step"&&payload.status==="grading") {const q=payload.questions[payload.graded++];Object.assign(q,{status:"evaluated",score:7,answer:payload.answers[q.id],review:"Correcta.",evidence_status:"sufficient"});if(payload.graded===payload.count){payload.status="completed";payload.average=7;}}
      if(b.action!=="get")payload.revision++;
    } else if(path==="/api/study-manuscript")payload={transcript:"Tesis [ilegible].",uncertainties:["Negación en la segunda línea"]};
    else return route.fulfill({status:409,json:{error:"QA: no paid calls or real writes"}});
    return route.fulfill({json:payload});
  };
  await page.route("**/api/**",route);
  try {
    await page.setViewportSize({width:1360,height:950});
    await page.goto("http://127.0.0.1:8765/#/12001");await page.reload();
    await page.locator(".training-plans > summary").click();
    await page.locator(".training-editor > summary").click();
    const form=page.locator(".training-plan-form");
    await form.locator('[name=name]').fill("Primer parcial QA");
    await form.locator('[name=date]').fill("2026-09-30");
    await form.locator('[name=provenance]').fill("Confirmación docente de prueba");
    await form.locator('[name=topic]').nth(0).check();await form.locator('[name=topic]').nth(1).check();
    check(!await form.locator('[name=confirmed]').isChecked(),"confirmation is never preselected");
    await form.locator('[name=confirmed]').check();await form.locator('[type=submit]').click();
    await page.locator(".training-plan-card").waitFor();
    check(plans[0].topic_ids.length===2&&plans[0].confirmed,"only explicitly selected topics saved");
    await page.locator(".training-new-sim").click();
    check(!await page.locator('#simulation-setup [name=consent]').isChecked(),"paid simulation creation asks explicit consent");
    await page.locator('#simulation-setup [name=consent]').check();await page.locator('#simulation-setup [type=submit]').click();
    await page.locator("#simulation-start").waitFor();
    check(await page.locator(".simulation-prompt").count()===0,"paper remains hidden before timer starts");
    await page.locator("#simulation-start").click();await page.locator('textarea[data-answer]').first().waitFor();
    check((await page.locator("#simulation-clock").textContent()).includes("Restan"),"simulation has a total countdown");
    const answer=page.locator('textarea[data-answer]').first();await answer.fill("Borrador que no debe perderse");
    await page.locator("#simulation-save").click();await page.waitForFunction(()=>document.querySelector("#training-status").textContent.includes("Borrador guardado"));
    const hand=page.locator(".handwriting").first();await hand.locator("summary").click();
    await hand.locator("input[type=file]").evaluate(input=>{const files=new DataTransfer();files.items.add(new File([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII="),c=>c.charCodeAt(0))],"pagina.png",{type:"image/png"}));input.files=files.files;input.dispatchEvent(new Event("change",{bubbles:true}));});
    await hand.locator(".handwriting-send").click();await hand.locator(".handwriting-review").waitFor();
    check(await answer.inputValue()==="Borrador que no debe perderse","OCR does not silently overwrite draft");
    await hand.locator(".handwriting-text").fill("Tesis y negación revisadas.");await hand.locator(".handwriting-use").click();
    check(await answer.inputValue()==="Tesis y negación revisadas.","reviewed OCR enters draft only on explicit action");
    await page.locator('textarea[data-answer]').nth(1).fill("Segunda respuesta");
    await page.locator("#training-close").click();await page.locator("#training-overlay").waitFor({state:"hidden"});
    await page.locator(".training-simulations > summary").click();
    await page.locator(".training-sim-list button").first().click();await answer.waitFor();
    check(await answer.inputValue()==="Tesis y negación revisadas.","closing and reopening restores persistent draft");
    check(await page.locator("#training-body .learning-feedback").count()===0,"no feedback shown while paper is running");
    await page.locator("#simulation-assistance").selectOption("none");
    await page.evaluate(()=>{window.__qaConfirm=window.confirm;window.confirm=()=>true;});
    await page.locator("#simulation-submit").click();
    await page.locator(".simulation-overall").waitFor();
    check(await page.locator("#training-body .learning-feedback").count()===2,"all questions evaluated after whole-paper delivery");
    check(await page.locator('textarea[data-answer]').count()===0,"delivered answers are immutable in UI");
    check(await page.locator(".training-modal").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),"desktop simulation fits vertically");
    await page.screenshot({path:"output/playwright/training-simulation-desktop.png"});
    await page.setViewportSize({width:390,height:844});
    check(await page.locator(".training-modal").evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1),"mobile simulation fits viewport");
    check(await page.locator(".training-modal-scroll").evaluate(el=>el.scrollHeight>el.clientHeight),"long simulation has internal vertical scroll");
    await page.screenshot({path:"output/playwright/training-simulation-mobile.png"});
    await page.keyboard.press("Escape");check(await page.locator("#training-overlay").isHidden(),"Escape closes simulation modal");
    check(!errors.length,"no browser errors");return{checks,errors,post_count:requests.length};
  }catch(error){return{checks,errors,failure:error.message};}
  finally {await page.evaluate(()=>{if(window.__qaConfirm)window.confirm=window.__qaConfirm;});await page.unroute("**/api/**",route);page.off("pageerror",err);}
}
