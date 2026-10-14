/* global marked */
(() => {
  "use strict";

  const state = {
    repos: [],
    repoId: null,
    config: null,
    sources: [],
    attempt: null,
    bookmarkRepo: null,
    bookmarkPath: null,
    bookmarked: false,
    loadingAction: null,
    preset: {},
    clock: null,
    startedAt: 0,
    configRequest: 0,
    recording: null,
    pendingRecording: null,
    viewVersion: 0,
  };

  const els = {};

  function bindEls() {
    Object.assign(els, {
      open: document.getElementById("study-open"),
      overlay: document.getElementById("study-overlay"),
      close: document.getElementById("study-close"),
      form: document.getElementById("study-form"),
      repo: document.getElementById("study-repo"),
      repoPicker: document.getElementById("study-repo-picker"),
      repoTrigger: document.getElementById("study-repo-trigger"),
      repoLabel: document.getElementById("study-repo-label"),
      repoMenu: document.getElementById("study-repo-menu"),
      source: document.getElementById("study-source"),
      sourceSearch: document.getElementById("study-source-search"),
      sourceResults: document.getElementById("study-source-results"),
      sourceSelected: document.getElementById("study-source-selected"),
      sourceClear: document.getElementById("study-source-clear"),
      focus: document.getElementById("study-focus"),
      complexity: document.getElementById("study-complexity"),
      complexityLabel: document.getElementById("study-complexity-label"),
      complexityDescription: document.getElementById("study-complexity-description"),
      error: document.getElementById("study-error"),
      generate: document.getElementById("study-generate"),
      questionStage: document.getElementById("study-question-stage"),
      questionMeta: document.getElementById("study-question-meta"),
      question: document.getElementById("study-question"),
      answer: document.getElementById("study-answer"),
      evaluate: document.getElementById("study-evaluate"),
      newQuestion: document.getElementById("study-new"),
      result: document.getElementById("study-result"),
      loading: document.getElementById("study-loading"),
      loadingText: document.getElementById("study-loading-text"),
      bookmark: document.getElementById("bookmark-toggle"),
      topic: document.getElementById("study-topic"),
      skill: document.getElementById("study-skill"),
      profile: document.getElementById("study-profile"),
      minutes: document.getElementById("study-minutes"),
      hint: document.getElementById("study-hint"),
      assistance: document.getElementById("study-assistance"),
      confidence: document.getElementById("study-confidence"),
    });
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function api(url, opts) {
    const res = await fetch(url, opts);
    const raw = await res.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = {};
    }
    if (!res.ok) {
      if (res.status === 404 && !data.error) {
        throw new Error("El servidor del viewer está desactualizado. Cerralo y volvé a ejecutar `uba`.");
      }
      throw new Error(data.error || raw.trim() || res.statusText || "request failed");
    }
    return data;
  }

  function currentContext() {
    return window.UbaViewer && window.UbaViewer.getContext ? window.UbaViewer.getContext() : {};
  }

  function showError(message) {
    if (!els.error) return;
    els.error.hidden = !message;
    els.error.textContent = message || "";
  }

  function setLoading(active, text, action = null) {
    const handwriting = document.getElementById("study-handwriting");
    if (handwriting) handwriting.inert = Boolean(active || state.recording);
    if (active) state.loadingAction = action;
    if (els.loading) els.loading.hidden = !active;
    if (els.loadingText && text) els.loadingText.textContent = text;
    if (els.generate) {
      const busy = active && state.loadingAction === "generate";
      els.generate.classList.toggle("is-loading", busy);
      els.generate.innerHTML = busy
        ? '<span class="study-spinner study-action-spinner" aria-hidden="true"></span><span>Generando…</span>'
        : "Generar pregunta";
    }
    if (els.evaluate) {
      const busy = active && state.loadingAction === "evaluate";
      els.evaluate.classList.toggle("is-loading", busy);
      els.evaluate.innerHTML = busy
        ? '<span class="study-spinner study-action-spinner" aria-hidden="true"></span><span>Evaluando…</span>'
        : state.preset.strictSeconds ? "Entregar" : "Evaluar respuesta";
    }
    [els.generate, els.evaluate, els.newQuestion, els.repoTrigger, els.sourceSearch, els.sourceClear, els.focus, els.complexity].forEach((el) => {
      if (el) el.disabled = Boolean(active);
    });
    [els.topic, els.skill, els.profile, els.minutes, els.hint].forEach(el => { if (el) el.disabled = Boolean(active); });
    const recordingButton = document.getElementById("study-record");
    if (recordingButton) recordingButton.disabled = Boolean(active);
    document.getElementById("study-record-retry").disabled = Boolean(active || state.recording || state.attempt?.status === "evaluated");
    if (state.recording) {
      if (els.evaluate) els.evaluate.disabled = true;
      if (els.hint) els.hint.disabled = true;
    }
    if (state.attempt?.status === "evaluated") {
      if (els.hint) els.hint.disabled = true;
      if (recordingButton) recordingButton.disabled = true;
    }
    if (!active) state.loadingAction = null;
  }

  function closeStudy() {
    state.viewVersion++;
    state.preset.onClose?.(state.attempt, els.answer?.value || '');
    state.handwritingCleanup?.();
    cancelRecording();
    clearInterval(state.clock);
    if (els.overlay) els.overlay.hidden = true;
    if (els.repoMenu) closeRepoMenu();
    if (els.sourceResults) closeSourceResults();
  }

  function resetQuestion() {
    document.querySelector('.study-answer-actions')?.prepend(els.newQuestion);
    els.newQuestion.classList.remove('study-round-next');
    document.getElementById('study-title').textContent = 'Pregunta de estudio';
    state.handwritingCleanup?.();
    cancelRecording();
    clearInterval(state.clock);
    state.attempt = null;
    if (els.questionStage) els.questionStage.hidden = true;
    if (els.result) {
      els.result.hidden = true;
      els.result.innerHTML = "";
    }
    if (els.answer) els.answer.value = "";
    if (els.answer) els.answer.disabled = false;
    if (els.evaluate) els.evaluate.hidden = false;
    if (els.form) els.form.hidden = false;
    if (els.assistance) els.assistance.value = "unknown";
    if (els.confidence) els.confidence.value = "";
    document.getElementById("study-hint-text").hidden = true;
    showError("");
  }

  async function ensureRepos() {
    if (state.repos.length) return;
    const data = await api("/api/repos");
    state.repos = (data.repos || []).filter((repo) => repo.exists && repo.id !== "base");
    buildRepoMenu();
  }

  function repoIcon(repoId) {
    if (repoId === "12001") return window.ViewerIcons.icon("book");
    if (repoId === "12005") return window.ViewerIcons.icon("calculator");
    if (repoId === "12012") return window.ViewerIcons.icon("light-bulb");
    return window.ViewerIcons.icon("book-stack");
  }

  function closeRepoMenu() {
    els.repoMenu.hidden = true;
    els.repoTrigger.setAttribute("aria-expanded", "false");
  }

  function toggleRepoMenu() {
    const willOpen = els.repoMenu.hidden;
    els.repoMenu.hidden = !willOpen;
    els.repoTrigger.setAttribute("aria-expanded", String(willOpen));
  }

  function setRepo(repoId) {
    const repo = state.repos.find((item) => item.id === repoId);
    els.repo.value = repoId;
    els.repoLabel.innerHTML = repo ? `${repoIcon(repo.id)} ${escapeHtml(repo.label)}` : escapeHtml(repoId);
    els.repoMenu.querySelectorAll(".repo-option").forEach((button) => {
      button.setAttribute("aria-selected", String(button.dataset.repoId === repoId));
    });
  }

  function buildRepoMenu() {
    els.repoMenu.innerHTML = "";
    state.repos.forEach((repo) => {
      const li = document.createElement("li");
      li.setAttribute("role", "presentation");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "repo-option";
      button.dataset.repoId = repo.id;
      button.setAttribute("role", "option");
      button.innerHTML = `
        <span class="repo-option-emoji" aria-hidden="true">${repoIcon(repo.id)}</span>
        <span class="repo-option-text">
          <span class="repo-option-title">${escapeHtml(repo.label)}</span>
          <span class="repo-option-meta">Práctica y evaluación</span>
        </span>`;
      button.addEventListener("click", async () => {
        closeRepoMenu();
        if (repo.id === els.repo.value) return;
        setRepo(repo.id);
        await loadConfig(repo.id);
      });
      li.appendChild(button);
      els.repoMenu.appendChild(li);
    });
  }

  function levelFor(value) {
    const levels = (state.config && state.config.levels) || [];
    return levels.find((level) => Number(level.value) === Number(value)) || levels[0] || null;
  }

  function updateComplexity() {
    const level = levelFor(els.complexity.value);
    if (!level) return;
    els.complexityLabel.textContent = level.label;
    els.complexityDescription.textContent = level.description || "";
  }

  function sourceIcon(path) {
    const ext = String(path || "").split(".").pop().toLowerCase();
    return ext === "pdf" ? window.ViewerIcons.icon("page-star") : ext === "md" ? window.ViewerIcons.icon("page") : window.ViewerIcons.icon("page-search");
  }

  function clearSource() {
    els.source.value = "";
    els.sourceSearch.value = "";
    els.sourceSelected.hidden = true;
    closeSourceResults();
  }

  function closeSourceResults() {
    els.sourceResults.hidden = true;
    els.sourceSearch.setAttribute("aria-expanded", "false");
  }

  function chooseSource(source) {
    els.source.value = source.path;
    els.sourceSearch.value = "";
    els.sourceSelected.querySelector("span").textContent = `${sourceIcon(source.path)} ${source.label} · ${source.path}`;
    els.sourceSelected.hidden = false;
    closeSourceResults();
  }

  function renderSourceResults(query = "") {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = state.sources
      .filter((source) => {
        const haystack = `${source.label} ${source.path} ${source.group}`.toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      })
      .slice(0, 40);
    els.sourceResults.innerHTML = "";
    if (!matches.length) {
      els.sourceResults.innerHTML = '<p class="muted">No se encontraron archivos.</p>';
    } else {
      matches.forEach((source) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "repo-option study-source-hit";
        button.setAttribute("role", "option");
        button.innerHTML = `
          <span class="repo-option-emoji" aria-hidden="true">${sourceIcon(source.path)}</span>
          <span class="repo-option-text">
            <span class="repo-option-title">${escapeHtml(source.label)}</span>
            <span class="repo-option-meta">${escapeHtml(source.path)}</span>
          </span>`;
        button.addEventListener("click", () => chooseSource(source));
        els.sourceResults.appendChild(button);
      });
    }
    els.sourceResults.hidden = false;
    els.sourceSearch.setAttribute("aria-expanded", "true");
  }

  function fillSources(sources) {
    state.sources = Array.isArray(sources) ? sources : [];
    clearSource();
  }

  async function loadConfig(repoId) {
    const request = ++state.configRequest;
    setLoading(true, "Cargando configuración…");
    showError("");
    try {
      const [config, learning] = await Promise.all([api(`/api/study-config?repo=${encodeURIComponent(repoId)}`), api(`/api/learning?repo=${encodeURIComponent(repoId)}`)]);
      if (request !== state.configRequest) return;
      state.config = config;
      state.learning = learning;
      state.repoId = repoId;
      const levels = state.config.levels || [];
      if (levels.length) {
        els.complexity.min = Math.min(...levels.map((level) => Number(level.value)));
        els.complexity.max = Math.max(...levels.map((level) => Number(level.value)));
        const configuredDefault = Number(state.config.default_complexity);
        els.complexity.value = levelFor(configuredDefault)
          ? configuredDefault
          : levels[Math.floor(levels.length / 2)].value;
        if (levelFor(Number(state.preset.complexity))) els.complexity.value = Number(state.preset.complexity);
      }
      fillSources(state.config.sources || []);
      const options = (items, selected) => items.map(item => `<option value="${escapeHtml(item.id)}" ${item.id === selected ? "selected" : ""}>${escapeHtml(item.label || item.title)}</option>`).join("");
      els.topic.innerHTML = '<option value="">Automático según fuente / enfoque</option>' + options(learning.topics || [], state.preset.topic_id);
      if (!state.preset.topic_id && !state.preset.parent_id && learning.topics?.length) els.topic.value = learning.topics[0].id;
      els.skill.innerHTML = options(learning.skills || [], state.preset.skill_id || "explain");
      els.profile.innerHTML = options(learning.profiles || [], state.preset.profile_id || learning.default_profile);
      updateProfile();
      if (state.preset.time_budget) els.minutes.value = state.preset.time_budget;
      if (state.preset.source_path) chooseSource(state.sources.find(s => s.path === state.preset.source_path) || {path: state.preset.source_path, label: state.preset.source_path});
      updateComplexity();
    } catch (err) {
      showError(err.message || String(err));
    } finally {
      if (request === state.configRequest) setLoading(false);
    }
  }

  async function openStudy(options = {}) {
    const version = ++state.viewVersion;
    state.preset = options?.repo ? options : {};
    resetQuestion();
    if (!els.overlay) return;
    els.overlay.hidden = false;
    try {
      await ensureRepos();
      if (version !== state.viewVersion) return;
      const ctx = currentContext();
      const preferred = state.preset.repo || (state.repos.some((repo) => repo.id === ctx.repoId)
        ? ctx.repoId
        : state.repoId || (state.repos[0] && state.repos[0].id));
      if (!preferred) throw new Error("No hay materias configuradas.");
      setRepo(preferred);
      await loadConfig(preferred);
      if (version !== state.viewVersion) return;
      if (state.preset.attempt) { presentAttempt(state.preset.attempt); setLoading(false); return; }
      if(state.preset.source_path)els.source.value=state.preset.source_path;
      if (state.preset.focus) els.focus.value = state.preset.focus;
      if (state.preset.parent_id || state.preset.audio_path || state.preset.autoGenerate) await generateQuestion({preventDefault() {}});
    } catch (err) {
      showError(err.message || String(err));
    }
  }

  async function generateQuestion(ev) {
    const version = state.viewVersion;
    ev.preventDefault();
    showError("");
    setLoading(true, "Generando una pregunta desde el programa vigente…", "generate");
    try {
      const attempt = await api(state.preset.audio_path ? "/api/study-audio-question" : "/api/study-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: els.repo.value,
          complexity: Number(els.complexity.value),
          source_path: els.source.value || "",
          focus: (els.focus.value || "").trim(),
          topic_id: els.topic.value,
          skill_id: els.skill.value,
          profile_id: els.profile.value,
          time_budget: Number(els.minutes.value),
          parent_id: state.preset.parent_id || "",
          retry_kind: state.preset.retry_kind || "",
          plan_id: state.preset.plan_id || "",
          path: state.preset.audio_path || "",
          part: state.preset.audio_part,
          generation_id:state.preset.audio_generation_id,
        }),
      });
      if (version !== state.viewVersion) return;
      presentAttempt(attempt);
    } catch (err) {
      if (version === state.viewVersion) showError(err.message || String(err));
    } finally {
      if (version === state.viewVersion) setLoading(false);
    }
  }

  function presentAttempt(attempt) {
      state.attempt = attempt;
      document.getElementById('study-title').textContent = state.preset.title || (state.preset.roundPosition ? `Comprensión oral · ${state.preset.roundPosition}/3` : 'Pregunta de estudio');
      els.overlay.querySelector('.study-modal').scrollTop = 0;
      state.handwritingCleanup?.();
      state.handwritingCleanup = window.HandwritingUI?.mount(document.getElementById("study-handwriting"), {repo:attempt.repo, attemptId:attempt.id, setText:text=>{els.answer.value=text; els.answer.focus();}});
      document.getElementById("study-record").hidden = attempt.profile_id !== "oral";
      document.getElementById("study-record-note").hidden = attempt.profile_id !== "oral";
      state.startedAt = Date.now();
      els.evaluate.textContent = state.preset.strictSeconds ? "Entregar" : "Evaluar respuesta";
      clearInterval(state.clock);
      const clock = () => {
        const elapsed = Math.floor((Date.now() - state.startedAt) / 1000), strict = Number(state.preset.strictSeconds || 0);
        if (strict) {
          const left = Math.max(0, strict - elapsed), mm = String(Math.floor(left / 60)).padStart(2,"0"), ss = String(left % 60).padStart(2,"0");
          document.getElementById("study-clock").textContent = `Tiempo restante: ${mm}:${ss}`;
          document.getElementById("study-clock").classList.toggle("is-urgent", left <= 300);
          if (!left) {
            clearInterval(state.clock); els.answer.disabled = true; els.evaluate.disabled = true;
            showError("Tiempo agotado. La evaluación escrita se cerró sin entrega.");
            if (!state.attempt.expiring) {
              state.attempt.expiring = true;
              api("/api/study-expire", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({repo:state.attempt.repo, attempt_id:state.attempt.id})})
                .then(expired => { state.attempt = expired; state.preset.onEvaluated?.(expired); renderEvaluation(expired); })
                .catch(error => showError(`Tiempo agotado. ${error.message}`));
            }
          }
        } else document.getElementById("study-clock").textContent = `Tiempo: ${Math.floor(elapsed / 60)} min · referencia ${attempt.time_budget || "—"} min`;
      };
      clock();
      state.clock = setInterval(clock, 1000);
      els.form.hidden = true;
      els.questionStage.hidden = false;
      els.result.hidden = true;
      els.questionMeta.innerHTML = [
        attempt.course,
        attempt.complexity_label,
        attempt.profile_label,
        attempt.skill_label,
        attempt.topic,
        attempt.focus,
        attempt.source_path || "Programa completo",
      ]
        .filter(Boolean)
        .map((value) => `<span>${escapeHtml(value)}</span>`)
        .join("");
      els.question.textContent = attempt.question || "";
      els.assistance.value = attempt.conditions?.answer_seen ? "answer" : "unknown";
      els.answer.value = state.preset.draft || attempt.answer || "";
      els.newQuestion.textContent = state.preset.nextLabel || 'Otra pregunta';
      els.newQuestion.hidden = Boolean(state.preset.onNext && attempt.status !== 'evaluated');
      if (attempt.status === 'evaluated') {
        clearInterval(state.clock); els.answer.disabled = true; els.evaluate.hidden = true;
        renderEvaluation(attempt);
      }
      els.answer.focus();
  }

  function renderEvaluation(attempt) {
    const score = attempt.score == null ? null : Number(attempt.score);
    const cls = score >= 8 ? "is-high" : score >= 4 ? "is-mid" : "is-low";
    const list = (title, values) => {
      if (!values || !values.length) return "";
      return `<section><h4>${escapeHtml(title)}</h4><ul>${values
        .map((value) => `<li>${escapeHtml(value)}</li>`)
        .join("")}</ul></section>`;
    };
    els.result.innerHTML = `
      <div class="study-score ${cls}"><strong>${score ?? "—"}</strong><span>${score == null ? "Sin nota: evidencia insuficiente" : "/ 10 · orientativa"}</span></div>
      <div class="study-result-main">
        <p class="study-verdict">${escapeHtml(attempt.verdict || "")}</p>
        <div class="study-review">${window.ViewerMarkdown.html(attempt.review || "")}</div>
        <div class="study-feedback-grid">
          ${list("Aciertos", attempt.strengths)}
          ${list("Omisiones y errores", attempt.omissions)}
        </div>
        <details class="study-correction"><summary>Ver respuesta corregida</summary>${window.ViewerMarkdown.html(
          attempt.correction || ""
        )}</details>
        <p class="muted">La respuesta y esta evaluación quedaron guardadas en PROGRESO.</p>
      </div>`;
    els.result.hidden = false;
    appendLearningFeedback(els.result, attempt);
    // A listening round has its own next/continue action. Off-round retries remain in PROGRESO.
    if (state.preset.onNext) {
      const actions = els.result.querySelector('.learning-actions');
      actions?.nextElementSibling?.remove();
      actions?.remove();
      const footer = document.createElement('div');
      footer.className = 'study-round-footer';
      els.newQuestion.classList.add('study-round-next');
      footer.append(els.newQuestion); els.result.append(footer);
    }
  }

  function updateProfile() {
    const profile = state.learning?.profiles?.find(p => p.id === els.profile.value);
    if (profile) {
      els.minutes.value = profile.minutes;
      document.getElementById("study-profile-note").textContent = profile.instruction;
    }
  }

  function cancelRecording() {
    const session = state.recording;
    state.pendingRecording = null;
    document.getElementById("study-record-retry").hidden = true;
    recordingStatus("");
    if (session) {
      session.cancelled = true;
      clearTimeout(session.limit);
      clearTimeout(session.timeout);
      session.controller?.abort();
      if (session.recorder?.state === "recording") session.recorder.stop();
      session.stream?.getTracks().forEach(t => t.stop());
    }
    state.recording = null;
    document.getElementById("study-handwriting").inert = false;
    const button = document.getElementById("study-record");
    button.innerHTML = `${window.ViewerIcons.icon("microphone")} Grabar respuesta`;
    button.disabled = false;
  }

  function recordingStatus(message, kind = "info") {
    const status = document.getElementById("study-record-status");
    status.hidden = !message;
    status.dataset.kind = kind;
    status.replaceChildren();
    if (kind === "busy") {
      const spinner = document.createElement("span");
      spinner.className = "study-spinner study-action-spinner";
      spinner.setAttribute("aria-hidden", "true");
      status.append(spinner);
    }
    status.append(document.createTextNode(message));
  }

  async function transcribeRecording(session) {
    if (session.cancelled) return;
    state.recording = session;
    showError("");
    const retry = document.getElementById("study-record-retry");
    retry.hidden = true;
    setLoading(true, "Transcribiendo; luego podés revisar el texto…", "transcribe");
    recordingStatus("Transcribiendo la respuesta…", "busy");
    document.getElementById("study-record").textContent = "Transcribiendo…";
    // Retain the stopped audio only in memory for explicit retries.
    state.pendingRecording = session;
    const draft = els.answer.value;
    try {
      if (!session.blob.size) throw new Error("No se capturó audio. Revisá el micrófono y grabá nuevamente.");
      if (session.blob.size > 12 * 1024 * 1024) throw new Error("La grabación supera 12 MiB; grabá una respuesta más breve.");
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("No se pudo leer la grabación."));
        reader.readAsDataURL(session.blob);
      });
      if (session.cancelled) return;
      session.controller = new AbortController();
      session.timeout = setTimeout(() => { session.timedOut = true; session.controller.abort(); }, 195000);
      const result = await api("/api/study-transcribe", {method:"POST", signal:session.controller.signal, headers:{"Content-Type":"application/json"}, body:JSON.stringify({repo:session.attempt.repo, attempt_id:session.attempt.id, audio_base64:base64, mime_type:session.blob.type})});
      const transcript = typeof result.transcript === "string" ? result.transcript.trim() : "";
      if (!transcript) throw new Error("No se recibió texto de la transcripción. Podés reintentar o revisar el micrófono y grabar nuevamente.");
      if (!session.cancelled && state.attempt?.id === session.attempt.id) {
        // Preserve any edits made while the request was pending.
        els.answer.value = els.answer.value === draft ? transcript : [els.answer.value, transcript].filter(Boolean).join("\n\n");
        state.pendingRecording = null;
        recordingStatus("Transcripción lista. Revisá el texto antes de evaluar; los errores de reconocimiento y las repeticiones no se penalizan como errores conceptuales.");
        els.answer.focus();
      }
    } catch (error) {
      if (!session.cancelled) {
        const canRetry = session.blob.size > 0 && session.blob.size <= 12 * 1024 * 1024;
        retry.hidden = !canRetry;
        recordingStatus((session.timedOut ? "La transcripción tardó demasiado." : error.message) + (canRetry ? " La grabación sigue disponible: reintentá sin volver a hablar. Se descarta al cerrar esta ventana." : ""), "error");
      }
    } finally {
      clearTimeout(session.timeout);
      if (!session.cancelled) {
        state.recording = null;
        document.getElementById("study-record").innerHTML = `${window.ViewerIcons.icon("microphone")} Grabar nuevamente`;
        setLoading(false);
      }
    }
  }

  async function recordAnswer() {
    if (state.recording?.recorder?.state === "recording") { state.recording.recorder.stop(); return; }
    if (state.recording || state.loadingAction) return;
    if (!state.attempt || state.attempt.profile_id !== "oral") return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { showError("Este navegador no permite grabar audio."); return; }
    cancelRecording();
    showError("");
    const session = {attempt: state.attempt, chunks: [], cancelled: false};
    state.recording = session;
    document.getElementById("study-handwriting").inert = true;
    els.evaluate.disabled = true;
    if (els.hint) els.hint.disabled = true;
    const button = document.getElementById("study-record");
    button.disabled = true;
    recordingStatus("Esperando permiso del micrófono…", "busy");
    try {
      window.Philosopher?.stop();
      session.stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (session.cancelled) { session.stream.getTracks().forEach(t => t.stop()); return; }
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(type => MediaRecorder.isTypeSupported?.(type));
      session.recorder = new MediaRecorder(session.stream, mimeType ? {mimeType} : undefined);
      session.recorder.ondataavailable = e => { if (e.data.size) session.chunks.push(e.data); };
      session.recorder.onerror = () => {
        if (session.cancelled) return;
        cancelRecording(); setLoading(false);
        recordingStatus("El navegador no pudo completar la grabación. Revisá el micrófono y grabá nuevamente.", "error");
      };
      session.recorder.onstop = async () => {
        clearTimeout(session.limit);
        session.stream.getTracks().forEach(t => t.stop());
        if (session.cancelled) return;
        session.blob = new Blob(session.chunks, {type: session.recorder.mimeType || session.chunks[0]?.type || mimeType});
        session.chunks = [];
        await transcribeRecording(session);
      };
      session.recorder.start(1000);
      session.limit = setTimeout(() => { if (session.recorder.state === "recording") session.recorder.stop(); }, 600000);
      button.disabled = false;
      button.innerHTML = `${window.ViewerIcons.icon("xmark-square")} Detener y transcribir`;
      recordingStatus("Grabando tu respuesta… Al terminar, se envía a OpenAI para transcribir.");
      els.evaluate.disabled = true;
    } catch (error) {
      if (session.cancelled) return;
      cancelRecording(); setLoading(false);
      recordingStatus(error.name === "NotAllowedError" ? "No se habilitó el micrófono. Permití su uso en este sitio y probá nuevamente." : error.message, "error");
    }
  }

  function appendLearningFeedback(host, attempt) {
    const wrap = document.createElement("section");
    wrap.className = "learning-feedback";
    const sources = attempt.evidence || [];
    const kinds = {conceptual: "Concepto", argument: "Argumento", scope: "Consigna", expression: "Expresión", transcription: "Transcripción", alternative: "Interpretación alternativa", uncertain: "No confirmado"};
    wrap.innerHTML = `<p><strong>Próximo paso:</strong> ${escapeHtml(attempt.next_step || "Volvé a resolver sin consultar la corrección.")}</p>
      ${attempt.evidence_status === "insufficient" ? '<p class="muted">No hay respaldo suficiente para asignar una nota fiable. La devolución requiere revisión; no se cuenta como evidencia de preparación.</p>' : ''}
      <div class="learning-actions"><button type="button" class="ann-btn-secondary" data-retry="repair">Reformular esta respuesta</button><button type="button" class="ann-btn-secondary" data-retry="variant">Practicar una variante</button>${attempt.profile_id === "oral" || attempt.answer_mode === "oral" ? '<button type="button" class="ann-btn-secondary" data-retry="followup">Responder una repregunta</button>' : ''}</div>
      <p class="muted">Reformular cuenta como reparación con ayuda. Una variante sin ayuda se registra aparte.</p>
      <details><summary>Criterios y respaldo de la devolución</summary>
      ${[ ["Indispensable", attempt.essential], ["Sólido", attempt.solid], ["Excelente", attempt.excellent] ].filter(([,v]) => v).map(([k,v]) => `<p><strong>${k}:</strong> ${escapeHtml(v)}</p>`).join("")}
      ${(attempt.findings || []).map(f => `<p><strong>${escapeHtml(kinds[f.kind] || f.kind)}:</strong> ${escapeHtml(f.message)}</p>${f.citation_verified ? `<blockquote>${escapeHtml(f.evidence_quote)}</blockquote><small>Extracto ${escapeHtml(f.evidence_id)} · coincidencia textual verificada, no validación automática de la interpretación.</small>` : ''}`).join("")}
      ${sources.map(e => `<p><a href="#/${encodeURIComponent(attempt.repo)}/${e.path.split('/').map(encodeURIComponent).join('/')}">${escapeHtml(e.id)} · ${escapeHtml(e.path)} · línea ${escapeHtml(e.line)}</a></p>`).join("")}
      <p class="muted">Rúbrica ${escapeHtml(attempt.evaluation_version ?? "histórica")} · ${escapeHtml(attempt.evaluation_model || "modelo no registrado")} · ${escapeHtml((attempt.evaluation_hash || "").slice(0,12))}</p></details>
      <details class="learning-human"><summary>Devoluciones humanas de referencia</summary>
      ${(attempt.human_reviews || []).map(r => `<p><strong>${escapeHtml(r.score)}/10</strong> · ${escapeHtml(r.note)}</p>`).join("")}
      <p class="muted">Se guarda separada de la nota IA, como información ingresada por vos. No altera automáticamente CALIFICACIONES.</p><label>Nota de referencia<input type="number" min="1" max="10" class="human-score" /></label><label>Devolución y procedencia<textarea class="human-note" rows="3"></textarea></label><button type="button" class="ann-btn-secondary human-save">Guardar referencia</button><p role="status" class="human-status"></p></details>`;
    wrap.querySelectorAll("[data-retry]").forEach(button => button.addEventListener("click", () => openStudy({
      repo: attempt.repo, topic_id: attempt.topic_id, skill_id: attempt.skill_id,
      profile_id: attempt.profile_id || (attempt.answer_mode === "oral" ? "oral" : "written"),
      source_path: attempt.source_path,
      parent_id: attempt.id, retry_kind: button.dataset.retry, focus: attempt.focus, time_budget: attempt.time_budget,
    })));
    wrap.querySelector(".human-save").addEventListener("click", async e => {
      e.target.disabled = true;
      const status = wrap.querySelector(".human-status");
      try {
        await api("/api/study-human-review", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({repo: attempt.repo, attempt_id: attempt.id, score: Number(wrap.querySelector(".human-score").value), note: wrap.querySelector(".human-note").value})});
        status.textContent = "Referencia humana guardada, sin modificar la nota IA.";
        window.dispatchEvent(new CustomEvent("viewer:learning-changed", {detail: {repo: attempt.repo}}));
      } catch (error) { status.textContent = error.message; } finally { e.target.disabled = false; }
    });
    host.appendChild(wrap);
  }

  async function evaluateAnswer() {
    const version = state.viewVersion;
    const onEvaluated = state.preset.onEvaluated;
    const answer = (els.answer.value || "").trim();
    if (!answer) {
      showError("Escribí una respuesta antes de evaluarla.");
      els.answer.focus();
      return;
    }
    showError("");
    setLoading(true, "Evaluando con criterios de parcial…", "evaluate");
    try {
      const evaluated = await api("/api/study-evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: state.attempt.repo,
          attempt_id: state.attempt.id,
          answer,
          conditions: {assistance: els.assistance.value, confidence: Number(els.confidence.value) || null,
            elapsed_seconds: Math.round((Date.now() - state.startedAt) / 1000)},
        }),
      });
      onEvaluated?.(evaluated);
      if (version !== state.viewVersion) return;
      state.attempt = evaluated;
      state.handwritingCleanup?.();
      clearInterval(state.clock);
      window.dispatchEvent(new CustomEvent("viewer:learning-changed", {detail: {repo: evaluated.repo}}));
      els.answer.disabled = true;
      els.evaluate.hidden = true;
      renderEvaluation(evaluated);
      els.newQuestion.hidden = false;
      els.result.scrollIntoView({block:'start', behavior:'instant'});
    } catch (err) {
      if (version === state.viewVersion) showError(err.message || String(err));
    } finally {
      if (version === state.viewVersion) setLoading(false);
    }
  }

  function startAnother() {
    if (state.preset.onNext) { state.preset.onNext(); return; }
    state.preset = {};
    resetQuestion();
    els.answer.disabled = false;
    els.evaluate.hidden = false;
  }

  function isBookmarkable(repoId, path) {
    if (!repoId || repoId === "base" || !path || path.startsWith("__")) return false;
    return /\.[a-z0-9]{1,8}$/i.test(path);
  }

  function paintBookmark(active) {
    state.bookmarked = Boolean(active);
    if (!els.bookmark) return;
    els.bookmark.classList.toggle("is-active", state.bookmarked);
    els.bookmark.setAttribute("aria-pressed", String(state.bookmarked));
    els.bookmark.title = state.bookmarked ? "Quitar bookmark" : "Agregar bookmark";
    els.bookmark.setAttribute("aria-label", els.bookmark.title);
    els.bookmark.querySelector("svg")?.setAttribute("fill", state.bookmarked ? "currentColor" : "none");
  }

  async function refreshBookmark(ctx) {
    const repoId = ctx && ctx.repoId;
    const path = ctx && ctx.path;
    state.bookmarkRepo = repoId || null;
    state.bookmarkPath = path || null;
    els.bookmark.hidden = false;
    els.bookmark.disabled = true;
    if (!isBookmarkable(repoId, path)) {
      paintBookmark(false);
      els.bookmark.title = "Abrí un documento para agregar un bookmark";
      return;
    }
    try {
      const data = await api(`/api/bookmarks?repo=${encodeURIComponent(repoId)}`);
      if (state.bookmarkRepo !== repoId || state.bookmarkPath !== path) return;
      paintBookmark((data.items || []).some((item) => item.path === path));
    } catch {
      if (state.bookmarkRepo === repoId && state.bookmarkPath === path) paintBookmark(false);
    } finally {
      if (state.bookmarkRepo === repoId && state.bookmarkPath === path) els.bookmark.disabled = false;
    }
  }

  async function toggleBookmark() {
    if (!isBookmarkable(state.bookmarkRepo, state.bookmarkPath)) return;
    els.bookmark.disabled = true;
    try {
      const data = await api("/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: state.bookmarkRepo,
          path: state.bookmarkPath,
          action: "toggle",
        }),
      });
      paintBookmark(data.active);
      window.dispatchEvent(new CustomEvent("viewer:bookmarks-changed", { detail: data }));
    } finally {
      els.bookmark.disabled = !isBookmarkable(state.bookmarkRepo, state.bookmarkPath);
    }
  }

  function average(values) {
    if (!values.length) return 0;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  function dayKey(value) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return value;
    const date = new Date(value || "");
    if (Number.isNaN(date.getTime())) return "";
    // Group by the student's local day, not the UTC date stored by the API.
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  }

  function dayLabel(value) {
    return String(value || "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${d}/${m}/${y.slice(-2)}`);
  }

  function groupAverage(attempts, keyFn) {
    const groups = new Map();
    attempts.forEach((attempt) => {
      const key = keyFn(attempt);
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(Number(attempt.score));
    });
    return [...groups.entries()].map(([key, scores]) => ({ key, value: average(scores), count: scores.length }));
  }

  function lineChart(points) {
    if (!points.length) return '<p class="muted">Todavía no hay datos evaluados.</p>';
    const width = 700;
    const height = 220;
    const padX = 42;
    const padY = 28;
    const span = Math.max(1, points.length - 1);
    const coords = points.map((point, index) => ({
      ...point,
      x: padX + (index / span) * (width - padX * 2),
      y: height - padY - ((point.value - 1) / 9) * (height - padY * 2),
    }));
    const grid = [1, 4, 7, 10]
      .map((value) => {
        const y = height - padY - ((value - 1) / 9) * (height - padY * 2);
        return `<line x1="${padX}" y1="${y}" x2="${width - padX}" y2="${y}"/><text x="8" y="${y + 4}">${value}</text>`;
      })
      .join("");
    return `<svg class="progress-line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolución del promedio diario">
      <g class="progress-chart-grid">${grid}</g>
      <polyline points="${coords.map((point) => `${point.x},${point.y}`).join(" ")}"/>
      ${coords
        .map(
          (point) => `<circle cx="${point.x}" cy="${point.y}" r="5"><title>${escapeHtml(
            dayLabel(point.key)
          )}: ${point.value.toFixed(1)}</title></circle>`
        )
        .join("")}
      <text class="progress-axis-start" x="${padX}" y="${height - 5}">${escapeHtml(dayLabel(points[0].key))}</text>
      <text class="progress-axis-end" x="${width - padX}" y="${height - 5}">${escapeHtml(
        dayLabel(points[points.length - 1].key)
      )}</text>
    </svg>`;
  }

  function bars(points, maxValue = 10) {
    if (!points.length) return '<p class="muted">Todavía no hay datos evaluados.</p>';
    return `<div class="progress-bars">${points
      .map(
        (point) => `<div class="progress-bar-row">
          <span>${escapeHtml(dayLabel(point.key))}</span>
          <div class="progress-bar-track"><i style="width:${Math.max(2, (point.value / maxValue) * 100)}%"></i></div>
          <strong>${point.value.toFixed(1)}</strong>
        </div>`
      )
      .join("")}</div>`;
  }

  function historyCard(attempt, hashFor) {
    const date = new Date(attempt.answered_at || attempt.created_at || "");
    const when = Number.isNaN(date.getTime()) ? "" : date.toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" });
    const source = attempt.source_path
      ? `<a href="${escapeHtml(hashFor(attempt.repo, attempt.source_path))}">${escapeHtml(attempt.source_path)}</a>`
      : "Programa completo";
    const score = attempt.status === "evaluated" && attempt.score != null ? Number(attempt.score) : null;
    return `<article class="progress-attempt" data-attempt="${escapeHtml(attempt.id)}">
      <div class="progress-attempt-head">
        <div><span class="progress-course">${escapeHtml(attempt.course || attempt.repo)}</span><span class="muted">${escapeHtml(
      when
    )}</span></div>
        ${score == null ? `<span class="progress-pending">${attempt.status === "evaluated" ? "Sin nota fiable" : "Pendiente"}</span>` : `<strong class="progress-score">${score}/10 · IA</strong>`}
      </div>
      <p class="progress-attempt-meta">${escapeHtml(attempt.complexity_label || "")}${
        attempt.answer_mode === "oral" ? ` · ${window.ViewerIcons.icon("microphone")} Respuesta oral` : ""
      }${
        attempt.focus ? ` · Enfoque: ${escapeHtml(attempt.focus)}` : ""
      } · ${source}</p>
      <h3>${escapeHtml(attempt.question || "")}</h3>
      ${attempt.guide_warning?`<p class="muted">${escapeHtml(attempt.guide_warning)}</p>`:""}
      <p class="muted">${escapeHtml(attempt.profile_label || "Modalidad histórica")} · ${escapeHtml(attempt.skill_label || "Habilidad no registrada")} · Ayuda: ${escapeHtml({none:"ninguna (declarada)", sources:"fuentes", hint:"pista", answer:"respuesta consultada", unknown:"sin registrar"}[attempt.conditions?.assistance] || "sin registrar")}${attempt.parent_id ? ` · Reintento vinculado (${escapeHtml(attempt.retry_kind)})` : ""}</p>
      <details><summary>Ver respuesta y devolución</summary>
        <div class="progress-answer"><h4>Tu respuesta</h4>${window.ViewerMarkdown.html(attempt.answer || "(sin respuesta)")}</div>
        ${attempt.review ? `<div class="progress-review"><h4>Evaluación</h4>${window.ViewerMarkdown.html(attempt.review)}</div>` : ""}
        ${attempt.strengths && attempt.strengths.length ? `<h4>Aciertos</h4><ul>${attempt.strengths.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul>` : ""}
        ${attempt.omissions && attempt.omissions.length ? `<h4>Omisiones y errores</h4><ul>${attempt.omissions.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul>` : ""}
        ${attempt.correction ? `<div class="progress-correction"><h4>Corrección modelo</h4>${window.ViewerMarkdown.html(attempt.correction)}</div>` : ""}
      </details>
    </article>`;
  }

  function renderProgress(container, data, helpers) {
    const attempts = window.ProgressModel.ordered(data.attempts || []);
    const evaluated = attempts.filter((attempt) => attempt.status === "evaluated" && attempt.score != null && Number.isFinite(Number(attempt.score)));
    const scores = evaluated.map((attempt) => Number(attempt.score));
    const avg = average(scores);
    const recent = scores.length ? scores[0] : null;
    const daily = groupAverage(evaluated, (attempt) => dayKey(attempt.answered_at)).sort((a, b) => a.key.localeCompare(b.key));
    const complexity = groupAverage(evaluated, (attempt) => attempt.complexity_label || String(attempt.complexity)).sort(
      (a, b) => {
        const ai = evaluated.find((attempt) => (attempt.complexity_label || String(attempt.complexity)) === a.key);
        const bi = evaluated.find((attempt) => (attempt.complexity_label || String(attempt.complexity)) === b.key);
        return Number(ai && ai.complexity) - Number(bi && bi.complexity);
      }
    );
    const courses = groupAverage(evaluated, (attempt) => attempt.course || attempt.repo);
    container.innerHTML = `
      <header class="progress-head">
        <div><h1>Progreso</h1><p class="home-lead">Lecturas del parcial y evolución de tus respuestas.</p></div>
        <button type="button" class="ann-btn-primary" id="progress-practice">${window.ViewerIcons.icon("brain")} Nueva pregunta</button>
      </header>
      <section id="progress-scope" class="progress-reading-card"></section><div class="section-heading"><h2>Práctica de la materia</h2><span class="muted">Evaluaciones orientativas de IA</span></div>
      <section class="progress-kpis" aria-label="Resumen">
        <article><span>Promedio</span><strong>${scores.length ? avg.toFixed(1) : "—"}</strong><small>sobre 10</small></article>
        <article><span>Evaluadas</span><strong>${evaluated.length}</strong><small>${attempts.filter(a=>a.status!=="evaluated").length} pendientes · ${attempts.filter(a=>a.status==="evaluated"&&a.score==null).length} evaluadas sin nota</small></article>
        <article><span>Última nota</span><strong>${recent == null ? "—" : recent}</strong><small>${daily.length ? dayLabel(daily[daily.length - 1].key) : "sin datos"}</small></article>
        <article><span>Mejor nota</span><strong>${scores.length ? Math.max(...scores) : "—"}</strong><small>${scores.length ? `de ${scores.length} intentos` : "sin datos"}</small></article>
      </section>
      <div class="progress-dashboard-grid">
        <section class="home-card progress-chart-card"><h2>Evolución del promedio</h2>${lineChart(daily)}</section>

        <section class="home-card progress-chart-card"><h2>Rendimiento por complejidad</h2>${bars(complexity)}</section>
        ${data.repo === "base" ? `<section class="home-card progress-chart-card"><h2>Promedio por materia</h2>${bars(courses)}</section>` : ""}
      </div>
      <details class="settings-section"><summary>Preparación por temas y simulacros</summary><section id="progress-learning"></section></details>
      <section class="progress-history">
        <h2>Historial</h2>
        <div class="organization-filters"><label>Modalidad<select id="history-profile"><option value="">Todas</option>${[...new Set(attempts.map(a=>a.profile_id||'unknown'))].map(p=>`<option value="${escapeHtml(p)}">${escapeHtml(({unknown:'Sin registrar',oral:'Oral',written:'Escrita',none:'Sin ayuda',hint:'Con pista',answer:'Respuesta consultada'})[p]||p)}</option>`).join('')}</select></label><label>Ayuda<select id="history-help"><option value="">Todas</option>${[...new Set(attempts.map(a=>a.conditions?.assistance||'unknown'))].map(p=>`<option value="${escapeHtml(p)}">${escapeHtml(({unknown:'Sin registrar',oral:'Oral',written:'Escrita',none:'Sin ayuda',hint:'Con pista',answer:'Respuesta consultada'})[p]||p)}</option>`).join('')}</select></label></div>
        <div id="history-items"></div><nav class="history-pagination" aria-label="Páginas del historial"><button type="button" id="history-previous">Anterior</button><span id="history-page" role="status"></span><button type="button" id="history-next">Siguiente</button></nav>
      </section>`;
    const practice = container.querySelector("#progress-practice");
    if (practice) practice.addEventListener("click", openStudy);
    window.LearningUI?.mount(container.querySelector("#progress-learning"), data.repo, true);
    const pageKey='uba-history-page:'+data.repo;let index=0;
    try{index=Number(sessionStorage.getItem(pageKey)||0)||0;}catch{}
    function paintHistory(){const result=window.ProgressModel.page(attempts,index,container.querySelector('#history-profile').value,container.querySelector('#history-help').value);index=result.index;
      try{sessionStorage.setItem(pageKey,String(index));}catch{}
      container.querySelector('#history-items').innerHTML=result.items.length?result.items.map(a=>historyCard(a,helpers.hashFor)).join(''):'<p>Sin preguntas con estos filtros.</p>';
      container.querySelector('#history-page').textContent=`Página ${index+1} de ${result.pages} · ${result.total} preguntas`;
      container.querySelector('#history-previous').disabled=index===0;container.querySelector('#history-next').disabled=index+1===result.pages;
      container.querySelectorAll('[data-attempt]').forEach(card=>{const attempt=attempts.find(a=>a.id===card.dataset.attempt);if(attempt?.status==='evaluated'){const details=card.querySelector('details');details.addEventListener('toggle',()=>{if(details.open&&!details.querySelector('.learning-feedback'))appendLearningFeedback(details,attempt);});}});
    }
    container.querySelector('#history-previous').onclick=()=>{index--;paintHistory();};container.querySelector('#history-next').onclick=()=>{index++;paintHistory();};
    for(const selector of ['#history-profile','#history-help']){const control=container.querySelector(selector);control.onchange=()=>{index=0;paintHistory();};window.ViewerSelects?.enhance(control);}
    paintHistory();window.OrganizationUI?.progress(container.querySelector('#progress-scope'),data.repo,attempts);

  }

  function init() {
    bindEls();
    document.getElementById("study-record")?.addEventListener("click", recordAnswer);
    document.getElementById("study-record-retry")?.addEventListener("click", () => {
      const session = state.pendingRecording;
      if (!session || state.recording || state.loadingAction || state.attempt?.status === "evaluated") return;
      session.timedOut = false;
      transcribeRecording(session);
    });
    els.profile?.addEventListener("change", updateProfile);
    els.hint?.addEventListener("click", async () => {
      if (!state.attempt) return;
      setLoading(true, "Preparando una pista breve…", "hint");
      try {
        const data = await api("/api/study-hint", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({repo: state.attempt.repo, attempt_id: state.attempt.id})});
        const text = document.getElementById("study-hint-text");
        text.textContent = data.hint;
        text.hidden = false;
        els.assistance.value = "hint";
      } catch (error) { showError(error.message); } finally { setLoading(false); }
    });
    if (els.open) els.open.addEventListener("click", openStudy);
    if (els.close) els.close.addEventListener("click", closeStudy);
    if (els.overlay) {
      els.overlay.addEventListener("click", (ev) => {
        if (ev.target === els.overlay) closeStudy();
      });
    }
    if (els.form) els.form.addEventListener("submit", generateQuestion);
    if (els.repoTrigger) {
      els.repoTrigger.addEventListener("click", (ev) => {
        ev.stopPropagation();
        toggleRepoMenu();
      });
    }
    if (els.sourceSearch) {
      els.sourceSearch.addEventListener("focus", () => renderSourceResults(els.sourceSearch.value));
      els.sourceSearch.addEventListener("input", () => renderSourceResults(els.sourceSearch.value));
      els.sourceSearch.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") closeSourceResults();
      });
    }
    if (els.sourceClear) els.sourceClear.addEventListener("click", clearSource);
    if (els.complexity) els.complexity.addEventListener("input", updateComplexity);
    if (els.evaluate) els.evaluate.addEventListener("click", evaluateAnswer);
    if (els.newQuestion) els.newQuestion.addEventListener("click", startAnother);
    if (els.bookmark) els.bookmark.addEventListener("click", () => toggleBookmark().catch(() => {}));
    window.addEventListener("viewer:context-changed", (ev) => refreshBookmark(ev.detail || {}));
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && els.overlay && !els.overlay.hidden) closeStudy();
      if (ev.key !== "\\" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const target = ev.target;
      const tag = String((target && target.tagName) || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || (target && target.isContentEditable)) return;
      ev.preventDefault();
      openStudy();
    });
    document.addEventListener("click", (ev) => {
      if (els.repoPicker && !els.repoPicker.contains(ev.target)) closeRepoMenu();
      if (els.sourceResults && !ev.target.closest(".study-source-picker")) closeSourceResults();
    });
  }

  window.StudyUI = {
    closeAudioRound(id) { if (state.preset.audioRoundId === id) closeStudy(); },
    appendLearningFeedback,
    openStudy,
    closeStudy,
    renderProgress,
    refreshBookmark,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
