/* global marked, renderMathInElement */

(() => {
  "use strict";

  const CONTEXT_CHARS = 40;
  const HOVER_DELAY = 180;
  const DOUBLE_ACTION_DELAY = 280;
  const POPUPS_KEY = "uba-viewer-ann-popups";

  const state = {
    repoId: null,
    path: null,
    reader: null,
    annotations: [],
    pending: null,
    editSelection: null,
    editingId: null,
    hoverTimer: null,
    hoverId: null,
    prompts: [],
    generatedMd: "",
    popupsEnabled: true,
    conceptEditingId: null,
    conceptMode: false,
    conceptClickTimer: null,
    conceptKeyTimer: null,
  };

  const els = {
    menu: document.getElementById("ann-menu"),
    highlightBtn: document.getElementById("ann-highlight"),
    commentBtn: document.getElementById("ann-comment"),
    conceptBtn: document.getElementById("ann-concept"),
    conceptToggle: document.getElementById("concept-mode-toggle"),
    conceptOverlay: document.getElementById("ann-concept-overlay"),
    conceptInput: document.getElementById("ann-concept-input"),
    conceptSave: document.getElementById("ann-concept-save"),
    conceptCancel: document.getElementById("ann-concept-cancel"),
    conceptDelete: document.getElementById("ann-concept-delete"),
    conceptListOverlay: document.getElementById("ann-concept-list-overlay"),
    conceptListBody: document.getElementById("ann-concept-list-body"),
    conceptListClose: document.getElementById("ann-concept-list-close"),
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
      el.closest("#ann-menu, #ann-hover, #ann-comment-overlay, #ann-concept-overlay, #ann-concept-list-overlay, #ann-edit-overlay, #ann-generate-menu, #ann-generate-overlay, [data-concept-ui], [data-reader-ui]")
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
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        return parent && parent.closest("[data-concept-ui], [data-reader-ui]")
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      },
    });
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
    if (ann.type === "comment") return "md-ann-comment";
    if (ann.type === "concept") return "md-ann-concept";
    return "md-ann-highlight";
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

  function handleReaderScroll() {
    // Keep the active selection toolbar fixed under the pointer during audio
    // following. Do not recapture the range, move controls, or close Generar.
    const range = state.pending?.range;
    const selectionIsValid = range && state.reader &&
      range.startContainer.isConnected && range.endContainer.isConnected &&
      state.reader.contains(range.commonAncestorContainer);
    if (!selectionIsValid) hideMenu();
    // Scrolling content under a stationary pointer can emit fresh mouseovers.
    // Suppress those until scrolling settles; never dismiss a popup being read.
    state.hoverBlockedUntil = performance.now() + 180;
    // Never close the visible comment from a scroll event. Hit-testing during
    // compositing can briefly report :hover=false even over the fixed popup.
    clearTimeout(state.hoverTimer);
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
    if (els.conceptOverlay && !els.conceptOverlay.hidden) return;
    if (els.conceptListOverlay && !els.conceptListOverlay.hidden) return;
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

  function conceptById(id) {
    return state.annotations.find((a) => a.id === id && a.type === "concept");
  }

  function concepts() {
    return state.annotations.filter((a) => a.type === "concept");
  }

  function stripMdFences(text) {
    let raw = String(text || "").trim();
    if (!raw.startsWith("```")) return raw;
    const lines = raw.split("\n");
    if (lines[0].startsWith("```")) lines.shift();
    if (lines.length && lines[lines.length - 1].trim() === "```") lines.pop();
    return lines.join("\n").trim();
  }

  function normalizeLegacyMathMarkdown(text) {
    return String(text || "").replace(
      /^\[\s*\n([\s\S]*?)\n\]\s*$/gm,
      (match, body) => {
        const mathLike = /\\[a-zA-Z]+|[_^]|(?:^|\s)[PC](?:_\d+)?(?:\s|$)/m.test(body);
        return mathLike ? `$$\n${body}\n$$` : match;
      },
    );
  }

  function protectAlignedMathMarkdown(text) {
    const raw = String(text || "");
    if (!raw.includes("\\begin{aligned}")) return raw;
    // Historical comments may store one or two slashes at a row ending.
    // Marked consumes part of them, so preserve the two TeX slashes KaTeX needs.
    return raw.replace(
      /(^|[^\\])\\{1,2}[ \t]*\n/g,
      (_match, prefix) => `${prefix}\\\\\\\\\n`,
    );
  }

  function normalizeAlignedMathNodes(target) {
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.nodeValue || !node.nodeValue.includes("\\begin{aligned}")) continue;
      node.nodeValue = node.nodeValue.replace(
        /(^|[^\\])\\[ \t]*\n/g,
        (_match, prefix) => `${prefix}\\\\\n`,
      );
    }
  }

  function renderMarkdownHtml(text) {
    const raw = protectAlignedMathMarkdown(
      normalizeLegacyMathMarkdown(stripMdFences(text)),
    );
    if (!raw) return "<p class=\"muted\">(sin texto)</p>";
    if (typeof marked !== "undefined" && typeof marked.parse === "function") {
      return marked.parse(raw);
    }
    return `<p>${escapeHtml(raw).replace(/\n/g, "<br>")}</p>`;
  }

  function renderRichMarkdown(target, text) {
    if (!target) return;
    target.innerHTML = renderMarkdownHtml(text);
    normalizeAlignedMathNodes(target);
    if (typeof renderMathInElement === "function") {
      renderMathInElement(target, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true },
        ],
        throwOnError: false,
      });
    }
  }

  function conceptMark(id) {
    if (!state.reader) return null;
    return Array.from(state.reader.querySelectorAll("mark.md-ann-concept[data-ann-id]"))
      .find((mark) => mark.dataset.annId === id) || null;
  }

  function conceptMarks(id) {
    if (!state.reader) return [];
    return Array.from(state.reader.querySelectorAll("mark.md-ann-concept[data-ann-id]"))
      .filter((mark) => mark.dataset.annId === id);
  }

  function unionConceptBands(rects) {
    const usable = rects.filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
    const breaks = Array.from(new Set(usable.flatMap((rect) => [rect.top, rect.bottom])))
      .sort((a, b) => a - b);
    const bands = [];
    for (let i = 0; i < breaks.length - 1; i += 1) {
      const top = breaks[i];
      const bottom = breaks[i + 1];
      const middle = (top + bottom) / 2;
      const active = usable.filter((rect) => rect.top <= middle && rect.bottom >= middle);
      if (!active.length) continue;
      const band = {
        left: Math.min(...active.map((rect) => rect.left)),
        right: Math.max(...active.map((rect) => rect.right)),
        top,
        bottom,
      };
      const previous = bands[bands.length - 1];
      if (previous
          && Math.abs(previous.bottom - band.top) < 0.5
          && Math.abs(previous.left - band.left) < 0.5
          && Math.abs(previous.right - band.right) < 0.5) {
        previous.bottom = band.bottom;
      } else {
        bands.push(band);
      }
    }
    return bands;
  }

  function conceptContourPath(bands) {
    if (!bands.length) return "";
    const path = [`M ${bands[0].left} ${bands[0].top}`, `H ${bands[0].right}`];
    for (let i = 1; i < bands.length; i += 1) {
      path.push(`V ${bands[i].top}`, `H ${bands[i].right}`);
    }
    const last = bands[bands.length - 1];
    path.push(`V ${last.bottom}`, `H ${last.left}`);
    for (let i = bands.length - 1; i > 0; i -= 1) {
      path.push(`V ${bands[i].top}`, `H ${bands[i - 1].left}`);
    }
    path.push(`V ${bands[0].top}`, "Z");
    return path.join(" ");
  }

  function conceptGeometry(marks) {
    if (!state.reader || !marks.length) return null;
    const rawRects = marks.flatMap((mark) => Array.from(mark.getClientRects()))
      .filter((rect) => rect.width > 0 && rect.height > 0);
    if (!rawRects.length) return null;
    const sorted = rawRects.slice().sort((a, b) => a.top - b.top || a.left - b.left);
    const lines = [];
    sorted.forEach((rect) => {
      const current = lines[lines.length - 1];
      const sameLine = current && Math.abs(current.top - rect.top) < 3 && Math.abs(current.bottom - rect.bottom) < 3;
      if (sameLine) {
        current.left = Math.min(current.left, rect.left);
        current.right = Math.max(current.right, rect.right);
        current.top = Math.min(current.top, rect.top);
        current.bottom = Math.max(current.bottom, rect.bottom);
      } else {
        lines.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
      }
    });
    const readerRect = state.reader.getBoundingClientRect();
    const left = Math.min(...lines.map((rect) => rect.left));
    const naturalRight = Math.max(...lines.map((rect) => rect.right));
    const blockquote = marks[0]?.closest("blockquote");
    const sameBlockquote = blockquote && marks.every((mark) => mark.closest("blockquote") === blockquote);
    if (sameBlockquote) {
      const quoteContent = marks[0].closest("p") || blockquote;
      const quoteRect = quoteContent.getBoundingClientRect();
      const availableWidth = quoteRect.right - left;
      const naturalWidth = naturalRight - left;
      if (availableWidth > 0 && naturalWidth < availableWidth * 0.5) {
        lines.forEach((line) => {
          line.right = quoteRect.right;
        });
      }
    }
    const top = Math.min(...lines.map((rect) => rect.top));
    const right = Math.max(...lines.map((rect) => rect.right));
    const bottom = Math.max(...lines.map((rect) => rect.bottom));
    const inset = 2;
    const localLines = lines.map((line) => ({
      left: line.left - left + inset,
      right: line.right - left + inset,
      top: line.top - top + inset,
      bottom: line.bottom - top + inset,
    }));
    const lineBands = localLines.map((line, index) => ({
      left: line.left,
      right: line.right,
      top: index === 0
        ? line.top
        : (localLines[index - 1].bottom + line.top) / 2,
      bottom: index === localLines.length - 1
        ? line.bottom
        : (line.bottom + localLines[index + 1].top) / 2,
    }));
    let content = null;
    for (let start = 0; start < localLines.length; start += 1) {
      let innerLeft = localLines[start].left;
      let innerRight = localLines[start].right;
      for (let end = start; end < localLines.length; end += 1) {
        innerLeft = Math.max(innerLeft, localLines[end].left);
        innerRight = Math.min(innerRight, localLines[end].right);
        const innerWidth = innerRight - innerLeft;
        const innerHeight = localLines[end].bottom - localLines[start].top;
        if (innerWidth <= 0 || innerHeight <= 0) continue;
        const area = innerWidth * innerHeight;
        if (!content || area > content.area) {
          content = {
            left: innerLeft,
            top: localLines[start].top,
            width: innerWidth,
            height: innerHeight,
            area,
          };
        }
      }
    }
    const contentPadding = 9;
    const safeContent = content
      ? {
          left: content.left + contentPadding,
          top: content.top + contentPadding,
          width: Math.max(1, content.width - contentPadding * 2),
          height: Math.max(1, content.height - contentPadding * 2),
        }
      : { left: inset, top: inset, width: right - left, height: bottom - top };
    return {
      left: left - readerRect.left - inset,
      top: top - readerRect.top - inset,
      width: right - left + inset * 2,
      height: bottom - top + inset * 2,
      bands: lineBands,
      path: conceptContourPath(lineBands),
      content: safeContent,
      contentPadding,
    };
  }

  function appendConceptContour(panel, ann, geometry) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.classList.add("concept-panel-contour");
    svg.setAttribute("viewBox", `0 0 ${geometry.width} ${geometry.height}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const defs = document.createElementNS(ns, "defs");
    const gradient = document.createElementNS(ns, "linearGradient");
    const gradientId = `concept-gradient-${String(ann.id).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    gradient.id = gradientId;
    gradient.setAttribute("x1", "0%");
    gradient.setAttribute("y1", "0%");
    gradient.setAttribute("x2", "100%");
    gradient.setAttribute("y2", "100%");
    [
      ["0%", "#00b8ff"],
      ["31%", "#6558ff"],
      ["57%", "#c43cff"],
      ["79%", "#ff4778"],
      ["100%", "#ffad32"],
    ].forEach(([offset, color]) => {
      const stop = document.createElementNS(ns, "stop");
      stop.setAttribute("offset", offset);
      stop.setAttribute("stop-color", color);
      gradient.appendChild(stop);
    });
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", geometry.path);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", `url(#${gradientId})`);
    path.setAttribute("stroke-width", "2.5");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("vector-effect", "non-scaling-stroke");
    defs.appendChild(gradient);
    svg.append(defs, path);
    panel.appendChild(svg);
    return { svg, path };
  }

  function naturalConceptHeight(body) {
    const previous = {
      display: body.style.display,
      height: body.style.height,
      overflow: body.style.overflow,
      visibility: body.style.visibility,
    };
    body.style.display = "block";
    body.style.height = "auto";
    body.style.overflow = "visible";
    body.style.visibility = "hidden";
    const height = Math.ceil(Math.max(body.scrollHeight, body.getBoundingClientRect().height));
    Object.assign(body.style, previous);
    return height;
  }

  function fitConceptPanel(panel, body, geometry, contour) {
    const requiredHeight = naturalConceptHeight(body);
    if (requiredHeight <= geometry.content.height) {
      body.style.height = `${geometry.content.height}px`;
      return;
    }
    const outlinePadding = geometry.contentPadding;
    const extension = {
      left: Math.max(0, geometry.content.left - outlinePadding),
      right: Math.min(
        geometry.width,
        geometry.content.left + geometry.content.width + outlinePadding,
      ),
      top: Math.max(0, geometry.content.top - outlinePadding),
      bottom: geometry.content.top + requiredHeight + outlinePadding,
    };
    const bands = unionConceptBands([...geometry.bands, extension]);
    const height = Math.max(geometry.height, ...bands.map((band) => band.bottom)) + 2;
    panel.style.height = `${height}px`;
    body.style.height = `${requiredHeight}px`;
    contour.svg.setAttribute("viewBox", `0 0 ${geometry.width} ${height}`);
    contour.path.setAttribute("d", conceptContourPath(bands));
  }

  function removeConceptPanels() {
    if (!state.reader) return;
    state.reader.querySelectorAll('[data-concept-ui="panel"]').forEach((panel) => panel.remove());
  }

  function clearConceptSpacing() {
    if (!state.reader) return;
    state.reader.querySelectorAll("[data-concept-reserved-space]").forEach((block) => {
      const original = block.dataset.conceptOriginalPaddingBottom;
      if (original) block.style.paddingBottom = original;
      else block.style.removeProperty("padding-bottom");
      delete block.dataset.conceptReservedSpace;
      delete block.dataset.conceptOriginalPaddingBottom;
    });
  }

  function conceptAnchorBlock(panel) {
    const marks = conceptMarks(panel.dataset.annId || "");
    const last = marks[marks.length - 1];
    return last?.closest("p, li, blockquote, td, th, dd, dt") || last?.parentElement || null;
  }

  function addConceptSpacing(block, extra) {
    if (!block || extra <= 0) return;
    if (!block.dataset.conceptReservedSpace) {
      block.dataset.conceptOriginalPaddingBottom = block.style.paddingBottom || "";
      block.dataset.conceptReservedSpace = "0";
    }
    const reserved = Number(block.dataset.conceptReservedSpace || 0);
    const base = parseFloat(getComputedStyle(block).paddingBottom) - reserved;
    const next = reserved + extra;
    block.dataset.conceptReservedSpace = String(next);
    block.style.paddingBottom = `${Math.max(0, base) + next}px`;
  }

  function reserveConceptPanelSpacing() {
    if (!state.reader) return false;
    const panels = Array.from(state.reader.querySelectorAll('[data-concept-ui="panel"]'));
    if (!panels.length) return false;
    const gap = 8;
    const spacingByBlock = new Map();
    panels.forEach((panel) => {
      const block = conceptAnchorBlock(panel);
      if (!block) return;
      const panelBottom = panel.getBoundingClientRect().bottom;
      const blockBottom = block.getBoundingClientRect().bottom;
      const extra = Math.max(0, Math.ceil(panelBottom + gap - blockBottom));
      if (extra > (spacingByBlock.get(block) || 0)) spacingByBlock.set(block, extra);
    });
    spacingByBlock.forEach((extra, block) => {
      addConceptSpacing(block, extra);
    });
    if (spacingByBlock.size) {
      return true;
    }
    return false;
  }

  function renderConceptPanelsOnce() {
    if (!state.reader || !state.conceptMode) return;
    concepts().forEach((ann) => {
      const marks = conceptMarks(ann.id);
      const geometry = conceptGeometry(marks);
      if (!geometry) return;
      const panel = document.createElement("aside");
      panel.className = "concept-panel";
      panel.dataset.conceptUi = "panel";
      panel.dataset.annId = ann.id;
      panel.style.left = `${geometry.left}px`;
      panel.style.top = `${geometry.top}px`;
      panel.style.width = `${geometry.width}px`;
      panel.style.height = `${geometry.height}px`;
      panel.setAttribute("aria-label", `Concepto sobre: ${ann.quote}`);
      const contour = appendConceptContour(panel, ann, geometry);
      const heading = document.createElement("div");
      heading.className = "concept-panel-head";
      heading.innerHTML = '<span aria-hidden="true">☁️</span><strong>Concepto</strong>';
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "concept-panel-edit";
      edit.textContent = "Editar";
      edit.addEventListener("click", () => openConceptDialog(ann));
      heading.appendChild(edit);
      const body = document.createElement("div");
      body.className = "concept-panel-body reader";
      body.style.left = `${geometry.content.left}px`;
      body.style.top = `${geometry.content.top}px`;
      body.style.width = `${geometry.content.width}px`;
      body.style.height = `${geometry.content.height}px`;
      renderRichMarkdown(body, ann.concept);
      panel.append(heading, body);
      state.reader.appendChild(panel);
      fitConceptPanel(panel, body, geometry, contour);
    });
  }

  function refreshConceptPanels() {
    removeConceptPanels();
    clearConceptSpacing();
    if (!state.reader || !state.conceptMode) return;
    renderConceptPanelsOnce();
    if (reserveConceptPanelSpacing()) {
      removeConceptPanels();
      renderConceptPanelsOnce();
    }
  }

  function syncConceptToggle() {
    if (!els.conceptToggle) return;
    const available = Boolean(state.reader) && !commentsContent;
    els.conceptToggle.disabled = !available;
    els.conceptToggle.classList.toggle("active", available && state.conceptMode);
    els.conceptToggle.setAttribute("aria-pressed", available && state.conceptMode ? "true" : "false");
    els.conceptToggle.setAttribute("aria-label", state.conceptMode ? "Desactivar modo conceptos" : "Activar modo conceptos");
  }

  function captureConceptScrollAnchor() {
    const viewport = document.getElementById("viewport");
    if (!viewport || !state.reader) return null;
    const viewportTop = viewport.getBoundingClientRect().top;
    const blocks = state.reader.querySelectorAll(
      "h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, table, figure, dd, dt",
    );
    const element = Array.from(blocks).find((block) => (
      !block.closest('[data-concept-ui="panel"]') &&
      block.getBoundingClientRect().bottom > viewportTop + 1
    ));
    if (!element) return null;
    return {
      viewport,
      element,
      top: element.getBoundingClientRect().top,
    };
  }

  function restoreConceptScrollAnchor(anchor) {
    if (!anchor || !anchor.element.isConnected) return;
    const delta = anchor.element.getBoundingClientRect().top - anchor.top;
    if (Math.abs(delta) < 0.5) return;
    anchor.viewport.scrollTop += delta;
  }

  function setConceptMode(on) {
    const scrollAnchor = captureConceptScrollAnchor();
    state.conceptMode = Boolean(on && state.reader && !commentsContent);
    if (state.reader) state.reader.classList.toggle("concept-mode", state.conceptMode);
    refreshConceptPanels();
    restoreConceptScrollAnchor(scrollAnchor);
    syncConceptToggle();
    return state.conceptMode;
  }

  function toggleConceptMode() {
    if (!state.reader) return false;
    return setConceptMode(!state.conceptMode);
  }

  function closeConceptDialog() {
    state.conceptEditingId = null;
    if (els.conceptOverlay) els.conceptOverlay.hidden = true;
    if (els.conceptInput) els.conceptInput.value = "";
    if (els.conceptDelete) els.conceptDelete.hidden = true;
  }

  function openConceptDialog(existing) {
    hideMenu();
    hideHover();
    if (!els.conceptOverlay || !els.conceptInput) return;
    state.conceptEditingId = existing ? existing.id : null;
    els.conceptInput.value = existing && existing.concept ? existing.concept : "";
    if (els.conceptDelete) els.conceptDelete.hidden = !existing;
    els.conceptOverlay.hidden = false;
    els.conceptInput.focus();
  }

  function closeConceptList() {
    if (els.conceptListOverlay) els.conceptListOverlay.hidden = true;
  }

  function jumpToConcept(id) {
    const mark = conceptMark(id);
    if (!mark) return;
    setConceptMode(true);
    closeConceptList();
    const current = conceptMark(id);
    if (!current) return;
    const panel = state.reader && Array.from(state.reader.querySelectorAll('[data-concept-ui="panel"]'))
      .find((item) => item.dataset.annId === id);
    (panel || current).scrollIntoView({ behavior: "smooth", block: "center" });
    current.classList.remove("concept-jump");
    void current.offsetWidth;
    current.classList.add("concept-jump");
    setTimeout(() => current.classList.remove("concept-jump"), 1400);
  }

  function renderConceptList() {
    if (!els.conceptListBody) return;
    els.conceptListBody.replaceChildren();
    const items = concepts();
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "concept-list-empty";
      empty.textContent = "Este documento todavía no tiene conceptos. Seleccioná un fragmento y elegí Concepto.";
      els.conceptListBody.appendChild(empty);
      return;
    }
    items.forEach((ann, index) => {
      const article = document.createElement("article");
      article.className = "concept-list-item";
      const quote = document.createElement("blockquote");
      quote.textContent = ann.quote;
      const body = document.createElement("div");
      body.className = "concept-list-markdown reader";
      renderRichMarkdown(body, ann.concept);
      const actions = document.createElement("div");
      actions.className = "concept-list-actions";
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "ann-btn-primary";
      jump.textContent = "Ir al fragmento";
      jump.addEventListener("click", () => jumpToConcept(ann.id));
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "ann-btn-secondary";
      edit.textContent = "Editar";
      edit.addEventListener("click", () => {
        closeConceptList();
        openConceptDialog(ann);
      });
      actions.append(edit, jump);
      const label = document.createElement("span");
      label.className = "concept-list-number";
      label.textContent = `Concepto ${index + 1}`;
      article.append(label, quote, body, actions);
      els.conceptListBody.appendChild(article);
    });
  }

  function openConceptList() {
    if (!state.reader || !els.conceptListOverlay) return;
    hideMenu();
    hideHover();
    renderConceptList();
    els.conceptListOverlay.hidden = false;
    els.conceptListClose?.focus();
  }

  function showHover(mark) {
    if (!state.popupsEnabled) return;
    if (performance.now() < (state.hoverBlockedUntil || 0)) return;
    // An open popup owns its content until closed. Never swap another comment
    // into it, even if scrolling produces mouseover on a different annotation.
    if (els.hover && !els.hover.hidden) return;
    const ann = commentById(mark.dataset.annId);
    if (!ann || !els.hover || !els.hoverBody) return;
    state.hoverId = ann.id;
    const wrap = document.createElement("div");
    wrap.className = "reader";
    // Comments share the same Markdown/KaTeX compatibility path as concepts.
    renderRichMarkdown(wrap, ann.comment);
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
      // Check live state, not only relatedTarget captured 180ms earlier.
      if (performance.now() < (state.hoverBlockedUntil || 0)) return;
      if (els.hover?.matches(":hover, :focus-within")) return;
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
    state.editSelection = null;
    if (els.editOverlay) els.editOverlay.hidden = true;
    if (els.editInput) els.editInput.value = "";
  }

  function openEditDialog() {
    const pending = state.pending;
    if (!pending || !els.editOverlay || !els.editInput) return;
    state.editSelection = {
      quote: pending.quote,
      prefix: pending.prefix,
      suffix: pending.suffix,
    };
    hideMenu();
    hideHover();
    els.editInput.value = pending.quote;
    els.editOverlay.hidden = false;
    els.editInput.focus();
    els.editInput.select();
  }

  function openEditForCurrentSelection() {
    const pending = state.pending || currentSelection();
    if (!pending) return false;
    state.pending = pending;
    openEditDialog();
    return true;
  }

  async function saveSelectedText() {
    const pending = state.editSelection;
    if (!pending || !state.repoId || !state.path || !els.editInput) {
      window.alert("La selección original se perdió. Volvé a seleccionar el texto e intentá nuevamente.");
      return;
    }
    const replacement = els.editInput.value;
    const saveLabel = els.editSave?.textContent || "Guardar cambio";
    if (els.editSave) {
      els.editSave.disabled = true;
      els.editSave.textContent = "Guardando…";
    }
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
      if (els.editSave) {
        els.editSave.disabled = false;
        els.editSave.textContent = saveLabel;
      }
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

  async function saveConcept() {
    if (!state.reader || !els.conceptInput) return;
    const text = els.conceptInput.value.trim();
    if (!text) {
      els.conceptInput.focus();
      return;
    }
    if (state.conceptEditingId) {
      const ann = conceptById(state.conceptEditingId);
      if (!ann) {
        closeConceptDialog();
        return;
      }
      const previous = ann.concept;
      ann.concept = text;
      ann.updated = nowIso();
      closeConceptDialog();
      refreshConceptPanels();
      try {
        await persist();
      } catch (err) {
        ann.concept = previous;
        refreshConceptPanels();
        window.alert(err.message || "No se pudo guardar el concepto.");
      }
      return;
    }
    const pending = state.pending;
    if (!pending) {
      closeConceptDialog();
      return;
    }
    const ann = {
      id: uid(),
      type: "concept",
      quote: pending.quote,
      prefix: pending.prefix,
      suffix: pending.suffix,
      concept: text,
      created: nowIso(),
      updated: nowIso(),
    };
    applyOne(state.reader, ann);
    state.annotations.push(ann);
    closeConceptDialog();
    window.getSelection()?.removeAllRanges();
    refreshConceptPanels();
    try {
      await persist();
    } catch (err) {
      state.annotations = state.annotations.filter((a) => a.id !== ann.id);
      unwrapId(state.reader, ann.id);
      refreshConceptPanels();
      window.alert(err.message || "No se pudo guardar el concepto.");
    }
  }

  async function deleteConcept(id) {
    const ann = conceptById(id);
    if (!ann || !state.reader) return;
    unwrapId(state.reader, ann.id);
    state.annotations = state.annotations.filter((a) => a.id !== ann.id);
    closeConceptDialog();
    refreshConceptPanels();
    try {
      await persist();
    } catch (err) {
      state.annotations.push(ann);
      applyOne(state.reader, ann);
      refreshConceptPanels();
      window.alert(err.message || "No se pudo borrar el concepto.");
    }
  }

  function scheduleConceptAction(source) {
    if (!state.reader) return;
    const key = source === "key" ? "conceptKeyTimer" : "conceptClickTimer";
    if (state[key]) {
      clearTimeout(state[key]);
      state[key] = null;
      openConceptList();
      return;
    }
    state[key] = setTimeout(() => {
      state[key] = null;
      toggleConceptMode();
    }, DOUBLE_ACTION_DELAY);
  }

  let commentsContent = null;
  let commentsScroll = 0;
  let commentsReady = false;
  const commentsPositions = new Map();

  function commentsPositionKey() {
    return `uba-comments-scroll:${JSON.stringify([state.repoId, state.path])}`;
  }

  function rememberCommentsScroll(viewport) {
    const key = commentsPositionKey();
    commentsPositions.set(key, viewport.scrollTop);
    try { sessionStorage.setItem(key, String(viewport.scrollTop)); } catch { /* Memory fallback. */ }
  }

  function recalledCommentsScroll() {
    const key = commentsPositionKey();
    if (commentsPositions.has(key)) return commentsPositions.get(key);
    try { return Math.max(0, Number(sessionStorage.getItem(key)) || 0); } catch { return 0; }
  }

  function syncCommentsToggle() {
    const button = document.getElementById("comments-view-toggle");
    if (!button) return;
    button.disabled = !state.reader || !commentsReady;
    button.classList.toggle("active", Boolean(commentsContent));
    button.setAttribute("aria-pressed", String(Boolean(commentsContent)));
    const label = commentsContent ? "Volver al texto Markdown (8)" : "Mostrar solo comentarios (8)";
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  function setCommentsView(on, alignComment = true) {
    const reader = state.reader;
    if (!reader || (on && !commentsReady) || Boolean(commentsContent) === on) return;
    const viewport = document.getElementById("viewport");
    hideMenu();
    hideHover();
    window.getSelection()?.removeAllRanges();
    if (on) {
      commentsScroll = viewport.scrollTop;
      setConceptMode(false);
      window.ReadAloud?.stop();
      const text = buildTextMap(reader).text;
      const comments = state.annotations.filter(a => a.type === "comment").map((ann, index) => ({
        ann, index, offset: findQuoteOffset(text, ann.quote, ann.prefix, ann.suffix) ?? Infinity,
      })).sort((a, b) => a.offset - b.offset || a.index - b.index);
      commentsContent = document.createDocumentFragment();
      while (reader.firstChild) commentsContent.append(reader.firstChild);
      const summary = document.createElement("section");
      summary.dataset.readerUi = "comments";
      summary.className = "comments-summary";
      const title = document.createElement("h1");
      title.textContent = "Comentarios";
      summary.append(title);
      if (!comments.length) {
        const empty = document.createElement("p");
        empty.textContent = "Este documento todavía no tiene comentarios. Presioná 8 para volver al texto.";
        summary.append(empty);
      }
      comments.forEach(({ann}, index) => {
        const segment = document.createElement("section");
        segment.className = "comments-summary-segment";
        segment.dataset.annId = ann.id;
        const heading = document.createElement("h2");
        heading.textContent = `Comentario ${index + 1}`;
        const body = document.createElement("div");
        renderRichMarkdown(body, ann.comment || "");
        segment.append(heading, body);
        summary.append(segment);
      });
      reader.append(summary);
      window.ReadAloud?.setContext(state.repoId, state.path, "comments");
      viewport.scrollTop = recalledCommentsScroll();
    } else {
      rememberCommentsScroll(viewport);
      const top = viewport.getBoundingClientRect().top + viewport.clientTop;
      const segments = [...reader.querySelectorAll(".comments-summary-segment")];
      const current = segments.find(segment => segment.getBoundingClientRect().bottom > top)
        || segments.at(-1);
      const commentId = current?.dataset.annId;
      reader.replaceChildren(commentsContent);
      commentsContent = null;
      viewport.scrollTop = commentsScroll;
      if (alignComment && commentId) {
        const mark = [...reader.querySelectorAll("mark.md-ann-comment[data-ann-id]")]
          .find(node => node.dataset.annId === commentId);
        const passage = mark?.closest("p, li, blockquote, h1, h2, h3, h4, h5, h6, td, th") || mark;
        if (passage) viewport.scrollTop += passage.getBoundingClientRect().top - top;
      }
      if (alignComment) window.ReadAloud?.setContext(state.repoId, state.path);
      else window.ReadAloud?.stop();
    }
    syncConceptToggle();
    syncCommentsToggle();
    document.dispatchEvent(new CustomEvent("viewer:reading-view-changed", {detail: {reader}}));
  }

  function detach() {
    setCommentsView(false, false);
    commentsReady = false;
    clearTimeout(state.conceptClickTimer);
    clearTimeout(state.conceptKeyTimer);
    state.conceptClickTimer = null;
    state.conceptKeyTimer = null;
    setConceptMode(false);
    hideMenu();
    hideHover();
    closeCommentDialog();
    closeConceptDialog();
    closeConceptList();
    closeGenerateOverlay();
    state.repoId = null;
    state.path = null;
    state.reader = null;
    syncCommentsToggle();
    state.annotations = [];
    state.pending = null;
    state.prompts = [];
    syncConceptToggle();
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
      commentsReady = true;
      syncCommentsToggle();
      syncConceptToggle();
    } catch {
      state.annotations = [];
      syncConceptToggle();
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
    document.getElementById("comments-view-toggle")?.addEventListener("click", () => setCommentsView(!commentsContent));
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
    if (els.conceptBtn) {
      els.conceptBtn.addEventListener("click", () => {
        if (!state.pending) return;
        openConceptDialog(null);
      });
    }
    if (els.conceptToggle) {
      els.conceptToggle.addEventListener("click", () => scheduleConceptAction("click"));
    }
    if (els.conceptSave) els.conceptSave.addEventListener("click", () => saveConcept());
    if (els.conceptCancel) els.conceptCancel.addEventListener("click", () => closeConceptDialog());
    if (els.conceptDelete) {
      els.conceptDelete.addEventListener("click", () => {
        if (state.conceptEditingId) deleteConcept(state.conceptEditingId);
      });
    }
    if (els.conceptInput) {
      els.conceptInput.addEventListener("keydown", (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
          ev.preventDefault();
          saveConcept();
        }
      });
    }
    if (els.conceptOverlay) {
      els.conceptOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.conceptOverlay) closeConceptDialog();
      });
    }
    if (els.conceptListClose) els.conceptListClose.addEventListener("click", () => closeConceptList());
    if (els.conceptListOverlay) {
      els.conceptListOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.conceptListOverlay) closeConceptList();
      });
    }
    if (els.editBtn) {
      // Open before the browser can collapse the Markdown selection. Keep the
      // click path for keyboard activation, where no mousedown is dispatched.
      els.editBtn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openEditForCurrentSelection();
      });
      els.editBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (els.editOverlay?.hidden) openEditForCurrentSelection();
      });
    }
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
      if (!isUi(ev.target)) { hideMenu(); hideHover(); }
    });
    document.addEventListener("keydown", (ev) => {
      const target = ev.target;
      const typing = target && (
        target.matches?.("input, textarea, select") || target.isContentEditable
      );
      if (
        ev.key.toLowerCase() === "x" &&
        !typing &&
        !ev.metaKey &&
        !ev.ctrlKey &&
        !ev.altKey &&
        !ev.shiftKey &&
        !ev.repeat &&
        state.reader
      ) {
        ev.preventDefault();
        scheduleConceptAction("key");
        return;
      }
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
      if (els.conceptOverlay && !els.conceptOverlay.hidden) {
        ev.stopPropagation();
        closeConceptDialog();
        return;
      }
      if (els.conceptListOverlay && !els.conceptListOverlay.hidden) {
        ev.stopPropagation();
        closeConceptList();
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
      const commentMark = ev.target.closest && ev.target.closest("mark.md-ann-comment");
      if (commentMark && state.reader.contains(commentMark)) {
        const ann = commentById(commentMark.dataset.annId);
        if (ann) openCommentDialog(ann);
        return;
      }
      const concept = ev.target.closest && ev.target.closest("mark.md-ann-concept");
      if (!concept || !state.reader.contains(concept)) return;
      const ann = conceptById(concept.dataset.annId);
      if (ann) openConceptDialog(ann);
    });

    const viewport = document.getElementById("viewport");
    if (viewport) {
      viewport.addEventListener("scroll", handleReaderScroll);
      viewport.addEventListener("scroll", () => {
        if (commentsContent) rememberCommentsScroll(viewport);
      }, { passive: true });
    }
    window.addEventListener("resize", () => {
      hideMenu();
      hideHover();
      if (state.conceptMode) refreshConceptPanels();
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

  window.CommentsView = { toggle: () => setCommentsView(!commentsContent), isEnabled: () => Boolean(commentsContent) };

  window.AnnPopups = {
    toggle: togglePopups,
    setEnabled: setPopupsEnabled,
    isEnabled: arePopupsEnabled,
    sync: syncPopupsIndicator,
  };

  window.ConceptMode = {
    toggle: toggleConceptMode,
    setEnabled: setConceptMode,
    openList: openConceptList,
    isEnabled: () => state.conceptMode,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }
})();
