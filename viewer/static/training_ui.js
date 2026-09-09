/* Confirmed plans, resumable papers and reviewed handwriting. No background AI calls. */
(() => {
  "use strict";
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value.slice(8) + "/" + value.slice(5,7) + "/" + value.slice(2,4) : value;
  const states = {generating:"Preparando consignas", ready:"Listo para comenzar", running:"En curso", grading:"Evaluación pendiente", completed:"Completado"};
  async function api(path, body, signal) {
    const response = await fetch(path, body ? {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body), signal} : {signal});
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || "No se pudo completar la operación");
    return data;
  }
  function changes(repo) { window.dispatchEvent(new CustomEvent("viewer:learning-changed", {detail:{repo}})); }

  function handwriting(host, options) {
    const controller = new AbortController();
    let closed = false, selected = [], previewUrls = [];
    host.innerHTML = `<details class="handwriting"><summary>📷 Transcribir respuesta manuscrita</summary>
      <p class="muted">Elegí hasta 4 fotos PNG/JPEG/WebP en orden de páginas (12 MiB en total). Al transcribir se envían a OpenAI y consume API. No se guardan las fotos. Revisá nombres, negaciones y fórmulas antes de usar el texto.</p>
      <input class="handwriting-files" type="file" accept="image/png,image/jpeg,image/webp" capture="environment" multiple aria-label="Fotos de respuesta manuscrita" />
      <ol class="handwriting-pages" aria-label="Orden de páginas"></ol>
      <button type="button" class="ann-btn-secondary handwriting-send">Enviar fotos a OpenAI y transcribir</button>
      <p class="handwriting-status" role="status"></p><div class="handwriting-review" hidden><p class="handwriting-doubts"></p>
      <textarea class="handwriting-text" rows="8" aria-label="Revisar transcripción manuscrita"></textarea>
      <button type="button" class="ann-btn-secondary handwriting-use">Usar texto revisado (reemplaza el borrador)</button></div></details>`;
    const send = host.querySelector(".handwriting-send"), status = host.querySelector(".handwriting-status"), file = host.querySelector("input");
    const previews = () => {
      previewUrls.forEach(url => URL.revokeObjectURL(url)); previewUrls=[];
      const list = host.querySelector(".handwriting-pages"); list.replaceChildren();
      selected.forEach((f,index) => {
        const item=document.createElement("li"), img=document.createElement("img"), label=document.createElement("span");
        const url=URL.createObjectURL(f); previewUrls.push(url); img.src=url; img.alt=`Página ${index+1}`;
        label.textContent=`${index+1}. ${f.name}`; item.append(img,label);
        for(const [delta,text] of [[-1,"Subir"],[1,"Bajar"]]) {
          const button=document.createElement("button");button.type="button";button.className="ann-btn-secondary";button.textContent=text;button.disabled=index+delta<0||index+delta>=selected.length;
          button.setAttribute("aria-label",`${text} página ${index+1}`);
          button.addEventListener("click",()=>{[selected[index],selected[index+delta]]=[selected[index+delta],selected[index]];previews();}); item.append(button);
        }
        list.append(item);
      });
    };
    file.addEventListener("change",()=>{selected=[...file.files];previews();});
    send.addEventListener("click", async () => {
      const files = [...selected];
      if (!files.length || files.length > 4 || files.reduce((n,f) => n+f.size,0) > 12*1024*1024) { status.textContent = "Elegí de 1 a 4 fotos, hasta 12 MiB en total."; return; }
      send.disabled = true; status.textContent = "Transcribiendo… No se enviará a evaluar todavía.";
      host.querySelector(".handwriting-review").hidden = true;
      try {
        const images = await Promise.all(files.map(async f => ({mime:f.type, base64:await new Promise((resolve,reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = () => reject(new Error("No se pudo leer la foto")); reader.readAsDataURL(f);
        })})));
        if (closed) return;
        const data = await api("/api/study-manuscript", {repo:options.repo, attempt_id:options.attemptId, consent:true, images}, controller.signal);
        if (closed || !host.isConnected) return;
        host.querySelector(".handwriting-text").value = data.transcript;
        host.querySelector(".handwriting-doubts").textContent = data.uncertainties?.length ? "Revisar: " + data.uncertainties.join(" · ") : "Revisá la transcripción completa antes de usarla.";
        host.querySelector(".handwriting-review").hidden = false;
        status.textContent = "Transcripción lista; todavía no reemplazó tu respuesta.";
      } catch (error) { if (!closed) status.textContent = error.message; }
      finally { if (!closed) send.disabled = false; }
    });
    host.querySelector(".handwriting-use").addEventListener("click", () => {
      options.setText(host.querySelector(".handwriting-text").value);
      status.textContent = "Texto revisado incorporado al borrador. Falta entregar/evaluar.";
    });
    return () => { closed = true; controller.abort(); previewUrls.forEach(url=>URL.revokeObjectURL(url)); host.replaceChildren(); };
  }

  async function mount(host, repo, catalog) {
    if (!host) return;
    host.innerHTML = '<p class="muted">Cargando planes y simulacros…</p>';
    try {
      const data = await api(`/api/training?repo=${encodeURIComponent(repo)}`);
      if (!host.isConnected) return;
      host.innerHTML = `<details class="training-plans"><summary>Planificar un parcial y practicar un simulacro</summary>
        <p class="muted">Confirmá el alcance con el docente o Campus. Los exámenes de ejemplo no confirman fecha ni temario.</p>
        <div class="training-saved"></div><details class="training-editor"><summary>Crear / actualizar plan confirmado</summary>
        <form class="training-plan-form"><div class="learning-fields">
        <label>Nombre del examen<input name="name" required maxlength="150" placeholder="Primer parcial" /></label>
        <label>Fecha confirmada<input name="date" required type="date" /></label>
        <label>Fechas registradas (sólo sugerencia)<select class="training-exam-dates"><option value="">Elegir…</option>${(catalog.exams || []).filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.date || "")).map(e => `<option value="${esc(e.date)}">${esc(e.label || e.name || e.id || "Examen")} · ${date(e.date)}</option>`).join("")}</select></label>
        <label>Modalidad<select name="profile_id">${catalog.profiles.map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join("")}</select></label>
        <label>Minutos por día<input name="daily_minutes" type="number" min="10" max="240" value="${data.config.planning.default_daily_minutes}" required /></label>
        <label>Procedencia de la confirmación<input name="provenance" required maxlength="1000" placeholder="Mensaje del docente del…" /></label></div>
        <fieldset><legend>Temas confirmados del programa</legend><div class="training-topic-list">${catalog.topics.map(t => `<label><input type="checkbox" name="topic" value="${esc(t.id)}" /> ${esc(t.title)}</label>`).join("")}</div></fieldset>
        <label class="training-confirm"><input type="checkbox" name="confirmed" required /> Confirmo esta fecha, modalidad y alcance; no se deducen de parciales históricos.</label>
        <button type="submit" class="ann-btn-secondary">Guardar plan confirmado</button><p class="training-plan-status" role="status"></p></form></details>
        <details class="training-simulations"><summary>Simulacros guardados · ${data.simulations.length}</summary><div class="training-sim-list"></div></details></details>`;
      const form = host.querySelector("form");
      let editing = null;
      host.querySelector(".training-exam-dates").addEventListener("change", e => { if (e.target.value) form.elements.date.value = e.target.value; });
      form.addEventListener("submit", async e => {
        e.preventDefault(); const button = form.querySelector("button[type=submit]"), status = host.querySelector(".training-plan-status");
        button.disabled = true;
        try {
          await api("/api/study-plan", {repo, id:editing?.id, revision:editing?.revision, name:form.elements.name.value,
            date:form.elements.date.value, profile_id:form.elements.profile_id.value, daily_minutes:Number(form.elements.daily_minutes.value),
            provenance:form.elements.provenance.value, topic_ids:[...form.querySelectorAll('[name=topic]:checked')].map(x => x.value), confirmed:form.elements.confirmed.checked});
          await mount(host, repo, catalog); host.querySelector(".training-plans").open = true;
        } catch (error) { status.textContent = error.message; } finally { button.disabled = false; }
      });
      const saved = host.querySelector(".training-saved");
      for (const plan of data.plans) {
        const article = document.createElement("article"); article.className = "training-plan-card";
        article.innerHTML = `<h3>${esc(plan.name)} · ${date(plan.date)}</h3><p class="muted">${esc(plan.provenance)} · ${plan.topic_ids.length} temas · ${plan.daily_minutes} min/día</p>
          <p>${esc(plan.agenda.notice)}</p><div class="learning-actions"><button type="button" class="ann-btn-secondary training-edit">Revisar / reconfirmar alcance</button>
          <button type="button" class="ann-btn-secondary training-new-sim" ${plan.agenda.valid ? "" : "disabled"}>Crear simulacro…</button></div>
          <details><summary>Agenda · próximos ${plan.agenda.days.length} días</summary><div class="training-agenda"></div></details>`;
        article.querySelector(".training-edit").addEventListener("click", () => {
          editing = plan; for (const key of ["name","date","profile_id","daily_minutes","provenance"]) form.elements[key].value = plan[key];
          form.querySelectorAll('[name=topic]').forEach(input => { input.checked = plan.topic_ids.includes(input.value); });
          form.elements.confirmed.checked = false; host.querySelector(".training-editor").open = true; form.elements.name.focus();
        });
        article.querySelector(".training-new-sim").addEventListener("click", () => setupSimulation(repo, plan, data.config));
        const list = article.querySelector(".training-agenda");
        for (const day of plan.agenda.days) {
          const row = document.createElement("section");
          row.innerHTML = `<h4>${date(day.date)}${day.exam_day ? " · Día del examen" : ""}</h4><small>${day.completed} prácticas del plan evaluadas este día</small>`;
          for (const task of day.tasks) {
            const button = document.createElement("button"); button.type = "button"; button.className = "ann-btn-secondary";
            button.textContent = `${task.topic} · ${task.skill} · ${task.minutes} min`;
            button.addEventListener("click", () => window.StudyUI.openStudy({repo, plan_id:plan.id, profile_id:plan.profile_id, topic_id:task.topic_id, skill_id:task.skill_id, time_budget:task.minutes}));
            row.append(button);
          }
          list.append(row);
        }
        saved.append(article);
      }
      for (const sim of [...data.simulations].reverse()) {
        const button = document.createElement("button"); button.type = "button"; button.className = "ann-btn-secondary";
        button.textContent = `${sim.plan_snapshot.name} · ${states[sim.status]} · ${new Date(sim.created_at).toLocaleString("es-AR")}`;
        button.addEventListener("click", () => openSimulation(repo, sim.id));
        host.querySelector(".training-sim-list").append(button);
      }
    } catch (error) { if (host.isConnected) host.textContent = `Planes: ${error.message}`; }
  }

  let current = null, clock = null, draftTimer = null, cleanups = [], queue = Promise.resolve(), uiBusy = false;
  const overlay = () => document.getElementById("training-overlay");
  const area = () => document.getElementById("training-body");
  const message = text => { document.getElementById("training-status").textContent = text; };
  const cleanup = () => { clearInterval(clock); clearTimeout(draftTimer); cleanups.forEach(fn => fn()); cleanups = []; };
  function setupSimulation(repo, plan, cfg) {
    cleanup(); current = null; overlay().hidden = false; message("");
    area().innerHTML = `<h3>${esc(plan.name)} · ${date(plan.date)}</h3><p>Consignas de los ${plan.topic_ids.length} temas confirmados. El cronómetro empieza al abrir el examen; no hay pistas ni corrección hasta entregar todas las respuestas.</p>
      <form id="simulation-setup"><div class="learning-fields"><label>Consignas<input name="count" type="number" value="${cfg.simulation.default_questions}" min="1" max="${cfg.simulation.max_questions}" required /></label><label>Minutos totales<input name="minutes" type="number" value="${cfg.simulation.default_minutes}" min="5" max="240" required /></label></div>
      <p class="muted">Estos límites son de entrenamiento, no duración ni estructura oficiales. Preparar y evaluar las consignas consume OpenAI API. Cada paso queda guardado para reanudar.</p>
      <label class="training-confirm"><input name="consent" type="checkbox" required /> Confirmo la generación con IA.</label><button type="submit" class="ann-btn-primary">Preparar simulacro</button></form>`;
    area().querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); const form = e.target, button = form.querySelector("button"); button.disabled = true;
      try {
        current = await api("/api/simulation-create", {repo, plan_id:plan.id, count:Number(form.elements.count.value), minutes:Number(form.elements.minutes.value), confirm_cost:form.elements.consent.checked});
        renderSimulation(); await advance();
      } catch (error) { message(error.message); } finally { button.disabled = false; }
    });
  }
  async function openSimulation(repo, id) {
    cleanup(); current = null; overlay().hidden = false; area().textContent = "Cargando…"; message("");
    try { current = await api("/api/simulation", {repo,id,action:"get"}); renderSimulation(); }
    catch (error) { message(error.message); }
  }
  function busy(value) {
    uiBusy = value;
    area().querySelectorAll("button,input,select,textarea").forEach(el => { el.disabled = value; });
    area().setAttribute("aria-busy", String(value));
  }
  async function advance() {
    if (!current || uiBusy) return;
    const session = current.id;
    busy(true);
    try {
      while (!overlay().hidden && current?.id === session && ["generating","grading"].includes(current.status)) {
        message(current.status === "generating" ? `Preparando consigna ${current.attempt_ids.length + 1} de ${current.count}…` : `Evaluando ${current.graded + 1} de ${current.count}…`);
        const result = await api("/api/simulation", {repo:current.repo,id:session,action:"step"});
        if (current?.id !== session) return;
        current = result; renderSimulation(); busy(true);
      }
      message(""); if (current?.id === session) changes(current.repo);
    } catch (error) { message(error.message + " Podés reintentar: los pasos completados se conservaron."); }
    finally { busy(false); }
  }
  function snapshotAnswers() { return Object.fromEntries([...area().querySelectorAll("textarea[data-answer]")].map(el => [el.dataset.answer, el.value])); }
  function saveDraft() {
    if (!current || current.status !== "running") return queue;
    const id = current.id, repo = current.repo, answers = snapshotAnswers();
    message("Guardando borrador…");
    queue = queue.catch(() => {}).then(async () => {
      if (current?.id !== id || current.status !== "running") return;
      const result = await api("/api/simulation", {repo,id,revision:current.revision,action:"draft",answers});
      if (current?.id === id) { current = result; message("Borrador guardado. Podés cerrar y retomar."); }
    }).catch(error => { message(error.message + " El texto sigue en pantalla; copialo antes de recargar."); throw error; });
    return queue;
  }
  function renderSimulation() {
    cleanup(); const sim = current;
    area().innerHTML = `<h3>${esc(sim.plan_snapshot.name)}</h3><p>${states[sim.status]} · ${sim.count} consignas · ${sim.minutes} minutos de entrenamiento</p><p class="muted">Plan confirmado para ${date(sim.plan_snapshot.date)} · ${sim.plan_snapshot.topic_ids.length} temas. Se conserva el alcance guardado al crear este simulacro.</p><p id="simulation-clock" role="timer"></p><div id="simulation-content"></div><div id="simulation-actions" class="learning-actions"></div>`;
    const content = area().querySelector("#simulation-content"), actions = area().querySelector("#simulation-actions");
    const button = (label, fn, id) => { const b = document.createElement("button"); b.type="button"; b.className="ann-btn-secondary"; b.id=id || ""; b.textContent=label; b.addEventListener("click", fn); actions.append(b); };
    if (sim.status === "generating" || sim.status === "grading") {
      content.textContent = sim.status === "generating" ? `${sim.attempt_ids.length}/${sim.count} consignas preparadas. Las respuestas no se muestran hasta comenzar.` : `${sim.graded}/${sim.count} evaluadas. Todas las respuestas ya fueron entregadas y están congeladas.`;
      button("Continuar / reintentar", advance, "simulation-continue"); return;
    }
    if (sim.status === "ready") {
      button("Comenzar examen y cronómetro", async () => {
        busy(true); try { current = await api("/api/simulation", {repo:sim.repo,id:sim.id,revision:sim.revision,action:"start"}); renderSimulation(); }
        catch(error) { message(error.message); } finally { busy(false); }
      }, "simulation-start"); return;
    }
    for (const [index,q] of sim.questions.entries()) {
      const section = document.createElement("section"); section.className="simulation-question";
      section.innerHTML=`<h4>Consigna ${index+1}</h4><div class="simulation-prompt">${esc(q.question)}</div>`;
      if (sim.status === "running") {
        const textarea = document.createElement("textarea"); textarea.dataset.answer=q.id; textarea.rows=8; textarea.setAttribute("aria-label",`Respuesta ${index+1}`); textarea.value=sim.answers[q.id] || "";
        textarea.addEventListener("input", () => { clearTimeout(draftTimer); message("Borrador con cambios…"); draftTimer=setTimeout(() => { saveDraft().catch(() => {}); },700); }); section.append(textarea);
        const holder=document.createElement("div"); section.append(holder);
        cleanups.push(handwriting(holder,{repo:sim.repo,attemptId:q.id,setText:text=>{textarea.value=text; textarea.dispatchEvent(new Event("input"));}}));
      } else {
        const answer = document.createElement("p"); answer.className="simulation-prompt"; answer.textContent=q.answer || "Sin responder"; section.append(answer);
        const review=document.createElement("p"); review.textContent=`${q.score ?? "Sin nota fiable"}${q.score == null ? "" : "/10 · IA"} — ${q.review || ""}`; section.append(review);
        window.StudyUI.appendLearningFeedback(section,q);
      }
      content.append(section);
    }
    if (sim.status === "running") {
      const update=()=>{const elapsed=Math.max(0,Math.floor((Date.now()-Date.parse(sim.started_at))/1000)); const remaining=sim.minutes*60-elapsed; area().querySelector("#simulation-clock").textContent=remaining>=0 ? `Restan ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,"0")}` : `Tiempo excedido: ${Math.ceil(-remaining/60)} min. No se entrega automáticamente.`;}; update(); clock=setInterval(update,1000);
      const conditions=document.createElement("label"); conditions.textContent="Ayuda utilizada en el simulacro "; conditions.innerHTML+='<select id="simulation-assistance"><option value="unknown">Indicar al entregar…</option><option value="none">Sin consultar material</option><option value="sources">Consulté fuentes o apuntes</option><option value="answer">Consulté respuestas</option></select>'; actions.append(conditions);
      button("Guardar borrador",()=>{saveDraft().catch(()=>{});},"simulation-save");
      button("Entregar todas las respuestas…",async()=>{
        if (!window.confirm("¿Entregar todas las consignas? No podrás editar las respuestas después. Las que queden en blanco se registran como sin responder (1/10). La evaluación consume API.")) return;
        const answers=snapshotAnswers(), assistance=document.getElementById("simulation-assistance").value;
        clearTimeout(draftTimer); busy(true);
        try { await queue; current=await api("/api/simulation",{repo:sim.repo,id:sim.id,revision:current.revision,action:"submit",answers,conditions:{assistance}}); renderSimulation(); }
        catch(error){message(error.message); busy(false); return;} busy(false); await advance();
      },"simulation-submit");
    } else {
      const summary=document.createElement("p"); summary.className="simulation-overall"; summary.textContent=`Promedio del simulacro: ${sim.average == null ? "sin promedio fiable (hay consignas sin nota)" : sim.average + "/10 · orientativo"}. Duración: ${Math.ceil(sim.elapsed_seconds/60)} min. No es una calificación oficial.`; content.before(summary);
    }
  }
  document.addEventListener("DOMContentLoaded",()=>{
    document.getElementById("training-close").addEventListener("click",async()=>{
      if (current?.status === "running") {
        clearTimeout(draftTimer);
        try { await saveDraft(); }
        catch { if (!window.confirm("No se pudo guardar el borrador. ¿Cerrar igualmente y descartar los cambios no guardados?")) return; queue=Promise.resolve(); }
      }
      cleanup(); overlay().hidden=true; current=null;
    });
  });
  window.HandwritingUI={mount:handwriting};
  window.TrainingUI={mount,openSimulation};
})();
