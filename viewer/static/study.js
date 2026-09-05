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
        : "Evaluar respuesta";
    }
    [els.generate, els.evaluate, els.newQuestion, els.repoTrigger, els.sourceSearch, els.sourceClear, els.focus, els.complexity].forEach((el) => {
      if (el) el.disabled = Boolean(active);
    });
    if (!active) state.loadingAction = null;
  }

  function closeStudy() {
    if (els.overlay) els.overlay.hidden = true;
    if (els.repoMenu) closeRepoMenu();
    if (els.sourceResults) closeSourceResults();
  }

  function resetQuestion() {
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
    showError("");
  }

  async function ensureRepos() {
    if (state.repos.length) return;
    const data = await api("/api/repos");
    state.repos = (data.repos || []).filter((repo) => repo.exists && repo.id !== "base");
    buildRepoMenu();
  }

  function repoIcon(repoId) {
    if (repoId === "12001") return "🏛️";
    if (repoId === "12005") return "🔢";
    if (repoId === "12012") return "💭";
    return "📚";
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
    els.repoLabel.textContent = repo ? `${repoIcon(repo.id)}  ${repo.label}` : repoId;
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
    return ext === "pdf" ? "📕" : ext === "md" ? "📝" : "📄";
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
    setLoading(true, "Cargando configuración…");
    showError("");
    try {
      state.config = await api(`/api/study-config?repo=${encodeURIComponent(repoId)}`);
      state.repoId = repoId;
      const levels = state.config.levels || [];
      if (levels.length) {
        els.complexity.min = Math.min(...levels.map((level) => Number(level.value)));
        els.complexity.max = Math.max(...levels.map((level) => Number(level.value)));
        const configuredDefault = Number(state.config.default_complexity);
        els.complexity.value = levelFor(configuredDefault)
          ? configuredDefault
          : levels[Math.floor(levels.length / 2)].value;
      }
      fillSources(state.config.sources || []);
      updateComplexity();
    } catch (err) {
      showError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  }

  async function openStudy() {
    resetQuestion();
    if (!els.overlay) return;
    els.overlay.hidden = false;
    try {
      await ensureRepos();
      const ctx = currentContext();
      const preferred = state.repos.some((repo) => repo.id === ctx.repoId)
        ? ctx.repoId
        : state.repoId || (state.repos[0] && state.repos[0].id);
      if (!preferred) throw new Error("No hay materias configuradas.");
      setRepo(preferred);
      await loadConfig(preferred);
    } catch (err) {
      showError(err.message || String(err));
    }
  }

  async function generateQuestion(ev) {
    ev.preventDefault();
    showError("");
    setLoading(true, "Generando una pregunta desde el programa vigente…", "generate");
    try {
      const attempt = await api("/api/study-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: els.repo.value,
          complexity: Number(els.complexity.value),
          source_path: els.source.value || "",
          focus: (els.focus.value || "").trim(),
        }),
      });
      state.attempt = attempt;
      els.form.hidden = true;
      els.questionStage.hidden = false;
      els.result.hidden = true;
      els.questionMeta.innerHTML = [
        attempt.course,
        attempt.complexity_label,
        attempt.topic,
        attempt.focus,
        attempt.source_path || "Programa completo",
      ]
        .filter(Boolean)
        .map((value) => `<span>${escapeHtml(value)}</span>`)
        .join("");
      els.question.textContent = attempt.question || "";
      els.answer.value = "";
      els.answer.focus();
    } catch (err) {
      showError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  }

  function renderEvaluation(attempt) {
    const score = Number(attempt.score || 0);
    const cls = score >= 8 ? "is-high" : score >= 4 ? "is-mid" : "is-low";
    const list = (title, values) => {
      if (!values || !values.length) return "";
      return `<section><h4>${escapeHtml(title)}</h4><ul>${values
        .map((value) => `<li>${escapeHtml(value)}</li>`)
        .join("")}</ul></section>`;
    };
    els.result.innerHTML = `
      <div class="study-score ${cls}"><strong>${score}</strong><span>/ 10</span></div>
      <div class="study-result-main">
        <p class="study-verdict">${escapeHtml(attempt.verdict || "")}</p>
        <div class="study-review">${marked.parse(attempt.review || "")}</div>
        <div class="study-feedback-grid">
          ${list("Aciertos", attempt.strengths)}
          ${list("Omisiones y errores", attempt.omissions)}
        </div>
        <details class="study-correction"><summary>Ver respuesta corregida</summary>${marked.parse(
          attempt.correction || ""
        )}</details>
        <p class="muted">La respuesta y esta evaluación quedaron guardadas en PROGRESO.</p>
      </div>`;
    els.result.hidden = false;
  }

  async function evaluateAnswer() {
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
        }),
      });
      state.attempt = evaluated;
      els.answer.disabled = true;
      els.evaluate.hidden = true;
      renderEvaluation(evaluated);
    } catch (err) {
      showError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  }

  function startAnother() {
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
    els.bookmark.querySelector("svg").setAttribute("fill", state.bookmarked ? "currentColor" : "none");
  }

  async function refreshBookmark(ctx) {
    const repoId = ctx && ctx.repoId;
    const path = ctx && ctx.path;
    state.bookmarkRepo = repoId || null;
    state.bookmarkPath = path || null;
    if (!isBookmarkable(repoId, path)) {
      els.bookmark.hidden = true;
      paintBookmark(false);
      return;
    }
    els.bookmark.hidden = false;
    try {
      const data = await api(`/api/bookmarks?repo=${encodeURIComponent(repoId)}`);
      paintBookmark((data.items || []).some((item) => item.path === path));
    } catch {
      paintBookmark(false);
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
      els.bookmark.disabled = false;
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
    const score = attempt.status === "evaluated" ? Number(attempt.score || 0) : null;
    return `<article class="progress-attempt">
      <div class="progress-attempt-head">
        <div><span class="progress-course">${escapeHtml(attempt.course || attempt.repo)}</span><span class="muted">${escapeHtml(
      when
    )}</span></div>
        ${score == null ? '<span class="progress-pending">Pendiente</span>' : `<strong class="progress-score">${score}/10</strong>`}
      </div>
      <p class="progress-attempt-meta">${escapeHtml(attempt.complexity_label || "")}${
        attempt.answer_mode === "oral" ? " · 🎙️ Respuesta oral" : ""
      }${
        attempt.focus ? ` · Enfoque: ${escapeHtml(attempt.focus)}` : ""
      } · ${source}</p>
      <h3>${escapeHtml(attempt.question || "")}</h3>
      <details><summary>Ver respuesta y devolución</summary>
        <div class="progress-answer"><h4>Tu respuesta</h4>${marked.parse(attempt.answer || "(sin respuesta)")}</div>
        ${attempt.review ? `<div class="progress-review"><h4>Evaluación</h4>${marked.parse(attempt.review)}</div>` : ""}
        ${attempt.strengths && attempt.strengths.length ? `<h4>Aciertos</h4><ul>${attempt.strengths.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul>` : ""}
        ${attempt.omissions && attempt.omissions.length ? `<h4>Omisiones y errores</h4><ul>${attempt.omissions.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul>` : ""}
        ${attempt.correction ? `<div class="progress-correction"><h4>Corrección modelo</h4>${marked.parse(attempt.correction)}</div>` : ""}
      </details>
    </article>`;
  }

  function renderProgress(container, data, helpers) {
    const attempts = data.attempts || [];
    const evaluated = attempts.filter((attempt) => attempt.status === "evaluated" && Number(attempt.score));
    const scores = evaluated.map((attempt) => Number(attempt.score));
    const avg = average(scores);
    const recent = scores.length ? scores[scores.length - 1] : null;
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
        <div><p class="study-kicker">Práctica activa</p><h1>PROGRESO</h1><p class="home-lead">Tus respuestas, devoluciones y evolución del estudio.</p></div>
        <button type="button" class="ann-btn-primary" id="progress-practice">🧠 Nueva pregunta</button>
      </header>
      <section class="progress-kpis" aria-label="Resumen">
        <article><span>Promedio</span><strong>${scores.length ? avg.toFixed(1) : "—"}</strong><small>sobre 10</small></article>
        <article><span>Evaluadas</span><strong>${evaluated.length}</strong><small>${attempts.length - evaluated.length} pendientes</small></article>
        <article><span>Última nota</span><strong>${recent == null ? "—" : recent}</strong><small>${daily.length ? dayLabel(daily[daily.length - 1].key) : "sin datos"}</small></article>
        <article><span>Mejor nota</span><strong>${scores.length ? Math.max(...scores) : "—"}</strong><small>${scores.length ? `de ${scores.length} intentos` : "sin datos"}</small></article>
      </section>
      <div class="progress-dashboard-grid">
        <section class="home-card progress-chart-card"><h2>Evolución del promedio</h2>${lineChart(daily)}</section>
        <section class="home-card progress-chart-card"><h2>Promedio por día</h2>${bars(daily)}</section>
        <section class="home-card progress-chart-card"><h2>Rendimiento por complejidad</h2>${bars(complexity)}</section>
        ${data.repo === "base" ? `<section class="home-card progress-chart-card"><h2>Promedio por materia</h2>${bars(courses)}</section>` : ""}
      </div>
      <section class="progress-history">
        <h2>Historial</h2>
        ${attempts.length ? attempts.slice().reverse().map((attempt) => historyCard(attempt, helpers.hashFor)).join("") : '<div class="empty"><p>Todavía no respondiste preguntas. Usá el cerebro para empezar.</p></div>'}
      </section>`;
    const practice = container.querySelector("#progress-practice");
    if (practice) practice.addEventListener("click", openStudy);
  }

  function init() {
    bindEls();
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
    openStudy,
    closeStudy,
    renderProgress,
    refreshBookmark,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
