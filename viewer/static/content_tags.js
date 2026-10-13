/* global marked */
(() => {
  "use strict";

  const state = {
    store: null,
    repoId: null,
    markRanges: [[1, 1]],
    maxPages: 1,
    filterTags: new Set(),
  };
  const THEME_KEY = "uba-viewer-theme";

  function isDarkTheme() {
    try {
      return localStorage.getItem(THEME_KEY) === "dark";
    } catch {
      return false;
    }
  }

  function setDarkTheme(enabled) {
    const dark = Boolean(enabled);
    document.body.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {
      /* Keep the selected theme for this session if storage is unavailable. */
    }
  }

  function api(url, opts) {
    return fetch(url, opts).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || res.statusText || "request failed");
      return data;
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function loadStore(repoId) {
    state.repoId = repoId;
    state.store = await api(`/api/content-tags?repo=${encodeURIComponent(repoId)}`);
    return state.store;
  }

  async function saveStore(repoId, store) {
    const payload = {
      repo: repoId,
      tags: store.tags || [],
      assignments: store.assignments || [],
    };
    state.store = await api("/api/content-tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return state.store;
  }

  function ensureEls() {
    return {
      markOverlay: document.getElementById("mark-overlay"),
      markForm: document.getElementById("mark-form"),
      markRanges: document.getElementById("mark-ranges"),
      markTagChecks: document.getElementById("mark-tag-checks"),
      markTagNew: document.getElementById("mark-tag-new"),
      markHint: document.getElementById("mark-hint"),
      markFull: document.getElementById("mark-full"),
      settingsOverlay: document.getElementById("settings-overlay"),
      settingsDarkTheme: document.getElementById("settings-dark-theme"),
      settingsTagsList: document.getElementById("settings-tags-list"),
      settingsTagName: document.getElementById("settings-tag-name"),
      settingsTagLabel: document.getElementById("settings-tag-label"),
      settingsTagExamen: document.getElementById("settings-tag-examen"),
      settingsPrompts: document.getElementById("settings-prompts"),
      searchTagFilters: document.getElementById("search-tag-filters"),
    };
  }

  function closeMark() {
    const els = ensureEls();
    if (els.markOverlay) els.markOverlay.hidden = true;
  }

  function closeSettings() {
    const els = ensureEls();
    if (els.settingsOverlay) els.settingsOverlay.hidden = true;
  }

  function setSettingsTab(tab) {
    const els = ensureEls();
    if (!els.settingsOverlay) return;
    els.settingsOverlay.querySelectorAll("[data-tab]").forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    els.settingsOverlay.querySelectorAll("[data-tab-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.tabPanel !== tab;
    });
  }

  async function loadSettingsPrompts() {
    const els = ensureEls();
    if (!els.settingsPrompts || !window.PromptConfigUI) return;
    const context = currentMdContext();
    const repoId = context?.repoId || window.UbaViewer?.getRepoId?.();
    if (!repoId || els.settingsPrompts.dataset.repo === repoId) return;
    els.settingsPrompts.dataset.repo = repoId;
    els.settingsPrompts.replaceChildren();
    await window.PromptConfigUI.mount(els.settingsPrompts, repoId, () => els.settingsPrompts.isConnected, {embedded: true});
  }

  function currentMdContext() {
    const app = window.UbaViewer;
    if (!app || !app.getContext) return null;
    return app.getMarkdownContext ? app.getMarkdownContext() : app.getContext();
  }

  async function openMarkPopup() {
    if (document.getElementById("mark-open")?.disabled) return;
    const ctx = currentMdContext();
    const els = ensureEls();
    if (!els.markOverlay) return;
    if (!ctx || !ctx.repoId || !ctx.path || !ctx.path.endsWith(".md")) {
      if (els.markHint) {
        els.markHint.hidden = false;
        els.markHint.textContent = "Abrí un Markdown (.md) con páginas OCR para marcar contenido.";
      }
      els.markOverlay.hidden = false;
      return;
    }
    try {
      const pagesData = await api(
        `/api/md-pages?repo=${encodeURIComponent(ctx.repoId)}&path=${encodeURIComponent(ctx.path)}`
      );
      state.maxPages = Math.max(1, pagesData.pages || 1);
      await loadStore(ctx.repoId);
    } catch (err) {
      if (els.markHint) {
        els.markHint.hidden = false;
        els.markHint.textContent = err.message || String(err);
      }
      els.markOverlay.hidden = false;
      return;
    }
    if (state.maxPages < 1) {
      if (els.markHint) {
        els.markHint.hidden = false;
        els.markHint.textContent = "Este Markdown no tiene marcas de página OCR.";
      }
    } else if (els.markHint) {
      els.markHint.hidden = true;
    }

    fillTagChecks(els.markTagChecks, selectedTagIdsForPath(ctx.path));
    const forPath = ((state.store && state.store.assignments) || []).filter(
      (a) => a.path === ctx.path
    );
    const latest = forPath.length ? forPath[forPath.length - 1] : null;
    if (latest) {
      applyAssignmentToForm(latest);
    } else {
      state.markRanges = [[1, state.maxPages]];
      if (els.markFull) els.markFull.checked = false;
      if (els.markTagNew) els.markTagNew.value = "";
    }
    renderMarkRanges();
    renderExistingForPath(ctx.path);
    els.markOverlay.hidden = false;
  }

  function applyAssignmentToForm(asn) {
    const els = ensureEls();
    if (els.markFull) els.markFull.checked = Boolean(asn.full);
    if (asn.full) {
      state.markRanges = [[1, state.maxPages]];
    } else if (asn.ranges && asn.ranges.length) {
      state.markRanges = asn.ranges.map(([a, b]) => [
        Math.max(1, Math.min(state.maxPages, a)),
        Math.max(1, Math.min(state.maxPages, b)),
      ]);
    } else {
      state.markRanges = [[1, state.maxPages]];
    }
    if (els.markTagNew) els.markTagNew.value = "";
  }

  function selectedTagIdsForPath(path) {
    return [
      ...new Set(
        ((state.store && state.store.assignments) || [])
          .filter((a) => a.path === path)
          .map((a) => a.tag_id)
          .filter(Boolean)
      ),
    ];
  }

  function checkedTagIds() {
    const els = ensureEls();
    if (!els.markTagChecks) return [];
    return [...els.markTagChecks.querySelectorAll('input[type="checkbox"]:checked')].map(
      (el) => el.value
    );
  }

  function renderExistingForPath(path) {
    const box = document.getElementById("mark-existing");
    if (!box) return;
    const list = ((state.store && state.store.assignments) || []).filter((a) => a.path === path);
    if (!list.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    box.hidden = false;
    const tags = (state.store && state.store.tags) || [];
    box.innerHTML =
      `<div class="mark-existing-title">Ya marcado en este archivo</div>` +
      `<ul class="mark-existing-list">` +
      list
        .map((a) => {
          const tag = tags.find((t) => t.id === a.tag_id);
          const label = (tag && (tag.label || tag.name)) || a.tag_id;
          const ranges = a.full
            ? "completo"
            : (a.ranges || []).map(([x, y]) => (x === y ? `${x}` : `${x}–${y}`)).join(", ");
          return `<li><strong>${escapeHtml(label)}</strong> · ${escapeHtml(ranges)}</li>`;
        })
        .join("") +
      `</ul>`;
  }

  function fillTagChecks(box, selectedIds) {
    if (!box) return;
    const tags = (state.store && state.store.tags) || [];
    const selected = new Set(selectedIds || []);
    if (!tags.length) {
      box.innerHTML = `<p class="muted">No hay etiquetas todavía. Creá una abajo o en ${window.ViewerIcons.icon("settings")}.</p>`;
      return;
    }
    box.innerHTML = tags
      .map((t) => {
        const id = escapeHtml(t.id);
        const on = selected.has(t.id) ? " checked" : "";
        const extra = t.role === "kind" ? " · tipo" : t.examen ? ` · examen: ${escapeHtml(t.examen)}` : "";
        return `<label class="mark-tag-check"><input type="checkbox" value="${id}"${on} /><span>${escapeHtml(
          t.label || t.name
        )}${extra}</span></label>`;
      })
      .join("");
  }

  function onRangeFieldInput(input, { commit = false } = {}) {
    const max = state.maxPages;
    const i = Number(input.dataset.i);
    const k = Number(input.dataset.k);
    if (!Number.isFinite(i) || !Number.isFinite(k) || !state.markRanges[i]) return;
    let v = Number(input.value);
    if (!Number.isFinite(v)) return;
    // While typing in a number field, only keep absolute bounds; do not
    // force from≤to yet (typing "38" passes through "3").
    const isSlider = input.type === "range";
    v = Math.max(1, Math.min(max, Math.round(v)));
    if (commit || isSlider) {
      if (k === 0) v = Math.min(v, state.markRanges[i][1]);
      else v = Math.max(v, state.markRanges[i][0]);
    }
    state.markRanges[i][k] = v;
    if (commit || isSlider) input.value = String(v);
    const row = input.closest(".mark-range-row");
    if (!row) return;
    row.querySelectorAll(`input[data-k="${k}"]`).forEach((el) => {
      if (el !== input) el.value = String(v);
    });
  }

  function renderMarkRanges() {
    const els = ensureEls();
    if (!els.markRanges) return;
    const max = state.maxPages;
    const full = els.markFull && els.markFull.checked;
    els.markRanges.hidden = Boolean(full);
    const addBtn = document.getElementById("mark-add-range");
    if (addBtn) addBtn.hidden = Boolean(full);
    if (full) {
      els.markRanges.innerHTML = "";
      return;
    }
    els.markRanges.innerHTML = "";
    state.markRanges.forEach((range, idx) => {
      const row = document.createElement("div");
      row.className = "mark-range-row";
      row.dataset.i = String(idx);
      row.innerHTML = `
        <div class="mark-bound">
          <span class="mark-bound-label">Desde</span>
          <input class="mark-bound-num" type="number" min="1" max="${max}" data-i="${idx}" data-k="0" value="${range[0]}">
          <input class="mark-bound-range" type="range" min="1" max="${max}" data-i="${idx}" data-k="0" value="${range[0]}">
        </div>
        <div class="mark-bound">
          <span class="mark-bound-label">Hasta</span>
          <input class="mark-bound-num" type="number" min="1" max="${max}" data-i="${idx}" data-k="1" value="${range[1]}">
          <input class="mark-bound-range" type="range" min="1" max="${max}" data-i="${idx}" data-k="1" value="${range[1]}">
        </div>
        <button type="button" class="ann-btn-secondary mark-range-remove" data-i="${idx}" title="Quitar rango" ${
        state.markRanges.length <= 1 ? "disabled" : ""
      }>−</button>`;
      els.markRanges.appendChild(row);
    });
    els.markRanges.querySelectorAll("input").forEach((input) => {
      const isSlider = input.type === "range";
      input.addEventListener("input", () => onRangeFieldInput(input, { commit: isSlider }));
      input.addEventListener("change", () => onRangeFieldInput(input, { commit: true }));
      input.addEventListener("blur", () => onRangeFieldInput(input, { commit: true }));
    });
    els.markRanges.querySelectorAll(".mark-range-remove").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.i);
        if (state.markRanges.length <= 1) return;
        state.markRanges.splice(i, 1);
        renderMarkRanges();
      });
    });
  }

  async function submitMark(ev) {
    if (ev) ev.preventDefault();
    const els = ensureEls();
    const ctx = currentMdContext();
    if (!ctx || !ctx.path.endsWith(".md")) {
      if (els.markHint) {
        els.markHint.hidden = false;
        els.markHint.textContent = "Solo se puede marcar contenido en archivos .md.";
      }
      return;
    }
    await loadStore(ctx.repoId);
    const full = Boolean(els.markFull && els.markFull.checked);
    const tagIds = checkedTagIds();
    const newName = (els.markTagNew && els.markTagNew.value.trim()) || "";
    if (newName) {
      const id = newName
        .toLowerCase()
        .replace(/[^\w\-]+/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "");
      const existing = (state.store.tags || []).find((t) => t.id === id || t.name === newName);
      if (!existing) {
        state.store.tags.push({ id, name: newName, label: newName, examen: null, role: "custom" });
      }
      const nid = existing ? existing.id : id;
      if (!tagIds.includes(nid)) tagIds.push(nid);
    }
    if (!tagIds.length) {
      if (els.markHint) {
        els.markHint.hidden = false;
        els.markHint.textContent = "Elegí una o más etiquetas, o creá una.";
      }
      return;
    }
    const ranges = full
      ? []
      : state.markRanges.map(([a, b]) => [Math.min(a, b), Math.max(a, b)]);
    if (!state.store.assignments) state.store.assignments = [];
    tagIds.forEach((tagId) => {
      const next = {
        id: crypto.randomUUID ? crypto.randomUUID() : `a-${Date.now()}-${tagId}`,
        tag_id: tagId,
        path: ctx.path,
        full,
        ranges,
      };
      const idx = state.store.assignments.findIndex(
        (a) => a.path === ctx.path && a.tag_id === tagId
      );
      if (idx >= 0) {
        next.id = state.store.assignments[idx].id || next.id;
        state.store.assignments[idx] = next;
      } else {
        state.store.assignments.push(next);
      }
    });
    await saveStore(ctx.repoId, state.store);
    closeMark();
  }

  async function openSettings() {
    const ctx = currentMdContext();
    const repoId = (ctx && ctx.repoId) || (window.UbaViewer && window.UbaViewer.getRepoId && window.UbaViewer.getRepoId());
    const els = ensureEls();
    if (!els.settingsOverlay || !repoId) return;
    if (els.settingsDarkTheme) els.settingsDarkTheme.checked = isDarkTheme();
    await loadStore(repoId);
    renderSettingsTags();
    els.settingsOverlay.hidden = false;
    setSettingsTab("general");
  }

  function renderSettingsTags() {
    const els = ensureEls();
    if (!els.settingsTagsList) return;
    const tags = (state.store && state.store.tags) || [];
    if (!tags.length) {
      els.settingsTagsList.innerHTML = '<p class="muted">No hay etiquetas todavía.</p>';
      return;
    }
    els.settingsTagsList.innerHTML = "";
    tags.forEach((t) => {
      const row = document.createElement("div");
      row.className = "settings-tag-row";
      const asnCount = ((state.store && state.store.assignments) || []).filter(
        (a) => a.tag_id === t.id
      ).length;
      row.innerHTML = `
        <div>
          <strong>${escapeHtml(t.label || t.name)}</strong>
          <div class="muted"><code>${escapeHtml(t.id)}</code> · ${asnCount} fragmento(s)${
        t.examen ? ` · examen: ${escapeHtml(t.examen)}` : ""
      }</div>
        </div>
        <div class="settings-tag-actions">
          <button type="button" class="ann-btn-secondary" data-act="edit">Editar</button>
          <button type="button" class="ann-btn-secondary todo-inline-danger" data-act="del">Borrar</button>
        </div>`;
      row.querySelector('[data-act="edit"]').addEventListener("click", () => {
        if (els.settingsTagName) els.settingsTagName.value = t.name;
        if (els.settingsTagLabel) els.settingsTagLabel.value = t.label || t.name;
        if (els.settingsTagExamen) els.settingsTagExamen.value = t.examen || "";
        els.settingsTagName.dataset.editId = t.id;
      });
      row.querySelector('[data-act="del"]').addEventListener("click", async () => {
        if (!confirm(`¿Borrar etiqueta «${t.label || t.name}» y sus asignaciones?`)) return;
        state.store.tags = state.store.tags.filter((x) => x.id !== t.id);
        state.store.assignments = state.store.assignments.filter((a) => a.tag_id !== t.id);
        await saveStore(state.repoId, state.store);
        renderSettingsTags();
        refreshSearchFilters();
      });
      els.settingsTagsList.appendChild(row);
    });
  }

  async function saveSettingsTag(ev) {
    if (ev) ev.preventDefault();
    const els = ensureEls();
    const name = (els.settingsTagName && els.settingsTagName.value.trim()) || "";
    if (!name) return;
    const label = (els.settingsTagLabel && els.settingsTagLabel.value.trim()) || name;
    const examen = (els.settingsTagExamen && els.settingsTagExamen.value.trim()) || null;
    const editId = els.settingsTagName.dataset.editId || "";
    const id = editId || name.toLowerCase().replace(/[^\w\-]+/g, "_").replace(/_+/g, "_");
    const idx = (state.store.tags || []).findIndex((t) => t.id === editId || t.id === id);
    const tag = { id, name, label, examen };
    if (idx >= 0) state.store.tags[idx] = tag;
    else state.store.tags.push(tag);
    await saveStore(state.repoId, state.store);
    els.settingsTagName.value = "";
    els.settingsTagLabel.value = "";
    els.settingsTagExamen.value = "";
    delete els.settingsTagName.dataset.editId;
    renderSettingsTags();
    refreshSearchFilters();
  }

  async function refreshSearchFilters() {
    const els = ensureEls();
    if (!els.searchTagFilters) return;
    const repoId =
      (window.UbaViewer && window.UbaViewer.getRepoId && window.UbaViewer.getRepoId()) ||
      state.repoId;
    if (!repoId) {
      els.searchTagFilters.innerHTML = "";
      return;
    }
    try {
      await loadStore(repoId);
    } catch {
      els.searchTagFilters.innerHTML = "";
      return;
    }
    const tags = state.store.tags || [];
    if (!tags.length) {
      els.searchTagFilters.innerHTML = '<p class="muted">Sin etiquetas.</p>';
      return;
    }
    els.searchTagFilters.innerHTML = `<div class="search-tag-label">Filtrar por etiqueta</div>`;
    const wrap = document.createElement("div");
    wrap.className = "search-tag-chips";
    tags.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "search-tag-chip" + (state.filterTags.has(t.id) ? " is-on" : "");
      btn.textContent = t.label || t.name;
      btn.addEventListener("click", () => {
        if (state.filterTags.has(t.id)) state.filterTags.delete(t.id);
        else state.filterTags.add(t.id);
        refreshSearchFilters();
        if (window.UbaViewer && window.UbaViewer.rerunSearch) window.UbaViewer.rerunSearch();
      });
      wrap.appendChild(btn);
    });
    els.searchTagFilters.appendChild(wrap);
  }

  function selectedFilterTags() {
    return [...state.filterTags];
  }

  function bindUi() {
    const els = ensureEls();
    setDarkTheme(isDarkTheme());
    if (els.settingsDarkTheme) {
      els.settingsDarkTheme.addEventListener("change", () => {
        setDarkTheme(els.settingsDarkTheme.checked);
      });
    }
    if (els.markForm) els.markForm.addEventListener("submit", submitMark);
    const addBtn = document.getElementById("mark-add-range");
    if (addBtn) {
      addBtn.addEventListener("click", () => {
        state.markRanges.push([1, state.maxPages]);
        renderMarkRanges();
      });
    }
    if (els.markFull) {
      els.markFull.addEventListener("change", renderMarkRanges);
    }
    const markCancel = document.getElementById("mark-cancel");
    if (markCancel) markCancel.addEventListener("click", closeMark);
    if (els.markOverlay) {
      els.markOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.markOverlay) closeMark();
      });
    }
    const settingsForm = document.getElementById("settings-tag-form");
    if (settingsForm) settingsForm.addEventListener("submit", saveSettingsTag);
    const settingsClose = document.getElementById("settings-close");
    if (settingsClose) settingsClose.addEventListener("click", closeSettings);
    if (els.settingsOverlay) {
      els.settingsOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.settingsOverlay) closeSettings();
      });
      els.settingsOverlay.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          setSettingsTab(btn.dataset.tab);
          if (btn.dataset.tab === "prompts") loadSettingsPrompts();
        });
      });
    }
  }

  window.ContentTags = {
    openMarkPopup,
    openSettings,
    closeMark,
    closeSettings,
    refreshSearchFilters,
    selectedFilterTags,
    loadStore,
    bindUi,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUi);
  } else {
    bindUi();
  }
})();
