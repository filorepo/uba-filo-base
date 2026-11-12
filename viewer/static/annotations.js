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
    revision: null,
    saving: false,
    pending: null,
    editSelection: null,
    editScrollTop: null,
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
    explainBtn: document.getElementById("ann-discuss"),
    addBtn: document.getElementById("ann-add"),
    addMenu: document.getElementById("ann-add-menu"),
    addAuthor: document.getElementById("ann-add-author"),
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
    name: document.getElementById("ann-comment-name"),
    tags: document.getElementById("ann-comment-tags"),
    order: document.getElementById("ann-comment-order"),
    pinned: document.getElementById("ann-comment-pinned"),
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
      el.closest("#author-popup, #author-overlay, #author-add-overlay, #ann-menu, #ann-hover, #ann-comment-overlay, #ann-concept-overlay, #ann-concept-list-overlay, #ann-edit-overlay, #ann-generate-menu, #ann-add-menu, #ann-generate-overlay, [data-concept-ui], [data-reader-ui]:not([data-reader-ui=\"comments\"])")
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
        return parent && parent.closest(".ocr-page, .page-break, [data-concept-ui], [data-reader-ui]:not([data-reader-ui=\"comments\"])")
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
      start: a, end: b,
      quote,
      prefix: map.text.slice(Math.max(0, a - CONTEXT_CHARS), a),
      suffix: map.text.slice(b, Math.min(map.text.length, b + CONTEXT_CHARS)),
    };
  }

  function findQuoteOffset(text, quote, prefix, suffix) {
    return window.AnnotationModel.locate(text, {quote, prefix, suffix});
  }

  function wrapOffsets(root, start, end, className, id, map = buildTextMap(root)) {
    if (start < 0 || end > map.text.length || start >= end) return false;
    const ops = [];
    // Binary search the first intersecting text node; never rescan the book.
    let lo = 0, hi = map.nodes.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (map.nodes[mid].end <= start) lo = mid + 1; else hi = mid;
    }
    // KaTeX positions accents and spaces relative to its original span tree.
    // Wrap rendered objects outside their glyph tree, never individual symbols.
    const mathNodes = new Set();
    let firstMathMark = null;
    if (className === "md-ann-highlight" || className === "md-ann-comment") {
      const candidates = new Map();
      for (let i = lo; i < map.nodes.length && map.nodes[i].start < end; i++) {
        const entry = map.nodes[i];
        let math = className === 'md-ann-comment'
          ? (entry.node.parentElement?.closest('.katex') || entry.node.parentElement?.closest('svg'))
          : entry.node.parentElement?.closest('.katex-html');
        while (math?.ownerSVGElement) math = math.ownerSVGElement;
        if (math && root.contains(math)) {
          if (!candidates.has(math)) candidates.set(math, []);
          candidates.get(math).push(entry);
        }
      }
      for (const [math, entries] of candidates) {
        // Even a partial formula must never split the KaTeX glyph tree.
        // Keep source offsets unchanged; only the visual marker expands.
        const objectClass = className === 'md-ann-comment' ? 'md-ann-rendered-comment' : 'md-ann-math-highlight';
        if (math.closest('mark.' + objectClass)) continue;
        const mark = document.createElement('mark');
        mark.className = className + ' ' + objectClass;
        mark.dataset.annId = id;
        math.before(mark); mark.append(math);
        for (const entry of entries) mathNodes.add(entry.node);
        firstMathMark = mark;
      }
    }
    for (let index = lo; index < map.nodes.length && map.nodes[index].start < end; index++) {
      const entry = map.nodes[index];
      if (mathNodes.has(entry.node) || (['md-ann-highlight', 'md-ann-comment'].includes(className) && entry.node.parentElement?.closest('.katex-html, .katex-mathml, svg, math'))) continue;
      const a = Math.max(start, entry.start);
      const b = Math.min(end, entry.end);
      if (a < b) {
        const localStart = a - entry.start;
        const localEnd = b - entry.start;
        const value = entry.node.nodeValue || "";
        if (className === "md-ann-highlight") {
          let lineStart = 0;
          for (const line of value.split(/(?<=\n)/)) {
            const lineEnd = lineStart + line.length;
            const isBlankLine = !line.replace(/[\r\n\t ]/g, "");
            const from = Math.max(localStart, lineStart);
            const to = Math.min(localEnd, lineEnd);
            if (from < to && !isBlankLine) ops.push({node:entry.node,start:from,end:to,index,absoluteStart:entry.start});
            lineStart = lineEnd;
          }
        } else {
          ops.push({node:entry.node,start:localStart,end:localEnd,index,absoluteStart:entry.start});
        }
      }
    }
    if (!ops.length) return firstMathMark || false;
    let firstMark = firstMathMark;
    for (let i = ops.length - 1; i >= 0; i -= 1) {
      const op = ops[i];
      const node = op.node;
      if (!node.parentNode || !node.nodeValue) continue;
      const originalEnd = map.nodes[op.index].end;
      const tail = op.end < node.nodeValue.length ? node.splitText(op.end) : null;
      const mid = op.start > 0 ? node.splitText(op.start) : node;
      // Keep the same offsets as text nodes split, including overlapping marks.
      const replacements = [];
      if (op.start > 0) replacements.push({node, start:op.absoluteStart, end:op.absoluteStart + op.start});
      replacements.push({node:mid, start:op.absoluteStart + op.start, end:op.absoluteStart + op.end});
      if (tail) replacements.push({node:tail, start:op.absoluteStart + op.end, end:originalEnd});
      map.nodes.splice(op.index, 1, ...replacements);
      const mark = document.createElement("mark");
      mark.className = className;
      mark.dataset.annId = id;
      mid.parentNode.insertBefore(mark, mid);
      mark.appendChild(mid);
      firstMark = mark;
    }
    return firstMark;
  }

  function classFor(ann) {
    if (ann.type === "comment") return "md-ann-comment";
    if (ann.type === "concept") return "md-ann-concept";
    return "md-ann-highlight";
  }

  function applyOne(reader, ann, map = buildTextMap(reader)) {
    if (!ann || !ann.quote || !ann.id) return;
    const start = findQuoteOffset(map.text, ann.quote, ann.prefix, ann.suffix);
    if (start == null) return;
    const mark = wrapOffsets(reader, start, start + ann.quote.length, classFor(ann), ann.id, map);
    if (ann.type === "comment") {
      if (mark) { mark.tabIndex=0; mark.setAttribute("role","button"); mark.setAttribute("aria-label",ann.title || "Abrir comentarios del pasaje"); }
    }
  }

  function applyAll(reader, annotations) {
    if (!annotations?.length) return;
    const map = buildTextMap(reader);
    const groups = new Set();
    (annotations || []).forEach((ann) => {
      if (ann.type === "comment" && ann.group_id) {
        if (groups.has(ann.group_id)) return;
        groups.add(ann.group_id);
      }
      applyOne(reader, ann, map);
    });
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

  function hideAddMenu() {
    if (els.addMenu) els.addMenu.hidden = true;
  }

  function hideMenu() {
    if (!els.menu) return;
    els.menu.hidden = true;
    hideGenerateMenu();
    hideAddMenu();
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
    blockHoverDuringScroll();
  }

  function blockHoverDuringScroll() {
    state.hoverBlockedUntil = performance.now() + HOVER_DELAY;
    // Never close the visible comment from a scroll event. Hit-testing during
    // compositing can briefly report :hover=false even over the fixed popup.
    clearTimeout(state.hoverTimer);
  }

  function pointerInsideHover() {
    if (!state.hoverPointer || !els.hover || els.hover.hidden) return false;
    const rect = els.hover.getBoundingClientRect();
    const { x, y } = state.hoverPointer;
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function placeFixed(el, rangeOrMark) {
    let rect;
    if (rangeOrMark instanceof Range) {
      // Anchor selection actions at the endpoint where the pointer finished,
      // including backward selections whose focus is before the range start.
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.rangeCount) {
        try {
          const endpoint = document.createRange();
          endpoint.setStart(selection.focusNode, selection.focusOffset);
          endpoint.collapse(true);
          const caret = endpoint.getBoundingClientRect();
          if (caret.width || caret.height) rect = caret;
        } catch { /* Fall back to the final line of the selected range. */ }
      }
      if (!rect) {
        const rects = rangeOrMark.getClientRects();
        rect = rects[rects.length - 1] || rangeOrMark.getBoundingClientRect();
      }
    } else if (rangeOrMark.getClientRects) {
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
    if (!commentsContent) window.ViewerFootnotes?.begin(state.reader,sel.anchorNode);
    const captured = captureRange(state.reader, range);
    if (!captured) return null;
    const highlightSegments = !commentsContent && window.ViewerFootnotes
      ? window.ViewerFootnotes.segments(buildTextMap(state.reader), captured.start, captured.end, window.ViewerFootnotes.domain(sel.anchorNode))
      : [captured];
    if (!highlightSegments.length) return null;
    const segment = commentsContent && (range.startContainer.parentElement || range.startContainer)
      .closest?.(".comments-summary-segment");
    const inCommentQuote = (range.startContainer.parentElement || range.startContainer)
      .closest?.(".comments-summary-quote");
    const parentBody = segment && !inCommentQuote ? segment.querySelector(":scope > div") : null;
    const localAnchor = parentBody ? captureRange(parentBody, range) : null;
    if (commentsContent && !localAnchor) return null;
    return {
      range,
      ...captured,
      highlightSegments,
      ...(localAnchor ? {quote:localAnchor.quote,prefix:localAnchor.prefix,suffix:localAnchor.suffix} : {}),
      parent_id: localAnchor ? segment.dataset.annId : undefined,
    };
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
    const selectionText = buildTextMap(state.reader).text;
    const affected = [...new Map((captured.highlightSegments || [captured]).flatMap(part =>
      window.AnnotationModel.affected(selectionText, state.annotations, part.start, part.end)).map(ann => [ann.id,ann])).values()];
    if (els.removeBtn) {
      els.removeBtn.hidden = !affected.length;
      els.removeBtn.textContent = `Quitar de la selección${affected.length > 1 ? ` (${affected.length})` : ""}`;
    }
    const full = document.getElementById("ann-remove-full");
    state.pending.fullHighlightId = affected.length === 1 ? affected[0].id : null;
    if (full) full.hidden = !state.pending.fullHighlightId;
    if (els.highlightBtn) els.highlightBtn.hidden = Boolean(existing);
    if (els.commentBtn) els.commentBtn.hidden = false;
    if (els.explainBtn) els.explainBtn.hidden = false;
    if (els.generateBtn) els.generateBtn.hidden = state.prompts.length === 0;
    hideGenerateMenu();
    hideAddMenu();
    placeFixed(els.menu, captured.range);
  }

  function showAddMenu() {
    if (!els.addMenu || !els.addBtn || !state.pending) return;
    const rect=els.addBtn.getBoundingClientRect();els.addMenu.hidden=false;
    const pad=8,w=els.addMenu.offsetWidth,h=els.addMenu.offsetHeight;
    let top=rect.bottom+4,left=rect.left;
    if(left+w>innerWidth-pad)left=innerWidth-w-pad;if(top+h>innerHeight-pad)top=rect.top-h-4;
    els.addMenu.style.left=`${Math.max(pad,Math.round(left))}px`;els.addMenu.style.top=`${Math.max(pad,Math.round(top))}px`;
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

  function renderMarkdownHtml(text) { return window.ViewerMarkdown.html(text); }
  function renderRichMarkdown(target,text) { window.ViewerMarkdown.render(target,text,{repo:state.repoId,path:state.path}); }
  function renderNote(target,ann) {const task=document.getElementById('ann-hover-task');if(task)task.hidden=!(ann.tags||[]).some(t=>t.toLowerCase()==='duda');renderRichMarkdown(target,ann.comment);window.ViewerMarkdown.media(target,ann.media);window.ViewerMarkdown.map(target,ann.concept_map);}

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
    const points = [{ x: bands[0].left, y: bands[0].top }, { x: bands[0].right, y: bands[0].top }];
    for (let i = 1; i < bands.length; i += 1) {
      points.push({ x: bands[i - 1].right, y: bands[i].top }, { x: bands[i].right, y: bands[i].top });
    }
    const last = bands[bands.length - 1];
    points.push({ x: last.right, y: last.bottom }, { x: last.left, y: last.bottom });
    for (let i = bands.length - 1; i > 0; i -= 1) {
      points.push({ x: bands[i].left, y: bands[i].top }, { x: bands[i - 1].left, y: bands[i].top });
    }
    const unique = points.filter((point, index) => index === 0 || point.x !== points[index - 1].x || point.y !== points[index - 1].y);
    const radius = 6;
    const corners = unique.map((point, index) => {
      const previous = unique[(index - 1 + unique.length) % unique.length];
      const next = unique[(index + 1) % unique.length];
      const incomingLength = Math.max(1, Math.hypot(point.x - previous.x, point.y - previous.y));
      const outgoingLength = Math.max(1, Math.hypot(next.x - point.x, next.y - point.y));
      const inset = Math.min(radius, incomingLength / 2, outgoingLength / 2);
      return { point, incoming: { x: point.x - ((point.x - previous.x) / incomingLength) * inset, y: point.y - ((point.y - previous.y) / incomingLength) * inset }, outgoing: { x: point.x + ((next.x - point.x) / outgoingLength) * inset, y: point.y + ((next.y - point.y) / outgoingLength) * inset } };
    });
    const path = [`M ${corners[0].outgoing.x} ${corners[0].outgoing.y}`];
    for (let i = 1; i <= corners.length; i += 1) {
      const corner = corners[i % corners.length];
      path.push(`L ${corner.incoming.x} ${corner.incoming.y}`, `Q ${corner.point.x} ${corner.point.y} ${corner.outgoing.x} ${corner.outgoing.y}`);
    }
    path.push("Z");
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
      height: body.style.height,
      overflow: body.style.overflow,
      visibility: body.style.visibility,
    };
    body.style.height = "auto";
    body.style.overflow = "visible";
    body.style.visibility = "hidden";
    const height = Math.ceil(Math.max(body.scrollHeight, body.getBoundingClientRect().height));
    Object.assign(body.style, previous);
    return height;
  }

  function fitConceptPanel(panel, body, geometry, contour) {
    const requiredHeight = naturalConceptHeight(body);
    // Symmetric padding keeps the text centered without touching hover controls.
    const height = Math.max(geometry.height, requiredHeight) + 4;
    const extension = {
      left: 2,
      right: geometry.width - 2,
      top: 2,
      bottom: height - 2,
    };
    const bands = unionConceptBands([...geometry.bands, extension]);
    panel.style.height = `${height}px`;
    body.style.height = "100%";
    contour.svg.setAttribute("viewBox", `0 0 ${geometry.width} ${height}`);
    contour.path.setAttribute("d", conceptContourPath(bands));
  }

  function removeConceptPanels() {
    if (!state.reader) return;
    state.reader.querySelectorAll('[data-concept-ui="panel"]').forEach((panel) => panel.remove());
  }

  function clearConceptSpacing() {
    if (!state.reader) return;
    state.reader.querySelectorAll('[data-concept-ui="spacer"]').forEach(node => node.remove());
    state.reader.querySelectorAll("[data-concept-reserved-space]").forEach((block) => {
      const original = block.dataset.conceptOriginalPaddingBottom;
      if (original) block.style.paddingBottom = original;
      else block.style.removeProperty("padding-bottom");
      delete block.dataset.conceptReservedSpace;
      delete block.dataset.conceptOriginalPaddingBottom;
    });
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

  function reserveAnchoredConceptSpace(panel, marks, nextMarks) {
    const last = marks.at(-1);
    if (!last) return;
    const block = last.closest("p, li, blockquote, td, th, dd, dt, h1, h2, h3, h4, h5, h6, pre");
    const next = nextMarks?.[0];
    const nextGeometry = next ? conceptGeometry(nextMarks) : null;
    const targetTop = nextGeometry
      ? state.reader.getBoundingClientRect().top + nextGeometry.top
      : block?.getBoundingClientRect().bottom;
    if (targetTop == null) return;
    const extra = Math.max(0, Math.ceil(panel.getBoundingClientRect().bottom + 16 - targetTop));
    if (!extra) return;
    if (next && (block?.contains(next) || marks.some(mark => mark.contains(next)))) {
      // Different selections in one paragraph need space in the text flow.
      // Never move a panel independently of its quote.
      const spacer = document.createElement("span");
      spacer.dataset.conceptUi = "spacer";
      spacer.setAttribute("aria-hidden", "true");
      spacer.style.display = "block";
      spacer.style.height = `${extra}px`;
      next.before(spacer);
      // The line break itself can add a line. Account for it once so a short
      // inline selection does not introduce an oversized blank band.
      const actualNext = conceptGeometry(nextMarks);
      if (actualNext) {
        const remaining = panel.getBoundingClientRect().bottom + 16
          - (state.reader.getBoundingClientRect().top + actualNext.top);
        spacer.style.height = `${Math.max(0, extra + remaining)}px`;
      }
    } else {
      addConceptSpacing(block, extra);
    }
  }

  function renderConceptPanelsOnce() {
    if (!state.reader || !state.conceptMode) return;
    const anchored = concepts().map(ann => ({ann, marks: conceptMarks(ann.id)}))
      .filter(item => item.marks.length)
      .sort((a, b) => a.marks[0].compareDocumentPosition(b.marks[0]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    anchored.forEach(({ann, marks}, index) => {
      const geometry = conceptGeometry(marks);
      if (!geometry) return;
      const nextGeometry = conceptGeometry(anchored[index + 1]?.marks || []);
      if (nextGeometry) {
        // A small annotation can lie inside a longer one. Its parent concept
        // uses the preceding part of the passage, rather than covering it.
        geometry.height = Math.min(geometry.height, Math.max(0, nextGeometry.top - geometry.top - 20));
      }
      // Quotes, lists and mid-line selections share the reader's left edge.
      const readerStyle = getComputedStyle(state.reader);
      const left = Math.max(2, parseFloat(readerStyle.paddingLeft) || 0) - 2;
      const available = Math.max(1, state.reader.clientWidth - left - (parseFloat(readerStyle.paddingRight) || 0));
      geometry.left = left;
      geometry.width = available;
      geometry.bands = geometry.bands.map(band => ({...band, left: 2, right: Math.min(geometry.width - 2, band.right)}));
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
      heading.innerHTML = `${window.ViewerIcons.icon("cloud")}<strong>Concepto</strong>`;
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "concept-panel-edit";
      edit.textContent = "Editar";
      edit.addEventListener("click", () => openConceptDialog(ann));
      heading.appendChild(edit);
      const body = document.createElement("div");
      body.className = "concept-panel-body reader";
      body.style.left = "0px";
      body.style.top = "0px";
      body.style.width = "100%";
      body.style.height = "100%";
      renderRichMarkdown(body, ann.concept);
      window.ViewerMarkdown.map(body,ann.concept_map);
      panel.append(heading, body);
      state.reader.appendChild(panel);
      fitConceptPanel(panel, body, geometry, contour);
      reserveAnchoredConceptSpace(panel, marks, anchored[index + 1]?.marks);
    });
  }

  function refreshConceptPanels() {
    removeConceptPanels();
    clearConceptSpacing();
    if (!state.reader || !state.conceptMode) return;
    renderConceptPanelsOnce();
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
    const viewportRect = viewport.getBoundingClientRect();
    const viewportTop = viewportRect.top;
    const middle = viewportTop + viewport.clientHeight / 2;
    const hovered = state.conceptMode
      ? state.reader.querySelector('.concept-panel:hover')?.dataset.annId
      : state.reader.querySelector('mark.md-ann-concept:hover')?.dataset.annId;
    const candidates = concepts().map(ann => {
      const panel = state.conceptMode
        ? Array.from(state.reader.querySelectorAll('.concept-panel')).find(panel => panel.dataset.annId === ann.id)
        : null;
      const geometry = state.conceptMode ? null : conceptGeometry(conceptMarks(ann.id));
      const rect = panel?.getBoundingClientRect();
      const top = rect?.top ?? (geometry ? state.reader.getBoundingClientRect().top + geometry.top : null);
      const height = rect?.height ?? geometry?.height;
      return top == null ? null : {id: ann.id, top, bottom: top + height, center: top + height / 2};
    }).filter(item => item && item.bottom > viewportTop && item.top < viewportRect.bottom);
    const chosen = candidates.find(item => item.id === hovered)
      || candidates.sort((a, b) => Math.abs(a.center - middle) - Math.abs(b.center - middle))[0];
    if (chosen) return {viewport, conceptId: chosen.id, center: chosen.center};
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
    if (!anchor) return;
    if (anchor.conceptId) {
      const panel = state.conceptMode
        ? Array.from(state.reader.querySelectorAll('.concept-panel')).find(panel => panel.dataset.annId === anchor.conceptId)
        : null;
      const rect = panel?.getBoundingClientRect();
      const geometry = state.conceptMode ? null : conceptGeometry(conceptMarks(anchor.conceptId));
      const center = rect ? rect.top + rect.height / 2
        : geometry ? state.reader.getBoundingClientRect().top + geometry.top + geometry.height / 2 : null;
      if (center != null) anchor.viewport.scrollTop += center - anchor.center;
      return;
    }
    if (!anchor.element.isConnected) return;
    const delta = anchor.element.getBoundingClientRect().top - anchor.top;
    if (Math.abs(delta) < 0.5) return;
    anchor.viewport.scrollTop += delta;
  }

  function setConceptMode(on) {
    const scrollAnchor = captureConceptScrollAnchor();
    state.conceptMode = Boolean(on && state.reader && !commentsContent);
    if (state.reader) {
      state.reader.classList.toggle("concept-mode", state.conceptMode);
      state.reader.querySelectorAll(".ocr-page, .page-break").forEach((node) => {
        node.hidden = state.conceptMode;
      });
    }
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
      window.ViewerMarkdown.map(body,ann.concept_map);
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

  function showHover(mark, explicit = false) {
    if (!state.popupsEnabled) return;
    if (!explicit && performance.now() < (state.hoverBlockedUntil || 0)) return;
    // An open popup owns its content until closed. Never swap another comment
    // into it, even if scrolling produces mouseover on a different annotation.
    if (els.hover && !els.hover.hidden) return;
    const ann = commentById(mark.dataset.annId);
    if (!ann || !els.hover || !els.hoverBody) return;
    state.hoverId = ann.id;
    const groups = new Set([ann.group_id]);
    let parent = mark.parentElement?.closest("mark.md-ann-comment");
    while (parent) { groups.add(commentById(parent.dataset.annId)?.group_id); parent=parent.parentElement?.closest("mark.md-ann-comment"); }
    const members = state.annotations.filter(a=>a.type === "comment" && groups.has(a.group_id))
      .sort((a,b)=>(a.order||0)-(b.order||0) || a.id.localeCompare(b.id));
    const picker = document.createElement("div");
    picker.className = "ann-group-picker";
    const wrap = document.createElement("div");
    members.forEach((member, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = member.title || `Comentario ${index+1}`;
      button.title = member.quote;
      button.setAttribute("aria-label", member.title || `Comentario ${index+1}`);
      if (member.tags?.length) {
        const tags=document.createElement("small"); tags.textContent=` · ${member.tags.join(" · ")}`; button.append(tags);
      }
      button.setAttribute("aria-pressed", String(member.id === ann.id));
      button.addEventListener("click", () => {
        state.hoverId = member.id;
        renderNote(wrap, member);
        [...picker.children].forEach(b=>b.setAttribute("aria-pressed", String(b===button)));
      });
      picker.append(button);
    });
    wrap.className = "reader";
    // Comments share the same Markdown/KaTeX compatibility path as concepts.
    renderNote(wrap, ann);
    const count=document.createElement("p"); count.className="ann-group-count";
    count.textContent=`${members.length} comentario${members.length === 1 ? "" : "s"}${groups.size > 1 ? ` · ${groups.size} selecciones superpuestas` : ""}`;
    els.hoverBody.replaceChildren(count, picker, wrap);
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
    document.dispatchEvent(new CustomEvent("viewer:popups-changed",{detail:{enabled:state.popupsEnabled}}));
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
      // Native scrolling can invalidate :hover during compositing. The pointer
      // is still inside the fixed panel even if a spurious mouseout says otherwise.
      if (pointerInsideHover()) return;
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
    state.editScrollTop = null;
    if (els.editOverlay) els.editOverlay.hidden = true;
    if (els.editInput) els.editInput.value = "";
  }

  function openEditDialog() {
    const pending = state.pending;
    if (!pending || !els.editOverlay || !els.editInput) return;
    const range = pending.range;
    const startMath = range?.startContainer?.parentElement?.closest('.katex');
    const endMath = range?.endContainer?.parentElement?.closest('.katex');
    const math = startMath && startMath === endMath ? startMath : null;
    const tex = math?.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    let context = pending;
    if (tex) {
      const formulaRange = document.createRange();
      formulaRange.selectNode(math);
      context = captureRange(state.reader, formulaRange) || pending;
    }
    state.editSelection = {
      math: tex ? math : null,
      quote: tex || pending.quote,
      prefix: context.prefix,
      suffix: context.suffix,
      range: pending.range?.cloneRange(),
    };
    state.editScrollTop = document.getElementById("viewport")?.scrollTop ?? 0;
    hideMenu();
    hideHover();
    els.editInput.value = tex || pending.quote;
    els.editInput.title = tex ? 'Editar fórmula en LaTeX (se conserva su formato matemático)' : '';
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
      let renderedMath = null;
      if (pending.math) {
        const host = document.createElement('span');
        window.katex.render(replacement, host, {
          throwOnError:true,
          displayMode:!!pending.math.closest('.katex-display'),
          output:pending.math.querySelector('.katex-html') ? 'htmlAndMathml' : 'mathml',
        });
        renderedMath = host.querySelector('.katex');
      }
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
          math: !!pending.math,
        }),
      });
      window.getSelection()?.removeAllRanges();
      const liveRange=state.editSelection?.range;
      closeEditDialog();
      if (pending.math?.isConnected && renderedMath) {
        if (!replacement.trim()) {
          (pending.math.closest('.katex-display') || pending.math).remove();
        } else pending.math.replaceWith(renderedMath);
        state.reader.dispatchEvent(new CustomEvent('viewer:markdown-edited',{bubbles:true}));
      } else if(liveRange?.startContainer?.isConnected&&liveRange.endContainer?.isConnected&&state.reader.contains(liveRange.commonAncestorContainer)){
        const node=document.createTextNode(replacement);liveRange.deleteContents();liveRange.insertNode(node);
        node.parentNode?.normalize();state.reader.dispatchEvent(new CustomEvent('viewer:markdown-edited',{bubbles:true}));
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
    let lastGroup="";
    [...state.prompts].sort((a,b)=>["Entender","Relacionar","Organizar","Practicar"].indexOf(a.group)-["Entender","Relacionar","Organizar","Practicar"].indexOf(b.group)).forEach((item) => {
      if(item.group!==lastGroup) {const heading=document.createElement("div");heading.className="ann-generate-group";heading.textContent=item.group;els.generateMenu.append(heading);lastGroup=item.group;}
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
    els.generateBody.setAttribute("role", "status");
    els.generateBody.setAttribute("aria-label", "Generando nota…");
    els.generateBody.innerHTML = '<span class="ann-loading" aria-hidden="true"></span>';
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
      state.generatedProvenance = {kind:"ai", action_id:itemId, prompt_version:data.prompt_version, source_hash:data.source_hash, config_hash:data.config_hash};
      state.generatedMap=data.concept_map;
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
      const preview=document.createElement("details"),summary=document.createElement("summary"),rendered=document.createElement("div");
      preview.className="generated-preview";summary.textContent="Vista previa";rendered.className="reader";preview.append(summary,rendered);
      const updatePreview=()=>{renderRichMarkdown(rendered,input.value);window.ViewerMarkdown.map(rendered,state.generatedMap);};
      input.addEventListener("input", () => {state.generatedMd=input.value;if(preview.open)updatePreview();});
      preview.addEventListener("toggle",()=>{if(preview.open)updatePreview();});
      els.generateBody.replaceChildren(input,preview);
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
    if (state.saving) return;
    const input = els.generateBody && els.generateBody.querySelector(".ann-generate-input");
    const text = (input ? input.value : state.generatedMd || "").trim();
    const pending = state.pending;
    if (!text) return;
    if (!pending || !state.reader) {
      window.alert("No hay una selección asociada. Volvé a generar sobre el texto.");
      return;
    }
    // Use the same transactional editor as handwritten comments.
    openCommentDialog(null);
    state.pending.provenance = state.generatedProvenance || {kind:"ai"};
    state.draftMap=state.generatedMap || null;
    els.input.value = text;
    await saveComment();
    if (els.overlay.hidden) closeGenerateOverlay();
  }

  async function loadPrompts(repoId) {
    const reader = state.reader;
    state.prompts = [];
    if (!repoId || repoId === "base") return;
    try {
      const data = await api(`/api/generate-prompts?repo=${encodeURIComponent(repoId)}`);
      if (state.reader !== reader || state.repoId !== repoId) return;
      const items = Array.isArray(data.items) ? data.items : [];
      state.prompts = items
        .filter((it) => it && it.id && it.title)
        .map((it) => ({ id: String(it.id), title: String(it.title), group:String(it.group || "Entender") }));
    } catch {
      if (state.reader === reader) state.prompts = [];
    }
  }

  function renderMediaEditor() {
    const list=document.getElementById("ann-media-list"); if(!list)return;list.replaceChildren();
    (state.draftMedia || []).forEach((item,index)=>{
      const row=document.createElement("div");row.className="ann-media-row";
      const kind=document.createElement("label");kind.textContent="Tipo";
      const select=document.createElement("select");select.setAttribute("aria-label","Tipo de medio");
      ["image","video"].forEach(value=>{const option=document.createElement("option");option.value=value;option.textContent=value==="image"?"Imagen":"Enlace de video";select.append(option);});
      select.value=item.kind;select.addEventListener("change",()=>item.kind=select.value);kind.append(select);row.append(kind);
      [["title","Título"],["url","URL del medio"],["source_url","Procedencia"],["reason","Por qué ayuda"],["creator","Autor / canal"],["license","Licencia indicada por la fuente"],["language","Idioma"]].forEach(([key,labelText])=>{
        const label=document.createElement("label");label.textContent=labelText;
        const input=document.createElement("input");input.type="text";input.value=item[key] || "";input.addEventListener("input",()=>item[key]=input.value);label.append(input);row.append(label);
      });
      const remove=document.createElement("button");remove.type="button";remove.textContent="Quitar referencia";remove.addEventListener("click",()=>{state.draftMedia.splice(index,1);renderMediaEditor();});row.append(remove);
      const preview=document.createElement("button");preview.type="button";preview.textContent="Previsualizar";
      preview.addEventListener("click",()=>{row.querySelector(".ann-media-preview")?.remove();const target=document.createElement("div");target.className="ann-media-preview";window.ViewerMarkdown.media(target,[item]);row.append(target);});row.append(preview);
      list.append(row);window.ViewerSelects?.enhance(select);
    });
  }

  function openCommentDialog(existing) {
    hideMenu();
    hideHover();
    if (!els.overlay || !els.input) return;
    state.editingId = existing ? existing.id : null;
    state.draftMap=existing?.concept_map || null;
    state.draftMedia=structuredClone(existing?.media || []);
    renderMediaEditor();
    const error = document.getElementById("ann-comment-error");
    if (error) { error.hidden=true; error.replaceChildren(); }
    els.input.value = existing && existing.comment ? existing.comment : "";
    if (els.name) els.name.value = existing?.pinned ? "Resumen" : existing?.title || "";
    if (els.tags) els.tags.value = (existing?.tags || []).join(", ");
    if (els.order) els.order.value = existing?.order || 0;
    if (els.pinned) {
      els.pinned.checked = Boolean(existing?.pinned);
      if (els.name) els.name.disabled = els.pinned.checked;
    }
    if (els.deleteBtn) els.deleteBtn.hidden = !existing;
    els.overlay.hidden = false;
    els.input.focus();
  }

  async function persist() {
    if (!state.revision) throw new Error("No se pudieron cargar las anotaciones. Recargá antes de guardar.");
    if (state.saving) throw new Error("Hay un guardado en curso.");
    const reader = state.reader, repo = state.repoId, path = state.path;
    state.saving = true;
    try {
      const data = await api(annUrl(), {
        method: "PUT", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({annotations:state.annotations,base_revision:state.revision}),
      });
      if (state.reader !== reader || state.repoId !== repo || state.path !== path) {
        const obsolete = new Error("El documento cambió durante el guardado."); obsolete.obsolete = true; throw obsolete;
      }
      state.annotations = data.annotations || state.annotations;
      state.revision = data.revision;
    } catch (err) {
      if (state.reader !== reader || state.repoId !== repo || state.path !== path) err.obsolete = true;
      throw err;
    } finally { state.saving = false; }
  }

  async function addHighlight() {
    if (state.saving) return;
    const pending = state.pending;
    if (!pending || !state.reader) return;
    const parts = pending.highlightSegments || [pending];
    const added = parts.filter(part => !matchingHighlight(part)).map(part => ({
      id: uid(), type: "highlight", quote: part.quote, prefix: part.prefix, suffix: part.suffix,
      ...(pending.parent_id ? {parent_id: pending.parent_id} : {}),
      created: nowIso(), updated: nowIso(),
    }));
    if (!added.length) { hideMenu(); return; }
    state.annotations.push(...added);
    redrawAnnotations();
    hideMenu();
    window.getSelection()?.removeAllRanges();
    try {
      await persist();
    } catch (err) {
      if (err.obsolete) return;
      state.annotations = state.annotations.filter(a => !added.some(item => item.id === a.id));
      for (const ann of added) unwrapId(state.reader, ann.id);
      window.alert(err.message || "No se pudo guardar el resaltado.");
    }
  }

  function redrawAnnotations() {
    const parents = new Set();
    state.reader.querySelectorAll("mark[data-ann-id]").forEach(mark => {
      const parent = mark.parentNode;
      if (!parent) return;
      parents.add(parent);
      mark.replaceWith(...mark.childNodes);
    });
    for (const parent of parents) if (parent.isConnected) parent.normalize();
    if (commentsContent) applyCommentViewAnnotations(state.reader);
    else applyAll(state.reader, state.annotations.filter((ann) => !isNestedComment(ann)));
    document.dispatchEvent(new CustomEvent("viewer:annotations-ready",{detail:{reader:state.reader}}));
  }

  async function removeHighlight() {
    if (state.saving) return;
    const pending = state.pending;
    if (!pending || !state.reader) return;
    const text = buildTextMap(state.reader).text;
    const previous = state.annotations;
    state.annotations = (pending.highlightSegments || [pending]).reduce((items, part) =>
      window.AnnotationModel.subtract(text, items, part.start, part.end, uid, nowIso()), previous);
    try {
      await persist();
      redrawAnnotations();
      hideMenu();
      window.getSelection()?.removeAllRanges();
    } catch (err) {
      if (err.obsolete) return;
      state.annotations = previous;
      window.alert(err.message || "No se pudo quitar el resaltado.");
    }
  }

  async function removeFullHighlight() {
    if (state.saving || !state.pending?.fullHighlightId) return;
    const previous = state.annotations;
    state.annotations = previous.filter(a=>a.id !== state.pending.fullHighlightId);
    try { await persist(); redrawAnnotations(); hideMenu(); window.getSelection()?.removeAllRanges(); }
    catch (err) { if (err.obsolete) return; state.annotations=previous; window.alert(err.message); }
  }

  async function saveComment() {
    if (state.saving) return;
    if (!state.reader || !els.input) return;
    const previous = state.annotations;
    const existing = commentById(state.editingId);
    const pending = existing || state.pending;
    if (!pending) return;
    const parentId = existing?.parent_id || pending.parent_id;
    const same = state.annotations.find(a => a.type === "comment" && a.parent_id === parentId && a.quote === pending.quote && a.prefix === pending.prefix && a.suffix === pending.suffix);
    const ann = {
      ...(existing || {}), id: existing?.id || uid(), type: "comment",
      quote: pending.quote, prefix: pending.prefix, suffix: pending.suffix,
      group_id: existing?.group_id || pending.group_id || same?.group_id || uid(),
      title: els.pinned?.checked ? "Resumen" : els.name?.value || "", tags: (els.tags?.value || "").split(",").map(t=>t.trim()).filter(Boolean),
      order: Number(els.order?.value || 0), pinned: !parentId && Boolean(els.pinned?.checked),
      comment: els.input.value, created: existing?.created || nowIso(), updated: nowIso(),
      provenance: existing?.provenance || pending.provenance || {kind: "user"},
      concept_map:state.draftMap, media:state.draftMedia || [],
      ...(parentId ? {parent_id: parentId} : {}),
    };
    const localCommentEdit=Boolean(existing&&commentsContent&&!isNestedComment(ann)&&
      existing.order===ann.order&&Boolean(existing.pinned)===Boolean(ann.pinned)&&
      JSON.stringify(existing.tags||[])===JSON.stringify(ann.tags||[])&&
      (!commentsFilter||(ann.tags||[]).includes(commentsFilter)));
    state.annotations = previous.filter(a=>a.id!==ann.id).map(a=>ann.pinned && a.type === "comment" ? {...a,pinned:false}:a).concat(ann);
    if (els.saveBtn) { els.saveBtn.disabled = true; els.saveBtn.textContent="Guardando…"; }
    try {
      await persist();
      if (commentsContent) {
        if (isNestedComment(ann)) redrawAnnotations();
        else if(localCommentEdit&&updateVisibleComment(ann))commentsEntries=commentsEntries.map(entry=>entry.ann.id===ann.id?{...entry,ann}:entry);
        else refreshCommentsSummary();
      } else {
        redrawAnnotations();
      }
      closeCommentDialog();
      window.getSelection()?.removeAllRanges();
      return true;
    } catch (err) {
      if (err.obsolete) return false;
      state.annotations = previous;
      // Keep every draft field; conflicts require an explicit reload and review.
      const error = document.getElementById("ann-comment-error");
      if (error) {
        error.hidden = false;
        error.textContent = err.message || "No se pudo guardar el comentario.";
        if (err.status === 409) {
          const reload = document.createElement("button");
          reload.type="button"; reload.textContent="Cargar versión actual para comparar";
          reload.addEventListener("click", async ()=>{
            reload.disabled = true;
            try {
              const data = await api(annUrl());
              state.annotations=data.annotations; state.revision=data.revision;
              redrawAnnotations();
              const latest=commentById(state.editingId);
              const preview=document.createElement("pre");
              preview.textContent=latest ? `Versión guardada:\n${latest.title || ""}\n${latest.comment}` : "El comentario no está en la versión actual. Tu borrador sigue en el editor.";
              error.replaceChildren(document.createTextNode("Revisá la versión actual antes de guardar tu borrador."),preview);
              if (!latest && state.editingId) { state.editingId=null; state.pending={quote:ann.quote,prefix:ann.prefix,suffix:ann.suffix,group_id:ann.group_id}; }
            } catch (reloadError) { error.append(document.createTextNode(reloadError.message)); reload.disabled=false; }
          });
          error.append(reload);
        }
      } else window.alert(err.message || "No se pudo guardar el comentario.");
      return false;
    } finally {
      if (els.saveBtn) { els.saveBtn.disabled = false; els.saveBtn.textContent="Guardar"; }
    }
  }

  async function deleteComment(id) {
    if (state.saving) return;
    const ann = commentById(id);
    if (!ann || !state.reader) return;
    const previous = state.annotations;
    state.annotations = previous.filter(a => a.id !== id);
    try {
      await persist();
      if (commentsContent && !isNestedComment(ann)) refreshCommentsSummary();
      else redrawAnnotations();
      closeCommentDialog();
      hideHover();
    } catch (err) {
      if (err.obsolete) return;
      state.annotations = previous;
      window.alert(err.message || "No se pudo borrar el comentario.");
    }
  }

  async function saveConcept() {
    if (state.saving) return;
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
        if (err.obsolete) return;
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
      ...(pending.parent_id ? {parent_id: pending.parent_id} : {}),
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
      if (err.obsolete) return;
      state.annotations = state.annotations.filter((a) => a.id !== ann.id);
      unwrapId(state.reader, ann.id);
      refreshConceptPanels();
      window.alert(err.message || "No se pudo guardar el concepto.");
    }
  }

  async function deleteConcept(id) {
    if (state.saving) return;
    const ann = conceptById(id);
    if (!ann || !state.reader) return;
    unwrapId(state.reader, ann.id);
    state.annotations = state.annotations.filter((a) => a.id !== ann.id);
    closeConceptDialog();
    refreshConceptPanels();
    try {
      await persist();
    } catch (err) {
      if (err.obsolete) return;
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
  let commentsInitialScroll = 0;
  let commentsSourceText = "";
  let commentsEntries = [];
  let commentsFilter = "";
  const commentsPositions = new Map();

  function fillCommentSegment(segment, ann, index) {
    const body=segment.querySelector(":scope > div") || document.createElement("div");
    renderNote(body,ann);
    const contentTitle=body.firstElementChild?.textContent?.trim() || body.textContent?.trim();
    const heading=segment.querySelector(":scope > .comments-summary-heading") || document.createElement("h2");
    heading.textContent=ann.title?.trim() || contentTitle || `Comentario ${index+1}`;
    if(ann.pinned)heading.textContent=`Apertura · ${heading.textContent}`;
    heading.dataset.outlineLabel=heading.textContent;heading.className="comments-summary-heading";heading.tabIndex=0;
    heading.setAttribute("aria-label",`${heading.textContent}. Texto comentado: ${ann.quote}`);
    const quote=document.createElement("span");quote.className="comments-summary-quote";quote.dataset.readerUi="comment-quote";quote.setAttribute("role","tooltip");quote.textContent=ann.quote;heading.append(quote);
    if(!heading.parentNode)segment.append(heading,body);
    applyAll(body,state.annotations.filter(item=>item.parent_id===ann.id));
  }

  function updateVisibleComment(ann) {
    const segment=[...state.reader.querySelectorAll(".comments-summary-segment")].find(node=>node.dataset.annId===ann.id);
    if(!segment)return false;
    fillCommentSegment(segment,ann,[...state.reader.querySelectorAll(".comments-summary-segment")].indexOf(segment));
    return true;
  }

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

  function isNestedComment(ann) {
    return ann?.type === "comment" && Boolean(ann.parent_id);
  }

  function refreshCommentsSummary() {
    commentsEntries = window.AnnotationModel.ordered(
      commentsSourceText,
      state.annotations.filter((ann) => !isNestedComment(ann)),
    );
    renderCommentsSummary();
    document.dispatchEvent(new CustomEvent("viewer:reading-view-changed", {detail:{reader:state.reader,comments:true}}));
  }

  function commentViewAnnotations() {
    return state.annotations.filter((ann) => (
      isNestedComment(ann) || ann.type !== "comment" && (
        Boolean(ann.parent_id) ||
        (commentsSourceText && findQuoteOffset(commentsSourceText, ann.quote, ann.prefix, ann.suffix) == null)
      )
    ));
  }

  function applyCommentViewAnnotations(reader) {
    const scoped = new Map(), unscoped = [];
    for (const ann of commentViewAnnotations()) {
      const parent = ann.parent_id && commentById(ann.parent_id);
      if (isNestedComment(ann) && !parent) continue;
      if (parent) {
        if (!scoped.has(parent.id)) scoped.set(parent.id, []);
        scoped.get(parent.id).push(ann);
      } else unscoped.push(ann);
    }
    applyAll(reader, unscoped);
    for (const segment of reader.querySelectorAll(".comments-summary-segment")) {
      const body = segment.querySelector(":scope > div");
      if (body) applyAll(body, scoped.get(segment.dataset.annId) || []);
    }
  }

  function syncCommentsToggle() {
    const button = document.getElementById("comments-view-toggle");
    if (!button) return;
    button.disabled = !state.reader || !commentsReady;
    button.classList.toggle("active", Boolean(commentsContent));
    button.setAttribute("aria-pressed", String(Boolean(commentsContent)));
    const label = commentsContent ? "Volver al texto Markdown (Option/Alt+8)" : "Mostrar solo comentarios (Option/Alt+8)";
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  function renderCommentsSummary() {
    const reader = state.reader, viewport = document.getElementById("viewport");
    const summary = document.createElement("section");
    summary.dataset.readerUi = "comments";
    summary.className = "comments-summary";
    const title = document.createElement("h1");
    title.textContent = "Comentarios";
    summary.append(title);
    const controls = document.createElement("div");
    controls.dataset.readerUi = "comment-filters";
    controls.className = "comments-filters";
    const tags = [...new Set(commentsEntries.flatMap(({ann})=>ann.tags || []))].sort();
    if (!tags.includes(commentsFilter)) commentsFilter = "";
    const visible = commentsEntries.filter(({ann})=>!commentsFilter || (ann.tags || []).includes(commentsFilter));
    const label = document.createElement("label");
    label.textContent = "Etiqueta ";
    const filter = document.createElement("select");
    filter.setAttribute("aria-label", "Filtrar comentarios por etiqueta");
    ["", ...tags].forEach(tag=>{
      const option = document.createElement("option");
      option.value = tag; option.textContent = tag || "Todos"; filter.append(option);
    });
    filter.value = commentsFilter;
    filter.addEventListener("change", ()=>{
      commentsFilter = filter.value;
      try { sessionStorage.setItem(commentsPositionKey()+":filter", commentsFilter); } catch { /* Memory fallback. */ }
      window.ReadAloud?.stop();
      renderCommentsSummary(); viewport.scrollTop = 0; commentsInitialScroll = 0;
      document.dispatchEvent(new CustomEvent("viewer:reading-view-changed", {detail:{reader}}));
    });
    label.append(filter); controls.append(label);
    const count = document.createElement("span");
    count.className = "comments-count";
    count.textContent = `${visible.length} de ${commentsEntries.length}${commentsFilter ? " · Filtro activo" : ""}`;
    controls.append(count);
    if (commentsFilter) {
      const clear = document.createElement("button"); clear.type="button"; clear.textContent="Limpiar";
      clear.addEventListener("click", ()=>{filter.value="";filter.dispatchEvent(new Event("change"));}); controls.append(clear);
      const hint = document.createElement("p");
      hint.textContent = "Quitá el filtro para escuchar todos los comentarios. El audio filtrado estará disponible con las nuevas versiones de grabación.";
      controls.append(hint);
    }
    summary.append(controls);
    let pendingHeading = false;
    visible.forEach(({ann,offset},index)=>{
      if (offset===Infinity && !pendingHeading && !ann.pinned) {
        const heading=document.createElement("h2"); heading.textContent="Ubicación pendiente"; summary.append(heading); pendingHeading=true;
      }
      const segment=document.createElement("section"); segment.className="comments-summary-segment"; segment.dataset.annId=ann.id;
      fillCommentSegment(segment,ann,index);summary.append(segment);
    });
    if (!visible.length) {
      const empty=document.createElement("p"); empty.textContent="No hay comentarios para esta vista. Presioná 8 para volver al texto."; summary.append(empty);
    }
    reader.replaceChildren(summary);
    applyCommentViewAnnotations(reader);
    window.ViewerSelects?.enhance(filter);
    window.ReadAloud?.setContext(state.repoId, state.path, "comments", commentsFilter ? "Quitá el filtro para escuchar todos los comentarios" : "", commentsEntries.map(({ann})=>ann.id));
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
      commentsSourceText = text;
      commentsEntries = window.AnnotationModel.ordered(text, state.annotations.filter((ann) => !isNestedComment(ann)));
      try { commentsFilter = sessionStorage.getItem(commentsPositionKey()+":filter") || ""; } catch { commentsFilter = ""; }
      commentsContent = document.createDocumentFragment();
      while (reader.firstChild) commentsContent.append(reader.firstChild);
      renderCommentsSummary();
      viewport.scrollTop = recalledCommentsScroll();
      commentsInitialScroll = viewport.scrollTop;
    } else {
      rememberCommentsScroll(viewport);
      const top = viewport.getBoundingClientRect().top + viewport.clientTop;
      const segments = [...reader.querySelectorAll(".comments-summary-segment")];
      const current = segments.find(segment => segment.getBoundingClientRect().bottom > top)
        || segments.at(-1);
      const commentId = current?.dataset.annId;
      const navigated = Math.abs(viewport.scrollTop - commentsInitialScroll) > 1;
      reader.replaceChildren(commentsContent);
      commentsContent = null;
      commentsSourceText = "";
      viewport.scrollTop = commentsScroll;
      if (alignComment && commentId && navigated) {
        const group = commentById(commentId)?.group_id;
        const mark = [...reader.querySelectorAll("mark.md-ann-comment[data-ann-id]")]
          .find(node => node.dataset.annId === commentId || (group && commentById(node.dataset.annId)?.group_id === group));
        const passage = mark?.closest("p, li, blockquote, h1, h2, h3, h4, h5, h6, td, th") || mark;
        if (passage) viewport.scrollTop += passage.getBoundingClientRect().top - top;
      }
      if (alignComment) window.ReadAloud?.setContext(state.repoId, state.path);
      else window.ReadAloud?.stop();
    }
    syncConceptToggle();
    syncCommentsToggle();
    document.dispatchEvent(new CustomEvent("viewer:reading-view-changed", {detail: {reader,comments:on}}));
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
    state.revision = null;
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
    if (state.reader !== reader || !reader.isConnected) return;
    try {
      const data = await api(`/api/annotations?repo=${encodeURIComponent(repoId)}&path=${encodeURIComponent(path)}`);
      if (state.reader !== reader) return;
      state.annotations = data.annotations || [];
      state.revision = data.revision;
      applyAll(reader, state.annotations.filter((ann) => !isNestedComment(ann)));
      document.dispatchEvent(new CustomEvent("viewer:annotations-ready",{detail:{reader}}));
      commentsReady = true;
      window.TaskUI?.ready(reader,repoId,path,state.annotations,showHover);
      syncCommentsToggle();
      syncConceptToggle();
    } catch (err) {
      if (state.reader !== reader || !reader.isConnected) return;
      state.annotations = [];
      state.revision = null;
      window.alert(err.message || "No se pudieron cargar las anotaciones.");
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
    if (els.addMenu) els.addMenu.addEventListener("mousedown",ev=>ev.preventDefault());
    if (els.highlightBtn) els.highlightBtn.addEventListener("click", () => addHighlight());
    if (els.explainBtn) {
      els.explainBtn.addEventListener("click", () => {
        if (!state.pending) return;
        const text = state.pending.quote;
        const position = window.Philosopher?.capture()?.position;
        hideMenu();
        window.ViewerTextChat?.askSelection({
          text, position,
          prefix:state.pending.prefix,
          suffix:state.pending.suffix,
          parent_id:state.pending.parent_id,
          repo:state.repoId,
          path:state.path,
        });
      });
    }
    if (els.removeBtn) els.removeBtn.addEventListener("click", () => removeHighlight());
    document.getElementById("ann-remove-full")?.addEventListener("click", removeFullHighlight);
    if (els.generateBtn) {
      els.generateBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!state.pending || state.prompts.length === 0) return;
        if (els.generateMenu && !els.generateMenu.hidden) hideGenerateMenu();
        else showGenerateMenu();
      });
    }
    if(els.addBtn)els.addBtn.addEventListener('click',ev=>{
      ev.preventDefault();ev.stopPropagation();
      if(!state.pending)return;
      if(!els.addMenu.hidden)hideAddMenu();else{hideGenerateMenu();showAddMenu();}
    });
    if(els.addAuthor)els.addAuthor.addEventListener('click',()=>{
      if(!state.pending)return;
      const selection=state.pending.quote,context={repo:state.repoId,path:state.path};
      hideMenu();window.AuthorsUI?.add(selection,context);
    });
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
    if (els.pinned) {
      els.pinned.addEventListener("change", () => {
        if (!els.name) return;
        els.name.disabled = els.pinned.checked;
        if (els.pinned.checked) els.name.value = "Resumen";
        else if (els.name.value === "Resumen") els.name.value = "";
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
    document.getElementById("ann-media-add")?.addEventListener("click",()=>{
      if((state.draftMedia || []).length>=8)return;
      state.draftMedia.push({kind:"image",title:"",url:"",source_url:"",reason:""});renderMediaEditor();
    });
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
    document.getElementById('ann-hover-task')?.addEventListener('click',()=>{const ann=commentById(state.hoverId);if(ann)window.TaskUI?.capture({repoId:state.repoId,path:state.path,ann});hideHover();});
    document.getElementById("ann-hover-add")?.addEventListener("click", () => {
      const ann = commentById(state.hoverId);
      if (!ann) return;
      state.pending = {quote:ann.quote,prefix:ann.prefix,suffix:ann.suffix,group_id:ann.group_id};
      openCommentDialog(null);
      if (els.order) els.order.value = Math.max(...state.annotations.filter(a=>a.group_id===ann.group_id).map(a=>a.order||0))+1;
    });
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
      els.hover.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0 || ev.pointerType === "touch" || els.hover.hidden) return;
        if (ev.target.closest("button, a, input, textarea, select, [contenteditable='true']")) return;
        clearTimeout(state.hoverTimer);
        const startX = ev.clientX;
        const startY = ev.clientY;
        const startRect = els.hover.getBoundingClientRect();
        let dragging = false;
        const move = (moveEvent) => {
          const dx = moveEvent.clientX - startX;
          const dy = moveEvent.clientY - startY;
          if (!dragging && Math.hypot(dx, dy) < 5) return;
          if (!dragging) {
            dragging = true;
            const selection = window.getSelection();
            const anchor = selection?.anchorNode;
            if (anchor && els.hover.contains(anchor)) selection.removeAllRanges();
            els.hover.setPointerCapture(ev.pointerId);
          }
          moveEvent.preventDefault();
          const maxLeft = Math.max(8, window.innerWidth - els.hover.offsetWidth - 8);
          const maxTop = Math.max(8, window.innerHeight - els.hover.offsetHeight - 8);
          const left = Math.min(maxLeft, Math.max(8, startRect.left + dx));
          const top = Math.min(maxTop, Math.max(8, startRect.top + dy));
          els.hover.style.left = `${Math.round(left)}px`;
          els.hover.style.top = `${Math.round(top)}px`;
          state.hoverPointer = { x: moveEvent.clientX, y: moveEvent.clientY };
        };
        const finish = () => {
          document.removeEventListener("pointermove", move, true);
          document.removeEventListener("pointerup", finish, true);
          document.removeEventListener("pointercancel", finish, true);
        };
        document.addEventListener("pointermove", move, true);
        document.addEventListener("pointerup", finish, true);
        document.addEventListener("pointercancel", finish, true);
      });
      els.hover.addEventListener("mouseenter", () => clearTimeout(state.hoverTimer));
      els.hover.addEventListener("mouseleave", (ev) => scheduleHideHover(ev.relatedTarget));
      els.hover.addEventListener("wheel", blockHoverDuringScroll, { passive: true });
      els.hover.addEventListener("scroll", blockHoverDuringScroll, true);
    }

    document.addEventListener("pointermove", ev => {
      state.hoverPointer = { x: ev.clientX, y: ev.clientY };
      if (!els.hover || els.hover.hidden) return;
      if (pointerInsideHover() || ev.target.closest?.("mark.md-ann-comment")) clearTimeout(state.hoverTimer);
      else scheduleHideHover(ev.target);
    }, { passive: true });

    document.addEventListener("keydown", ev=>{
      const mark=ev.target.closest?.("mark.md-ann-comment");
      if (mark && state.reader?.contains(mark) && ["Enter"," "].includes(ev.key) && !window.ViewerDialogs?.active()) {
        ev.preventDefault(); hideHover(); showHover(mark,true); els.hoverBody?.querySelector("button")?.focus();
      }
    });
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("mousedown", (ev) => {
      if (!isUi(ev.target)) {
        hideMenu(); hideHover();
        if (!commentsContent && state.reader?.contains(ev.target)) window.ViewerFootnotes?.begin(state.reader,ev.target);
      }
    });
    document.addEventListener("keydown", (ev) => {
      const target = ev.target;
      const typing = target && (
        target.matches?.("input, textarea, select") || target.isContentEditable
      );
      if (
        window.ViewerShortcuts.key(ev) === "x" &&
        !window.ViewerShortcuts.typingOutsideEditor(ev) &&
        !window.ViewerDialogs?.active() &&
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
        hideHover();
        showHover(commentMark, true);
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
      viewport.addEventListener("wheel", blockHoverDuringScroll, { passive: true });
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

  window.PersonalComments = {openFor:mark=>{hideHover();showHover(mark,true);}, hide:hideHover};

  window.ViewerAnnotations = {
    async addConversationComment({repo, path, quote, prefix = "", suffix = "", parent_id, comment}) {
      if (state.repoId !== repo || state.path !== path || !state.reader) {
        throw new Error("El documento seleccionado ya no está abierto.");
      }
      if (typeof quote !== "string" || !quote.trim() || typeof comment !== "string" || !comment.trim()) {
        throw new Error("La respuesta o la selección están vacías.");
      }
      const map = buildTextMap(state.reader);
      const start = findQuoteOffset(map.text, quote, prefix, suffix);
      if (start == null || map.text.slice(start, start + quote.length) !== quote) {
        throw new Error("La selección ya no coincide exactamente con el texto abierto.");
      }
      state.editingId = null;
      state.pending = {quote, prefix, suffix, ...(parent_id ? {parent_id} : {}), group_id: uid(), provenance: {kind: "ai", source: "chat"}};
      state.draftMap = null;
      state.draftMedia = [];
      if (els.name) els.name.value = "Respuesta del chat";
      if (els.tags) els.tags.value = "chat";
      if (els.order) els.order.value = "0";
      if (els.pinned) els.pinned.checked = false;
      if (els.input) els.input.value = comment.trim();
      if (!await saveComment()) throw new Error("No se pudo guardar la respuesta como comentario.");
    },
  };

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
