/* Learning projections: no timers, grading or academic truth in this view. */
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]));
  const link = (repo, path) => `#/${encodeURIComponent(repo)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  let active = null;
  window.addEventListener("viewer:learning-changed", event => {
    if (active?.host.isConnected && active.repo === event.detail?.repo) {
      active.update(active.host.querySelector(".learning-profile")?.value || "");
    }
  });
  async function mount(host, repo, expanded = false) {
    if (!host || !repo || repo === "base") return;
    let sequence = 0;
    const update = async (profile = "") => {
      const generation = ++sequence;
      const previousBudget = host.querySelector('.learning-budget')?.value || '40';
      const trainingOpen = host.querySelector(".training-plans")?.open || false;
      host.setAttribute("aria-busy", "true");
      host.querySelectorAll("button").forEach(b => { b.disabled = true; });
      try {
        const response = await fetch(`/api/learning?repo=${encodeURIComponent(repo)}&profile=${encodeURIComponent(profile)}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No se pudo cargar la preparación");
        if (!host.isConnected || generation !== sequence) return;
        host.className = "learning-panel home-card";
        const skills = data.skills || [];
        const rows = (data.topics || []).map(t => `<tr><th scope="row">${esc(t.title)}</th>${skills.map(s => {
          const cell = data.cells.find(c => c.topic_id === t.id && c.skill_id === s.id);
          return `<td><button type="button" class="learning-cell" data-topic="${esc(t.id)}" data-skill="${esc(s.id)}" title="Practicar ${esc(s.label)}: ${esc(t.title)}">${esc(cell?.state || "No comprobado")}</button></td>`;
        }).join("")}</tr>`).join("");
        host.innerHTML = `<div class="learning-head"><div><p class="page-eyebrow">Estudiar con un propósito</p><h2>Tu próxima sesión</h2></div>
          <label>Modalidad <select class="mark-select learning-profile">${data.profiles.map(p => `<option value="${esc(p.id)}" ${p.id === data.profile_id ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</select></label>
          <label>Tiempo disponible <select class="mark-select learning-budget"><option value="20">20 min</option><option value="40" selected>40 min</option><option value="60">60 min</option></select></label></div>
          <p class="muted">${esc(data.note)}</p><div class="learning-recommendations"></div>
          <details ${expanded ? "open" : ""}><summary>Mapa de preparación · ${data.topics.length} temas del programa</summary>
          <p class="muted">Cada celda abre una práctica. La modalidad seleccionada se mide por separado. ${esc(data.notice)}</p>
          ${rows ? `<div class="learning-table-wrap"><table><thead><tr><th>Tema</th>${skills.map(s => `<th scope="col">${esc(s.label)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>` : '<p>No se pudo estructurar este programa. Podés practicar con una fuente concreta; no se inventaron temas.</p>'}
          <p class="muted">${data.legacy_count} intentos sin clasificación, condiciones o correspondencia comprobada con el programa actual; se conservan sin inferir dominio.</p>
          <p class="muted">Calibración: ${data.calibration?.pairs || 0} referencias humanas ingresadas para esta modalidad${data.calibration?.pairs ? ` · diferencia absoluta media con la nota IA: ${esc(data.calibration.mean_absolute_difference)}` : '. Todavía no hay base humana para validar la escala de notas'}.</p></details>
          <p class="muted">Las sugerencias priorizan dificultades y repaso, con diversidad de temas. No suponen un recorte de parcial confirmado. Verificá las fechas y el alcance en <a href="${link(repo, "__examenes__")}">EXÁMENES</a> y el <a href="${link(repo, data.program_path || "README.md")}">programa</a>.</p>
          ${repo === "12005" ? '<details class="logic-lab"><summary>Verificador proposicional · sin IA</summary><p>Una premisa por línea. Símbolos: ¬, ∧, ∨, →, ↔ o ~, &amp;, |, -&gt;, &lt;-&gt;. Hasta 8 variables. No verifica deducción natural ni primer orden.</p><label>Premisas<textarea class="logic-premises" rows="3" placeholder="P → Q&#10;P"></textarea></label><label>Conclusión<input class="logic-conclusion" placeholder="Q"></label><button type="button" class="ann-btn-secondary logic-check">Buscar contraejemplo</button><output class="logic-result"></output></details>' : ''}`;
        const budget = host.querySelector(".learning-budget");
        budget.value = previousBudget;
        const paint = () => {
          const minutes = data.profiles.find(p => p.id === data.profile_id)?.minutes || 20;
          const count = Math.min(4, Math.max(1, Math.floor(Number(budget.value) / minutes)));
          const recs = data.recommendations.slice(0, count);
          const area = host.querySelector(".learning-recommendations");
          area.innerHTML = recs.length ? recs.map((r, i) => `<article><span class="learning-step">${i + 1}</span><div><strong>${esc(r.topic)}</strong><p>${esc(r.skill)} · ${esc(r.reason)}</p></div><button type="button" class="ann-btn-secondary" data-rec="${i}">${r.parent_id ? "Comprobar con otra pregunta" : "Practicar"}</button></article>`).join("") : '<p>No hay repasos vencidos. Podés elegir un tema del mapa para explorar o practicar libremente.</p>';
          area.querySelectorAll("[data-rec]").forEach(b => b.addEventListener("click", () => {
            const r = recs[Number(b.dataset.rec)];
            window.StudyUI.openStudy({repo, topic_id: r.topic_id, skill_id: r.skill_id, profile_id: data.profile_id,
              parent_id: r.parent_id, retry_kind: r.parent_id ? "variant" : "", time_budget: Math.min(Number(budget.value), minutes)});
          }));
        };
        const training = document.createElement("div");
        training.className = "training-slot";
        host.append(training);
        window.TrainingUI?.mount(training, repo, data).then(() => {
          const details = training.querySelector(".training-plans");
          if (details) details.open = trainingOpen;
        });
        paint();
        budget.addEventListener("change", paint);
        host.querySelector(".learning-profile").addEventListener("change", e => update(e.target.value));
        host.querySelectorAll('.learning-profile, .learning-budget').forEach(select => window.ViewerSelects?.enhance(select));
        host.querySelectorAll(".learning-cell").forEach(b => b.addEventListener("click", () => window.StudyUI.openStudy({repo,
          topic_id: b.dataset.topic, skill_id: b.dataset.skill, profile_id: data.profile_id})));
        host.querySelector(".logic-check")?.addEventListener("click", () => {
          const output = host.querySelector(".logic-result");
          try {
            const result = window.LogicCheck.check(host.querySelector(".logic-premises").value, host.querySelector(".logic-conclusion").value);
            output.textContent = result.valid ? "Válido en lógica proposicional clásica: no hay contraejemplo." : `Inválido. Contraejemplo (V/F): ${Object.entries(result.counterexample).map(([k,v]) => `${k}=${v ? "V" : "F"}`).join(", ")}`;
          } catch (error) { output.textContent = error.message; }
        });
      } catch (error) {
        if (host.isConnected && generation === sequence) host.innerHTML = `<p class="muted">Preparación: ${esc(error.message)}. Tu biblioteca e historial siguen disponibles.</p>`;
      } finally {
        if (generation === sequence) host.removeAttribute("aria-busy");
      }
    };
    active = {host, repo, update};
    await update();
  }
  window.LearningUI = {mount};
})();
