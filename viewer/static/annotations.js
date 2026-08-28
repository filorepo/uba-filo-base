/* global marked, renderMathInElement */

(() => {
  "use strict";

  const CONTEXT_CHARS = 40;
  const HOVER_DELAY = 180;
  const POPUPS_KEY = "uba-viewer-ann-popups";

  const state = {
    repoId: null,
    path: null,
    reader: null,
    annotations: [],
    pending: null,
    editingId: null,
    hoverTimer: null,
    hoverId: null,
    prompts: [],
    generatedMd: "",
    popupsEnabled: true,
  };

  const els = {
    menu: document.getElementById("ann-menu"),
    highlightBtn: document.getElementById("ann-highlight"),
    commentBtn: document.getElementById("ann-comment"),
    editBtn: document.getElementById("ann-edit"),
    editOverlay: document.getElementById("ann-edit-overlay"),
    editInput: document.getElementById("ann-edit-input"),
    editSave: document.getElementById("ann-edit-save"),
    editCancel: document.getElementById("ann-edit-cancel"),
    generateBtn: document.getElementById("ann-generate"),
    generateMenu: document.getElementById("ann-generate-menu"),
    generateOverlay: document.getElementById("ann-generate-overlay"),
    generateTitle: document.getElementById("ann-generate-title"),
    generateHint: document.getElementById("ann-generate-hint"),
    generateBody: document.getElementById("ann-generate-body"),
    generateClose: document.getElementById("ann-generate-close"),
    generateCloseBtn: document.getElementById("ann-generate-close-btn"),
    generateCopy: document.getElementById("ann-generate-copy"),
    generateAsComment: document.getElementById("ann-generate-as-comment"),
    removeBtn: document.getElementById("ann-remove"),
    overlay: document.getElementById("ann-comment-overlay"),
    input: document.getElementById("ann-comment-input"),
    saveBtn: document.getElementById("ann-comment-save"),
    cancelBtn: document.getElementById("ann-comment-cancel"),
    deleteBtn: document.getElementById("ann-comment-delete"),
    hover: document.getElementById("ann-hover"),
    hoverBody: document.getElementById("ann-hover-body"),
    hoverEdit: document.getElementById("ann-hover-edit"),
    hoverDelete: document.getElementById("ann-hover-delete"),
  };

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isUi(el) {
    if (!el || !el.closest) return false;
    return Boolean(
      el.closest("#ann-menu, #ann-hover, #ann-comment-overlay, #ann-edit-overlay, #ann-generate-menu, #ann-generate-overlay")
    );
  }

  async function api(url, opts) {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || res.statusText || "request failed");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function annUrl() {
    return `/api/annotations?repo=${encodeURIComponent(state.repoId)}&path=${encodeURIComponent(state.path)}`;
  }

  function buildTextMap(root) {
    const nodes = [];
    let text = "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = node.nodeValue || "";
      nodes.push({ node, start: text.length, end: text.length + value.length });
      text += value;
    }
    return { text, nodes };
  }

  function pointToOffset(map, container, offset) {
    if (!container) return null;
    if (container.nodeType === Node.TEXT_NODE) {
      const entry = map.nodes.find((n) => n.node === container);
      if (!entry) return null;
      const len = container.nodeValue ? container.nodeValue.length : 0;
      return entry.start + Math.max(0, Math.min(offset, len));
    }
    const kids = container.childNodes;
    if (offset >= kids.length) {
      let last = null;
      for (let i = 0; i < map.nodes.length; i += 1) {
        if (container.contains(map.nodes[i].node)) last = map.nodes[i];
      }
      if (last) return last.end;
      for (let i = 0; i < map.nodes.length; i += 1) {
        if (container.compareDocumentPosition(map.nodes[i].node) & Node.DOCUMENT_POSITION_FOLLOWING) {
          return map.nodes[i].start;
        }
      }
      return map.text.length;
    }
    if (offset <= 0) {
      for (let i = 0; i < map.nodes.length; i += 1) {
        const n = map.nodes[i];
        if (container === n.node.parentNode || container.contains(n.node)) return n.start;
      }
    }
    const child = kids[offset];
    if (!child) return null;
    if (child.nodeType === Node.TEXT_NODE) {
      const entry = map.nodes.find((n) => n.node === child);
      return entry ? entry.start : null;
    }
    for (let i = 0; i < map.nodes.length; i += 1) {
      const n = map.nodes[i];
      if (child === n.node || (child.contains && child.contains(n.node))) return n.start;
      if (child.compareDocumentPosition(n.node) & Node.DOCUMENT_POSITION_FOLLOWING) return n.start;
    }
    return map.text.length;
  }

  function captureRange(root, range) {
    if (!root || !range || range.collapsed) return null;
    if (!root.contains(range.commonAncestorContainer) && range.commonAncestorContainer !== root) {
      return null;
    }
    const map = buildTextMap(root);
    const start = pointToOffset(map, range.startContainer, range.startOffset);
    const end = pointToOffset(map, range.endContainer, range.endOffset);
    if (start == null || end == null) return null;
    const a = Math.min(start, end);
    const b = Math.max(start, end);
    if (a >= b) return null;
    const quote = map.text.slice(a, b);
    if (!quote.trim()) return null;
    return {
      quote,
      prefix: map.text.slice(Math.max(0, a - CONTEXT_CHARS), a),
      suffix: map.text.slice(b, Math.min(map.text.length, b + CONTEXT_CHARS)),
    };
  }

  function findQuoteOffset(text, quote, prefix, suffix) {
    if (!quote) return null;
    const hits = [];
    let from = 0;
    while (from <= text.length) {
      const i = text.indexOf(quote, from);
      if (i < 0) break;
      hits.push(i);
      from = i + 1;
    }
    if (!hits.length) return null;
    if (hits.length === 1) return hits[0];
    let best = hits[0];
    let bestScore = -1;
    hits.forEach((i) => {
      let score = 0;
      const before = text.slice(Math.max(0, i - (prefix || "").length), i);
      const after = text.slice(i + quote.length, i + quote.length + (suffix || "").length);
      if (prefix && before === prefix) score += 3;
      else if (prefix && before.endsWith(prefix.slice(-16))) score += 1;
      if (suffix && after === suffix) score += 3;
      else if (suffix && after.startsWith(suffix.slice(0, 16))) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  }

  function wrapOffsets(root, start, end, className, id) {
    const map = buildTextMap(root);
    if (start < 0 || end > map.text.length || start >= end) return false;
    const ops = [];
    map.nodes.forEach((entry) => {
      const a = Math.max(start, entry.start);
      const b = Math.min(end, entry.end);
      if (a < b) {
        ops.push({
          node: entry.node,
          start: a - entry.start,
          end: b - entry.start,
        });
      }
    });
    if (!ops.length) return false;
    for (let i = ops.length - 1; i >= 0; i -= 1) {
      const op = ops[i];
      const node = op.node;
      if (!node.parentNode || !node.nodeValue) continue;
      if (op.end < node.nodeValue.length) node.splitText(op.end);
      const mid = op.start > 0 ? node.splitText(op.start) : node;
      const mark = document.createElement("mark");
      mark.className = className;
      mark.dataset.annId = id;
      mid.parentNode.insertBefore(mark, mid);
      mark.appendChild(mid);
    }
    return true;
  }

  function classFor(ann) {
    return ann.type === "comment" ? "md-ann-comment" : "md-ann-highlight";
  }

  function applyOne(reader, ann) {
    if (!ann || !ann.quote || !ann.id) return;
    const map = buildTextMap(reader);
    const start = findQuoteOffset(map.text, ann.quote, ann.prefix, ann.suffix);
    if (start == null) return;
    wrapOffsets(reader, start, start + ann.quote.length, classFor(ann), ann.id);
  }

  function applyAll(reader, annotations) {
    (annotations || []).forEach((ann) => applyOne(reader, ann));
  }

  function unwrapId(reader, id) {
    if (!reader || !id) return;
    reader.querySelectorAll("mark[data-ann-id]").forEach((mark) => {
      if (mark.dataset.annId !== id) return;
      const parent = mark.parentNode;
      if (!parent) return;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
      parent.normalize();
    });
  }

  function matchingHighlight(sel) {
    return state.annotations.find(
      (a) =>
        a.type === "highlight" &&
        a.quote === sel.quote &&
        a.prefix === sel.prefix &&
        a.suffix === sel.suffix
    );
  }

  function hideGenerateMenu() {
    if (els.generateMenu) els.generateMenu.hidden = true;
  }

  function hideMenu() {
    if (!els.menu) return;
    els.menu.hidden = true;
    hideGenerateMenu();
  }

  function placeFixed(el, rangeOrMark) {
    let rect;
    if (rangeOrMark.getClientRects) {
      const rects = rangeOrMark.getClientRects();
      rect = rects[rects.length - 1] || rangeOrMark.getBoundingClientRect();
    } else {
      rect = rangeOrMark.getBoundingClientRect();
    }
    el.hidden = false;
    const pad = 8;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    // Keep clear of the viewport scrollbar (it paints over fixed popups).
    let rightBound = window.innerWidth - pad;
    let bottomBound = window.innerHeight - pad;
    const vp = document.getElementById("viewport");
    if (vp) {
      const vr = vp.getBoundingClientRect();
      // Overlay scrollbars (macOS) still cover content; reserve a gutter when scrollable.
      const gutter = vp.scrollHeight > vp.clientHeight + 1 ? 14 : 0;
      rightBound = Math.min(rightBound, vr.left + vp.clientWidth - pad - gutter);
      bottomBound = Math.min(bottomBound, vr.top + vp.clientHeight - pad);
    }
    let top = rect.bottom + pad;
    let left = rect.left;
    if (left + w > rightBound) left = rightBound - w;
    if (top + h > bottomBound) top = rect.top - h - pad;
    if (left < pad) left = pad;
    if (top < pad) top = pad;
    el.style.top = `${Math.round(top)}px`;
    el.style.left = `${Math.round(left)}px`;
  }

  function currentSelection() {
    if (!state.reader) return null;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!state.reader.contains(range.commonAncestorContainer) && range.commonAncestorContainer !== state.reader) {
      return null;
    }
    const captured = captureRange(state.reader, range);
    if (!captured) return null;
    return { range, ...captured };
  }

  function showMenuForSelection() {
    if (!els.menu || !state.reader) return;
    if (els.overlay && !els.overlay.hidden) return;
    if (els.generateOverlay && !els.generateOverlay.hidden) return;
    const captured = currentSelection();
    if (!captured) {
      hideMenu();
      state.pending = null;
      return;
    }
    state.pending = captured;
    const existing = matchingHighlight(captured);
    if (els.removeBtn) els.removeBtn.hidden = !existing;
    if (els.highlightBtn) els.highlightBtn.hidden = Boolean(existing);
    if (els.generateBtn) els.generateBtn.hidden = state.prompts.length === 0;
    hideGenerateMenu();
    placeFixed(els.menu, captured.range);
  }

  function hideHover() {
    clearTimeout(state.hoverTimer);
    state.hoverTimer = null;
    state.hoverId = null;
    if (els.hover) els.hover.hidden = true;
  }

  function commentById(id) {
    return state.annotations.find((a) => a.id === id && a.type === "comment");
  }

  function stripMdFences(text) {
    let raw = String(text || "").trim();
    if (!raw.startsWith("```")) return raw;
    const lines = raw.split("\n");
    if (lines[0].startsWith("```")) lines.shift();
    if (lines.length && lines[lines.length - 1].trim() === "```") lines.pop();
    return lines.join("\n").trim();
  }

  function renderMarkdownHtml(text) {
    const raw = stripMdFences(text);
    if (!raw) return "<p class=\"muted\">(sin texto)</p>";
    if (typeof marked !== "undefined" && typeof marked.parse === "function") {
      return marked.parse(raw);
    }
    return `<p>${escapeHtml(raw).replace(/\n/g, "<br>")}</p>`;
  }

  function showHover(mark) {
    if (!state.popupsEnabled) return;
    const ann = commentById(mark.dataset.annId);
    if (!ann || !els.hover || !els.hoverBody) return;
    state.hoverId = ann.id;
    const wrap = document.createElement("div");
    wrap.className = "reader";
    wrap.innerHTML = renderMarkdownHtml(ann.comment);
    // Comments are rendered after the main reader, so they need their own
    // KaTeX pass. Otherwise valid inline math such as $\\Rightarrow$ remains
    // visible as its TeX source in the annotation popup.
    if (typeof renderMathInElement === "function") {
      renderMathInElement(wrap, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true },
        ],
        throwOnError: false,
      });
    }
    els.hoverBody.replaceChildren(wrap);
    placeFixed(els.hover, mark);
  }

  function readPopupsPref() {
    try {
      const raw = localStorage.getItem(POPUPS_KEY);
      if (raw === "0" || raw === "false") return false;
      if (raw === "1" || raw === "true") return true;
    } catch {
      /* ignore */
    }
    return true;
  }

  function syncPopupsIndicator() {
    const badge = document.getElementById("ann-popups-off");
    if (!badge) return;
    const off = !state.popupsEnabled;
    badge.hidden = !off;
    badge.setAttribute("aria-pressed", off ? "true" : "false");
    document.body.classList.toggle("ann-popups-off", off);
  }

  function setPopupsEnabled(on) {
    state.popupsEnabled = Boolean(on);
    try {
      localStorage.setItem(POPUPS_KEY, state.popupsEnabled ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (!state.popupsEnabled) hideHover();
    syncPopupsIndicator();
    return state.popupsEnabled;
  }

  function togglePopups() {
    return setPopupsEnabled(!state.popupsEnabled);
  }

  function arePopupsEnabled() {
    return state.popupsEnabled;
  }

  function scheduleHideHover(next) {
    clearTimeout(state.hoverTimer);
    state.hoverTimer = setTimeout(() => {
      if (next && (next.closest("#ann-hover") || next.closest("mark.md-ann-comment"))) return;
      hideHover();
    }, HOVER_DELAY);
  }

  function closeCommentDialog() {
    state.editingId = null;
    if (els.overlay) els.overlay.hidden = true;
    if (els.input) els.input.value = "";
    if (els.deleteBtn) els.deleteBtn.hidden = true;
  }

  function closeEditDialog() {
    if (els.editOverlay) els.editOverlay.hidden = true;
    if (els.editInput) els.editInput.value = "";
  }

  function openEditDialog() {
    const pending = state.pending;
    if (!pending || !els.editOverlay || !els.editInput) return;
    hideMenu();
    hideHover();
    els.editInput.value = pending.quote;
    els.editOverlay.hidden = false;
    els.editInput.focus();
    els.editInput.select();
  }

  async function saveSelectedText() {
    const pending = state.pending;
    if (!pending || !state.repoId || !state.path || !els.editInput) return;
    const replacement = els.editInput.value;
    if (els.editSave) els.editSave.disabled = true;
    try {
      await api("/api/edit-md", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: state.repoId,
          path: state.path,
          quote: pending.quote,
          prefix: pending.prefix,
          suffix: pending.suffix,
          replacement,
        }),
      });
      window.getSelection()?.removeAllRanges();
      closeEditDialog();
      if (window.UbaViewer && typeof window.UbaViewer.navigate === "function") {
        await window.UbaViewer.navigate(state.repoId, state.path);
      }
    } catch (err) {
      window.alert(err.message || "No se pudo guardar el cambio.");
    } finally {
      if (els.editSave) els.editSave.disabled = false;
    }
  }

  function fillGenerateMenu() {
    if (!els.generateMenu) return;
    els.generateMenu.innerHTML = "";
    state.prompts.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "menuitem");
      btn.textContent = item.title;
      btn.addEventListener("click", () => runGenerate(item.id, item.title));
      els.generateMenu.appendChild(btn);
    });
  }

  function showGenerateMenu() {
    if (!els.generateMenu || !els.generateBtn || state.prompts.length === 0) return;
    fillGenerateMenu();
    const rect = els.generateBtn.getBoundingClientRect();
    els.generateMenu.hidden = false;
    const pad = 8;
    const w = els.generateMenu.offsetWidth;
    const h = els.generateMenu.offsetHeight;
    let top = rect.bottom + 4;
    let left = rect.left;
    if (left + w > window.innerWidth - pad) left = window.innerWidth - w - pad;
    if (top + h > window.innerHeight - pad) top = rect.top - h - 4;
    if (left < pad) left = pad;
    if (top < pad) top = pad;
    els.generateMenu.style.top = `${Math.round(top)}px`;
    els.generateMenu.style.left = `${Math.round(left)}px`;
  }

  function setGenerateActions(visible) {
    const hide = !visible;
    if (els.generateCopy) els.generateCopy.hidden = hide;
    if (els.generateAsComment) els.generateAsComment.hidden = hide;
  }

  function closeGenerateOverlay() {
    state.generatedMd = "";
    if (els.generateOverlay) els.generateOverlay.hidden = true;
    if (els.generateBody) {
      els.generateBody.innerHTML = "";
      els.generateBody.className = "ann-generate-body";
    }
    setGenerateActions(false);
  }

  function openGenerateOverlay(title) {
    hideMenu();
    hideHover();
    if (!els.generateOverlay || !els.generateBody) return;
    if (els.generateTitle) els.generateTitle.textContent = title || "Generar";
    if (els.generateHint) els.generateHint.textContent = "Preparando una nota a partir de la selección…";
    els.generateBody.className = "ann-generate-body loading";
    els.generateBody.innerHTML = '<span class="ann-loading" aria-hidden="true"></span><span>Generando nota…</span>';
    setGenerateActions(false);
    state.generatedMd = "";
    els.generateOverlay.hidden = false;
  }

  async function runGenerate(itemId, title) {
    const pending = state.pending;
    if (!pending || !state.repoId) return;
    openGenerateOverlay(title);
    try {
      const data = await api("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: state.repoId,
          id: itemId,
          selection: pending.quote,
          path: state.path || "",
        }),
      });
      const md = stripMdFences(data.markdown || "");
      state.generatedMd = md;
      if (els.generateHint) {
        const src = String(data.source_label || "").trim();
        els.generateHint.textContent = src
          ? `Nota sobre ${src}. Copiá o agregalo como comentario.`
          : "Markdown generado a partir del texto seleccionado. Copiá o agregalo como comentario.";
      }
      els.generateBody.className = "ann-generate-body";
      const input = document.createElement("textarea");
      input.className = "ann-generate-input";
      input.rows = 16;
      input.value = md;
      input.setAttribute("aria-label", "Markdown generado, editable");
      input.addEventListener("input", () => {
        state.generatedMd = input.value;
      });
      els.generateBody.replaceChildren(input);
      setGenerateActions(Boolean(md));
    } catch (err) {
      els.generateBody.className = "ann-generate-body error";
      els.generateBody.textContent = err.message || "No se pudo generar.";
      if (els.generateHint) els.generateHint.textContent = "";
      setGenerateActions(false);
    }
  }

  async function copyGenerated() {
    const input = els.generateBody && els.generateBody.querySelector(".ann-generate-input");
    const text = input ? input.value : state.generatedMd || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (els.generateHint) els.generateHint.textContent = "Markdown copiado al portapapeles.";
    } catch {
      window.alert("No se pudo copiar. Seleccioná el texto a mano.");
    }
  }

  async function addGeneratedAsComment() {
    const input = els.generateBody && els.generateBody.querySelector(".ann-generate-input");
    const text = (input ? input.value : state.generatedMd || "").trim();
    const pending = state.pending;
    if (!text) return;
    if (!pending || !state.reader) {
      window.alert("No hay una selección asociada. Volvé a generar sobre el texto.");
      return;
    }
    const comment = text;
    const ann = {
      id: uid(),
      type: "comment",
      quote: pending.quote,
      prefix: pending.prefix,
      suffix: pending.suffix,
      comment,
      created: nowIso(),
      updated: nowIso(),
    };
    applyOne(state.reader, ann);
    state.annotations.push(ann);
    try {
      await persist();
      window.getSelection()?.removeAllRanges();
      closeGenerateOverlay();
    } catch (err) {
      state.annotations = state.annotations.filter((a) => a.id !== ann.id);
      unwrapId(state.reader, ann.id);
      window.alert(err.message || "No se pudo guardar el comentario.");
    }
  }

  async function loadPrompts(repoId) {
    state.prompts = [];
    if (!repoId || repoId === "base") return;
    try {
      const data = await api(`/api/generate-prompts?repo=${encodeURIComponent(repoId)}`);
      const items = Array.isArray(data.items) ? data.items : [];
      state.prompts = items
        .filter((it) => it && it.id && it.title)
        .slice(0, 5)
        .map((it) => ({ id: String(it.id), title: String(it.title) }));
    } catch {
      state.prompts = [];
    }
  }

  function openCommentDialog(existing) {
    hideMenu();
    hideHover();
    if (!els.overlay || !els.input) return;
    state.editingId = existing ? existing.id : null;
    els.input.value = existing && existing.comment ? existing.comment : "";
    if (els.deleteBtn) els.deleteBtn.hidden = !existing;
    els.overlay.hidden = false;
    els.input.focus();
  }

  async function persist() {
    const data = await api(annUrl(), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ annotations: state.annotations }),
    });
    state.annotations = data.annotations || state.annotations;
  }

  async function addHighlight() {
    const pending = state.pending;
    if (!pending || !state.reader) return;
    if (matchingHighlight(pending)) {
      hideMenu();
      return;
    }
    const ann = {
      id: uid(),
      type: "highlight",
      quote: pending.quote,
      prefix: pending.prefix,
      suffix: pending.suffix,
      created: nowIso(),
      updated: nowIso(),
    };
    applyOne(state.reader, ann);
    state.annotations.push(ann);
    hideMenu();
    window.getSelection()?.removeAllRanges();
    try {
      await persist();
    } catch (err) {
      state.annotations = state.annotations.filter((a) => a.id !== ann.id);
      unwrapId(state.reader, ann.id);
      window.alert(err.message || "No se pudo guardar el resaltado.");
    }
  }

  async function removeHighlight() {
    const pending = state.pending;
    if (!pending) return;
    const existing = matchingHighlight(pending);
    if (!existing) return;
    unwrapId(state.reader, existing.id);
    state.annotations = state.annotations.filter((a) => a.id !== existing.id);
    hideMenu();
    window.getSelection()?.removeAllRanges();
    try {
      await persist();
    } catch (err) {
      state.annotations.push(existing);
      if (state.reader) applyOne(state.reader, existing);
      window.alert(err.message || "No se pudo quitar el resaltado.");
    }
  }

  async function saveComment() {
    if (!state.reader) return;
    const text = (els.input && els.input.value) || "";
    if (state.editingId) {
      const ann = commentById(state.editingId);
      if (!ann) {
        closeCommentDialog();
        return;
      }
      const prev = ann.comment;
      ann.comment = text;
      ann.updated = nowIso();
      closeCommentDialog();
      try {
        await persist();
      } catch (err) {
        ann.comment = prev;
        window.alert(err.message || "No se pudo guardar el comentario.");
      }
      return;
    }
    const pending = state.pending;
    if (!pending) {
      closeCommentDialog();
      return;
    }
    const ann = {
      id: uid(),
      type: "comment",
      quote: pending.quote,
      prefix: pending.prefix,
      suffix: pending.suffix,
      comment: text,
      created: nowIso(),
      updated: nowIso(),
    };
    applyOne(state.reader, ann);
    state.annotations.push(ann);
    closeCommentDialog();
    window.getSelection()?.removeAllRanges();
    try {
      await persist();
    } catch (err) {
      state.annotations = state.annotations.filter((a) => a.id !== ann.id);
      unwrapId(state.reader, ann.id);
      window.alert(err.message || "No se pudo guardar el comentario.");
    }
  }

  async function deleteComment(id) {
    const ann = commentById(id);
    if (!ann || !state.reader) return;
    unwrapId(state.reader, ann.id);
    state.annotations = state.annotations.filter((a) => a.id !== ann.id);
    closeCommentDialog();
    hideHover();
    try {
      await persist();
    } catch (err) {
      state.annotations.push(ann);
      applyOne(state.reader, ann);
      window.alert(err.message || "No se pudo borrar el comentario.");
    }
  }

  function detach() {
    hideMenu();
    hideHover();
    closeCommentDialog();
    closeGenerateOverlay();
    state.repoId = null;
    state.path = null;
    state.reader = null;
    state.annotations = [];
    state.pending = null;
    state.prompts = [];
  }

  async function attach({ repoId, path, reader }) {
    detach();
    if (!reader || !repoId || !path) return;
    state.repoId = repoId;
    state.path = path;
    state.reader = reader;
    await loadPrompts(repoId);
    try {
      const data = await api(annUrl());
      if (state.reader !== reader) return;
      state.annotations = data.annotations || [];
      applyAll(reader, state.annotations);
    } catch {
      state.annotations = [];
    }
  }

  function onMouseUp(ev) {
    if (!state.reader) return;
    if (isUi(ev.target)) return;
    setTimeout(showMenuForSelection, 0);
  }

  function onKeyUp(ev) {
    if (!state.reader) return;
    if (ev.key === "Escape") return;
    if (ev.shiftKey || ev.key.startsWith("Arrow")) showMenuForSelection();
  }

  function bind() {
    if (els.menu) {
      els.menu.addEventListener("mousedown", (ev) => ev.preventDefault());
    }
    if (els.generateMenu) {
      els.generateMenu.addEventListener("mousedown", (ev) => ev.preventDefault());
    }
    if (els.highlightBtn) els.highlightBtn.addEventListener("click", () => addHighlight());
    if (els.removeBtn) els.removeBtn.addEventListener("click", () => removeHighlight());
    if (els.generateBtn) {
      els.generateBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!state.pending || state.prompts.length === 0) return;
        if (els.generateMenu && !els.generateMenu.hidden) hideGenerateMenu();
        else showGenerateMenu();
      });
    }
    if (els.generateClose) els.generateClose.addEventListener("click", () => closeGenerateOverlay());
    if (els.generateCloseBtn) els.generateCloseBtn.addEventListener("click", () => closeGenerateOverlay());
    if (els.generateCopy) els.generateCopy.addEventListener("click", () => copyGenerated());
    if (els.generateAsComment) {
      els.generateAsComment.addEventListener("click", () => addGeneratedAsComment());
    }
    if (els.generateOverlay) {
      els.generateOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.generateOverlay) closeGenerateOverlay();
      });
    }
    if (els.commentBtn) {
      els.commentBtn.addEventListener("click", () => {
        if (!state.pending) return;
        openCommentDialog(null);
      });
    }
    if (els.editBtn) els.editBtn.addEventListener("click", () => openEditDialog());
    if (els.editSave) els.editSave.addEventListener("click", () => saveSelectedText());
    if (els.editCancel) els.editCancel.addEventListener("click", () => closeEditDialog());
    if (els.editOverlay) {
      els.editOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.editOverlay) closeEditDialog();
      });
    }
    if (els.editInput) {
      els.editInput.addEventListener("keydown", (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
          ev.preventDefault();
          saveSelectedText();
        }
      });
    }
    if (els.saveBtn) els.saveBtn.addEventListener("click", () => saveComment());
    if (els.cancelBtn) els.cancelBtn.addEventListener("click", () => closeCommentDialog());
    if (els.deleteBtn) {
      els.deleteBtn.addEventListener("click", () => {
        if (state.editingId) deleteComment(state.editingId);
      });
    }
    if (els.overlay) {
      els.overlay.addEventListener("click", (ev) => {
        if (ev.target === els.overlay) closeCommentDialog();
      });
    }
    if (els.input) {
      els.input.addEventListener("keydown", (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
          ev.preventDefault();
          saveComment();
        }
      });
    }
    if (els.hoverEdit) {
      els.hoverEdit.addEventListener("click", () => {
        const ann = commentById(state.hoverId);
        if (ann) openCommentDialog(ann);
      });
    }
    if (els.hoverDelete) {
      els.hoverDelete.addEventListener("click", () => {
        if (state.hoverId) deleteComment(state.hoverId);
      });
    }
    if (els.hover) {
      els.hover.addEventListener("mouseenter", () => clearTimeout(state.hoverTimer));
      els.hover.addEventListener("mouseleave", (ev) => scheduleHideHover(ev.relatedTarget));
    }

    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("mousedown", (ev) => {
      if (!isUi(ev.target)) hideMenu();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape") return;
      if (els.overlay && !els.overlay.hidden) {
        ev.stopPropagation();
        closeCommentDialog();
        return;
      }
      if (els.editOverlay && !els.editOverlay.hidden) {
        ev.stopPropagation();
        closeEditDialog();
        return;
      }
      if (els.generateOverlay && !els.generateOverlay.hidden) {
        ev.stopPropagation();
        closeGenerateOverlay();
        return;
      }
      hideMenu();
      hideHover();
    });
    document.addEventListener("mouseover", (ev) => {
      if (!state.popupsEnabled) return;
      if (!state.reader) return;
      const mark = ev.target.closest && ev.target.closest("mark.md-ann-comment");
      if (!mark || !state.reader.contains(mark)) return;
      clearTimeout(state.hoverTimer);
      showHover(mark);
    });
    document.addEventListener("mouseout", (ev) => {
      if (!state.popupsEnabled) return;
      const mark = ev.target.closest && ev.target.closest("mark.md-ann-comment");
      if (!mark) return;
      scheduleHideHover(ev.relatedTarget);
    });
    document.addEventListener("click", (ev) => {
      if (!state.reader) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const mark = ev.target.closest && ev.target.closest("mark.md-ann-comment");
      if (!mark || !state.reader.contains(mark)) return;
      const ann = commentById(mark.dataset.annId);
      if (ann) openCommentDialog(ann);
    });

    const viewport = document.getElementById("viewport");
    if (viewport) {
      viewport.addEventListener("scroll", () => {
        hideMenu();
        hideHover();
      });
    }
    window.addEventListener("resize", () => {
      hideMenu();
      hideHover();
    });

    document.addEventListener("viewer:md-ready", (ev) => {
      attach(ev.detail || {});
    });
    document.addEventListener("viewer:md-leave", () => detach());

    state.popupsEnabled = readPopupsPref();
    syncPopupsIndicator();
    const badge = document.getElementById("ann-popups-off");
    if (badge) {
      badge.addEventListener("click", () => {
        togglePopups();
      });
    }
  }

  window.AnnPopups = {
    toggle: togglePopups,
    setEnabled: setPopupsEnabled,
    isEnabled: arePopupsEnabled,
    sync: syncPopupsIndicator,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }
})();
