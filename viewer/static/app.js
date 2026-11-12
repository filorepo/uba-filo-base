/* global marked, renderMathInElement */

(() => {
  "use strict";

  const SIDEBAR_DEFAULT = 240;
  const SIDEBAR_MIN = 240;
  const SIDEBAR_MAX = 560;
  let sidebarFitGen = 0;
  let princeGame = null;

  const REPO_META = {
    extras: { icon: "book-stack", meta: "Lecturas independientes" },
    base: { icon: "graduation-cap", meta: "uba-filo-base" },
    "12001": { icon: "book", meta: "Historia Antigua · 12001" },
    "12005": { icon: "calculator", meta: "Lógica · 12005" },
    "12012": { icon: "light-bulb", meta: "Fundamentos · 12012" },
  };

  /** Materias con atajo/sección EJERCICIOS. Fuente de verdad de la allowlist. Hoy: Lógica. */
  const EJERCICIOS_REPOS = ["12005"];
  /** EVALUAR se habilita donde hay programa y configuración académica curada. */
  const EVALUAR_REPOS = ["12001", "12012"];

  const SHORTCUTS = [
    { icon: "book-stack", label: "LIBROS", path: "__biblioteca__", repos: ["extras"] },
    { icon: "home", label: "HOME", path: "__home__" },
    { icon: "badge-check", label: "ESTADO", path: "__estado__", repos: "base" },
    { icon: "stats-up-square", label: "PROGRESO", path: "__progress__", repos: "materia" },
    { icon: "clipboard-check", label: "EVALUAR", path: "__evaluar__", repos: EVALUAR_REPOS },
    { icon: "check-circle", label: "TODO", path: "__todo__" },
    { icon: "book", label: "README", path: "README.md" },
    { icon: "calendar", label: "CRONOGRAMA", path: "CRONOGRAMA.md", repos: "materia" },
    { icon: "notes", label: "CURSADA", path: "__cursada__", repos: "materia" },
    { icon: "page-edit", label: "TRABAJOS PRÁCTICOS", path: "__tps__", repos: "materia" },
    { icon: "calculator", label: "EJERCICIOS", path: "ejercicios/README.md", repos: EJERCICIOS_REPOS },
    { icon: "spark", label: "RECURSOS", path: "__recursos__", repos: "materia" },
    { icon: "badge-check", label: "MATERIAL EXÁMENES", path: "__examenes__", repos: "materia" },
    { icon: "book-stack", label: "BIBLIOGRAFIA", path: "__biblioteca__", repos: "materia" },
    { icon: "folder", label: "ADMINISTRACION", path: "administracion", repos: "materia" },
    { icon: "graduation-cap", label: "AUTORES", path: "__autores__", repos:"base" },
    { icon: "network", label: "ORBE", path: "__orbe__", repos: "base" },
  ];
  const SHORTCUT_ORDER_KEY = "uba-viewer-sidebar-order:v1";

  function shortcutOrder(repoId) {
    try {
      const saved = JSON.parse(localStorage.getItem(SHORTCUT_ORDER_KEY) || "{}");
      return Array.isArray(saved[repoId]) ? saved[repoId] : [];
    } catch (_) { return []; }
  }

  function saveShortcutOrder(repoId, buttons) {
    try {
      const saved = JSON.parse(localStorage.getItem(SHORTCUT_ORDER_KEY) || "{}");
      saved[repoId] = buttons.map((button) => button.dataset.shortcutId);
      localStorage.setItem(SHORTCUT_ORDER_KEY, JSON.stringify(saved));
    } catch (_) { /* Keep the menu usable when storage is unavailable. */ }
  }

  function orderShortcuts(repoId) {
    const saved = shortcutOrder(repoId);
    if (!saved.length) return;
    const rank = new Map(saved.map((id, index) => [id, index]));
    const buttons = [...els.shortcuts.querySelectorAll(":scope > button[data-shortcut-id]")];
    buttons.sort((a, b) => (rank.get(a.dataset.shortcutId) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.dataset.shortcutId) ?? Number.MAX_SAFE_INTEGER));
    buttons.forEach((button) => els.shortcuts.insertBefore(button, document.getElementById("archivos-panel")));
  }

  function enableShortcutDragging(repoId) {
    const buttons = [...els.shortcuts.querySelectorAll(":scope > button[data-shortcut-id]")];
    let dragged = null;
    buttons.forEach((button) => {
      button.draggable = true;
      button.addEventListener("dragstart", (event) => {
        dragged = button;
        button.classList.add("is-dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", button.dataset.shortcutId);
      });
      button.addEventListener("dragend", () => {
        button.classList.remove("is-dragging");
        buttons.forEach((item) => item.classList.remove("drop-before", "drop-after"));
        dragged = null;
      });
      button.addEventListener("dragover", (event) => {
        if (!dragged || dragged === button) return;
        event.preventDefault();
        const after = event.clientY > button.getBoundingClientRect().top + button.offsetHeight / 2;
        button.classList.toggle("drop-after", after);
        button.classList.toggle("drop-before", !after);
      });
      button.addEventListener("dragleave", () => button.classList.remove("drop-before", "drop-after"));
      button.addEventListener("drop", (event) => {
        event.preventDefault();
        if (!dragged || dragged === button) return;
        const after = event.clientY > button.getBoundingClientRect().top + button.offsetHeight / 2;
        els.shortcuts.insertBefore(dragged, after ? button.nextSibling : button);
        saveShortcutOrder(repoId, [...els.shortcuts.querySelectorAll(":scope > button[data-shortcut-id]")]);
        button.classList.remove("drop-before", "drop-after");
      });
    });
  }

  const TODO_STATUS_OPTS = [
    { value: "por_hacer", label: "Por hacer" },
    { value: "en_progreso", label: "En progreso" },
    { value: "completo", label: "Completo" },
  ];

  const DOW = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const CAL_FROM = "2026-08-05";
  const CAL_TO = "2026-12-23";
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIPO_LABEL = {
    teorico: "teórico",
    practico: "práctico",
    "teorico-practico": "teórico-práctico",
    parcial: "parcial",
    recuperatorio: "recuperatorio",
    final: "final",
    tp: "TP",
    examen: "examen",
    clase: "clase",
  };
  const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"]);
  const VIDEO_EXT = new Set([".mp4", ".webm"]);
  const AUDIO_EXT = new Set([".mp3", ".wav", ".m4a", ".ogg"]);
  const TEXT_EXT = new Set([
    ".md",
    ".txt",
    ".json",
    ".csv",
    ".py",
    ".html",
    ".css",
    ".js",
    ".ts",
    ".yml",
    ".yaml",
    ".toml",
    ".sh",
  ]);

  const FILE_ICON = {
    ".md": "page",
    ".txt": "page",
    ".pdf": "page-star",
    ".mp4": "video-camera",
    ".mp3": "sound-high",
    ".png": "frame",
    ".jpg": "frame",
    ".jpeg": "frame",
    ".gif": "frame",
    ".webp": "frame",
    ".svg": "frame",
    ".epub": "book",
  };

  const FMT_ORDER = [".pdf", ".md", ".epub", ".txt", ".mp4", ".mp3"];
  const FMT_LABEL = {
    ".pdf": "PDF",
    ".md": "MD",
    ".epub": "EPUB",
    ".txt": "TXT",
    ".mp4": "MP4",
    ".mp3": "MP3",
  };
  const PREFERRED_EXT = [".md", ".pdf", ".epub", ".txt", ".mp4", ".mp3"];

  function formatIcon(element, ext, name) {
    const label = FMT_LABEL[ext] || ext.replace(".", "").toUpperCase() || "Archivo";
    element.innerHTML = window.ViewerIcons.file(ext);
    element.setAttribute("aria-label", `${label}: ${name}`);
    element.title = `${label}: ${name}`;
  }

  const state = {
    repos: [],
    repoId: null,
    path: null,
    mdContext: null,
    shownRepoId: null,
    shownPath: null,
    exactMdScrollRestore: null,
    treeCache: new Map(),
    searchTimer: null,
    searchRequest: 0,
    searchAbort: null,
    homeData: null,
    applyingHash: false,
    historyNavQueued: false,
    sidebarGen: 0,
    bootSeq: 0,
    fileGen: 0,
    posTimer: null,
    restoringPos: false,
    archivosOpen: false,
    zenMode: false,
    mdSource: null,
    mdEdit: null,
    mdDrafts: new Map(),
  };

  const els = {
    repoPicker: document.getElementById("repo-picker"),
    repoTrigger: document.getElementById("repo-trigger"),
    repoTriggerLabel: document.getElementById("repo-trigger-label"),
    repoMenu: document.getElementById("repo-menu"),
    shortcuts: document.getElementById("shortcuts"),
    sections: document.getElementById("sections"),
    crumb: document.getElementById("crumb"),
    viewport: document.getElementById("viewport"),
    sidebarResize: document.getElementById("sidebar-resize"),
    searchOpen: document.getElementById("search-open"),
    searchClose: document.getElementById("search-close"),
    searchOverlay: document.getElementById("search-overlay"),
    searchInput: document.getElementById("search-input"),
    searchHint: document.getElementById("search-hint"),
    searchResults: document.getElementById("search-results"),
    openEditor: document.getElementById("open-editor"),
    editMd: document.getElementById("edit-md"),
    editControls: document.getElementById("markdown-edit-controls"),
    editBadge: document.getElementById("markdown-edit-badge"),
    publishMd: document.getElementById("publish-md"),
    copyMd: document.getElementById("copy-md"),
    exportPdf: document.getElementById("export-pdf"),
    exportDocx: document.getElementById("export-docx"),
    docActions: document.getElementById("doc-actions"),
    zenToggle: document.getElementById("zen-mode-toggle"),
    helpOverlay: document.getElementById("help-overlay"),
    helpClose: document.getElementById("help-close"),
    gotoPageOverlay: document.getElementById("goto-page-overlay"),
    gotoPageForm: document.getElementById("goto-page-form"),
    gotoPageInput: document.getElementById("goto-page-input"),
    gotoPageHint: document.getElementById("goto-page-hint"),
  };

  function markShown(repoId, path) {
    state.shownRepoId = repoId;
    state.shownPath = path || null;
    // Markdown y packs conservan su restauración específica (página OCR / expandibles).
    // Las demás rutas restauran el desplazamiento del viewport una vez montadas.
    if (path == null || (!String(path).endsWith(".md") && !String(path).startsWith("__tag__/"))) {
      restoreMdPos(repoId, path || "__home__", null);
    }
    window.dispatchEvent(
      new CustomEvent("viewer:context-changed", {
        detail: { repoId, path: path || null },
      })
    );
  }

  function closePrinceGame() {
    if (!princeGame || !els.viewport) return false;
    const current = princeGame;
    princeGame = null;
    window.removeEventListener("keydown", current.onKey, true);
    if (current.host.isConnected) {
      els.viewport.replaceChildren(...current.nodes);
      els.viewport.scrollTop = current.scrollTop;
    }
    return true;
  }

  function openPrinceGame() {
    if (princeGame || !els.viewport) return;
    const nodes = [...els.viewport.childNodes];
    const host = document.createElement("div");
    host.className = "prince-game-host";
    const frame = document.createElement("iframe");
    frame.className = "prince-game-frame";
    frame.title = "Prince of Persia";
    frame.src = "https://princejs.com/";
    frame.allow = "fullscreen; gamepad";
    frame.referrerPolicy = "no-referrer";
    const exit = document.createElement("button");
    exit.type = "button";
    exit.className = "prince-game-exit";
    exit.textContent = "Salir (Esc)";
    exit.addEventListener("click", closePrinceGame);
    host.append(frame, exit);
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closePrinceGame();
    };
    princeGame = {host, nodes, scrollTop: els.viewport.scrollTop, onKey};
    els.viewport.replaceChildren(host);
    els.viewport.scrollTop = 0;
    window.addEventListener("keydown", onKey, true);
    frame.addEventListener("load", () => frame.focus(), {once:true});
  }

  function mondayOf(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - day);
    return x;
  }

  function isoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function addDays(d, n) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }

  function parseIso(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function tipoLabel(tipo) {
    if (!tipo) return "";
    return TIPO_LABEL[tipo] || tipo.replace(/-/g, " ");
  }

  function eventLabel(ev) {
    const materia = ev.repo_label || ev.repo || "";
    const tipo = tipoLabel(ev.tipo);
    const title = ev.title || "";
    return [materia, tipo, title].filter(Boolean).join(" · ");
  }

  function repoMeta(id) {
    return REPO_META[id] || { icon: "book", meta: id };
  }

  function extOf(path) {
    const i = path.lastIndexOf(".");
    return i >= 0 ? path.slice(i).toLowerCase() : "";
  }

  function encodePath(path) {
    return path
      .split("/")
      .map((p) => encodeURIComponent(p))
      .join("/");
  }

  function rawUrl(repoId, path) {
    return `/raw/${encodeURIComponent(repoId)}/${encodePath(path)}`;
  }

  async function addVideoSubtitles(video, repoId, videoPath, gen) {
    const subtitlePath = videoPath.replace(/\.[^/.]+$/, ".vtt");
    if (subtitlePath === videoPath) return;
    try {
      const response = await fetch(rawUrl(repoId, subtitlePath), { method: "HEAD" });
      if (!response.ok || gen !== state.fileGen || state.path !== videoPath) return;
      const track = document.createElement("track");
      track.setAttribute("kind", "subtitles");
      track.setAttribute("label", "Español");
      track.setAttribute("srclang", "es");
      track.setAttribute("src", rawUrl(repoId, subtitlePath));
      track.setAttribute("default", "");
      video.appendChild(track);
    } catch {
      // A video without a homonymous WebVTT sidecar behaves as it did before.
    }
  }

  function hashFor(repoId, path) {
    return path && path !== "__home__" ? `#/${repoId}/${path}` : `#/${repoId}`;
  }

  function isVirtualPath(path) {
    return (
      !path ||
      path === "__home__" ||
      path === "__todo__" ||
      path === "__estado__" ||
      path === "__orbe__" ||
      path === "__progress__" ||
      path === "__evaluar__" ||
      path === "__recursos__" ||
      path === "__examenes__" ||
      path === "__cursada__" ||
      path === "__archivos__" ||
      (path && path.startsWith("__tag__/"))
    );
  }

  function setHash(repoId, path, mode = "push") {
    const next = hashFor(repoId, path);
    if (location.hash === next) return;
    state.applyingHash = true;
    if (mode === "replace") history.replaceState(null, "", next);
    else history.pushState(null, "", next);
    queueMicrotask(() => {
      state.applyingHash = false;
    });
  }

  function parseHashString(hash) {
    const raw = String(hash || "").replace(/^#\/?/, "");
    if (!raw) return { repoId: null, path: null };
    const parts = raw.split("/").map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
    const repoId = parts[0] || null;
    const rest = parts.length > 1 ? parts.slice(1).join("/") : null;
    const path = !rest || rest === "__home__" ? null : rest;
    return { repoId, path };
  }

  function parseHash() {
    return parseHashString(location.hash);
  }

  async function api(url, options) {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || res.statusText || "request failed");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function fetchTree(repoId, path) {
    const key = `${repoId}:${path || ""}`;
    if (state.treeCache.has(key)) return state.treeCache.get(key);
    const data = await api(
      `/api/tree?repo=${encodeURIComponent(repoId)}&path=${encodeURIComponent(path || "")}`
    );
    state.treeCache.set(key, data);
    return data;
  }

  function configureMarked() {
    if (typeof marked === "undefined") return;
    marked.setOptions({
      gfm: true,
      breaks: false,
    });
  }

  function rewriteMdLinks(html, repoId, filePath) {
    const baseDir = filePath.includes("/")
      ? filePath.slice(0, filePath.lastIndexOf("/"))
      : "";
    const wrap = document.createElement("div");
    wrap.innerHTML = html;

    wrap.querySelectorAll("a[href]").forEach((a) => {
      const href = a.getAttribute("href") || "";
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("http://") ||
        href.startsWith("https://") ||
        href.startsWith("mailto:")
      ) {
        return;
      }
      const resolved = resolveRelative(baseDir, href.split("#")[0]);
      if (!resolved) return;
      a.setAttribute("href", `#/${repoId}/${resolved}`);
    });

    wrap.querySelectorAll("img[src]").forEach((img) => {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("http://") || src.startsWith("https://") || src.startsWith("data:")) {
        return;
      }
      const resolved = resolveRelative(baseDir, src);
      if (resolved) img.setAttribute("src", rawUrl(repoId, resolved));
    });

    wrap.querySelectorAll("a[href]").forEach((a) => {
      const ext = (a.getAttribute("href") || "").match(/\.(pdf|md|docx)(?:$|[?#])/i)?.[1]?.toLowerCase();
      if (!ext) return;
      a.querySelectorAll('img[src*="ai-sparkle.svg"]').forEach(img => img.remove());
      if (!a.querySelector(".file-icon")) a.insertAdjacentHTML("afterbegin", window.ViewerIcons.file(`.${ext}`));
    });

    if (filePath === "CRONOGRAMA.md") {
      wrap.querySelectorAll("table").forEach((table) => {
        const header = table.rows?.[0];
        if (!header) return;
        const targetColumns = [...header.cells].map((cell, index) => ({
          index,
          name: cell.textContent.trim().toLocaleLowerCase(),
        })).filter(({name}) => ["fuente", "texto fuente", "material complementario", "fecha"].includes(name));
        if (!targetColumns.length) return;
        table.querySelectorAll("tbody tr").forEach((row) => {
          targetColumns.forEach(({index, name}) => {
            const cell = row.cells[index];
            if (!cell) return;
            cell.classList.add("resource-column");
            if (name === "fuente") cell.classList.add("source-column");
            if (name === "fecha") cell.classList.add("date-column");
            const links = [...cell.querySelectorAll("a[href]")];
            // Date cells are normally plain text; keep them when they have no links.
            if (!links.length) return;
            cell.replaceChildren();
            links.forEach((a) => {
              a.classList.add("source-item");
              if (!a.querySelector(".file-icon")) {
                a.insertAdjacentHTML("afterbegin", window.ViewerIcons.icon("page", "", "file-icon file-icon-generic"));
              }
              const itemRow = document.createElement("span");
              itemRow.className = "source-item-row";
              const bullet = document.createElement("span");
              bullet.className = "source-item-bullet";
              bullet.textContent = "•";
              itemRow.append(bullet, a);
              cell.append(itemRow);
            });
          });
        });
      });
    }

    return wrap.innerHTML;
  }

  function resolveRelative(baseDir, rel) {
    if (!rel) return null;
    const stack = baseDir ? baseDir.split("/").filter(Boolean) : [];
    for (const part of rel.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") stack.pop();
      else stack.push(part);
    }
    return stack.join("/");
  }

  function renderKatex(root) {
    if (typeof renderMathInElement !== "function") return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.nodeValue || !node.nodeValue.includes("\\begin{aligned}")) continue;
      node.nodeValue = node.nodeValue.replace(
        /(^|[^\\])\\[ \t]*\n/g,
        (_match, prefix) => `${prefix}\\\\\n`,
      );
    }
    // Large mathematical books otherwise duplicate every formula as MathML
    // plus a much larger tree of positioned HTML spans. Modern engines can
    // render the same accessible MathML directly, keeping the complete book.
    const nativeMath = root.textContent.length >= 300000 &&
      typeof MathMLElement !== "undefined" && CSS.supports("math-style", "normal");
    root.classList.toggle("native-math", nativeMath);
    renderMathInElement(root, {
      output: nativeMath ? "mathml" : "htmlAndMathml",
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true },
      ],
      throwOnError: false,
    });
    root.querySelectorAll(".katex-display").forEach((display) => {
      if (display.scrollWidth <= display.clientWidth + 1) return;
      const rows = Array.from(display.querySelectorAll("math mtr"))
        .map((row) => Array.from(row.querySelectorAll(":scope > mtd"))
          .map((cell) => String(cell.textContent || "").replace(/\s+/g, " ").trim())
          .filter(Boolean))
        .filter((row) => row.length);
      if (rows.length < 2) return;
      const responsive = document.createElement("span");
      responsive.className = "math-responsive";
      responsive.setAttribute("role", "math");
      responsive.setAttribute("aria-label", rows.map((row) => row.join(" ")).join("; "));
      rows.forEach((cells) => {
        const row = document.createElement("span");
        row.className = "math-responsive-row";
        const label = document.createElement("span");
        label.className = "math-responsive-label";
        label.textContent = cells.length > 1 ? cells[0] : "";
        const content = document.createElement("span");
        content.className = "math-responsive-content";
        content.textContent = cells.length > 1 ? cells.slice(1).join(" ") : cells[0];
        row.append(label, content);
        responsive.appendChild(row);
      });
      display.replaceChildren(responsive);
    });
  }

  function setCrumb(repoId, path) {
    const repo = state.repos.find((r) => r.id === repoId);
    const screenTitles = {__orbe__: "ORBE", __autores__:"AUTORES",__home__: "HOME", __estado__: "ESTADO", __todo__: "TODO", __progress__: "PROGRESO", __evaluar__: "EVALUAR", __examenes__: "MATERIAL EXÁMENES", __cursada__: "CURSADA",__recursos__: "RECURSOS", __biblioteca__: repoId === "extras" ? "LIBROS" : "BIBLIOGRAFÍA", __tps__: "TRABAJOS PRÁCTICOS", __prompts__: "PROMPTS", __cursada_indice__: "CURSADA · índice", administracion: "ADMINISTRACIÓN", prompts: "PROMPTS"};
    const section = !path ? "HOME" : screenTitles[path]
      || (path.startsWith("__biblioteca__/") ? (repoId === "extras" ? "LIBROS" : "BIBLIOGRAFÍA") : null)
      || (path.startsWith("__examenes__/") ? "MATERIAL EXÁMENES" : null)
      || (path.startsWith("__tag__/") ? "CONTENIDO DE EXAMEN" : null);
    const title = section || readableName(path.split("/").pop());
    document.title = path === "__autores__" ? "Autores" : `${title} · ${repo?.label || "UBA Filo"}`;
    els.crumb.title = section || path;
    const kind = section ? "section" : "document";
    els.crumb.innerHTML = `<span class="crumb-${kind}"><span class="crumb-${kind}-label">${escapeHtml(title)}</span></span>`;
  }

  function readableName(value) {
    return String(value || "").replace(/\.(md|pdf|txt|mp3|mp4)$/i, "").replace(/_/g, " ").replace(/\*([^*]+)\*/g, "$1");
  }

  function displayDate(value) {
    if (!value || value === "TBD") return "Fecha a confirmar";
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatCursadaDate(value) : value;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }


  function stripYamlFrontmatter(md) {
    const m = String(md).match(/^---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
    if (!m) return md;
    if (!/(?:^|\n)(?:materia|perfil)\s*:/m.test(m[1])) return md;
    return md.slice(m[0].length).replace(/^\s+/, "");
  }

  function setSidebarWidth(px) {
    const w = Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, Math.round(px)));
    document.documentElement.style.setProperty("--sidebar-w", `${w}px`);
  }

  function setSidebarCollapsed(collapsed) {
    document.body.classList.toggle("sidebar-collapsed", collapsed);
    sidebarFitGen += 1;
    if (!collapsed) {
      setSidebarWidth(SIDEBAR_DEFAULT);
    }
    try {
      localStorage.setItem("uba-viewer-sidebar", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  function toggleSidebar() {
    setSidebarCollapsed(!document.body.classList.contains("sidebar-collapsed"));
  }

  function sidebarHalfMax() {
    return Math.max(SIDEBAR_DEFAULT, Math.floor(window.innerWidth / 2));
  }

  // Ancho natural del label (sin ellipsis). scrollWidth no sirve con text-overflow.
  function measureNaturalWidth(el) {
    const cs = getComputedStyle(el);
    const clone = el.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    clone.style.cssText =
      "position:absolute;left:0;top:-9999px;visibility:hidden;pointer-events:none;" +
      "width:max-content;max-width:none;height:auto;" +
      "overflow:visible;white-space:nowrap;text-overflow:clip;flex:0 0 auto;" +
      `font:${cs.font};padding:${cs.padding};box-sizing:border-box;`;
    clone.querySelectorAll("*").forEach((node) => {
      node.style.overflow = "visible";
      node.style.textOverflow = "clip";
      node.style.maxWidth = "none";
      node.style.minWidth = "auto";
      node.style.flexShrink = "0";
      node.style.whiteSpace = "nowrap";
    });
    document.body.appendChild(clone);
    const w = clone.getBoundingClientRect().width;
    clone.remove();
    return w;
  }

  function isShownTreeLabel(el) {
    if (!el.getClientRects().length) return false;
    if (el.closest(".tree-children[hidden]")) return false;
    const tree = el.closest(".tree");
    if (!tree) return true;
    const section = tree.closest(".section");
    if (section) return section.classList.contains("open");
    const panel = tree.closest("#archivos-panel");
    if (panel) return !panel.hidden;
    return false;
  }

  // Ensancha el sidebar hasta que los nombres visibles no se corten con "…",
  // sin superar la mitad del ancho de la pantalla.
  function fitSidebarToVisibleNames() {
    if (document.body.classList.contains("sidebar-collapsed")) return;
    if (window.matchMedia("(max-width: 860px)").matches) return;
    const sidebar = document.querySelector(".sidebar");
    if (!sidebar) return;
    const sideLeft = sidebar.getBoundingClientRect().left;
    const labels = sidebar.querySelectorAll(".tree-file, .tree-toggle, .section-head");
    let needed = SIDEBAR_DEFAULT;
    labels.forEach((el) => {
      if (!isShownTreeLabel(el)) return;
      const indent = el.getBoundingClientRect().left - sideLeft;
      needed = Math.max(needed, indent + measureNaturalWidth(el) + 20);
    });
    const width = Math.round(Math.min(needed, sidebarHalfMax()));
    document.documentElement.style.setProperty("--sidebar-w", `${width}px`);
  }

  function resetSidebarWidth() {
    sidebarFitGen += 1;
    if (document.body.classList.contains("sidebar-collapsed")) return;
    setSidebarWidth(SIDEBAR_DEFAULT);
  }

  function scheduleFitSidebar() {
    const gen = ++sidebarFitGen;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (gen !== sidebarFitGen) return;
        fitSidebarToVisibleNames();
      });
    });
  }

  // Tras tocar un item que no es archivo (sección o carpeta): re-marcamos el activo
  // (por si la rama se cargó ahora) y expandimos el sidebar si el nombre no entra.
  function onTreeItemToggle() {
    if (state.path && state.path !== "__home__") markActive(state.path);
    scheduleFitSidebar();
  }

  function bindSidebarResize() {
    if (!els.sidebarResize) return;
    let dragging = false;
    els.sidebarResize.addEventListener("mousedown", (ev) => {
      if (document.body.classList.contains("sidebar-collapsed")) return;
      dragging = true;
      document.body.classList.add("sidebar-resizing");
      ev.preventDefault();
    });
    window.addEventListener("mousemove", (ev) => {
      if (!dragging) return;
      setSidebarWidth(ev.clientX);
    });
    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove("sidebar-resizing");
    });
  }

  function clearActive() {
    document.querySelectorAll(".shortcuts button.active, .tree-file.active, .tree-fmt.active, .tree-group.active").forEach((el) => {
      el.classList.remove("active");
      el.removeAttribute("aria-current");
    });
  }

  function markActive(path) {
    clearActive();
    const key = path || "__home__";
    document.querySelectorAll(".shortcuts button, .tree-file, .tree-fmt").forEach((el) => {
      if (el.dataset.path === key) {
        el.classList.add("active");
        el.setAttribute("aria-current", "page");
      }
    });
    document.querySelectorAll(".tree-group").forEach((g) => {
      const hit = [...g.querySelectorAll("[data-path]")].some((el) => el.dataset.path === key);
      if (hit) g.classList.add("active");
    });
  }

  function closeRepoMenu() {
    els.repoMenu.hidden = true;
    els.repoTrigger.setAttribute("aria-expanded", "false");
  }

  function openRepoMenu() {
    els.repoMenu.hidden = false;
    els.repoTrigger.setAttribute("aria-expanded", "true");
  }

  function toggleRepoMenu() {
    if (els.repoMenu.hidden) openRepoMenu();
    else closeRepoMenu();
  }

  function setRepoTrigger(repoId) {
    const repo = state.repos.find((r) => r.id === repoId);
    const meta = repoMeta(repoId);
    const label = repo ? `${repo.label}` : repoId;
    els.repoTriggerLabel.textContent = label;
    els.repoMenu.querySelectorAll(".repo-option").forEach((btn) => {
      btn.setAttribute("aria-selected", btn.dataset.repoId === repoId ? "true" : "false");
    });
  }

  function buildRepoMenu() {
    els.repoMenu.innerHTML = "";
    state.repos.forEach((r) => {
      const meta = repoMeta(r.id);
      const li = document.createElement("li");
      li.setAttribute("role", "presentation");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "repo-option";
      btn.dataset.repoId = r.id;
      btn.setAttribute("role", "option");
      const count = r.todo_in_progress || r.todo_open || 0;
      const warn = r.exam_soon
        ? `<span class="exam-warn" title="Examen en ≤10 días">${window.ViewerIcons.icon("warning-triangle")}</span>`
        : "";
      const badge =
        count > 0
          ? `<span class="todo-badge" title="${count} en progreso">${count}</span>`
          : "";
      btn.innerHTML = `
        <span class="repo-option-emoji" aria-hidden="true">${window.ViewerIcons.icon(meta.icon)}</span>
        <span class="repo-option-text">
          <span class="repo-option-title">${escapeHtml(r.label)}</span>
          <span class="repo-option-meta">${escapeHtml(meta.meta)}</span>
        </span>
        <span class="repo-option-badges">${warn}${badge}</span>`;
      btn.addEventListener("click", () => {
        closeRepoMenu();
        if (r.id !== state.repoId) onRepoChange(r.id);
      });
      li.appendChild(btn);
      els.repoMenu.appendChild(li);
    });
  }

  function openSearch() {
    closeHelp();
    els.searchOverlay.hidden = false;
    if (window.ContentTags && window.ContentTags.refreshSearchFilters) {
      window.ContentTags.refreshSearchFilters();
    }
    els.searchInput.focus();
    els.searchInput.select();
  }

  function closeSearch() {
    els.searchOverlay.hidden = true;
    clearTimeout(state.searchTimer);
    state.searchRequest += 1;
    state.searchAbort?.abort();
  }

  function openHelp() {
    closeSearch();
    closeRepoMenu();
    if (els.helpOverlay) els.helpOverlay.hidden = false;
  }

  function closeHelp() {
    if (els.helpOverlay) els.helpOverlay.hidden = true;
  }

  function toggleHelp() {
    if (!els.helpOverlay || els.helpOverlay.hidden) openHelp();
    else closeHelp();
  }

  function isTypingTarget(el) {
    if (!el) return false;
    const tag = (el.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    return Boolean(el.isContentEditable);
  }

  async function runSearch(q) {
    const request = ++state.searchRequest;
    state.searchAbort?.abort();
    const controller = new AbortController();
    state.searchAbort = controller;
    const query = (q || "").trim();
    const tags =
      (window.ContentTags && window.ContentTags.selectedFilterTags
        ? window.ContentTags.selectedFilterTags()
        : []) || [];
    if (query.length < 2 && !tags.length) {
      els.searchHint.textContent = "Escribí al menos 2 caracteres o elegí una etiqueta.";
      els.searchResults.innerHTML = "";
      return;
    }
    els.searchHint.textContent = "Buscando…";
    try {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (tags.length) params.set("tags", tags.join(","));
      if (state.repoId) params.set("repo", state.repoId);
      const data = await api(`/api/search?${params.toString()}`, { signal: controller.signal });
      if (request !== state.searchRequest) return;
      const results = data.results || [];
      els.searchHint.textContent = results.length
        ? `${results.length} resultado${results.length === 1 ? "" : "s"}`
        : "Sin resultados";
      els.searchResults.innerHTML = "";
      results.forEach((hit) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "search-hit";
        const icon = FILE_ICON[hit.ext] || "page";
        btn.title = `${hit.repo_label} · ${hit.path}`;
        btn.setAttribute("aria-label", `${hit.title || readableName(hit.name)} · ${(hit.ext || "archivo").replace(".", "").toUpperCase()} · ${hit.repo_label}`);
        btn.innerHTML = `
          <span class="search-hit-title">${window.ViewerIcons.icon(icon)} ${escapeHtml(hit.title || readableName(hit.name))}</span>
          <span class="search-hit-path">${escapeHtml(hit.repo_label)} · ${escapeHtml(hit.path)}</span>
          ${hit.snippet ? `<span class="search-hit-snippet">${escapeHtml(hit.snippet)}</span>` : ""}`;
        btn.addEventListener("click", async () => {
          closeSearch();
          await navigate(hit.repo, hit.path);
        });
        li.appendChild(btn);
        els.searchResults.appendChild(li);
      });
    } catch (err) {
      if (err.name === "AbortError" || request !== state.searchRequest) return;
      els.searchHint.textContent = err.message || String(err);
      els.searchResults.innerHTML = "";
    }
  }

  function scheduleSearch() {
    clearTimeout(state.searchTimer);
    state.searchRequest += 1;
    state.searchAbort?.abort();
    state.searchTimer = setTimeout(() => {
      runSearch(els.searchInput.value);
    }, 280);
  }

  function hideOpenEditor() {
    if (els.docActions) els.docActions.hidden = true;
    if (els.openEditor) {
      els.openEditor.hidden = true;
      els.openEditor.dataset.repo = "";
      els.openEditor.dataset.path = "";
    }
    if (els.editMd) {
      els.editMd.hidden = true;
      els.editMd.dataset.repo = "";
      els.editMd.dataset.path = "";
      els.editMd.innerHTML = window.ViewerIcons.icon("edit-pencil");
      els.editMd.setAttribute("aria-pressed", "false");
      delete els.editMd.dataset.dirty;
    }
    if (els.copyMd) {
      els.copyMd.hidden = true;
      els.copyMd.dataset.repo = "";
      els.copyMd.dataset.path = "";
    }
    if (els.exportPdf) {
      els.exportPdf.hidden = true;
      els.exportPdf.dataset.path = "";
    }
    if (els.exportDocx) {
      els.exportDocx.hidden = true;
      els.exportDocx.dataset.path = "";
      els.exportDocx.dataset.repo = "";
    }
  }

  function showOpenEditor(repoId, path) {
    if (els.docActions) els.docActions.hidden = false;
    if (els.openEditor) {
      els.openEditor.dataset.repo = repoId;
      els.openEditor.dataset.path = path;
      els.openEditor.hidden = false;
    }
    if (els.editMd) {
      const isMarkdown = String(path || "").toLowerCase().endsWith(".md");
      els.editMd.hidden = !isMarkdown;
      els.editMd.dataset.repo = isMarkdown ? repoId : "";
      els.editMd.dataset.path = isMarkdown ? path : "";
      setMarkdownEditButton(false);
    }
    if (els.copyMd) {
      const isMarkdown = String(path || "").toLowerCase().endsWith(".md");
      els.copyMd.hidden = !isMarkdown;
      els.copyMd.dataset.repo = isMarkdown ? repoId : "";
      els.copyMd.dataset.path = isMarkdown ? path : "";
      els.copyMd.title = "Copiar Markdown completo";
      els.copyMd.setAttribute("aria-label", "Copiar Markdown completo");
    }
    if (els.exportPdf) {
      els.exportPdf.dataset.path = path;
      els.exportPdf.hidden = false;
    }
    if (els.exportDocx) {
      els.exportDocx.dataset.repo = repoId;
      els.exportDocx.dataset.path = path;
      els.exportDocx.hidden = false;
    }
    if (window.AnnPopups) window.AnnPopups.sync();
  }

  function exportMdPdf() {
    const reader = els.viewport && els.viewport.querySelector(".reader");
    if (!reader) return;
    const path = (els.exportPdf && els.exportPdf.dataset.path) || "documento.md";
    const stem = path.split("/").pop().replace(/\.md$/i, "") || "documento";
    const prevTitle = document.title;
    document.title = stem;
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);
    window.print();
  }

  async function copyMdSource() {
    const repoId = els.copyMd?.dataset.repo;
    const path = els.copyMd?.dataset.path;
    if (!repoId || !path || !els.copyMd) return;
    try {
      const data = await api(`/api/file?repo=${encodeURIComponent(repoId)}&path=${encodeURIComponent(path)}`);
      const text = String(data.content || "");
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const field = document.createElement("textarea");
        field.value = text;
        field.setAttribute("readonly", "");
        field.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("El navegador no permitió copiar el Markdown.");
      }
      els.copyMd.title = "Markdown copiado";
      els.copyMd.setAttribute("aria-label", "Markdown copiado");
      setTimeout(() => {
        if (!els.copyMd || els.copyMd.hidden) return;
        els.copyMd.title = "Copiar Markdown completo";
        els.copyMd.setAttribute("aria-label", "Copiar Markdown completo");
      }, 1800);
    } catch (err) {
      window.alert(err.message || "No se pudo copiar el Markdown.");
    }
  }

  function markdownDraftKey(repo, path) {
    return JSON.stringify([repo, path]);
  }

  function retainMarkdownDraft(session) {
    const key = markdownDraftKey(session.repo, session.path);
    if (session.textarea.value === session.savedContent) state.mdDrafts.delete(key);
    else state.mdDrafts.set(key, session);
  }

  function setMarkdownEditButton(active) {
    if (els.editControls) els.editControls.hidden = !active;
    if (!els.editMd) return;
    els.editMd.innerHTML = window.ViewerIcons.icon("edit-pencil");
    els.editMd.setAttribute("aria-pressed", active ? "true" : "false");
    const session = state.mdEdit || state.mdDrafts.get(markdownDraftKey(els.editMd.dataset.repo, els.editMd.dataset.path));
    const dirty = Boolean(session && session.textarea.value !== session.savedContent);
    els.editMd.dataset.dirty = String(dirty);
    if (els.publishMd) {
      els.publishMd.hidden = !active;
      const base = session?.gitBase;
      const pending = base?.available && (!base.tracked || session.savedContent !== base.content || base.pending_push);
      els.publishMd.disabled = !pending || dirty || Boolean(session?.inFlight || session?.publishing);
      els.publishMd.title = dirty ? "Guardá con ⌘/Ctrl+S antes de hacer commit y push" : "Commit y push de este archivo";
    }
    const action = active ? "Terminar edición (Option/Alt+E o Esc)" : "Editar Markdown (Option/Alt+E)";
    els.editMd.title = dirty ? `${action} · Cambios sin guardar (⌘/Ctrl+S)` : action;
    els.editMd.setAttribute("aria-label", els.editMd.title);
  }

  function setMarkdownEditStatus(session, text, error = false) {
    if (!session) return;
    session.lastStatus = text;
    retainMarkdownDraft(session);
    if (state.mdEdit !== session) return;
    setMarkdownEditButton(true);
    window.ViewerMarkdownReview.schedule(session);
    if (error && els.editMd) {
      els.editMd.title = text;
      showMarkdownEditError(text);
    }
  }

  function showMarkdownEditError(message) {
    let toast = document.getElementById("markdown-edit-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "markdown-edit-toast";
      toast.className = "read-aloud-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    clearTimeout(showMarkdownEditError.timer);
    toast.textContent = message;
    toast.hidden = false;
    showMarkdownEditError.timer = setTimeout(() => { toast.hidden = true; }, 1800);
  }

  function setMarkdownEditMode(mode) {
    const session = state.mdEdit;
    if (!session) return;
    const position=window.ViewerMarkdownNavigation.capture(session);
    session.history?.breakGroup();
    window.ViewerMarkdownReview.clean(session);
    session.mode = mode === "preview" ? "preview" : "raw";
    session.reviewShown ||= {preview:false,raw:true};
    session.showGitDiff = session.reviewShown[session.mode];
    if(session.mode==='preview')window.ViewerMarkdownEditor.render(session);
    else window.ViewerMarkdownRaw.render(session);
    window.ViewerMarkdownReview.refresh(session);
    window.ViewerMarkdownNavigation.restore(session,position);
  }

  async function persistMarkdownEdit(session = state.mdEdit) {
    if (!session || session.conflict || session.publishing) return false;
    session.history?.breakGroup();
    // Only explicit save requests enqueue snapshots. Typing while a request is
    // in flight must not silently save the edits made after that shortcut.
    session.requestedContent = session.textarea.value;
    if (session.inFlight) return session.inFlight;
    session.inFlight = (async () => {
      try {
        while (session.requestedContent !== null) {
          const content = session.requestedContent;
          session.requestedContent = null;
          if (content === session.savedContent) continue;
          setMarkdownEditStatus(session, "Guardando…");
          const response = await fetch("/api/file", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ repo: session.repo, path: session.path, content, base_revision: session.baseRevision }),
          });
          let data;
          try { data = await response.json(); }
          catch {
            throw new Error(`El servidor devolvió una respuesta no válida (HTTP ${response.status}). Reiniciá el servidor del viewer si acabás de actualizarlo`);
          }
          if (!response.ok) {
            if (response.status === 409) session.conflict = true;
            throw new Error(response.status === 404
              ? "El servidor no reconoce el guardado de Markdown. Reiniciá el servidor del viewer y recargá la página después de copiar tu borrador"
              : data.error || "No se pudo guardar el Markdown");
          }
          if (!data.base_revision) throw new Error("El servidor devolvió una respuesta de guardado incompleta");
          session.baseRevision = data.base_revision;
          session.savedContent = content;
          if (state.mdSource?.repo === session.repo && state.mdSource?.path === session.path) {
            state.mdSource = { repo: session.repo, path: session.path, content, baseRevision: data.base_revision };
          }
        }
        setMarkdownEditStatus(session, session.textarea.value === session.savedContent ? "Guardado" : "Cambios sin guardar");
        return true;
      } catch (error) {
        session.requestedContent = null;
        setMarkdownEditStatus(session, `${error.message}. Cambios sin guardar.`, true);
        return false;
      }
    })();
    try { return await session.inFlight; }
    finally { session.inFlight = null; if (state.mdEdit === session) setMarkdownEditButton(true); }
  }

  function showMarkdownPublishSuccess() {
    const button = els.publishMd;
    if (!button) return;
    clearTimeout(showMarkdownPublishSuccess.timer);
    button.innerHTML = `<span class="publish-original">${window.ViewerIcons.icon("arrow-up")}</span><span class="publish-check">${window.ViewerIcons.icon("check")}</span>`;
    button.classList.remove("publish-success");
    requestAnimationFrame(() => {
      button.classList.add("publish-success");
      window.ViewerClickSpark?.burstAt(button);
    });
    showMarkdownPublishSuccess.timer = setTimeout(() => button.classList.remove("publish-success"), 1600);
  }

  async function publishMarkdownFile() {
    const session = state.mdEdit;
    if (!session || session.inFlight || session.publishing || session.textarea.value !== session.savedContent) return;
    session.publishing = true;
    session.publishNotice = "Creando commit y haciendo push…";
    setMarkdownEditButton(true);
    window.ViewerMarkdownReview.schedule(session);
    try {
      const response = await fetch("/api/markdown-publish", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo: session.repo, path: session.path, base_revision: session.baseRevision }),
      });
      let data;
      try { data = await response.json(); }
      catch { throw Error("El servidor no reconoce la publicación. Reiniciá el viewer y recargá la página"); }
      if (!response.ok || !data.ok) throw Error(data.error || "No se pudo publicar este archivo");
      session.publishNotice = data.message;
      if (state.mdEdit === session && data.pushed) showMarkdownPublishSuccess();
    } catch (error) {
      session.publishNotice = error.message;
      if (state.mdEdit === session) showMarkdownEditError(error.message);
    } finally {
      session.publishing = false;
      if (state.mdEdit === session) {
        setMarkdownEditButton(true);
        window.ViewerMarkdownReview.start(session);
      }
    }
  }

  function discardMarkdownEditForNavigation() {
    const session = state.mdEdit;
    if (!session) return;
    retainMarkdownDraft(session);
    window.ViewerMarkdownReview.stop(session);
    window.ViewerEditorial?.close();
    state.mdEdit = null;
    setMarkdownEditButton(false);
  }

  function captureMarkdownPassage() {
    const vp = els.viewport;
    const root = state.mdEdit ? (state.mdEdit.mode === "raw" ? state.mdEdit.rawEditor : state.mdEdit.preview) : vp.querySelector(".reader");
    if (!root) return null;
    const top = vp.getBoundingClientRect().top + (parseFloat(getComputedStyle(vp).paddingTop) || 0) + 16;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent.trim() || node.parentElement.closest('[data-reader-ui],[data-concept-ui],.markdown-inline-remove')) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.bottom <= top) continue;
        return { quote: node.textContent.trim().slice(0, 100), y: rect.top - vp.getBoundingClientRect().top, scroll: vp.scrollTop };
      }
    }
    return { scroll: vp.scrollTop };
  }

  function restoreMarkdownPassage(saved) {
    if (!saved) return;
    const vp = els.viewport;
    const root = state.mdEdit ? (state.mdEdit.mode === "raw" ? state.mdEdit.rawEditor : state.mdEdit.preview) : vp.querySelector(".reader");
    const restore = () => {
      if (!root?.isConnected) return;
      if (saved.quote) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const index = node.textContent.indexOf(saved.quote);
          if (index < 0) continue;
          const range = document.createRange(); range.setStart(node, index); range.setEnd(node, index + saved.quote.length);
          const rect = range.getClientRects()[0];
          if (rect) { vp.scrollTop += rect.top - vp.getBoundingClientRect().top - saved.y; return; }
        }
      }
      vp.scrollTop = saved.scroll;
    };
    restore();
    requestAnimationFrame(restore);
    root?.querySelectorAll('img').forEach(img => { if (!img.complete) img.addEventListener('load', restore, {once:true}); });
  }

  async function finishMarkdownEdit() {
    const session = state.mdEdit;
    if (!session) return true;
    if (session.inFlight) await session.inFlight;
    if (state.mdEdit !== session) return true;
    const passage = captureMarkdownPassage();
    retainMarkdownDraft(session);
    window.ViewerMarkdownReview.stop(session);
    window.ViewerEditorial?.close();
    const reader = document.createElement("article");
    reader.className = "reader";
    const html = window.ViewerMarkdown.html(stripYamlFrontmatter(session.savedContent));
    reader.innerHTML = rewriteMdLinks(html, session.repo, session.path);
    enhanceResourceSeparators(reader);
    els.viewport.replaceChildren(reader);
    renderKatex(reader);
    state.mdEdit = null;
    setMarkdownEditButton(false);
    notifyMdReady(session.repo, session.path, reader);
    restoreMarkdownPassage(passage);
    return true;
  }

  function startMarkdownEdit() {
    const repo = els.editMd?.dataset.repo;
    const path = els.editMd?.dataset.path;
    const source = state.mdSource;
    if (!repo || !path || !source || source.repo !== repo || source.path !== path) return;
    if (!source.baseRevision) {
      showMarkdownEditError("El servidor del viewer necesita reiniciarse para habilitar la edición. Reinicialo y recargá la página.");
      return;
    }
    const passage = captureMarkdownPassage();
    window.ReadAloud?.stop();
    setZenMode(false, false);
    state.mdContext = null;
    document.getElementById("mark-open").disabled = true;
    document.dispatchEvent(new CustomEvent("viewer:md-leave"));
    const draft = state.mdDrafts.get(markdownDraftKey(repo, path));
    if (draft) {
      draft.showGitDiff = draft.reviewShown?.[draft.mode] ?? draft.mode === "raw";
      state.mdEdit = draft;
      els.viewport.replaceChildren(draft.shell);
      setMarkdownEditButton(true);
      window.ViewerMarkdownReview.start(draft);
      void window.ViewerEditorial?.open(draft);
      restoreMarkdownPassage(passage);
      return;
    }
    const shell = document.createElement("section");
    shell.className = "markdown-editor-shell";
    shell.innerHTML = `<div class="markdown-editor-document"><div class="markdown-editor-layout"><div class="markdown-editor-main"><textarea class="markdown-editor-source" hidden></textarea><article class="reader markdown-editor-preview markdown-review-rendered" aria-label="Editar la vista renderizada del Markdown"></article><pre class="markdown-editor-raw markdown-review-rendered" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="false" aria-label="Editar Markdown raw" hidden></pre></div><aside class="markdown-review-minimap" aria-label="Minimapa de cambios" hidden></aside></div><span class="markdown-inline-status is-accessible-only" role="status"></span><span class="markdown-edit-notice" role="status" aria-live="polite"></span></div>`;
    const session = {
      repo,
      path,
      shell,
      textarea: shell.querySelector(".markdown-editor-source"),
      rawEditor: shell.querySelector(".markdown-editor-raw"),
      preview: shell.querySelector(".markdown-editor-preview"),
      baseRevision: source.baseRevision,
      savedContent: source.content,
      conflict: false,
      inFlight: null,
      requestedContent: null,
      mode: "raw",
    };
    const imageBaseDir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    session.resolveImageSrc = src => {
      if (!src || /^(?:https?:|data:|blob:|\/\/)/i.test(src)) return src;
      const resolved = resolveRelative(imageBaseDir, src);
      return resolved ? rawUrl(repo, resolved) : src;
    };
    session.textarea.value = source.content;
    session.rawEditor.addEventListener("input", () => {
      session.textarea.value = window.ViewerMarkdownRaw.read(session.rawEditor);
      window.ViewerMarkdownRaw.normalize(session);
      setMarkdownEditStatus(session, "Cambios sin guardar");
    });
    for(const field of [session.preview,session.rawEditor]){
      field.addEventListener('beforeinput',()=>window.ViewerMarkdownReview.clean(session),true);
      field.addEventListener('compositionstart',()=>{session.reviewComposing=true;});
      field.addEventListener('compositionend',()=>{session.reviewComposing=false;window.ViewerMarkdownReview.schedule(session);});
    }
    session.preview.addEventListener("input", () => {
      session.textarea.value = window.ViewerMarkdownEditor.read(session);
      setMarkdownEditStatus(session, "Cambios sin guardar");
    });
    session.history = window.ViewerMarkdownHistory.connect(session, () => setMarkdownEditStatus(session, "Cambios sin guardar"));
    window.ViewerMarkdownRaw.connect(session);
    state.mdEdit = session;
    els.viewport.replaceChildren(shell);
    setMarkdownEditButton(true);
    setMarkdownEditMode("preview");
    window.ViewerMarkdownReview.start(session);
    void window.ViewerEditorial?.open(session);
    restoreMarkdownPassage(passage);
  }

  function toggleMarkdownEdit() {
    if (state.mdEdit) void finishMarkdownEdit();
    else startMarkdownEdit();
  }

  async function exportMdDocx() {
    const repo = (els.exportDocx && els.exportDocx.dataset.repo) || state.repoId;
    const path = (els.exportDocx && els.exportDocx.dataset.path) || "";
    if (!repo || !path || !els.viewport || !els.viewport.querySelector(".reader")) return;
    if (els.exportDocx) els.exportDocx.disabled = true;
    try {
      const url =
        `/api/export-docx?repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || res.statusText || "No se pudo exportar.");
      }
      const blob = await res.blob();
      const stem = path.split("/").pop().replace(/\.md$/i, "") || "documento";
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = `${stem}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(href);
    } catch (err) {
      window.alert(err.message || "No se pudo exportar a Word.");
    } finally {
      if (els.exportDocx) els.exportDocx.disabled = false;
    }
  }

  function notifyMdLeave() {
    discardMarkdownEditForNavigation();
    window.OrbeUI?.dispose();
    window.HomeLayout?.disconnect();
    state.mdContext = null;
    state.mdSource = null;
    document.getElementById("mark-open").disabled = true;
    window.ReadAloud?.stop();
    setZenMode(false, false);
    syncZenToggle(false);
    document.dispatchEvent(new CustomEvent("viewer:md-leave"));
  }

  function notifyMdReady(repoId, path, reader) {
    state.mdContext = {repoId, path};
    window.ViewerMarkdown.decorate(reader);
    const mark = document.getElementById("mark-open");
    mark.disabled = !reader.querySelector("p.ocr-page");
    mark.title = mark.disabled ? "Este Markdown no tiene páginas OCR para marcar" : "Marcar contenido (Option/Alt+M)";
    window.ReadAloud?.setContext(repoId, path);
    document.dispatchEvent(
      new CustomEvent("viewer:md-ready", { detail: { repoId, path, reader } })
    );
    syncZenToggle(true);
    const exactRestore = state.exactMdScrollRestore;
    const exactScrollTop = exactRestore?.repoId === repoId && exactRestore?.path === path
      ? exactRestore.scrollTop : null;
    if (exactScrollTop != null) state.exactMdScrollRestore = null;
    restoreMdPos(repoId, path, reader, exactScrollTop);
  }

  function syncZenToggle(available = Boolean(els.viewport && els.viewport.querySelector(".reader"))) {
    if (!els.zenToggle) return;
    els.zenToggle.disabled = !available;
    els.zenToggle.classList.toggle("active", state.zenMode);
    els.zenToggle.setAttribute("aria-pressed", state.zenMode ? "true" : "false");
    els.zenToggle.setAttribute("aria-label", state.zenMode ? "Salir del modo zen" : "Activar modo zen");
    els.zenToggle.title = state.zenMode ? "Salir del modo zen (Option/Alt+Z o Esc)" : "Modo zen (Option/Alt+Z)";
  }

  function captureZenAnchor() {
    if (!els.viewport) return null;
    const reader = els.viewport.querySelector(".reader");
    if (!reader) return null;
    const viewportTop = els.viewport.getBoundingClientRect().top;
    const blocks = reader.querySelectorAll("h1, h2, h3, h4, h5, h6, p, pre, table, blockquote, li");
    for (const block of blocks) {
      if (block.closest("[data-concept-ui]")) continue;
      const rect = block.getBoundingClientRect();
      if (rect.bottom > viewportTop + 8) return { block, offset: rect.top - viewportTop };
    }
    return null;
  }

  function syncZenFullscreen(enabled) {
    const fullscreenElement = document.fullscreenElement || document.webkitFullscreenElement;
    if (enabled) {
      const target = document.body;
      const requestFullscreen = target.requestFullscreen || target.webkitRequestFullscreen;
      if (fullscreenElement || !requestFullscreen) return;
      try {
        Promise.resolve(requestFullscreen.call(target)).then(() => {
          const activeFullscreen = document.fullscreenElement || document.webkitFullscreenElement;
          const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
          if (!state.zenMode && activeFullscreen && exitFullscreen) {
            Promise.resolve(exitFullscreen.call(document)).catch(() => {});
          }
        }).catch(() => {});
      } catch {
        /* El modo de lectura sigue disponible si el navegador bloquea fullscreen. */
      }
      return;
    }
    const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
    if (fullscreenElement && exitFullscreen) {
      try {
        Promise.resolve(exitFullscreen.call(document)).catch(() => {});
      } catch {
        /* ignore */
      }
    }
  }

  function setZenMode(enabled, preservePosition = true, syncFullscreen = true) {
    const available = Boolean(els.viewport && els.viewport.querySelector(".reader"));
    const next = Boolean(enabled && available);
    if (next === state.zenMode) {
      if (syncFullscreen) syncZenFullscreen(next);
      syncZenToggle(available);
      return false;
    }
    const anchor = preservePosition ? captureZenAnchor() : null;
    state.zenMode = next;
    document.body.classList.toggle("zen-mode", next);
    if (syncFullscreen) syncZenFullscreen(next);
    syncZenToggle(available);
    if (next) {
      closeRepoMenu();
      closeTodoMenus();
      closeGotoPage();
      if (window.ContentTags) {
        window.ContentTags.closeMark();
        window.ContentTags.closeSettings();
      }
      closeSearch();
      closeHelp();
    }
    requestAnimationFrame(() => {
      if (anchor && anchor.block.isConnected && els.viewport) {
        const viewportTop = els.viewport.getBoundingClientRect().top;
        const delta = anchor.block.getBoundingClientRect().top - viewportTop - anchor.offset;
        els.viewport.scrollTop += delta;
      }
      window.dispatchEvent(new Event("resize"));
    });
    return true;
  }

  function toggleZenMode() {
    setZenMode(!state.zenMode);
  }

  function posStorageKey(repoId, path) {
    return `uba-viewer-pos:${repoId}:${path}`;
  }

  function visibleOcrPage() {
    const vp = els.viewport;
    if (!vp) return null;
    const marks = [...vp.querySelectorAll(".reader p.ocr-page strong")].filter(mark =>
      Number.isFinite(parseInt(String(mark.textContent || "").trim(), 10)));
    const index = currentOcrPageIndex(marks, vp.getBoundingClientRect().top);
    return index < 0 ? null : parseInt(marks[index].textContent.trim(), 10);
  }

  function currentOcrPageIndex(marks, viewportTop) {
    // Packs contain collapsed sections whose rectangles are not monotonic.
    if (els.viewport.querySelector(".tag-pack, .reader details:not([open]) .ocr-page, .reader [hidden] .ocr-page")) {
      let index = -1;
      marks.forEach((mark, i) => {
        if (mark.getBoundingClientRect().top - viewportTop <= 96) index = i;
      });
      return index;
    }
    let lo = 0, hi = marks.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (marks[mid].getBoundingClientRect().top - viewportTop <= 96) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  }

  function ocrPageMarks(root) {
    const scope = root || (els.viewport && els.viewport.querySelector(".reader"));
    if (!scope) return [];
    // If root is the viewport / pack, collect every reader mark in DOM order.
    if (scope === els.viewport || scope.classList.contains("tag-pack")) {
      return [...scope.querySelectorAll(".reader p.ocr-page strong")];
    }
    return [...scope.querySelectorAll("p.ocr-page strong")];
  }

  function ocrPageMarkList() {
    const vp = els.viewport;
    if (!vp) return [];
    return [...vp.querySelectorAll(".reader p.ocr-page strong")].filter((el) => {
      const n = parseInt(String(el.textContent || "").trim(), 10);
      return Number.isFinite(n) && n >= 1;
    });
  }

  /** Scroll .viewport so `el` sits just under the topbar padding (+ optional gap). */
  function scrollViewportToEl(el, { extraPad = 0 } = {}) {
    const vp = els.viewport;
    if (!vp || !el) return false;
    const pad = (parseFloat(getComputedStyle(vp).paddingTop) || 0) + extraPad;
    const next =
      vp.scrollTop +
      (el.getBoundingClientRect().top - vp.getBoundingClientRect().top) -
      pad;
    vp.scrollTop = Math.max(0, next);
    scheduleRememberMdPos();
    return true;
  }

  function jumpToOcrPage(page, root) {
    const n = parseInt(String(page), 10);
    if (!Number.isFinite(n) || n < 1) return false;
    const marks = root ? ocrPageMarks(root) : ocrPageMarkList();
    for (const el of marks) {
      if (parseInt(String(el.textContent || "").trim(), 10) === n) {
        return scrollViewportToEl(el.closest("p.ocr-page") || el);
      }
    }
    return false;
  }

  function jumpDocStart() {
    const vp = els.viewport;
    if (!vp || !vp.querySelector(".reader")) return false;
    vp.scrollTop = 0;
    scheduleRememberMdPos();
    return true;
  }

  function jumpOcrPages(delta) {
    const vp = els.viewport;
    if (!vp || !vp.querySelector(".reader")) return false;
    const marks = ocrPageMarkList();
    if (!marks.length) {
      vp.scrollTop = Math.min(
        vp.scrollHeight,
        Math.max(0, vp.scrollTop + delta * vp.clientHeight)
      );
      scheduleRememberMdPos();
      return true;
    }
    const vpTop = vp.getBoundingClientRect().top;
    const idx = Math.max(0, currentOcrPageIndex(marks, vpTop));
    const targetIdx = Math.max(0, Math.min(marks.length - 1, idx + delta));
    return scrollViewportToEl(marks[targetIdx].closest("p.ocr-page") || marks[targetIdx]);
  }

  function closeGotoPage() {
    if (!els.gotoPageOverlay || els.gotoPageOverlay.hidden) return;
    els.gotoPageOverlay.hidden = true;
    if (els.gotoPageHint) {
      els.gotoPageHint.hidden = true;
      els.gotoPageHint.textContent = "";
    }
  }

  function openGotoPage() {
    if (!els.gotoPageOverlay || !els.gotoPageInput) return;
    if (!state.path || extOf(state.path) !== ".md") return;
    if (!els.viewport || !els.viewport.querySelector(".reader")) return;
    closeHelp();
    closeSearch();
    const marks = ocrPageMarks();
    if (!marks.length) {
      els.gotoPageOverlay.hidden = false;
      els.gotoPageInput.value = "";
      if (els.gotoPageHint) {
        els.gotoPageHint.hidden = false;
        els.gotoPageHint.textContent = "Este Markdown no tiene marcas de página OCR.";
      }
      els.gotoPageInput.focus();
      return;
    }
    const current = visibleOcrPage();
    els.gotoPageOverlay.hidden = false;
    if (els.gotoPageHint) {
      els.gotoPageHint.hidden = true;
      els.gotoPageHint.textContent = "";
    }
    els.gotoPageInput.value = current != null ? String(current) : "";
    els.gotoPageInput.focus();
    els.gotoPageInput.select();
  }

  function submitGotoPage(ev) {
    if (ev) ev.preventDefault();
    if (!els.gotoPageInput) return;
    const raw = els.gotoPageInput.value.trim();
    if (!raw) {
      closeGotoPage();
      return;
    }
    const ok = jumpToOcrPage(raw);
    if (ok) {
      closeGotoPage();
      return;
    }
    if (els.gotoPageHint) {
      els.gotoPageHint.hidden = false;
      els.gotoPageHint.textContent = `No hay página ${raw}.`;
    }
    els.gotoPageInput.select();
  }

  function rememberMdPos() {
    if (state.restoringPos) return;
    clearTimeout(state.posTimer);
    if (state.shownRepoId !== state.repoId || state.shownPath !== state.path) return;
    if (!state.repoId) return;
    const path = state.path || "__home__";
    const vp = els.viewport;
    if (!vp) return;
    const rec = {
      scrollTop: vp.scrollTop,
      scrollHeight: vp.scrollHeight,
      ratio: vp.scrollHeight > 0 ? vp.scrollTop / vp.scrollHeight : 0,
      page: visibleOcrPage(),
      expanded: path.startsWith("__tag__/")
        ? [...vp.querySelectorAll(".tag-frag.is-open, .tag-frag-summary.is-open")].map(el => el.id) : undefined,
    };
    try {
      localStorage.setItem(posStorageKey(state.repoId, path), JSON.stringify(rec));
    } catch {
      /* ignore quota */
    }
  }

  function scheduleRememberMdPos() {
    if (state.restoringPos) return;
    clearTimeout(state.posTimer);
    state.posTimer = setTimeout(rememberMdPos, 180);
  }

  function restoreMdPos(repoId, path, reader, exactScrollTop = null) {
    let rec = null;
    try {
      rec = JSON.parse(localStorage.getItem(posStorageKey(repoId, path)) || "null");
    } catch {
      rec = null;
    }
    if ((!rec && exactScrollTop == null) || !els.viewport) return;
    rec ||= {};

    const tagView = path.startsWith("__tag__/");
    if (tagView && reader && Array.isArray(rec.expanded)) {
      reader.querySelectorAll(".tag-frag, .tag-frag-summary").forEach(el => {
        setCollapsibleOpen(el, rec.expanded.includes(el.id));
      });
    }

    const apply = () => {
      if (state.repoId !== repoId || (state.path || "__home__") !== path) return;
      const vp = els.viewport;
      state.restoringPos = true;
      let done = false;
      if (typeof exactScrollTop === "number") {
        vp.scrollTop = exactScrollTop;
        done = true;
      } else if (!tagView && rec.page != null && reader) {
        const marks = reader.querySelectorAll("p.ocr-page strong");
        for (const el of marks) {
          if (parseInt(String(el.textContent || "").trim(), 10) === rec.page) {
            scrollViewportToEl(el.closest("p.ocr-page") || el);
            done = true;
            break;
          }
        }
      }
      if (!done) {
        if (typeof rec.scrollTop === "number" && (tagView || !path.endsWith(".md"))) {
          vp.scrollTop = rec.scrollTop;
        } else if (typeof rec.ratio === "number" && vp.scrollHeight > 0) {
          vp.scrollTop = rec.ratio * vp.scrollHeight;
        } else if (typeof rec.scrollTop === "number") {
          vp.scrollTop = rec.scrollTop;
        }
      }
      requestAnimationFrame(() => {
        state.restoringPos = false;
      });
    };

    const waitImagesThenApply = () => {
      const imgs = reader ? [...reader.querySelectorAll("img")] : [];
      const pending = imgs.filter((img) => !img.complete);
      if (!pending.length) {
        apply();
        return;
      }
      let left = pending.length;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        apply();
      };
      pending.forEach((img) => {
        img.addEventListener(
          "load",
          () => {
            left -= 1;
            if (left <= 0) finish();
          },
          { once: true }
        );
        img.addEventListener(
          "error",
          () => {
            left -= 1;
            if (left <= 0) finish();
          },
          { once: true }
        );
      });
      setTimeout(finish, 900);
    };

    requestAnimationFrame(waitImagesThenApply);
  }

  async function openInEditor() {
    const repoId = els.openEditor?.dataset.repo;
    const path = els.openEditor?.dataset.path;
    if (!repoId || !path) return;
    try {
      await api(
        `/api/open?repo=${encodeURIComponent(repoId)}&path=${encodeURIComponent(path)}`
      );
    } catch (err) {
      const abs = err.data && err.data.abs;
      if (abs) {
        window.location.href = `cursor://file${abs}`;
        return;
      }
      els.openEditor.title = err.message || "No se pudo abrir Cursor";
    }
  }

  async function openHome(repoId, historyMode = "push") {
    if (repoId === "extras") return openLibrary(repoId, "__biblioteca__", historyMode);
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = null;
    setHash(repoId, null, historyMode);
    setCrumb(repoId, null);
    markActive("__home__");
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    els.viewport.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "empty";
    loading.innerHTML = "<p>Cargando HOME…</p>";
    els.viewport.appendChild(loading);
    try {
      const data = await api(`/api/home?repo=${encodeURIComponent(repoId)}`);
      if (gen !== state.fileGen) return;
      state.homeData = data;
      renderHome(data);
    } catch (err) {
      if (gen !== state.fileGen) return;
      showError(err.message || String(err));
    }
  }

  async function openProgress(repoId, historyMode = "push") {
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = "__progress__";
    setHash(repoId, "__progress__", historyMode);
    setCrumb(repoId, "__progress__");
    markActive("__progress__");
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    const wrap = document.createElement("div");
    wrap.className = "progress-page";
    wrap.innerHTML = '<div class="empty"><p>Cargando PROGRESO…</p></div>';
    els.viewport.replaceChildren(wrap);
    try {
      const data = await api(`/api/progress?repo=${encodeURIComponent(repoId)}`);
      if (gen !== state.fileGen) return;
      if (!window.StudyUI || typeof window.StudyUI.renderProgress !== "function") {
        throw new Error("No se pudo cargar el dashboard de progreso.");
      }
      window.StudyUI.renderProgress(wrap, data, { hashFor });
      const grades=document.createElement("section");wrap.prepend(grades);
      await window.AcademicGrades.mount(grades,repoId);
      if(gen!==state.fileGen)return;
      els.viewport.scrollTop=0;
      markShown(repoId, "__progress__");
    } catch (err) {
      if (gen !== state.fileGen) return;
      showError(err.message || String(err));
    }
  }

  function renderCurriculum(plan) {
    if (!plan) return "";
    const labels = {approved: "Aprobada", in_progress: "En curso", pending: "Pendiente"};
    const groups = plan.groups || [];
    const all = groups.flatMap(group => group.items);
    const count = status => all.filter(item => item.status === status).length;
    const card = item => {
      const tag = item.available ? "a" : "article";
      const href = item.available ? ` href="${hashFor(item.repo, "__home__")}"` : "";
      const grades = (item.evaluations || []).filter(row => row.graded);
      return `<${tag}${href} class="curriculum-card is-${escapeHtml(item.status)}">
        <span class="curriculum-card-top"><span>${item.status === "approved" ? "✓" : item.status === "in_progress" ? "◉" : "○"} ${labels[item.status] || labels.pending}</span>${item.available ? '<span aria-hidden="true">↗</span>' : ""}</span>
        <h4>${escapeHtml(item.title)}</h4>
        <div class="curriculum-grades">${grades.map(row => `<span title="${escapeHtml(row.instance)}">${escapeHtml(row.instance)} <strong>${escapeHtml(row.grade)}</strong></span>`).join("") || `<span>${item.status === "approved" ? "Nota no informada" : item.status === "in_progress" ? "Sin notas registradas" : "Por cursar"}</span>`}</div>
        ${!item.available ? '<span class="curriculum-unlinked">Sin repositorio asociado</span>' : '<span class="curriculum-open">Abrir materia →</span>'}
      </${tag}>`;
    };
    return `<section class="curriculum" aria-label="Mapa de la carrera">
      <header class="curriculum-heading"><div><p class="page-eyebrow">Tu recorrido</p><h2>${escapeHtml(plan.title)}</h2></div><a class="ui-button" href="${escapeHtml(/^https:\/\//.test(plan.source_url || "") ? plan.source_url : "https://filosofia.filo.uba.ar/node/498")}" target="_blank" rel="noopener">Plan oficial ↗</a></header>
      <div class="curriculum-stats"><div class="is-approved"><span class="curriculum-stat-label">✓ Aprobadas</span><strong>${count("approved")}</strong><span>materias declaradas</span></div><div class="is-in_progress"><span class="curriculum-stat-label">◉ En curso</span><strong>${count("in_progress")}</strong><span>materias actuales</span></div><div class="is-pending"><span class="curriculum-stat-label">○ Pendientes</span><strong>${count("pending")}</strong><span>espacios pendientes</span></div></div>
      <p class="muted">Aprobaciones y cursadas declaradas · Las notas de evaluaciones se actualizan desde cada materia.</p>
      <div class="curriculum-legend"><span>✓ Aprobada</span><span>◉ En curso</span><span>○ Pendiente</span></div>
      ${groups.map((group, i) => `<section class="curriculum-group" aria-labelledby="curriculum-${escapeHtml(group.id)}"><header><span class="curriculum-step">${String(i + 1).padStart(2, "0")}</span><div><h3 id="curriculum-${escapeHtml(group.id)}">${escapeHtml(group.title)}</h3><p>${escapeHtml(group.description)}</p></div><span class="curriculum-count">${group.approved} aprobadas${group.in_progress ? ` · ${group.in_progress} en curso` : ""}<small>${group.required} ${group.id === "languages" ? "niveles requeridos" : group.id === "thesis" ? "tesis requerida" : "materias requeridas"}</small></span></header><div class="curriculum-track" aria-hidden="true">${group.items.map(item => `<span class="is-${escapeHtml(item.status)}"></span>`).join("")}</div><div class="curriculum-grid">${group.items.map(card).join("")}</div></section>`).join("")}
    </section>`;
  }

  async function openCareerStatus(repoId, historyMode = "push") {
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = "__estado__";
    setHash(repoId, "__estado__", historyMode);
    setCrumb(repoId, "__estado__");
    markActive("__estado__");
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    const page = document.createElement("main");
    page.className = "career-status-page";
    page.innerHTML = '<div class="empty"><p>Cargando ESTADO…</p></div>';
    els.viewport.replaceChildren(page);
    try {
      const data = await api("/api/career-status");
      if (gen !== state.fileGen) return;
      const subjects = data.subjects || [];
      page.innerHTML = `
        <header class="screen-header"><div><p class="page-eyebrow">Carrera</p><h1>Estado</h1><p class="muted">Tu recorrido y las calificaciones de la carrera.</p></div></header>
        ${renderCurriculum(data.curriculum)}
        <h2>Calificaciones por materia</h2>
        <p class="career-status-summary"><strong>${Number(data.graded_count || 0)}</strong> ${Number(data.graded_count || 0) === 1 ? "calificación registrada" : "calificaciones registradas"}</p>
        <div class="career-status-subjects">${subjects.map((subject) => `
          <section class="career-status-subject">
            <header><div><p class="page-eyebrow">${escapeHtml(subject.repo)}</p><h2>${escapeHtml(subject.label)}</h2></div><a class="ui-button" href="${hashFor(subject.repo, subject.path)}">Abrir CALIFICACIONES</a></header>
            <div class="career-status-table-wrap"><table><thead><tr><th>Instancia</th><th>Tipo</th><th>Fecha</th><th>Nota</th><th>Observaciones</th></tr></thead><tbody>
              ${(subject.evaluations || []).map((item) => `<tr${item.graded ? ' class="is-graded"' : ""}><td>${escapeHtml(item.instance)}</td><td>${escapeHtml(item.type)}</td><td>${escapeHtml(item.date)}</td><td><strong>${escapeHtml(item.grade)}</strong></td><td>${escapeHtml(item.observations)}</td></tr>`).join("") || '<tr><td colspan="5">Sin evaluaciones registradas.</td></tr>'}
            </tbody></table></div>
          </section>`).join("") || '<div class="screen-empty"><h2>Sin calificaciones</h2><p>No se encontraron archivos CALIFICACIONES.md en las materias.</p></div>'}</div>`;
      markShown(repoId, "__estado__");
    } catch (err) {
      if (gen !== state.fileGen) return;
      showError(err.message || String(err));
    }
  }

  async function openEvaluate(repoId, historyMode = "push") {
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = "__evaluar__";
    setHash(repoId, "__evaluar__", historyMode);
    setCrumb(repoId, "__evaluar__");
    markActive("__evaluar__");
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    const page = document.createElement("main");
    page.className = "evaluate-page";
    page.innerHTML = `
      <header class="evaluate-hero">
        <div><p class="study-kicker">Simulación individual con devolución uniforme</p><h1>EVALUAR</h1>
        <p>Configurá una pregunta de examen. La nota es orientativa y queda registrada en PROGRESO.</p></div>
        <span class="evaluate-hero-icon" aria-hidden="true">${window.ViewerIcons.icon("badge-check")}</span>
      </header>
      <form class="evaluate-config" id="evaluate-config">
        <label>Parcial <select id="evaluate-exam"><option value="">Ambos parciales</option><option value="primer_parcial">Primer parcial</option><option value="segundo_parcial">Segundo parcial</option></select></label>
        <div class="evaluate-difficulty"><div><label for="evaluate-level">Dificultad</label><strong id="evaluate-level-label">3 · Nivel parcial</strong></div><input id="evaluate-level" type="range" min="1" max="5" step="1" value="3"><div class="study-range-labels"><span>1 · inicial</span><span>5 · excepcional</span></div></div>
        <fieldset><legend>Modo de evaluación</legend><label><input type="radio" name="evaluate-mode" value="written" checked> ${window.ViewerIcons.icon("page-edit")} Escrito</label><label><input type="radio" name="evaluate-mode" value="oral"> ${window.ViewerIcons.icon("microphone")} Oral</label></fieldset>
        <p class="evaluate-mode-note" id="evaluate-mode-note">Disponés de 30 minutos. Al agotarse el tiempo, la entrega se cierra.</p>
        <button class="ann-btn-primary evaluate-start" type="submit">Iniciar evaluación</button>
      </form>
      <section class="evaluate-history"><div class="evaluate-history-head"><div><p class="study-kicker">Intentos anteriores</p><h2>Preguntas y resultados</h2></div><label class="evaluate-search-field" for="evaluate-search"><span class="sr-only">Buscar por pregunta, tema o devolución</span>${window.ViewerIcons.icon("search")}<input id="evaluate-search" class="search-input" type="search" placeholder="Buscar por pregunta, tema o devolución…"></label></div><div id="evaluate-results"><p class="muted">Cargando historial…</p></div><nav class="evaluate-pages" aria-label="Páginas del historial"><button id="evaluate-prev" type="button">Anterior</button><span id="evaluate-page"></span><button id="evaluate-next" type="button">Siguiente</button></nav></section>`;
    els.viewport.replaceChildren(page);
    window.ViewerSelects?.enhance(page.querySelector("#evaluate-exam"));
    const level = page.querySelector("#evaluate-level"), levelLabel = page.querySelector("#evaluate-level-label");
    const levelNames = ["", "Reconocimiento", "Comprensión", "Nivel parcial", "Integración", "Excepcional"];
    level.oninput = () => { levelLabel.textContent = `${level.value} · ${levelNames[level.value]}`; };
    page.querySelectorAll('[name="evaluate-mode"]').forEach(input => input.onchange = () => {
      page.querySelector("#evaluate-mode-note").textContent = input.value === "oral" && input.checked
        ? "Conversación oral guiada: podés revisar la transcripción y responder una repregunta antes de cerrar la evaluación."
        : "Disponés de 30 minutos. Al agotarse el tiempo, la entrega se cierra.";
    });
    page.querySelector("#evaluate-config").onsubmit = event => {
      event.preventDefault();
      const exam = page.querySelector("#evaluate-exam").value;
      const mode = page.querySelector('[name="evaluate-mode"]:checked').value;
      const labels = {primer_parcial:"primer parcial", segundo_parcial:"segundo parcial"};
      window.StudyUI?.openStudy({repo:repoId, complexity:Number(level.value), profile_id:mode,
        focus:exam ? `Evaluación del ${labels[exam]}. Considerá exclusivamente su alcance vigente.` : "Evaluación integradora de ambos parciales.",
        time_budget:mode === "written" ? 30 : 10, strictSeconds:mode === "written" ? 1800 : 0,
        autoGenerate:true, title:mode === "oral" ? "Evaluación oral" : "Evaluación escrita", nextLabel:"Cerrar evaluación",
        onEvaluated:()=>loadHistory()});
    };
    let attempts=[], offset=0;
    const result=page.querySelector("#evaluate-results"), search=page.querySelector("#evaluate-search");
    const paint=()=>{const q=search.value.trim().toLowerCase();const filtered=attempts.filter(a=>`${a.question||''} ${a.topic||''} ${a.verdict||''}`.toLowerCase().includes(q));offset=Math.min(offset,Math.max(0,Math.ceil(filtered.length/10)-1)*10);result.innerHTML=filtered.slice(offset,offset+10).map(a=>`<article class="evaluate-attempt"><div><span>${escapeHtml(a.profile_label||a.answer_mode||"")}</span><span>${escapeHtml(a.complexity_label||"")}</span><span>${escapeHtml(a.created_at?new Date(a.created_at).toLocaleDateString("es-AR"):"")}</span></div><h3>${escapeHtml(a.question||"Pregunta sin texto")}</h3><p>${a.status==="evaluated"?`<strong>${a.score==null?"Sin nota fiable":escapeHtml(a.score)+"/10"}</strong> · ${escapeHtml(a.verdict||"Evaluada")}`:"Pendiente"}</p></article>`).join("")||'<p class="muted">No hay preguntas que coincidan.</p>';page.querySelector("#evaluate-page").textContent=filtered.length?`${offset+1}–${Math.min(offset+10,filtered.length)} de ${filtered.length}`:"0 resultados";page.querySelector("#evaluate-prev").disabled=!offset;page.querySelector("#evaluate-next").disabled=offset+10>=filtered.length;};
    async function loadHistory(){try{const data=await api(`/api/progress?repo=${encodeURIComponent(repoId)}`);if(gen!==state.fileGen)return;attempts=(data.attempts||[]).filter(a=>a.question).sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||"")));paint();}catch(e){result.innerHTML=`<p class="error">${escapeHtml(e.message)}</p>`;}}
    search.oninput=()=>{offset=0;paint();};page.querySelector("#evaluate-prev").onclick=()=>{offset=Math.max(0,offset-10);paint();};page.querySelector("#evaluate-next").onclick=()=>{offset+=10;paint();};
    await loadHistory();
    markShown(repoId,"__evaluar__");
  }


  function renderHome(data) {
    const wrap = document.createElement("div");
    wrap.className = "home";
    const banners = {
      "12001": {file:"12001.jpg", alt:"La escuela de Atenas, de Rafael: encuentro de filósofos de la Antigüedad."},
      "12005": {file:"12005.png", alt:"Diagramas combinatorios del Ars Magna de Ramon Llull, representativos del razonamiento lógico."},
      "12012": {file:"12012.jpg", alt:"Filósofo en meditación, de Rembrandt: una imagen de la reflexión filosófica."},
    };
    const banner = !data.aggregate && banners[state.repoId];
    wrap.innerHTML = `
      <p class="page-eyebrow">Mi espacio de estudio</p>
      <h1>${escapeHtml(data.label || "HOME")}</h1>
      ${banner ? `<figure class="home-banner home-banner-${state.repoId}"><img src="/home_banners/${banner.file}" alt="${escapeHtml(banner.alt)}" width="1584" height="396" decoding="async" fetchpriority="high"></figure>` : '<p class="home-lead">Calendario y pendientes de todas las materias.</p>'}
      <section id="home-continue"></section><section class="home-card" id="home-partial"></section><section class="home-card" id="home-now"></section><section class="home-card" id="home-resources"></section>
      <div class="home-grid">
        <section class="home-card" id="home-tps"></section>
        <section class="home-card" id="home-exams"></section>
        <section class="home-card" id="home-bookmarks"></section>
        ${data.aggregate ? "" : '<section class="home-card home-wide" id="home-fichas"></section><section class="home-card home-wide" id="home-annotated"></section>'}
        <section class="home-card home-wide" id="home-cal"></section>
      </div>`;
    els.viewport.innerHTML = "";
    els.viewport.appendChild(wrap);
    renderTpCard(wrap.querySelector("#home-tps"), data);
    renderExamCard(wrap.querySelector("#home-exams"), data);
    renderBookmarkCard(wrap.querySelector("#home-bookmarks"), data);
    if (!data.aggregate) {
      renderFichasCard(wrap.querySelector("#home-fichas"), data);
      renderAnnotatedCard(wrap.querySelector("#home-annotated"), data);
    }
    renderCalendar(wrap.querySelector("#home-cal"), data);
    window.Continuity?.mount(wrap.querySelector('#home-continue'),state.repoId);
    const homeRepo=state.repoId;
    window.OrganizationUI.api('/api/exams?repo='+encodeURIComponent(homeRepo)).then(data=>{if(wrap.isConnected)window.OrganizationUI.activePicker(wrap.querySelector('#home-partial'),homeRepo,data);}).catch(()=>{});
    window.OrganizationUI.api('/api/task-context?repo='+encodeURIComponent(homeRepo)).then(context=>{if(!wrap.isConnected)return;const host=wrap.querySelector('#home-now');const rows=context.items.filter(i=>i.now&&i.status!=='completo');host.hidden=!rows.length;host.innerHTML='<h2>Ahora</h2>'+rows.map(i=>'<p>'+escapeHtml(i.title)+'</p>').join('')+`<a href="${hashFor(homeRepo,'__todo__')}">${rows.length?'Abrir tareas':'Elegir hasta tres tareas en TODO'}</a>`;}).catch(()=>{});
    window.OrganizationUI.api('/api/resources?repo='+encodeURIComponent(homeRepo)).then(catalog=>{if(!wrap.isConnected)return;const host=wrap.querySelector('#home-resources');host.innerHTML='<h2>Recursos</h2>'+[...catalog.items].sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||''))).slice(0,3).map(i=>`<p><a href="${hashFor(homeRepo,i.path)}">${escapeHtml(i.title)}</a></p>`).join('')+`<a href="${hashFor(homeRepo,'__recursos__')}">Ver todos</a>`;}).catch(()=>{});
    window.HomeLayout?.disconnect();
    markShown(state.repoId, null);
  }

  async function openTodos(repoId, historyMode = "push") {
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = "__todo__";
    setHash(repoId, "__todo__", historyMode);
    setCrumb(repoId, "__todo__");
    markActive("__todo__");
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    els.viewport.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "empty";
    loading.innerHTML = "<p>Cargando TODO…</p>";
    els.viewport.appendChild(loading);
    try {
      const data = await api(`/api/home?repo=${encodeURIComponent(repoId)}`);
      if (gen !== state.fileGen) return;
      state.homeData = data;
      const subjects=data.aggregate?state.repos.filter(r=>r.exists):[{id:repoId}];
      data.todoContexts={};
      for(const subject of subjects){const context=await api('/api/task-context?repo='+encodeURIComponent(subject.id));if(gen!==state.fileGen)return;data.todoContexts[subject.id]=context;}
      data.todos=data.todos.map(t=>({...t,...data.todoContexts[t.repo||repoId]?.items.find(i=>i.line===t.line)}));
      renderTodosPage(data);
      showOpenEditor(repoId, "TODO.md");
    } catch (err) {
      if (gen !== state.fileGen) return;
      showError(err.message || String(err));
    }
  }

  function closeTodoMenus(except) {
    document.querySelectorAll(".todo-dd.open").forEach((dd) => {
      if (except && dd === except) return;
      dd.classList.remove("open");
      const btn = dd.querySelector(".todo-dd-btn");
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
  }

  function renderMarkdownInline(md, repoId) {
    if (!md) return "";
    let html = "";
    try {
      if (typeof marked !== "undefined" && typeof marked.parseInline === "function") {
        html = window.ViewerMarkdown.inline(md);
      } else if (typeof marked !== "undefined") {
        html = String(window.ViewerMarkdown.html(md)).replace(/^<p>|<\/p>\n?$/g, "");
      } else {
        html = escapeHtml(md);
      }
    } catch {
      html = escapeHtml(md);
    }
    return rewriteMdLinks(html, repoId, "TODO.md");
  }

  function renderMarkdownBlock(md, repoId) {
    if (!md) return "";
    let html = "";
    try {
      html = typeof marked !== "undefined" ? window.ViewerMarkdown.html(md) : `<p>${escapeHtml(md)}</p>`;
    } catch {
      html = `<p>${escapeHtml(md)}</p>`;
    }
    return rewriteMdLinks(html, repoId, "TODO.md");
  }

  function renderTodosPage(data) {
    const wrap = document.createElement("div");
    wrap.className = "todo-page";
    const todos = [...(data.todos || [])];
    const order = { en_progreso: 0, por_hacer: 1, completo: 2 };
    todos.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
    const inProg = todos.filter((t) => t.status === "en_progreso").length;

    wrap.innerHTML = `
      <header class="todo-page-head">
        <div>
          <h1>TODO · ${escapeHtml(data.label || "")}</h1>
          <p class="home-lead">${todos.filter(t=>t.status!=='completo').length} pendientes · ${inProg} en progreso · ${todos.filter(t=>t.status==='completo').length} completadas.</p>
        </div>
        <button type="button" class="ann-btn-primary" id="todo-add">Agregar</button>
      </header>
      <div class="todo-page-error" id="todo-error" hidden></div>
      <div class="todo-editor" id="todo-editor" hidden></div>
      <ul class="todo-list todo-list-page" id="todo-list"></ul>`;
    els.viewport.replaceChildren(wrap);
    markShown(state.repoId, "__todo__");

    const list = wrap.querySelector("#todo-list");
    const editor = wrap.querySelector("#todo-editor");
    const errBox = wrap.querySelector("#todo-error");

    const showTodoError = (msg) => {
      errBox.hidden = !msg;
      errBox.textContent = msg || "";
    };

    wrap.querySelector("#todo-add").addEventListener("click", () => {
      closeTodoMenus();
      openTodoEditor(editor, data, null, showTodoError);
    });

    if (!todos.length) {
      list.innerHTML = '<li class="todo-empty muted">Nada en <code>TODO.md</code>. Usá Agregar.</li>';
      return;
    }

    todos.forEach(t=>list.appendChild(buildTodoItem(t,data,editor,showTodoError)));
  }

  function buildTodoItem(t, data, editor, showTodoError) {
    const status = t.status || "por_hacer";
    const repoId = t.repo || data.repo;
    const li = document.createElement("li");
    li.className = `todo-item todo-card todo-status-${status}`;
    li.dataset.line = String(t.line);

    const dd = document.createElement("div");
    dd.className = `todo-dd todo-dd-${status}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "todo-dd-btn";
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    const statusLabel =
      TODO_STATUS_OPTS.find((o) => o.value === status)?.label || status;
        btn.innerHTML = `<span class="todo-dd-label">${escapeHtml(statusLabel)}</span><span class="todo-dd-chev" aria-hidden="true">${window.ViewerIcons.icon("nav-arrow-down")}</span>`;

    const menu = document.createElement("div");
    menu.className = "todo-dd-menu";
    menu.setAttribute("role", "menu");
    TODO_STATUS_OPTS.forEach((opt) => {
      const optBtn = document.createElement("button");
      optBtn.type = "button";
      optBtn.role = "menuitem";
      optBtn.className = "todo-dd-item" + (opt.value === status ? " is-active" : "");
      optBtn.textContent = opt.label;
      optBtn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        closeTodoMenus();
        if (opt.value === status) return;
        await todoMutate(
          { action: "status", repo: repoId, line: t.line, status: opt.value,base_revision:data.todoContexts[repoId].revision },
          showTodoError
        );
      });
      menu.appendChild(optBtn);
    });

    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const opening = !dd.classList.contains("open");
      closeTodoMenus(opening ? dd : null);
      dd.classList.toggle("open", opening);
      btn.setAttribute("aria-expanded", opening ? "true" : "false");
    });

    dd.appendChild(btn);
    dd.appendChild(menu);

    const body = document.createElement("div");
    body.className = "todo-body";
    const titleHtml = renderMarkdownInline(t.title || t.text || "", repoId);
    const metaBits = [];
    if (data.aggregate && t.repo_label) metaBits.push(escapeHtml(t.repo_label));
    if (t.due) metaBits.push(`vence ${escapeHtml(t.due)}`);

    const head = document.createElement("div");
    head.className = "todo-head";
    const titleEl = document.createElement("div");
    titleEl.className = "todo-title";
    titleEl.innerHTML = titleHtml;
    const actions = document.createElement("div");
    actions.className = "todo-inline-actions";

    const nowBtn=document.createElement('button');nowBtn.type='button';nowBtn.className='todo-inline-btn';nowBtn.textContent=t.now?'★ Prioridad de hoy':'☆ Priorizar';nowBtn.disabled=t.status==='completo';
    nowBtn.onclick=async()=>{const context=data.todoContexts[repoId];const keys=context.items.filter(i=>i.now).map(i=>i.key);await todoMutate({repo:repoId,action:'now',base_revision:context.revision,items:t.now?keys.filter(k=>k!==t.key):[...keys,t.key]},showTodoError);};actions.append(nowBtn);
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "todo-inline-btn";
    editBtn.textContent = "Editar";
    editBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      closeTodoMenus();
      openTodoEditor(editor, data, t, showTodoError);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "todo-inline-btn todo-inline-danger";
    delBtn.textContent = "Borrar";
    delBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      closeTodoMenus();
      if (!confirm(`¿Borrar este TODO?\n\n${t.title || t.text || ""}`)) return;
      await todoMutate(
        { action: "delete", repo: repoId, line: t.line,base_revision:data.todoContexts[repoId].revision },
        showTodoError
      );
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    head.appendChild(titleEl);
    head.appendChild(actions);
    body.appendChild(head);

    if (metaBits.length) {
      const meta = document.createElement("div");
      meta.className = "todo-due";
      meta.innerHTML = metaBits.join(" · ");
      body.appendChild(meta);
    }

    if (t.description) {
      const details = document.createElement("details");
      details.className = "todo-details";
      const summary = document.createElement("summary");
      summary.textContent = "Detalle";
      const desc = document.createElement("div");
      desc.className = "todo-desc reader";
      desc.innerHTML = renderMarkdownBlock(t.description, repoId);
      enhanceResourceSeparators(desc);
      details.appendChild(summary);
      details.appendChild(desc);
      body.appendChild(details);
    }

    li.appendChild(dd);
    li.appendChild(body);
    return li;
  }

  function openTodoEditor(editor, data, todo, showTodoError) {
    const isNew = !todo;
    editor.hidden = false;
    showTodoError("");
    const repos = (state.repos || []).filter((r) => r.exists);
    const defaultRepo = todo?.repo || (data.aggregate ? "" : data.repo);
    const repoSelect = data.aggregate
      ? `<label class="todo-field">Materia
            <select id="todo-ed-repo">
              ${repos
                .map(
                  (r) =>
                    `<option value="${escapeHtml(r.id)}" ${
                      r.id === defaultRepo ? "selected" : ""
                    }>${escapeHtml(r.label)}</option>`
                )
                .join("")}
            </select>
          </label>`
      : "";
    editor.innerHTML = `
      <h2>${isNew ? "Nuevo TODO" : "Editar TODO"}</h2>
      <div class="todo-editor-grid">
        ${repoSelect}
        <label class="todo-field todo-field-grow">Título
          <input type="text" id="todo-ed-title" value="${escapeHtml(todo?.title || todo?.text || "")}" placeholder="Qué hay que hacer" />
        </label>
        <label class="todo-field">Vence
          <input type="date" id="todo-ed-due" value="${escapeHtml(todo?.due || "")}" />
        </label>
        <label class="todo-field">Estado
          <select id="todo-ed-status">
            ${TODO_STATUS_OPTS.map(
              (o) =>
                `<option value="${o.value}" ${
                  o.value === (todo?.status || "por_hacer") ? "selected" : ""
                }>${o.label}</option>`
            ).join("")}
          </select>
        </label>
        <label class="todo-field todo-field-full">Descripción (Markdown: links, listas…)
          <textarea id="todo-ed-desc" rows="8" placeholder="- PDF: [archivo](ruta/al/archivo.pdf)">${escapeHtml(
            todo?.description || ""
          )}</textarea>
        </label>
      </div>
      <div class="todo-editor-actions">
        <button type="button" class="ann-btn-secondary" id="todo-ed-cancel">Cancelar</button>
        <button type="button" class="ann-btn-primary" id="todo-ed-save">Guardar en TODO.md</button>
      </div>`;
    editor.scrollIntoView({ behavior: "smooth", block: "nearest" });
    editor.querySelector("#todo-ed-cancel").addEventListener("click", () => {
      editor.hidden = true;
      editor.innerHTML = "";
    });
    editor.querySelector("#todo-ed-save").addEventListener("click", async () => {
      const title = editor.querySelector("#todo-ed-title").value.trim();
      if (!title) {
        showTodoError("El título es obligatorio.");
        return;
      }
      const repoEl = editor.querySelector("#todo-ed-repo");
      const repo = (repoEl && repoEl.value) || todo?.repo || data.repo;
      const payload = {
        repo,
        base_revision:data.todoContexts[repo]?.revision,
        title,
        due: editor.querySelector("#todo-ed-due").value || "",
        description: editor.querySelector("#todo-ed-desc").value,
        status: editor.querySelector("#todo-ed-status").value,
      };
      if (isNew) {
        payload.action = "add";
      } else {
        payload.action = "update";
        payload.line = todo.line;
        // If editing from aggregate and repo changed, delete+add is too risky; keep original repo.
        payload.repo = todo.repo || repo;
      }
      const ok = await todoMutate(payload, showTodoError);
      if (ok) {
        editor.hidden = true;
        editor.innerHTML = "";
      }
    });
    editor.querySelector("#todo-ed-title").focus();
  }

  async function todoMutate(payload, showTodoError) {
    showTodoError("");
    try {
      const res = await fetch("/api/task-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        throw new Error(data.error || res.statusText || "No se pudo guardar");
      }
      const reposData = await api("/api/repos");
      state.repos = (reposData.repos || []).filter((r) => r.exists);
      buildRepoMenu();
      if (state.path === "__todo__") {
        await openTodos(state.repoId, "replace");
      }
      return true;
    } catch (err) {
      showTodoError(err.message || String(err));
      return false;
    }
  }

  function examTagMatches(tag, instancia) {
    const ex = String((tag && tag.examen) || "")
      .trim()
      .toLowerCase();
    const inst = String(instancia || "")
      .trim()
      .toLowerCase();
    if (!ex || !inst) return false;
    return ex === inst || inst.startsWith(ex) || inst.includes(ex) || ex.includes(inst.split("(")[0].trim());
  }

  function parseCalificacionesTable(md) {
    const rows = [];
    let inTable = false;
    let headers = [];
    for (const line of String(md || "").split("\n")) {
      const stripped = line.trim();
      if (!stripped.startsWith("|")) {
        inTable = false;
        continue;
      }
      const cells = stripped
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim());
      if (!inTable) {
        const head = cells.map((c) => c.toLowerCase());
        if (head.includes("instancia") && head.includes("nota")) {
          inTable = true;
          headers = head;
          continue;
        }
        continue;
      }
      if (cells.every((c) => /^[-: ]+$/.test(c))) continue;
      const get = (name) => {
        const i = headers.indexOf(name);
        return i >= 0 ? cells[i] || "" : "";
      };
      rows.push({
        instancia: get("instancia") || cells[0] || "",
        tipo: get("tipo") || "",
        fecha: get("fecha") || "",
        nota: get("nota") || "",
        observaciones: get("observaciones") || "",
      });
    }
    return rows;
  }

  function examCategoryLabel(category) {
    const key = String(category || "").trim().toLowerCase();
    const labels = {
      primer: "Primer parcial",
      primer_parcial: "Primer parcial",
      segundo: "Segundo parcial",
      segundo_parcial: "Segundo parcial",
      recuperatorio: "Recuperatorio",
      final: "Final",
      finales: "Final",
      parciales: "Parcial",
      otros: "Otros",
    };
    return labels[key] || key.replace(/[_-]+/g, " ").replace(/^./, (char) => char.toUpperCase());
  }

  function renderExampleExams(exams) {
    const section = document.createElement("section");
    section.className = "home-card exam-examples";
    section.innerHTML = `
      <h2>Exámenes de ejemplo (${exams.length})</h2>
      <p class="muted">Consignas históricas para practicar y responder con comentarios sobre la versión Markdown.</p>`;
    if (!exams.length) {
      section.innerHTML += '<p class="muted">Todavía no hay exámenes en <code>examenes/&lt;instancia&gt;/</code>.</p>';
      return section;
    }
    const ul = document.createElement("ul");
    ul.className = "exam-list exam-example-list";
    exams.forEach((exam) => {
      const files = Array.isArray(exam.files) ? exam.files : [];
      const md = files.find((file) => file.ext === ".md");
      const preferred = md || files[0];
      if (!preferred) return;
      const li = document.createElement("li");
      const title = document.createElement("a");
      title.href = hashFor(state.repoId, preferred.path);
      title.innerHTML = `<strong>${escapeHtml(exam.title || exam.stem || "Examen")}</strong>`;
      const formats = document.createElement("span");
      formats.className = "folder-fmts exam-example-formats";
      sortedFormats(files).forEach((file) => {
        const link = document.createElement("a");
        link.className = "folder-fmt";
        link.href = hashFor(state.repoId, file.path);
        link.innerHTML = window.ViewerIcons.file(file.ext);
        link.setAttribute("aria-label", `Abrir ${file.ext}: ${exam.title || exam.stem}`);
        link.title = `Abrir ${file.path}`;
        formats.appendChild(link);
      });
      const meta = document.createElement("span");
      meta.className = "exam-meta";
      meta.textContent = examCategoryLabel(exam.category);
      li.append(title, formats, meta);
      ul.appendChild(li);
    });
    section.appendChild(ul);
    return section;
  }

  async function openOrganization(repoId,path,historyMode,mount) {
    rememberMdPos();const gen=++state.fileGen;state.repoId=repoId;state.path=path;
    setHash(repoId,path,historyMode);setCrumb(repoId,path);markActive(path.startsWith('__examenes__')?'__examenes__':path.startsWith('__biblioteca__')?'__biblioteca__':path);
    resetSidebarWidth();hideOpenEditor();notifyMdLeave();
    const host=document.createElement('div');host.className='organization-page';host.textContent='Cargando…';els.viewport.replaceChildren(host);
    const valid=()=>gen===state.fileGen&&host.isConnected;
    try {host.replaceChildren();const result=await mount(host,valid);if(!valid())return;
      if(result&&result!==path){state.path=result;setHash(repoId,result,'replace');setCrumb(repoId,result);}
      markShown(repoId,state.path);
    } catch(error){if(valid())showError(error.message);}
  }
  async function openExamenes(repoId,historyMode='push',path='__examenes__') {
    return openOrganization(repoId,path,historyMode,(host,valid)=>window.OrganizationUI.exams(host,repoId,path,valid));
  }
  async function openCursada(repoId,historyMode='push') {
    return openOrganization(repoId,'__cursada__',historyMode,(host,valid)=>window.CourseworkUI.sessions(host,repoId,valid));
  }
  async function openLibrary(repoId,path,historyMode='push') {
    return openOrganization(repoId,path,historyMode,(host,valid)=>window.LibraryUI.mount(host,repoId,path,valid,next=>{if(!valid())return;rememberMdPos();state.path=next;setHash(repoId,next,'replace');state.shownPath=next;}));
  }
  async function openResources(repoId,historyMode='push') {
    setSidebarCollapsed(true);
    return openOrganization(repoId,'__recursos__',historyMode,(host,valid)=>window.OrganizationUI.resources(host,repoId,valid));
  }

  function setCollapsibleOpen(section, open) {
    if (!section) return;
    const expanded = Boolean(open);
    section.classList.toggle("is-open", expanded);
    section.classList.toggle("is-collapsed", !expanded);
    const toggle = section.querySelector(":scope > .tag-frag-head .tag-frag-toggle, :scope > .tag-frag-summary-head .tag-frag-toggle");
    const panel = section.querySelector(":scope > .tag-frag-panel");
    if (toggle) toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    if (panel) panel.hidden = !expanded;
  }

  function scrollTagPackTarget(targetId) {
    if (!targetId) return;
    const el = document.getElementById(targetId);
    if (!el) return;
    const frag = el.classList.contains("tag-frag") ? el : el.closest(".tag-frag");
    if (frag) setCollapsibleOpen(frag, true);
    if (el.classList.contains("tag-frag-summary")) setCollapsibleOpen(el, true);
    // Wait for panel layout after un-hiding before measuring scroll.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        scrollViewportToEl(el, { extraPad: 20 });
      });
    });
  }

  function bindTagFragToggle(section) {
    const toggle = section.querySelector(":scope > .tag-frag-head .tag-frag-toggle, :scope > .tag-frag-summary-head .tag-frag-toggle");
    if (!toggle) return;
    toggle.addEventListener("click", (ev) => {
      ev.preventDefault();
      const open = !section.classList.contains("is-open");
      setCollapsibleOpen(section, open);
    });
  }

  function buildTagPackToc(frags) {
    if (!frags.length) {
      return '<p class="muted">Sin fragmentos.</p>';
    }
    const items = frags
      .map((f, i) => {
        const fragId = `frag-${f.id || i}`;
        const sums = f.summaries || [];
        const sub =
          sums.length === 0
            ? ""
            : `<ul class="tag-pack-toc-sub">${sums
                .map((s, j) => {
                  const raw = s.title || "";
                  const tocTitle = /^resumen\b/i.test(raw.trim()) ? raw.trim() : `Resumen — ${raw || "sin título"}`;
                  return `<li><a href="#" data-scroll="frag-${escapeHtml(f.id || String(i))}-sum-${j}">${escapeHtml(
                    tocTitle
                  )}</a></li>`;
                })
                .join("")}</ul>`;
        return `<li>
          <a href="#" data-scroll="${escapeHtml(fragId)}">${escapeHtml(f.title)}
            <span class="tag-pack-toc-meta">${escapeHtml(f.ranges_label)}</span></a>
          ${sub}
        </li>`;
      })
      .join("");
    return `<h2 class="tag-pack-toc-title">Índice</h2><ol class="tag-pack-toc-list">${items}</ol>`;
  }

  async function openTagView(repoId, tagId, historyMode = "push") {
    rememberMdPos();
    const gen = ++state.fileGen;
    const path = `__tag__/${tagId}`;
    state.repoId = repoId;
    state.path = path;
    setHash(repoId, path, historyMode);
    setCrumb(repoId, path);
    markActive("__examenes__");
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    els.viewport.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "empty";
    loading.innerHTML = "<p>Armando contenido…</p>";
    els.viewport.appendChild(loading);
    try {
      const data = await api(
        `/api/content-tag-view?repo=${encodeURIComponent(repoId)}&tag=${encodeURIComponent(tagId)}`
      );
      if (gen !== state.fileGen) return;
      const wrap = document.createElement("div");
      wrap.className = "reader tag-pack";
      const tag = data.tag || {};
      const readingData = await api(`/api/reading-list?repo=${encodeURIComponent(repoId)}&tag=${encodeURIComponent(tagId)}`);
      if (gen !== state.fileGen) return;
      const listedPaths = readingData.manifest ? new Set(readingData.manifest.items.map(item => item.path)) : null;
      const listedTitles = new Map((readingData.manifest?.items || []).filter(item => item.path).map(item => [item.path, item.title]));
      const frags = (data.fragments || []).filter(f => !listedPaths || listedPaths.has(f.path));
      wrap.innerHTML = `
        <header class="tag-pack-head">
          <p class="muted"><a href="${escapeHtml(hashFor(repoId, "__examenes__"))}">← MATERIAL EXÁMENES</a></p>
          <h1>${escapeHtml(tag.label || tag.name || tagId)}</h1>
          <p class="home-lead">Abrí cada título para leer y anotar el documento. Los fragmentos etiquetados se conservan al pie.</p>
        </header>`;
      const readingHost = document.createElement("section");
      window.ReadingList.render(readingHost, repoId, {...readingData, tag: tagId}, frags);
      wrap.append(readingHost);
      frags.forEach((f, i) => {
        const section = document.createElement("section");
        section.className = "tag-frag is-collapsed";
        section.id = `frag-${f.id || i}`;
        const head = document.createElement("header");
        head.className = "tag-frag-head";
        head.innerHTML = `
          <button type="button" class="tag-frag-toggle" aria-expanded="false" aria-controls="panel-${escapeHtml(
            section.id
          )}" title="Expandir / colapsar">
            <span class="tag-frag-chevron" aria-hidden="true"></span>
            <span class="tag-frag-title">${escapeHtml(listedTitles.get(f.path) || f.title)}</span>
          </button>
          <p class="muted tag-frag-meta">Páginas: ${escapeHtml(f.ranges_label)} ·
            <a href="${escapeHtml(hashFor(repoId, f.path))}">${escapeHtml(f.path)}</a></p>`;
        section.appendChild(head);

        const panel = document.createElement("div");
        panel.className = "tag-frag-panel";
        panel.id = `panel-${section.id}`;
        panel.hidden = true;

        const reader = document.createElement("article");
        reader.className = "tag-frag-body";
        if (f.error) {
          reader.innerHTML = `<p class="error">${escapeHtml(f.error)}</p>`;
        } else {
          const html =
            typeof marked !== "undefined"
              ? window.ViewerMarkdown.html(f.markdown || "")
              : `<pre>${escapeHtml(f.markdown || "")}</pre>`;
          reader.innerHTML = rewriteMdLinks(html, repoId, f.path);
          enhanceResourceSeparators(reader);
          renderKatex(reader);
        }
        panel.appendChild(reader);

        (f.summaries || []).forEach((s, j) => {
          const sumSec = document.createElement("section");
          sumSec.className = "tag-frag-summary is-collapsed";
          sumSec.id = `frag-${f.id || i}-sum-${j}`;
          const sumHead = document.createElement("header");
          sumHead.className = "tag-frag-summary-head";
          sumHead.innerHTML = `
            <button type="button" class="tag-frag-toggle" aria-expanded="false" aria-controls="panel-${escapeHtml(
              sumSec.id
            )}" title="Expandir / colapsar resumen">
              <span class="tag-frag-chevron" aria-hidden="true"></span>
              <span class="tag-frag-toggle-text">
                <span class="tag-frag-summary-kicker">Resumen</span>
                <span class="tag-frag-title">${escapeHtml(
                  (s.title || "").replace(/^resumen\s*[—\-–:]\s*/i, "").trim() || "sin título"
                )}</span>
              </span>
            </button>
            <p class="muted tag-frag-meta"><a href="${escapeHtml(hashFor(repoId, s.path))}">${escapeHtml(
            s.path
          )}</a></p>`;
          sumSec.appendChild(sumHead);
          const sumPanel = document.createElement("div");
          sumPanel.className = "tag-frag-panel";
          sumPanel.id = `panel-${sumSec.id}`;
          sumPanel.hidden = true;
          const sumBody = document.createElement("article");
          sumBody.className = "tag-frag-body";
          const sumHtml =
            typeof marked !== "undefined"
              ? window.ViewerMarkdown.html(s.markdown || "")
              : `<pre>${escapeHtml(s.markdown || "")}</pre>`;
          sumBody.innerHTML = rewriteMdLinks(sumHtml, repoId, s.path);
          enhanceResourceSeparators(sumBody);
          renderKatex(sumBody);
          sumPanel.appendChild(sumBody);
          sumSec.appendChild(sumPanel);
          bindTagFragToggle(sumSec);
          panel.appendChild(sumSec);
        });

        section.appendChild(panel);
        bindTagFragToggle(section);
        wrap.appendChild(section);
      });
      wrap.querySelectorAll("[data-scroll]").forEach((a) => {
        a.addEventListener("click", (ev) => {
          ev.preventDefault();
          scrollTagPackTarget(a.getAttribute("data-scroll"));
        });
      });
      els.viewport.replaceChildren(wrap);
      syncZenToggle(true);
      markShown(repoId, path);
      restoreMdPos(repoId, path, wrap);
    } catch (err) {
      if (gen !== state.fileGen) return;
      showError(err.message || String(err));
    }
  }

  function renderTpCard(el, data) {
    const tps = data.tps || [];
    el.innerHTML = `<h2>Trabajos prácticos (${tps.length})</h2>`;
    if (!data.aggregate) {
      el.innerHTML += `<p class="muted"><a href="${escapeHtml(hashFor(data.repo, "tps/README.md"))}">Índice de TPs</a>
      · <a href="${escapeHtml(hashFor(data.repo, "CALIFICACIONES.md"))}">Calificaciones</a></p>`;
    }
    if (!tps.length) {
      el.innerHTML += '<p class="muted">Sin TPs cargados en <code>tps/README.md</code>.</p>';
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "exam-list";
    tps.forEach((tp) => {
      const li = document.createElement("li");
      const when = displayDate(tp.date || tp.date_raw);
      const soon =
        tp.requirement!=="optional" && typeof tp.days_until === "number" && tp.days_until >= 0 && tp.days_until <= 10
          ? ` ${window.ViewerIcons.icon("warning-triangle")}`
          : "";
      const repo = data.aggregate ? ` · ${tp.repo_label || ""}` : "";
      const href = hashFor(tp.repo || data.repo, tp.path || "tps/README.md");
      const result = tp.academic_result;
      const status = result?.graded ? `Calificación: ${result.grade}` : `Entrega: ${tp.status || "sin estado"}`;
      li.innerHTML = `<a href="${escapeHtml(href)}"><strong>${escapeHtml(readableName(tp.instance || tp.id || "TP"))}</strong></a>${soon}
        <span class="exam-meta">${escapeHtml(when)} · ${escapeHtml(status)}${tp.requirement === "optional" ? " · Optativo" : ""}${escapeHtml(repo)}</span>`;
      ul.appendChild(li);
    });
    el.appendChild(ul);
  }

  function renderExamCard(el, data) {
    const exams = data.exams || [];
    el.innerHTML = "<h2>Exámenes</h2>";
    if (!exams.length) {
      el.innerHTML += '<p class="muted">Sin <code>examenes/fechas.md</code>.</p>';
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "exam-list";
    exams.forEach((ex) => {
      const li = document.createElement("li");
      const when = displayDate(ex.date || ex.date_raw);
      const soon =
        typeof ex.days_until === "number" && ex.days_until >= 0 && ex.days_until <= 10
          ? ` ${window.ViewerIcons.icon("warning-triangle")}`
          : "";
      const repo = ` · ${ex.repo_label || ""}`;
      const status = ex.academic_result?.graded ? `Calificación: ${ex.academic_result.grade}` : `${typeof ex.days_until === "number" && ex.days_until < 0 ? "Fecha pasada · " : ""}Fecha ${ex.status || "a confirmar"}`;
      li.innerHTML = `<strong>${escapeHtml(ex.instance)}</strong>${soon}
        <span class="exam-meta">${escapeHtml(when)} · ${escapeHtml(ex.kind || "")} · ${escapeHtml(status)}${escapeHtml(repo)}</span>`;
      ul.appendChild(li);
    });
    el.appendChild(ul);
  }

  function renderFichasCard(el, data) {
    const fichas = data.fichas || [];
    if (!fichas.length) {
      el.remove();
      return;
    }
    el.innerHTML = `<h2>Fichas de clase (${fichas.length})</h2>`;
    const ul = document.createElement("ul");
    ul.className = "exam-list ficha-list";
    fichas.forEach((ficha) => {
      const li = document.createElement("li");
      const repoId = ficha.repo || data.repo;
      const files = sortedFormats(ficha.files || []);
      const preferred = preferredFile(files);
      const href = hashFor(repoId, (preferred && preferred.path) || ficha.path);
      const fmts = document.createElement("span");
      fmts.className = "ficha-fmts";
      files.forEach((file) => {
        const ext = extOf(file.name);
        const a = document.createElement("a");
        a.className = "tree-fmt";
        a.dataset.ext = ext;
        a.href = hashFor(repoId, file.path);
        a.title = file.name;
        formatIcon(a, ext, file.name);
        fmts.appendChild(a);
      });
      const title = document.createElement("a");
      title.href = href;
      title.innerHTML = `<strong>${escapeHtml(ficha.title || ficha.stem || "Ficha")}</strong>`;
      const meta = document.createElement("span");
      meta.className = "exam-meta";
      const folder = String(ficha.folder || "").replace(/^bibliografia\//, "");
      const bits = [];
      if (folder) bits.push(folder);
      if (data.aggregate && ficha.repo_label) bits.push(ficha.repo_label);
      meta.textContent = bits.join(" · ");
      li.appendChild(fmts);
      li.appendChild(title);
      li.appendChild(meta);
      ul.appendChild(li);
    });
    el.appendChild(ul);
  }

  function renderBookmarkCard(el, data) {
    if (!el) return;
    const items = data.bookmarks || [];
    el.innerHTML = "<h2>Bookmarks</h2>";
    if (!items.length) {
      el.innerHTML += '<p class="muted">Sin documentos guardados. Usá el bookmark de la barra superior.</p>';
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "home-bookmark-list";
    items.forEach((item) => {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = hashFor(state.repoId, item.path);
      link.textContent = item.title || item.path;
      link.title = item.path;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "bookmark-remove";
      remove.title = "Quitar bookmark";
      remove.setAttribute("aria-label", `Quitar bookmark ${item.title || item.path}`);
      remove.innerHTML = window.ViewerIcons.icon("xmark");
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try {
          const res = await fetch("/api/bookmarks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ repo: state.repoId, path: item.path, action: "remove" }),
          });
          const payload = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(payload.error || res.statusText);
          data.bookmarks = payload.items || [];
          renderBookmarkCard(el, data);
          window.dispatchEvent(new CustomEvent("viewer:bookmarks-changed", { detail: payload }));
        } catch (err) {
          remove.disabled = false;
          remove.title = err.message || String(err);
        }
      });
      li.append(link, remove);
      ul.appendChild(li);
    });
    el.appendChild(ul);
  }

  function renderAnnotatedCard(el, data) {
    const books = data.annotated || [];
    el.innerHTML = `<h2>Anotaciones (${books.length})</h2>`;
    if (!books.length) {
      el.innerHTML += '<p class="muted">Todavía no hay comentarios, resaltados ni conceptos.</p>';
      return;
    }
    const table = document.createElement("table");
    table.className = "home-ann-table home-annotations-table";
    table.innerHTML = `<thead><tr>
      <th>Libro</th>
      <th>Comentarios</th>
      <th>Resaltados</th>
      <th>Conceptos</th>
    </tr></thead>`;
    const tbody = document.createElement("tbody");
    books.forEach((book) => {
      const tr = document.createElement("tr");
      const href = hashFor(book.repo, book.path);
      const repoBit = `<span class="exam-meta">${escapeHtml(
        data.aggregate ? `${book.repo_label || ""} · ${book.path || ""}` : book.path || ""
      )}</span>`;
      tr.innerHTML = `<td>
          <a href="${escapeHtml(href)}" title="${escapeHtml(book.path)}">${escapeHtml(readableName(book.name || book.path))}</a>
          ${repoBit}
        </td>
        <td>${book.comments || 0}</td>
        <td>${book.highlights || 0}</td>
        <td>${book.concepts || 0}</td>`;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    el.appendChild(table);
  }

  function renderCalendar(el, data) {
    const events = data.events || [];
    el.innerHTML = "";
    const nav = document.createElement("div");
    nav.className = "cal-nav";
    const title = document.createElement("h2");
    nav.appendChild(title);
    el.appendChild(nav);

    const todayIso = isoDate(new Date());
    const byDate = {};
    events.forEach((ev) => {
      if (!ev.date) return;
      (byDate[ev.date] || (byDate[ev.date] = [])).push(ev);
    });

    const rangeStart = mondayOf(parseIso(CAL_FROM));
    // No renderizar semanas futuras vacías: el cierre es la semana completa
    // que contiene la última actividad registrada (clase, TP o examen).
    const activityDates = events
      .map((ev) => ev.date)
      .filter((iso) => ISO_DATE_RE.test(iso) && iso >= CAL_FROM && iso <= CAL_TO);
    const lastActivity = activityDates.sort().at(-1);
    const rangeEnd = lastActivity
      ? addDays(mondayOf(parseIso(lastActivity)), 6)
      : addDays(rangeStart, 6);
    const titleFrom = parseIso(CAL_FROM);
    const titleTo = rangeEnd;
    const dateOptions = { day: "numeric", month: "short" };
    title.textContent = `Calendario · ${titleFrom.toLocaleDateString("es-AR", dateOptions)} – ${titleTo.toLocaleDateString("es-AR", dateOptions)} 2026`;
    const weeksWrap = document.createElement("div");
    weeksWrap.className = "cal-weeks";

    const head = document.createElement("div");
    head.className = "cal-grid cal-grid-head";
    DOW.forEach((d) => {
      const h = document.createElement("div");
      h.className = "cal-dow";
      h.textContent = d;
      head.appendChild(h);
    });
    weeksWrap.appendChild(head);

    for (let week = new Date(rangeStart); week <= rangeEnd; week = addDays(week, 7)) {
      const weekLabel = document.createElement("div");
      weekLabel.className = "cal-week-label";
      const weekEnd = addDays(week, 6);
      weekLabel.textContent = `${week.toLocaleDateString("es-AR", { day: "numeric", month: "short" })} – ${weekEnd.toLocaleDateString("es-AR", { day: "numeric", month: "short" })}`;
      weeksWrap.appendChild(weekLabel);

      const grid = document.createElement("div");
      grid.className = "cal-grid";
      for (let i = 0; i < 7; i += 1) {
        const day = addDays(week, i);
        const iso = isoDate(day);
        const cell = document.createElement("div");
        cell.className = "cal-day";
        if (iso === todayIso) cell.classList.add("today");
        if (iso < CAL_FROM || iso > CAL_TO) cell.classList.add("outside");
        const num = document.createElement("div");
        num.className = "cal-day-num";
        num.textContent = String(day.getDate());
        cell.appendChild(num);
        (byDate[iso] || []).forEach((ev) => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = `cal-chip${ev.kind === "examen" ? " examen" : ev.kind === "tp" ? " tp" : ""}`;
          chip.textContent = eventLabel(ev);
          chip.title = eventLabel(ev);
          const target =
            (ev.files && ev.files.find((f) => f.ext === ".md")) ||
            (ev.files && ev.files[0]);
          chip.addEventListener("click", () => {
            if (target) navigate(ev.repo, target.path);
          });
          cell.appendChild(chip);
        });
        grid.appendChild(cell);
      }
      weeksWrap.appendChild(grid);
    }
    el.appendChild(weeksWrap);
  }

  async function openCursadaIndex(repoId, historyMode = "push") {
    if (repoId === "base") {
      await openHome(repoId, historyMode);
      return;
    }
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = "__cursada_indice__";
    setHash(repoId, "__cursada_indice__", historyMode);
    setCrumb(repoId, "__cursada_indice__");
    markActive("__cursada_indice__");
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    els.viewport.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "empty";
    loading.innerHTML = "<p>Cargando CURSADA…</p>";
    els.viewport.appendChild(loading);
    const mdPath = "cursada/README.md";
    try {
      const [file, home] = await Promise.all([
        api(`/api/file?repo=${encodeURIComponent(repoId)}&path=${encodeURIComponent(mdPath)}`),
        api(`/api/home?repo=${encodeURIComponent(repoId)}`),
      ]);
      if (gen !== state.fileGen) return;
      state.homeData = home;
      const wrap = document.createElement("div");
      wrap.className = "cursada-page";
      const reader = document.createElement("article");
      reader.className = "reader";
      const html = window.ViewerMarkdown.html(stripYamlFrontmatter(file.content || ""));
      reader.innerHTML = rewriteMdLinks(html, repoId, mdPath);
      enhanceCursadaIndex(reader);
      enhanceResourceSeparators(reader);
      const cal = document.createElement("section");
      cal.className = "home-card";
      cal.id = "cursada-cal";
      wrap.appendChild(reader);
      wrap.appendChild(cal);
      els.viewport.replaceChildren(wrap);
      renderKatex(reader);
      renderCalendar(cal, home);
      showOpenEditor(repoId, mdPath);

      markActive("__cursada_indice__");
      markShown(repoId, "__cursada_indice__");
    } catch (err) {
      if (gen !== state.fileGen) return;
      showError(err.message || String(err));
    }
  }

  function enhanceCursadaIndex(reader) {
    const byDateHeading = Array.from(reader.querySelectorAll("h2")).find(
      (heading) => heading.textContent.trim().toLocaleLowerCase("es") === "por fecha"
    );
    if (!byDateHeading) return;

    let table = byDateHeading.nextElementSibling;
    while (table && table.tagName !== "TABLE" && table.tagName !== "H2") {
      table = table.nextElementSibling;
    }
    if (!table || table.tagName !== "TABLE") return;

    table.classList.add("cursada-by-date");
    const headerRow = table.tHead?.rows[0];
    if (headerRow?.cells[2]) headerRow.cells[2].textContent = "Contenido";
    const body = table.tBodies[0];
    if (!body) return;

    const rows = Array.from(body.rows);
    rows.forEach((row) => {
      if (row.cells[0]) row.cells[0].dataset.isoDate = row.cells[0].textContent.trim();
    });
    rows.sort((left, right) => {
      const leftDate = left.cells[0]?.dataset.isoDate || "";
      const rightDate = right.cells[0]?.dataset.isoDate || "";
      return rightDate.localeCompare(leftDate);
    });
    rows.forEach((row) => body.appendChild(row));

    rows.forEach((row) => {
      const dateCell = row.cells[0];
      if (dateCell) dateCell.textContent = formatCursadaDate(dateCell.dataset.isoDate || "");
      const resources = row.cells[2];
      if (!resources) return;
      renderCursadaResources(resources);
    });

    Array.from(reader.querySelectorAll("table")).forEach((otherTable) => {
      if (otherTable === table) return;
      const otherHeader = otherTable.tHead?.rows[0];
      const headers = Array.from(otherHeader?.cells || []);
      const dateIndex = headers.findIndex(
        (cell) => cell.textContent.trim().toLocaleLowerCase("es") === "fecha"
      );
      const contentIndex = headers.findIndex((cell) =>
        ["apunte / lecture", "contenido"].includes(
          cell.textContent.trim().toLocaleLowerCase("es")
        )
      );
      if (contentIndex < 0) return;
      headers[contentIndex].textContent = "Contenido";
      Array.from(otherTable.tBodies[0]?.rows || []).forEach((row) => {
        if (dateIndex >= 0 && row.cells[dateIndex]) {
          row.cells[dateIndex].textContent = formatCursadaDate(
            row.cells[dateIndex].textContent.trim()
          );
        }
        const resources = row.cells[contentIndex];
        if (resources) renderCursadaResources(resources);
      });
    });
  }

  function formatCursadaDate(value) {
    const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return value;
    return `${match[3]}/${match[2]}/${match[1].slice(-2)}`;
  }

  function enhanceResourceSeparators(root) {
    if (!root) return;
    const selector = "p, td, th, li";
    root.querySelectorAll(selector).forEach((container) => {
      if (container.closest(".cursada-content-list")) return;
      const ownAnchors = Array.from(container.querySelectorAll("a")).filter(
        (anchor) => anchor.closest(selector) === container
      );
      if (ownAnchors.length < 2) return;

      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      const separators = [];
      let textNode = walker.nextNode();
      while (textNode) {
        const owner = textNode.parentElement;
        if (
          textNode.nodeValue.includes("·") &&
          owner?.closest(selector) === container &&
          !owner.closest("a, code, pre, kbd, math, .katex")
        ) {
          separators.push(textNode);
        }
        textNode = walker.nextNode();
      }
      if (!separators.length) return;

      separators.forEach((node) => {
        const parts = node.nodeValue.split(/\s*·\s*/);
        const fragment = document.createDocumentFragment();
        parts.forEach((part, index) => {
          if (index > 0) {
            const lineBreak = document.createElement("br");
            lineBreak.className = "resource-line-break";
            fragment.appendChild(lineBreak);
          }
          if (part) fragment.appendChild(document.createTextNode(part));
        });
        node.replaceWith(fragment);
      });
      container.classList.add("resource-lines");
    });
  }

  function splitCursadaResourceLines(cell) {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    const separatorNodes = [];
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue.includes("·")) separatorNodes.push(node);
      node = walker.nextNode();
    }
    separatorNodes.forEach((textNode) => {
      const parts = textNode.nodeValue.split(/\s*·\s*/);
      const fragment = document.createDocumentFragment();
      parts.forEach((part, index) => {
        if (index > 0) fragment.appendChild(document.createElement("br"));
        if (part) fragment.appendChild(document.createTextNode(part));
      });
      textNode.replaceWith(fragment);
    });

    const lines = [];
    let current = [];
    Array.from(cell.childNodes).forEach((child) => {
      if (child.nodeName === "BR") {
        if (current.some((item) => item.textContent?.trim() || item.nodeType === Node.ELEMENT_NODE)) {
          lines.push(current);
        }
        current = [];
        return;
      }
      current.push(child);
    });
    if (current.some((item) => item.textContent?.trim() || item.nodeType === Node.ELEMENT_NODE)) {
      lines.push(current);
    }
    return lines;
  }

  function cursadaLineAnchor(nodes) {
    for (const node of nodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches("a")) return node;
      const anchor = node.querySelector("a");
      if (anchor) return anchor;
    }
    return null;
  }

  function cursadaResourceMeta(text, anchor) {
    const normalized = String(text || "").trim().toLocaleLowerCase("es");
    const href = String(anchor?.getAttribute("href") || "").toLocaleLowerCase("es");
    if (/\b(audio|p\d+|parte\s*\d+)\b/.test(normalized) || /\.(m4a|mp3|wav|aac)(?:$|[?#])/.test(href)) {
      return { kind: "audio", icon: "sound-high", label: "Audio" };
    }
    if (/[_-]fuente\.mp4(?:$|[?#])/.test(href) || normalized.includes("video fuente")) {
      return { kind: "source-video", icon: "video-camera", label: "Video fuente" };
    }
    if (normalized.includes("lecture") || /\.mp4(?:$|[?#])/.test(href)) {
      return { kind: "lecture", icon: "video-camera", label: "Lecture" };
    }
    if (normalized.includes("desgrabado") || /\.txt(?:$|[?#])/.test(href)) {
      return { kind: "transcript", icon: "page", label: "Desgrabado" };
    }
    if (/\bficha\b/.test(normalized)) {
      return { kind: "class-sheet", icon: "page-edit", label: "Ficha de clase" };
    }
    if (/\b(obligatoria|bibliograf|krs)\b/.test(normalized)) {
      return { kind: "bibliography", icon: "book-stack", label: "Bibliografía" };
    }
    if (normalized.includes("apunte")) {
      return { kind: "notes", icon: "notes", label: "Apunte" };
    }
    if (/\.pptx?(?:$|[?#])/.test(href)) {
      return { kind: "slides", icon: "presentation", label: "Presentación" };
    }
    if (/\.pdf(?:$|[?#])/.test(href)) {
      return { kind: "pdf", icon: "page-star", label: "PDF" };
    }
    if (anchor?.classList.contains("ocr-md")) {
      return { kind: "ocr", icon: "spark", label: "Texto OCR" };
    }
    if (/\.md(?:$|[?#])/.test(href)) {
      return { kind: "notes", icon: "notes", label: "Apunte" };
    }
    return { kind: "link", icon: "link", label: "Enlace" };
  }

  function cursadaAudioPart(text, anchor) {
    const haystack = `${text || ""} ${anchor?.getAttribute("href") || ""}`;
    const match = haystack.match(/(?:\bparte[\s_-]*|\bp)(\d+)\b/i);
    return match ? Number(match[1]) : null;
  }

  function cursadaResourceIcon(meta) {
    const icon = document.createElement("span");
    icon.className = `cursada-content-icon is-${meta.kind}`;
    icon.innerHTML = window.ViewerIcons.icon(meta.icon);
    icon.title = meta.label;
    icon.setAttribute("aria-label", meta.label);
    return icon;
  }

  function renderCursadaResources(cell) {
    const lines = splitCursadaResourceLines(cell);
    const list = document.createElement("ul");
    list.className = "cursada-content-list";
    let audioGroup = null;

    lines.forEach((nodes) => {
      const text = nodes.map((node) => node.textContent || "").join("").trim();
      const anchor = cursadaLineAnchor(nodes);
      const meta = cursadaResourceMeta(text, anchor);
      const audioPart = meta.kind === "audio" ? cursadaAudioPart(text, anchor) : null;

      if (audioPart && anchor) {
        if (!audioGroup) {
          const groupItem = document.createElement("li");
          groupItem.className = "cursada-content-item cursada-audio-group";
          const heading = document.createElement("span");
          heading.className = "cursada-content-main";
          heading.appendChild(cursadaResourceIcon(meta));
          heading.appendChild(document.createTextNode("Audio"));
          const parts = document.createElement("ul");
          parts.className = "cursada-audio-parts";
          groupItem.appendChild(heading);
          groupItem.appendChild(parts);
          list.appendChild(groupItem);
          audioGroup = parts;
        }
        const partItem = document.createElement("li");
        anchor.textContent = `Parte ${audioPart}`;
        partItem.appendChild(anchor);
        audioGroup.appendChild(partItem);
        return;
      }

      audioGroup = null;
      const item = document.createElement("li");
      item.className = `cursada-content-item is-${meta.kind}`;
      item.appendChild(cursadaResourceIcon(meta));
      const content = document.createElement("span");
      content.className = "cursada-content-text";
      nodes.forEach((node) => content.appendChild(node));
      content.querySelectorAll("img").forEach((image) => image.remove());
      item.appendChild(content);
      list.appendChild(item);
    });

    cell.replaceChildren(list);
  }

  function folderTitle(dirPath) {
    if (dirPath === "administracion") return "ADMINISTRACION";
    if (dirPath === "prompts") return "PROMPTS";
    return dirPath || "ARCHIVOS";
  }

  async function openFolder(repoId, dirPath, historyMode = "push") {
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = dirPath;
    setHash(repoId, dirPath, historyMode);
    setCrumb(repoId, dirPath);
    markActive(dirPath);
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    els.viewport.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "empty";
    loading.innerHTML = "<p>Cargando…</p>";
    els.viewport.appendChild(loading);
    try {
      const data = await fetchTree(repoId, dirPath);
      if (gen !== state.fileGen) return;
      if (data.error) {
        showError(data.error);
        return;
      }
      renderFolderPage(repoId, dirPath, data);
      markShown(repoId, dirPath);
    } catch (err) {
      if (gen !== state.fileGen) return;
      showError(err.message || String(err));
    }
  }

  function renderFolderPage(repoId, dirPath, data) {
    const wrap = document.createElement("div");
    wrap.className = "folder-page";
    const h1 = document.createElement("h1");
    h1.textContent = folderTitle(dirPath);
    wrap.appendChild(h1);
    const grouped = groupTreeChildren(data.children || []);
    if (!grouped.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "(vacío)";
      wrap.appendChild(empty);
      els.viewport.replaceChildren(wrap);
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "folder-list";
    grouped.forEach((child) => {
      const li = document.createElement("li");
      if (child.type === "dir") {
        const a = document.createElement("a");
        a.href = hashFor(repoId, child.path);
        a.textContent = `📁  ${child.name}`;
        a.addEventListener("click", (ev) => {
          ev.preventDefault();
          openFolder(repoId, child.path);
        });
        li.appendChild(a);
      } else {
        const files = child.files || [];
        const preferred = preferredFile(files);
        const fmts = document.createElement("span");
        fmts.className = "folder-fmts";
        sortedFormats(files).forEach((file) => {
          const ext = extOf(file.name);
          const btn = document.createElement("a");
          btn.className = "folder-fmt";
          btn.href = hashFor(repoId, file.path);
          formatIcon(btn, ext, file.name);
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            openFile(repoId, file.path);
          });
          fmts.appendChild(btn);
        });
        const name = document.createElement("a");
        name.href = hashFor(repoId, preferred.path);
        name.textContent = child.name;
        name.addEventListener("click", (ev) => {
          ev.preventDefault();
          openFile(repoId, preferred.path);
        });
        li.appendChild(fmts);
        li.appendChild(name);
      }
      ul.appendChild(li);
    });
    wrap.appendChild(ul);
    els.viewport.replaceChildren(wrap);
  }

  function openOrbe(repoId, historyMode = "push") {
    if (repoId !== "base") return openHome(repoId, historyMode);
    rememberMdPos();
    ++state.fileGen;
    state.repoId = repoId;
    state.path = "__orbe__";
    setHash(repoId, state.path, historyMode);
    setCrumb(repoId, state.path);
    markActive(state.path);
    resetSidebarWidth();
    hideOpenEditor();
    notifyMdLeave();
    const page = document.createElement("main");
    els.viewport.replaceChildren(page);
    els.viewport.scrollTop = 0;
    window.OrbeUI.mount(page);
    markShown(repoId, state.path);
  }

  async function openAuthors(repoId, historyMode="push") {
    rememberMdPos();const gen=++state.fileGen;state.repoId=repoId;state.path="__autores__";
    setHash(repoId,state.path,historyMode);setCrumb(repoId,state.path);markActive(state.path);hideOpenEditor();notifyMdLeave();
    const target=document.createElement("article");target.className="authors-page";els.viewport.replaceChildren(target);
    try {await window.AuthorsUI.catalog(target);if(gen!==state.fileGen)return;markShown(repoId,state.path);restoreMdPos(repoId,state.path,null);}
    catch(error){if(gen===state.fileGen)target.textContent=error.message;}
  }

  async function openFile(repoId, path, historyMode = "push") {
    closePrinceGame();
    if(path==='CRONOGRAMA.md'&&window.ScheduleUI){await openOrganization(repoId,path,historyMode,(host,valid)=>window.ScheduleUI.mount(host,repoId,valid,md=>window.ViewerMarkdown.html(md)));return;}
    if (path === "__orbe__") { openOrbe(repoId, historyMode); return; }
    if(path==='__biblioteca__'||path?.startsWith('__biblioteca__/')) {await openLibrary(repoId,path,historyMode);return;}
    if(path==='__tps__') {await openOrganization(repoId,path,historyMode,(host,valid)=>window.CourseworkUI.tps(host,repoId,valid));return;}
    if(path==='__prompts__') {await openOrganization(repoId,path,historyMode,(host,valid)=>window.PromptConfigUI.mount(host,repoId,valid));return;}
    if(path==='__cursada_indice__') {await openCursadaIndex(repoId,historyMode);return;}
    if(path?.startsWith('__author__/')){const pieces=path.split('/');window.CarreraReference?.open(repoId,pieces.slice(2).join('/'),decodeURIComponent(pieces[1]));await openFile(repoId,pieces.slice(2).join('/'),historyMode);return;}
    if(path?.startsWith('__comment__/')) {const pieces=path.split('/');const id=decodeURIComponent(pieces[1]);const source=pieces.slice(2).join('/');window.TaskUI?.open(repoId,source,id);await openFile(repoId,source,historyMode);return;}
    if(path === '__recursos__') {await openResources(repoId,historyMode);return;}
    if(path === "__autores__" || (repoId === "base" && path === "autores")) {await openAuthors(repoId,historyMode);return;}
    if (!path || path === "__home__") {
      await openHome(repoId, historyMode);
      return;
    }
    if (path === "__todo__") {
      await openTodos(repoId, historyMode);
      return;
    }
    if (path === "__progress__") {
      await openProgress(repoId, historyMode);
      return;
    }
    if (path === "__evaluar__") {
      await openEvaluate(repoId, historyMode);
      return;
    }
    if (path === "__examenes__" || path?.startsWith("__examenes__/")) {
      await openExamenes(repoId, historyMode,path);
      return;
    }
    if (path === "__cursada__" || path === "cursada/README.md") {
      await openCursada(repoId, historyMode);
      return;
    }
    if (path === "__archivos__") {
      await toggleArchivos(repoId);
      return;
    }
    if (path && path.startsWith("__tag__/")) {
      await openTagView(repoId, path.slice("__tag__/".length), historyMode);
      return;
    }
    if (!extOf(path)) {
      try {
        const tree = await fetchTree(repoId, path);
        if (!tree.error) {
          await openFolder(repoId, path, historyMode);
          return;
        }
      } catch {
        /* not a directory */
      }
    }
    rememberMdPos();
    const gen = ++state.fileGen;
    state.repoId = repoId;
    state.path = path;
    setHash(repoId, path, historyMode);
    setCrumb(repoId, path);
    markActive(path);
    resetSidebarWidth(); // al abrir un archivo (clic o refresh) vuelve al ancho default

    const ext = extOf(path);
    hideOpenEditor();
    notifyMdLeave();
    els.viewport.replaceChildren();

    if (ext === ".html" || ext === ".htm") {
      const host=document.createElement('div');host.className='resource-view';els.viewport.replaceChildren(host);
      try {await window.OrganizationUI.html(host,repoId,path,()=>gen===state.fileGen&&host.isConnected);}
      catch(error){if(gen===state.fileGen)showError(error.message);}
      if(gen!==state.fileGen)return;
      markShown(repoId, path);
      return;
    }

    if (ext === ".pdf") {
      setSidebarCollapsed(true);
      const iframe = document.createElement("iframe");
      iframe.className = "pdf-frame";
      iframe.title = path;
      iframe.src = rawUrl(repoId, path);
      if (gen !== state.fileGen) return;
      els.viewport.replaceChildren(iframe);
      markShown(repoId, path);
      return;
    }

    if (IMAGE_EXT.has(ext)) {
      const wrap = document.createElement("div");
      wrap.className = "img-wrap";
      const img = document.createElement("img");
      img.src = rawUrl(repoId, path);
      img.alt = path;
      wrap.appendChild(img);
      if (gen !== state.fileGen) return;
      els.viewport.replaceChildren(wrap);
      markShown(repoId, path);
      return;
    }

    if (VIDEO_EXT.has(ext)) {
      const video = document.createElement("video");
      video.className = "media-frame";
      video.controls = true;
      video.preload = "metadata";
      video.src = rawUrl(repoId, path);
      video.addEventListener("play", () => setSidebarCollapsed(true), { once: false });
      if (gen !== state.fileGen) return;
      els.viewport.replaceChildren(video);
      void addVideoSubtitles(video, repoId, path, gen);
      markShown(repoId, path);
      return;
    }

    if (AUDIO_EXT.has(ext)) {
      const wrap = document.createElement("div");
      wrap.className = "fallback";
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = rawUrl(repoId, path);
      wrap.appendChild(audio);
      if (gen !== state.fileGen) return;
      els.viewport.replaceChildren(wrap);
      markShown(repoId, path);
      return;
    }

    if (TEXT_EXT.has(ext) || !ext) {
      try {
        const data = await api(
          `/api/file?repo=${encodeURIComponent(repoId)}&path=${encodeURIComponent(path)}`
        );
        if (gen !== state.fileGen) return;
        if (ext === ".md") {
          state.mdSource = {
            repo: repoId,
            path,
            content: data.content || "",
            baseRevision: data.base_revision || "",
          };
          const reader = document.createElement("article");
          reader.className = "reader";
          const html = window.ViewerMarkdown.html(stripYamlFrontmatter(data.content || ""));
          reader.innerHTML = rewriteMdLinks(html, repoId, path);
          enhanceResourceSeparators(reader);
          els.viewport.replaceChildren(reader);
          renderKatex(reader);
          showOpenEditor(repoId, path);
          notifyMdReady(repoId, path, reader);
          markShown(repoId, path);
        } else {
          const reader = document.createElement("article");
          reader.className = "reader";
          const pre = document.createElement("pre");
          const code = document.createElement("code");
          code.textContent = data.content || "";
          pre.appendChild(code);
          reader.appendChild(pre);
          els.viewport.replaceChildren(reader);
          markShown(repoId, path);
        }
      } catch (err) {
        if (gen !== state.fileGen) return;
        showError(err.message || String(err));
      }
      return;
    }

    const fallback = document.createElement("div");
    fallback.className = "fallback";
    fallback.innerHTML = `<p>Vista previa no disponible para <code>${escapeHtml(ext || path)}</code>.</p>
      <p><a href="${rawUrl(repoId, path)}" target="_blank" rel="noopener">Abrir / descargar</a></p>`;
    if (gen !== state.fileGen) return;
    els.viewport.replaceChildren(fallback);
    markShown(repoId, path);
  }

  function showError(msg) {
    hideOpenEditor();
    notifyMdLeave();
    const box = document.createElement("div");
    box.className = "error";
    box.textContent = msg;
    els.viewport.replaceChildren(box);
  }

  async function navigate(repoId, path) {
    if (state.repoId !== repoId) {
      state.treeCache.clear();
      setRepoTrigger(repoId);
      await renderSidebar(repoId);
    }
    if (!path || path === "__home__") {
      await openHome(repoId);
    } else if (path === "__estado__") {
      await openCareerStatus(repoId);
    } else if (path === "__progress__") {
      await openProgress(repoId);
    } else if (path === "__evaluar__") {
      await openEvaluate(repoId);
    } else if (path === "__todo__") {
      await openTodos(repoId);
    } else if (path === "__examenes__" || path?.startsWith("__examenes__/")) {
      await openExamenes(repoId,"push",path);
    } else if (path === "__cursada__" || path === "cursada/README.md") {
      await openCursada(repoId);
    } else if (path.startsWith("__tag__/")) {
      await openTagView(repoId, path.slice("__tag__/".length));
    } else {
      await openFile(repoId, path);
    }
  }

  function shortcutAllowed(item, repoId) {
    if (repoId === "extras") return Array.isArray(item.repos) && item.repos.includes(repoId);
    if (Array.isArray(item.repos)) return item.repos.includes(repoId);
    if (item.repos === "materia") return repoId !== "base" && repoId !== "extras";
    if (item.repos === "base") return repoId === "base";
    return true;
  }

  function renderShortcuts(repoId) {
    els.shortcuts.innerHTML = "";
    SHORTCUTS.forEach((item) => {
      if (!shortcutAllowed(item, repoId)) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.shortcutId = item.path;
      btn.dataset.path = item.path;
      btn.title = item.label;
      btn.setAttribute("aria-label", item.label);
      const icon = document.createElement("span");
      icon.className = "shortcut-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = window.ViewerIcons.icon(item.icon);
      const label = document.createElement("span");
      label.className = "shortcut-label";
      label.textContent = item.label;
      if (item.path === "__archivos__") {
        btn.className = "shortcut-archivos";
        btn.setAttribute("aria-expanded", state.archivosOpen ? "true" : "false");
        btn.classList.toggle("is-open", state.archivosOpen);
        const chevron = document.createElement("span");
        chevron.className = "chev";
        chevron.setAttribute("aria-hidden", "true");
        chevron.innerHTML = window.ViewerIcons.icon("nav-arrow-right");
        btn.append(chevron, icon, label);
      } else {
        btn.append(icon, label);
      }
      btn.addEventListener("click", () => {
        if (item.path === "__home__") openHome(repoId);
        else if (item.path === "__estado__") openCareerStatus(repoId);
        else if (item.path === "__progress__") openProgress(repoId);
        else if (item.path === "__evaluar__") openEvaluate(repoId);
        else if (item.path === "__todo__") openTodos(repoId);
        else if (item.path === "__examenes__") openExamenes(repoId);
        else if (item.path === "__cursada__") openCursada(repoId);
        else if (item.path === "__archivos__") toggleArchivos(repoId);
        else if (item.path === "administracion" || item.path === "prompts") openFolder(repoId, item.path);
        else openFile(repoId, item.path);
      });
      els.shortcuts.appendChild(btn);
    });
    orderShortcuts(repoId);
    enableShortcutDragging(repoId);
  }

  async function renderSidebar(repoId) {
    const gen = ++state.sidebarGen;
    state.repoId = repoId;
    renderShortcuts(repoId);
    if (els.sections) els.sections.innerHTML = "";

    const panel = document.createElement("div");
    panel.id = "archivos-panel";
    panel.className = "archivos-panel";
    panel.hidden = repoId === "extras" || !state.archivosOpen;
    const tree = document.createElement("div");
    tree.className = "tree";
    tree.dataset.loaded = "0";
    panel.appendChild(tree);
    els.shortcuts.appendChild(panel);
    if (gen !== state.sidebarGen) return;
    if (state.archivosOpen) await loadTreeInto(tree, repoId, "");
  }

  async function toggleArchivos(repoId, force) {
    const next = force === true ? true : force === false ? false : !state.archivosOpen;
    state.archivosOpen = next;
    const btn = els.shortcuts.querySelector('[data-path="__archivos__"]');
    if (btn) {
      btn.classList.toggle("is-open", next);
      btn.setAttribute("aria-expanded", next ? "true" : "false");
    }
    const panel = document.getElementById("archivos-panel");
    if (!panel) return;
    panel.hidden = !next;
    if (next) {
      const tree = panel.querySelector(".tree");
      if (tree && tree.dataset.loaded !== "1") await loadTreeInto(tree, repoId, "");
      if (force !== true && state.path && !isVirtualPath(state.path) && extOf(state.path)) {
        await expandArchivosTo(repoId, state.path);
      }
    }
    onTreeItemToggle();
  }

  function stemOf(name) {
    const ext = extOf(name);
    return ext ? name.slice(0, -ext.length) : name;
  }

  function preferredFile(files) {
    const byExt = new Map(files.map((f) => [extOf(f.name), f]));
    for (const ext of PREFERRED_EXT) {
      if (byExt.has(ext)) return byExt.get(ext);
    }
    return files[0];
  }

  function sortedFormats(files) {
    return [...files].sort((a, b) => {
      const ea = extOf(a.name);
      const eb = extOf(b.name);
      const ia = FMT_ORDER.indexOf(ea);
      const ib = FMT_ORDER.indexOf(eb);
      const sa = ia === -1 ? 99 : ia;
      const sb = ib === -1 ? 99 : ib;
      return sa - sb || ea.localeCompare(eb);
    });
  }

  function groupTreeChildren(children) {
    const dirs = [];
    const byStem = new Map();
    for (const child of children) {
      if (child.type === "dir") {
        dirs.push(child);
        continue;
      }
      const stem = stemOf(child.name);
      if (!byStem.has(stem)) byStem.set(stem, []);
      byStem.get(stem).push(child);
    }
    const groups = [...byStem.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "es"))
      .map(([stem, files]) => ({ type: "group", name: stem, files }));
    return [...dirs, ...groups];
  }

  async function fillTree(container, repoId, path) {
    const data = await fetchTree(repoId, path);
    container.innerHTML = "";
    if (!data.children || !data.children.length) {
      container.innerHTML = '<div class="tree-file">(vacío)</div>';
      return;
    }

    for (const child of groupTreeChildren(data.children)) {
      const node = document.createElement("div");
      node.className = "tree-node";
      node.dataset.path = child.path || (child.files && child.files[0] && child.files[0].path) || "";

      if (child.type === "dir") {
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "tree-toggle";
        toggle.title = child.name;
        toggle.innerHTML = `<span class="chev">${window.ViewerIcons.icon("nav-arrow-right")}</span> ${window.ViewerIcons.icon("folder")} ${escapeHtml(child.name)}`;
        const kids = document.createElement("div");
        kids.className = "tree-children";
        kids.hidden = true;
        kids.dataset.loaded = "0";

        toggle.addEventListener("click", async () => {
          const opening = kids.hidden;
          kids.hidden = !opening;
          toggle.querySelector(".chev").style.transform = opening ? "rotate(90deg)" : "";
          if (opening && kids.dataset.loaded !== "1") {
            kids.innerHTML = '<div class="tree-file">Cargando…</div>';
            try {
              await fillTree(kids, repoId, child.path);
              kids.dataset.loaded = "1";
            } catch (err) {
              kids.innerHTML = `<div class="tree-file">${escapeHtml(err.message)}</div>`;
            }
          }
          onTreeItemToggle();
        });

        node.appendChild(toggle);
        node.appendChild(kids);
      } else {
        const files = child.files || [];
        const preferred = preferredFile(files);
        const row = document.createElement("div");
        row.className = "tree-group";

        for (const file of sortedFormats(files)) {
          const ext = extOf(file.name);
          const fmt = document.createElement("button");
          fmt.type = "button";
          fmt.className = "tree-fmt";
          fmt.dataset.ext = ext;
          fmt.dataset.path = file.path;
          fmt.title = file.name;
          formatIcon(fmt, ext, file.name);
          fmt.addEventListener("click", (ev) => {
            ev.stopPropagation();
            openFile(repoId, file.path);
          });
          row.appendChild(fmt);
        }

        const nameBtn = document.createElement("button");
        nameBtn.type = "button";
        nameBtn.className = "tree-file tree-group-name";
        nameBtn.dataset.path = preferred.path;
        nameBtn.title = preferred.path;
        nameBtn.textContent = child.name;
        nameBtn.addEventListener("click", () => openFile(repoId, preferred.path));
        row.appendChild(nameBtn);

        node.appendChild(row);
      }

      container.appendChild(node);
    }
  }

  async function loadTreeInto(el, repoId, path) {
    el.innerHTML = '<div class="tree-file">Cargando…</div>';
    try {
      await fillTree(el, repoId, path);
      el.dataset.loaded = "1";
    } catch (err) {
      el.innerHTML = `<div class="tree-file">${escapeHtml(err.message)}</div>`;
    }
  }

  async function openDirNode(node, repoId, dirPath) {
    const kids = node.querySelector(":scope > .tree-children");
    const toggle = node.querySelector(":scope > .tree-toggle");
    if (!kids || !kids.hidden) return;
    kids.hidden = false;
    if (toggle) toggle.querySelector(".chev").style.transform = "rotate(90deg)";
    if (kids.dataset.loaded !== "1") await loadTreeInto(kids, repoId, dirPath);
  }

  async function expandArchivosTo(repoId, path) {
    const tree = document.querySelector("#archivos-panel > .tree");
    if (!tree || !path) return;
    const parts = path.split("/");
    let container = tree;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const dirPath = parts.slice(0, i + 1).join("/");
      const node = [...(container ? container.children : [])].find(
        (n) => n.classList && n.classList.contains("tree-node") && n.dataset.path === dirPath
      );
      if (!node) break;
      await openDirNode(node, repoId, dirPath);
      container = node.querySelector(":scope > .tree-children");
    }
    markActive(path);
  }

  async function onRepoChange(repoId) {
    state.repoId = repoId;
    state.path = null;
    state.archivosOpen = false;
    state.treeCache.clear();
    setRepoTrigger(repoId);
    await renderSidebar(repoId);
    await openHome(repoId);
  }

  async function bootFromHash() {
    const seq = ++state.bootSeq;
    const { repoId, path } = parseHash();
    const fallback =
      state.repos.find((r) => r.exists && r.id !== "base")?.id ||
      state.repos.find((r) => r.exists)?.id ||
      "base";
    const id = repoId && state.repos.some((r) => r.id === repoId && r.exists) ? repoId : fallback;
    const sameRepo = id === state.repoId;
    if (
      id === state.shownRepoId &&
      (path || null) === (state.shownPath || null) &&
      els.viewport.querySelector(".home, .orbe-page, .career-status-page, .progress-page, .todo-page, .tag-pack, .reader, .html-frame, .pdf-frame, .media-frame, .img-wrap, .cursada-page, .folder-page")
    ) {
      return;
    }
    setRepoTrigger(id);
    if (!sameRepo) {
      state.treeCache.clear();
      await renderSidebar(id);
    }
    if (seq !== state.bootSeq) return;
    if (!path || path === "__home__") await openHome(id, "replace");
    else if (path === "__estado__") await openCareerStatus(id, "replace");
    else if (path === "__progress__") await openProgress(id, "replace");
    else if (path === "__evaluar__") await openEvaluate(id, "replace");
    else if (path === "__todo__") await openTodos(id, "replace");
    else if (path === "__examenes__" || path?.startsWith("__examenes__/")) await openExamenes(id, "replace",path);
    else if (path === "__cursada__" || path === "cursada/README.md") await openCursada(id, "replace");
    else if (path.startsWith("__tag__/")) await openTagView(id, path.slice("__tag__/".length), "replace");
    else {
      await openFile(id, path, "replace");
    }
  }

  function onHistoryNav() {
    if (state.applyingHash) return;
    if (state.historyNavQueued) return;
    state.historyNavQueued = true;
    queueMicrotask(() => {
      state.historyNavQueued = false;
      bootFromHash().catch((err) => showError(err.message || String(err)));
    });
  }

  async function init() {
    configureMarked();
    setSidebarWidth(SIDEBAR_DEFAULT);
    try {
      if (localStorage.getItem("uba-viewer-sidebar") === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      /* ignore */
    }

    const data = await api("/api/repos");
    state.repos = (data.repos || []).filter((r) => r.exists);
    buildRepoMenu();

    els.repoTrigger.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleRepoMenu();
    });
    bindSidebarResize();
    els.openEditor.addEventListener("click", openInEditor);
    if (els.editMd) els.editMd.addEventListener("click", toggleMarkdownEdit);
    if (els.publishMd) els.publishMd.addEventListener("click", publishMarkdownFile);
    if (els.copyMd) els.copyMd.addEventListener("click", copyMdSource);
    if (els.exportPdf) els.exportPdf.addEventListener("click", exportMdPdf);
    if (els.exportDocx) els.exportDocx.addEventListener("click", exportMdDocx);
    if (els.zenToggle) els.zenToggle.addEventListener("click", toggleZenMode);
    els.searchOpen.addEventListener("click", openSearch);
    const markOpen = document.getElementById("mark-open");
    const settingsOpen = document.getElementById("settings-open");
    if (markOpen) {
      markOpen.addEventListener("click", () => {
        if (window.ContentTags) window.ContentTags.openMarkPopup();
      });
    }
    if (settingsOpen) {
      settingsOpen.addEventListener("click", () => {
        if (window.ContentTags) window.ContentTags.openSettings();
      });
    }
    els.searchClose.addEventListener("click", closeSearch);
    els.searchOverlay.addEventListener("click", (ev) => {
      if (ev.target === els.searchOverlay) closeSearch();
    });
    if (els.helpClose) {
      els.helpClose.addEventListener("click", closeHelp);
    }
    if (els.helpOverlay) {
      els.helpOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.helpOverlay) closeHelp();
      });
    }
    els.viewport.addEventListener("click", (ev) => {
      const a = ev.target.closest("a[href]");
      if (!a || !els.viewport.contains(a)) return;
      const href = a.getAttribute("href") || "";
      if (!href.startsWith("#/")) return;
      ev.preventDefault();
      const next = parseHashString(href);
      if (!next.repoId) return;
      navigate(next.repoId, next.path);
    });
    document.addEventListener("viewer:prince-open", openPrinceGame);
    els.searchInput.addEventListener("input", scheduleSearch);
    els.searchInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        clearTimeout(state.searchTimer);
        runSearch(els.searchInput.value);
      }
    });

    document.addEventListener("click", (ev) => {
      if (!els.repoPicker.contains(ev.target)) closeRepoMenu();
      if (!ev.target.closest(".todo-dd")) closeTodoMenus();
    });
    document.addEventListener("keydown", (ev) => {
      if (state.mdEdit && (ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "s" && !ev.altKey) {
        ev.preventDefault();
        const session = state.mdEdit;
        void persistMarkdownEdit(session).then(saved => {
          if (!saved || state.mdEdit !== session) return;
          window.ViewerClickSpark?.burstAt(els.editMd);
        });
        return;
      }
      if (ev.key === "Escape") {
        if (state.mdEdit && !window.ViewerDialogs?.active()) {
          ev.preventDefault();
          void finishMarkdownEdit();
          return;
        }
        if (state.zenMode) {
          ev.preventDefault();
          setZenMode(false);
        }
        closeRepoMenu();
        closeTodoMenus();
        closeGotoPage();
        if (window.ContentTags) {
          window.ContentTags.closeMark();
          window.ContentTags.closeSettings();
        }
        closeSearch();
        closeHelp();
        return;
      }
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        closeHelp();
        openSearch();
        return;
      }
      const key = window.ViewerShortcuts.key(ev);
      if (!key) {
        if (!ev.altKey && !ev.metaKey && !ev.ctrlKey && !isTypingTarget(ev.target) && ev.shiftKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
          if (!els.searchOverlay.hidden || (els.gotoPageOverlay && !els.gotoPageOverlay.hidden) || !els.viewport?.querySelector(".reader")) return;
          ev.preventDefault();closeHelp();
          if (ev.key === "ArrowUp") jumpDocStart();else jumpOcrPages(5);
        }
        return;
      }
      if (window.ViewerShortcuts.typingOutsideEditor(ev)) return;
      if (window.ViewerDialogs?.active()) return;
      if (key === "/" && state.mdEdit) {
        ev.preventDefault();
        setMarkdownEditMode(state.mdEdit.mode === "raw" ? "preview" : "raw");
        return;
      }
      if (key === "e" && !ev.repeat && !ev.shiftKey && !ev.isComposing) {
        if (window.ViewerDialogs?.active() || !els.helpOverlay.hidden) return;
        if (!els.editMd || els.editMd.hidden) return;
        ev.preventDefault();
        toggleMarkdownEdit();
        return;
      }
      if (key === "8" && !ev.repeat && !ev.shiftKey) {
        if (window.ViewerDialogs?.active()) return;
        ev.preventDefault();
        window.CommentsView?.toggle();
        return;
      }
      if (key === "'" && !ev.repeat) {
        if (window.ViewerDialogs?.active()) return;
        ev.preventDefault();
        if (state.mdEdit) window.ViewerMarkdownReview.toggle(state.mdEdit);
        else window.ReadingList.openBookmarks(state.repoId);
        return;
      }
      if (key === "-" && !ev.repeat) {
        if ([...document.querySelectorAll('[role="dialog"]')].some(el => el.checkVisibility())) return;
        const reader = els.viewport?.querySelector(".reader");
        if (!reader) return;
        const details = [...reader.querySelectorAll("details")].filter(el => !el.closest("[data-reader-ui], [data-concept-ui]"));
        const fragments = [...reader.querySelectorAll(".tag-frag, .tag-frag-summary")];
        if (!details.length && !fragments.length) return;
        ev.preventDefault();
        const open = !details.some(el => el.open) && !fragments.some(el => el.classList.contains("is-open"));
        details.forEach(el => { el.open = open; });
        fragments.forEach(el => setCollapsibleOpen(el, open));
        return;
      }
      if (key === "z") {
        if (!els.viewport || !els.viewport.querySelector(".reader")) return;
        ev.preventDefault();
        closeHelp();
        toggleZenMode();
        return;
      }
      if (key === "h") {
        ev.preventDefault();
        toggleHelp();
        return;
      }
      if (!els.searchOverlay.hidden) return;
      if (els.gotoPageOverlay && !els.gotoPageOverlay.hidden) return;
      if (key === "v") {
        ev.preventDefault();
        closeHelp();
        toggleSidebar();
      } else if (key === "b") {
        ev.preventDefault();
        closeHelp();
        openSearch();
      } else if (key === "n") {
        ev.preventDefault();
        closeHelp();
        openInEditor();
      } else if (key === "p") {
        ev.preventDefault();
        closeHelp();
        openGotoPage();
      } else if (key === "m") {
        ev.preventDefault();
        closeHelp();
        if (window.ContentTags) window.ContentTags.openMarkPopup();
      } else if (key === "t") {
        ev.preventDefault();
        closeHelp();
        if (state.mdEdit) window.ViewerEditorial?.toggle();
        else if (window.AnnPopups) window.AnnPopups.toggle();
      } else if (key === "w") {
        ev.preventDefault();
        closeHelp();
        exportMdDocx();
      }
    });
    const handleFullscreenChange = () => {
      if (!(document.fullscreenElement || document.webkitFullscreenElement) && state.zenMode) {
        setZenMode(false, true, false);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);

    if (els.gotoPageForm) {
      els.gotoPageForm.addEventListener("submit", submitGotoPage);
    }
    if (els.gotoPageOverlay) {
      els.gotoPageOverlay.addEventListener("click", (ev) => {
        if (ev.target === els.gotoPageOverlay) closeGotoPage();
      });
    }
    window.addEventListener("hashchange", onHistoryNav);
    window.addEventListener("popstate", onHistoryNav);
    window.addEventListener("hashchange", closePrinceGame);
    window.addEventListener("popstate", closePrinceGame);
    window.addEventListener("viewer:bookmarks-changed", () => {
      if (state.shownPath == null && state.shownRepoId === state.repoId) {
        openHome(state.repoId, "replace").catch((err) => showError(err.message || String(err)));
      }
    });
    els.viewport.addEventListener("scroll", scheduleRememberMdPos, { passive: true });
    window.addEventListener("pagehide", rememberMdPos);
    window.addEventListener("beforeunload", rememberMdPos);
    window.addEventListener("beforeunload", event => {
      if (!state.mdDrafts.size) return;
      event.preventDefault();
      event.returnValue = "";
    });

    window.UbaViewer = {
      getRepoId: () => state.repoId,
      getMarkdownContext: () => state.mdContext || null,
      getContext: () => ({
        repoId: state.repoId,
        path: state.path,
      }),
      rerunSearch: () => runSearch(els.searchInput ? els.searchInput.value : ""),
      navigate,
      navigateToScrollPosition: async (repoId, path, scrollTop) => {
        state.exactMdScrollRestore = { repoId, path, scrollTop };
        try {
          await navigate(repoId, path);
        } finally {
          // A failed load must not affect a later navigation.
          if (state.exactMdScrollRestore?.repoId === repoId && state.exactMdScrollRestore?.path === path) {
            state.exactMdScrollRestore = null;
          }
        }
      },
      hashFor,
    };

    await bootFromHash();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      init().catch((err) => showError(err.message || String(err)));
    });
  } else {
    init().catch((err) => showError(err.message || String(err)));
  }
})();
