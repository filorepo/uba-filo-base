/* global marked, renderMathInElement */

(() => {
  "use strict";

  const REPO_META = {
    base: { emoji: "🏫", meta: "uba-filo-base" },
    "12001": { emoji: "🏛️", meta: "Historia Antigua · 12001" },
    "12005": { emoji: "🧮", meta: "Lógica · 12005" },
    "12012": { emoji: "💭", meta: "Fundamentos · 12012" },
  };

  const SHORTCUTS = [
    { emoji: "📘", label: "README", path: "README.md" },
    { emoji: "📅", label: "CRONOGRAMA", path: "CRONOGRAMA.md" },
    { emoji: "📚", label: "BIBLIOGRAFIA", path: "BIBLIOGRAFIA.md" },
    { emoji: "✅", label: "TODO", path: "TODO.md" },
  ];

  const SECTION_DEFS = [
    { id: "cursada", path: "cursada", emoji: "📝", repos: "materia" },
    { id: "bibliografia", path: "bibliografia", emoji: "📖", repos: "materia" },
    { id: "resumenes", path: "resumenes", emoji: "✨", repos: "materia" },
    { id: "administracion", path: "administracion", emoji: "🗂️", repos: "materia" },
    { id: "docs", path: "docs", emoji: "📄", repos: "base" },
    { id: "templates", path: "templates", emoji: "🧩", repos: "base" },
    { id: "prompts", path: "prompts", emoji: "💬", repos: "all" },
  ];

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

  const FILE_EMOJI = {
    ".md": "📄",
    ".txt": "📄",
    ".pdf": "📕",
    ".mp4": "🎬",
    ".mp3": "🎧",
    ".png": "🖼️",
    ".jpg": "🖼️",
    ".jpeg": "🖼️",
    ".gif": "🖼️",
    ".webp": "🖼️",
    ".svg": "🖼️",
  };

  const state = {
    repos: [],
    repoId: null,
    path: null,
    treeCache: new Map(),
    searchTimer: null,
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
    sidebarToggle: document.getElementById("sidebar-toggle"),
    searchOpen: document.getElementById("search-open"),
    searchClose: document.getElementById("search-close"),
    searchOverlay: document.getElementById("search-overlay"),
    searchInput: document.getElementById("search-input"),
    searchHint: document.getElementById("search-hint"),
    searchResults: document.getElementById("search-results"),
  };

  function repoMeta(id) {
    return REPO_META[id] || { emoji: "📘", meta: id };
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

  function setHash(repoId, path) {
    const next = path ? `#/${repoId}/${path}` : `#/${repoId}`;
    if (location.hash !== next) {
      history.replaceState(null, "", next);
    }
  }

  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, "");
    if (!raw) return { repoId: null, path: null };
    const parts = raw.split("/").map(decodeURIComponent);
    const repoId = parts[0] || null;
    const path = parts.length > 1 ? parts.slice(1).join("/") : null;
    return { repoId, path };
  }

  async function api(url) {
    const res = await fetch(url);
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
      a.addEventListener("click", (ev) => {
        ev.preventDefault();
        navigate(repoId, resolved);
      });
    });

    wrap.querySelectorAll("img[src]").forEach((img) => {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("http://") || src.startsWith("https://") || src.startsWith("data:")) {
        return;
      }
      const resolved = resolveRelative(baseDir, src);
      if (resolved) img.setAttribute("src", rawUrl(repoId, resolved));
    });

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
    renderMathInElement(root, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true },
      ],
      throwOnError: false,
    });
  }

  function setCrumb(repoId, path) {
    const repo = state.repos.find((r) => r.id === repoId);
    const meta = repoMeta(repoId);
    const label = repo ? `${meta.emoji} ${repo.label}` : repoId;
    if (!path) {
      els.crumb.innerHTML = `<strong>${escapeHtml(label)}</strong>`;
      return;
    }
    els.crumb.innerHTML = `<strong>${escapeHtml(label)}</strong> · <span>${escapeHtml(path)}</span>`;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setSidebarCollapsed(collapsed) {
    document.body.classList.toggle("sidebar-collapsed", collapsed);
    els.sidebarToggle.setAttribute("aria-pressed", collapsed ? "true" : "false");
    els.sidebarToggle.title = collapsed ? "Mostrar menú" : "Colapsar menú";
    els.sidebarToggle.setAttribute("aria-label", els.sidebarToggle.title);
    try {
      localStorage.setItem("uba-viewer-sidebar", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  function toggleSidebar() {
    setSidebarCollapsed(!document.body.classList.contains("sidebar-collapsed"));
  }

  function clearActive() {
    document.querySelectorAll(".shortcuts button.active, .tree-file.active").forEach((el) => {
      el.classList.remove("active");
    });
  }

  function markActive(path) {
    clearActive();
    document.querySelectorAll(".shortcuts button, .tree-file").forEach((el) => {
      if (el.dataset.path === path) el.classList.add("active");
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
    const label = repo ? `${meta.emoji}  ${repo.label}` : repoId;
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
      btn.innerHTML = `
        <span class="repo-option-emoji" aria-hidden="true">${meta.emoji}</span>
        <span class="repo-option-text">
          <span class="repo-option-title">${escapeHtml(r.label)}</span>
          <span class="repo-option-meta">${escapeHtml(meta.meta)}</span>
        </span>`;
      btn.addEventListener("click", () => {
        closeRepoMenu();
        if (r.id !== state.repoId) onRepoChange(r.id);
      });
      li.appendChild(btn);
      els.repoMenu.appendChild(li);
    });
  }

  function openSearch() {
    els.searchOverlay.hidden = false;
    els.searchInput.focus();
    els.searchInput.select();
  }

  function closeSearch() {
    els.searchOverlay.hidden = true;
  }

  async function runSearch(q) {
    const query = (q || "").trim();
    if (query.length < 2) {
      els.searchHint.textContent = "Escribí al menos 2 caracteres.";
      els.searchResults.innerHTML = "";
      return;
    }
    els.searchHint.textContent = "Buscando…";
    try {
      const data = await api(`/api/search?q=${encodeURIComponent(query)}`);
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
        const emoji = FILE_EMOJI[hit.ext] || "📎";
        btn.innerHTML = `
          <span class="search-hit-title">${emoji} ${escapeHtml(hit.name)}</span>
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
      els.searchHint.textContent = err.message || String(err);
      els.searchResults.innerHTML = "";
    }
  }

  function scheduleSearch() {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => {
      runSearch(els.searchInput.value);
    }, 280);
  }

  async function openFile(repoId, path) {
    state.repoId = repoId;
    state.path = path;
    setHash(repoId, path);
    setCrumb(repoId, path);
    markActive(path);

    const ext = extOf(path);
    els.viewport.innerHTML = "";

    if (ext === ".pdf") {
      setSidebarCollapsed(true);
      const iframe = document.createElement("iframe");
      iframe.className = "pdf-frame";
      iframe.title = path;
      iframe.src = rawUrl(repoId, path);
      els.viewport.appendChild(iframe);
      return;
    }

    if (IMAGE_EXT.has(ext)) {
      const wrap = document.createElement("div");
      wrap.className = "img-wrap";
      const img = document.createElement("img");
      img.src = rawUrl(repoId, path);
      img.alt = path;
      wrap.appendChild(img);
      els.viewport.appendChild(wrap);
      return;
    }

    if (VIDEO_EXT.has(ext)) {
      const video = document.createElement("video");
      video.className = "media-frame";
      video.controls = true;
      video.preload = "metadata";
      video.src = rawUrl(repoId, path);
      video.addEventListener("play", () => setSidebarCollapsed(true), { once: false });
      els.viewport.appendChild(video);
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
      els.viewport.appendChild(wrap);
      return;
    }

    if (TEXT_EXT.has(ext) || !ext) {
      try {
        const data = await api(
          `/api/file?repo=${encodeURIComponent(repoId)}&path=${encodeURIComponent(path)}`
        );
        if (ext === ".md") {
          const reader = document.createElement("article");
          reader.className = "reader";
          const html = marked.parse(data.content || "");
          reader.innerHTML = rewriteMdLinks(html, repoId, path);
          els.viewport.appendChild(reader);
          renderKatex(reader);
        } else {
          const reader = document.createElement("article");
          reader.className = "reader";
          const pre = document.createElement("pre");
          const code = document.createElement("code");
          code.textContent = data.content || "";
          pre.appendChild(code);
          reader.appendChild(pre);
          els.viewport.appendChild(reader);
        }
      } catch (err) {
        showError(err.message || String(err));
      }
      return;
    }

    const fallback = document.createElement("div");
    fallback.className = "fallback";
    fallback.innerHTML = `<p>Vista previa no disponible para <code>${escapeHtml(ext || path)}</code>.</p>
      <p><a href="${rawUrl(repoId, path)}" target="_blank" rel="noopener">Abrir / descargar</a></p>`;
    els.viewport.appendChild(fallback);
  }

  function showError(msg) {
    els.viewport.innerHTML = `<div class="error">${escapeHtml(msg)}</div>`;
  }

  function showEmpty() {
    els.viewport.innerHTML =
      '<div class="empty"><p>Navegá el menú o abrí un atajo (README, CRONOGRAMA…).</p></div>';
  }

  async function navigate(repoId, path) {
    if (state.repoId !== repoId) {
      state.treeCache.clear();
      setRepoTrigger(repoId);
      await renderSidebar(repoId);
    }
    if (path) await openFile(repoId, path);
    else {
      state.repoId = repoId;
      state.path = null;
      setHash(repoId, null);
      setCrumb(repoId, null);
      clearActive();
      showEmpty();
    }
  }

  function renderShortcuts(repoId) {
    els.shortcuts.innerHTML = "";
    SHORTCUTS.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `${item.emoji}  ${item.label}`;
      btn.dataset.path = item.path;
      btn.addEventListener("click", () => openFile(repoId, item.path));
      els.shortcuts.appendChild(btn);
    });
  }

  function sectionAllowed(def, repoId) {
    if (def.repos === "all") return true;
    if (def.repos === "base") return repoId === "base";
    if (def.repos === "materia") return repoId !== "base";
    return true;
  }

  async function renderSidebar(repoId) {
    state.repoId = repoId;
    renderShortcuts(repoId);
    els.sections.innerHTML = "";

    for (const def of SECTION_DEFS) {
      if (!sectionAllowed(def, repoId)) continue;

      let exists = false;
      try {
        const tree = await fetchTree(repoId, def.path);
        exists = !tree.error;
      } catch {
        exists = false;
      }
      if (!exists) continue;

      const section = document.createElement("div");
      section.className = "section";
      section.dataset.section = def.id;

      const head = document.createElement("button");
      head.type = "button";
      head.className = "section-head";
      head.innerHTML = `<span class="chev">▸</span><span>${def.emoji}  ${escapeHtml(def.path)}/</span>`;

      const treeRoot = document.createElement("div");
      treeRoot.className = "tree";
      treeRoot.dataset.loaded = "0";

      head.addEventListener("click", async () => {
        const opening = !section.classList.contains("open");
        section.classList.toggle("open", opening);
        if (opening && treeRoot.dataset.loaded !== "1") {
          treeRoot.innerHTML = '<div class="tree-file">Cargando…</div>';
          try {
            await fillTree(treeRoot, repoId, def.path);
            treeRoot.dataset.loaded = "1";
          } catch (err) {
            treeRoot.innerHTML = `<div class="tree-file">${escapeHtml(err.message)}</div>`;
          }
        }
      });

      section.appendChild(head);
      section.appendChild(treeRoot);
      els.sections.appendChild(section);
    }
  }

  async function fillTree(container, repoId, path) {
    const data = await fetchTree(repoId, path);
    container.innerHTML = "";
    if (!data.children || !data.children.length) {
      container.innerHTML = '<div class="tree-file">(vacío)</div>';
      return;
    }

    for (const child of data.children) {
      const node = document.createElement("div");
      node.className = "tree-node";

      if (child.type === "dir") {
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "tree-toggle";
        toggle.innerHTML = `<span class="chev">▸</span> 📁 ${escapeHtml(child.name)}/`;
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
        });

        node.appendChild(toggle);
        node.appendChild(kids);
      } else {
        const fileBtn = document.createElement("button");
        fileBtn.type = "button";
        fileBtn.className = "tree-file";
        const emoji = FILE_EMOJI[extOf(child.name)] || "📎";
        fileBtn.textContent = `${emoji} ${child.name}`;
        fileBtn.dataset.path = child.path;
        fileBtn.title = child.path;
        fileBtn.addEventListener("click", () => openFile(repoId, child.path));
        node.appendChild(fileBtn);
      }

      container.appendChild(node);
    }
  }

  async function onRepoChange(repoId) {
    state.repoId = repoId;
    state.path = null;
    state.treeCache.clear();
    setRepoTrigger(repoId);
    setHash(repoId, null);
    setCrumb(repoId, null);
    clearActive();
    showEmpty();
    await renderSidebar(repoId);
  }

  async function bootFromHash() {
    const { repoId, path } = parseHash();
    const fallback =
      state.repos.find((r) => r.exists && r.id !== "base")?.id ||
      state.repos.find((r) => r.exists)?.id ||
      "base";
    const id = repoId && state.repos.some((r) => r.id === repoId && r.exists) ? repoId : fallback;
    setRepoTrigger(id);
    state.treeCache.clear();
    await renderSidebar(id);
    if (path) await openFile(id, path);
    else {
      setHash(id, null);
      setCrumb(id, null);
      showEmpty();
    }
  }

  async function init() {
    configureMarked();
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
    els.sidebarToggle.addEventListener("click", toggleSidebar);
    els.searchOpen.addEventListener("click", openSearch);
    els.searchClose.addEventListener("click", closeSearch);
    els.searchOverlay.addEventListener("click", (ev) => {
      if (ev.target === els.searchOverlay) closeSearch();
    });
    els.searchInput.addEventListener("input", scheduleSearch);
    els.searchInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        clearTimeout(state.searchTimer);
        runSearch(els.searchInput.value);
      }
    });

    document.addEventListener("click", (ev) => {
      if (!els.repoPicker.contains(ev.target)) closeRepoMenu();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeRepoMenu();
        closeSearch();
      }
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        openSearch();
      }
    });

    window.addEventListener("hashchange", () => {
      bootFromHash().catch((err) => showError(err.message || String(err)));
    });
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
