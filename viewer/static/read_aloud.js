/* One document, one playback session. Navigation and seeks invalidate async work. */
(() => {
  "use strict";
  const A = window.ReadAloudAlignment;
  const get = (id) => document.getElementById(`read-aloud-${id}`);
  let context = null, session = null;
  let ui = {}, viewport;
  const excluded = "script,style,button,textarea,input,.ocr-page,.katex-html,[data-reader-ui],[data-concept-ui],[aria-hidden='true']";
  const blockSelector = "p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote";

  function collect(reader) {
    const nodes = [], chunks = [];
    let offset = 0, lastBlock;
    const walker = document.createTreeWalker(reader, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode, parent = node.parentElement;
      if (!parent || parent.closest(excluded)) continue;
      const block = parent.closest(blockSelector);
      if (block !== lastBlock) { chunks.push("\n"); offset += 1; lastBlock = block; }
      nodes.push({ node, start: offset, end: offset + node.length });
      chunks.push(node.data); offset += node.length;
    }
    const words = A.tokens(chunks.join(""));
    let cursor = 0;
    for (const word of words) {
      while (cursor < nodes.length && nodes[cursor].end <= word.start) cursor += 1;
      const start = nodes[cursor];
      let endIndex = cursor;
      while (endIndex < nodes.length - 1 && nodes[endIndex].end < word.end) endIndex += 1;
      const end = nodes[endIndex];
      if (start && end) word.range = { start: start.node, from: word.start - start.start, end: end.node, to: word.end - end.start };
    }
    return words;
  }

  function refreshDocument(s) {
    if (!s.dirty) return;
    s.domWords = collect(s.reader);
    s.domMap = A.align(s.expected.map(w => w.key), s.domWords.map(w => w.key));
    s.dirty = false;
    s.highlight = null;
  }

  function clearHighlight() {
    if (window.CSS?.highlights) CSS.highlights.delete("read-aloud-word");
    document.querySelectorAll(".read-aloud-current-block").forEach(e => e.classList.remove("read-aloud-current-block"));
  }

  function status(message = "", error = false) {
    ui.status.textContent = message;
    ui.status.hidden = !message;
    ui.status.classList.toggle("is-error", error);
  }

  function format(seconds) {
    const value = Math.floor(Math.max(0, seconds || 0));
    const h = Math.floor(value / 3600), m = Math.floor(value / 60) % 60;
    return `${h ? `${h}:` : ""}${h ? String(m).padStart(2, "0") : m}:${String(value % 60).padStart(2, "0")}`;
  }

  function clock(s) { return A.timeline(s.durations, s.estimates); }
  function position(s) { return s.pendingTarget ?? ((clock(s).starts[s.part] || 0) + (s.audio?.currentTime || 0)); }

  function sync() {
    const s = session, active = Boolean(s), playing = Boolean(s?.audio && !s.audio.paused && !s.audio.ended);
    ui.toggle.disabled = !context;
    ui.toggle.setAttribute("aria-pressed", String(active));
    ui.toggle.classList.toggle("is-loading", Boolean(s?.loading));
    ui.toggle.setAttribute("aria-label", active ? "Detener y ocultar lectura del Markdown" : "Iniciar lectura del Markdown con voz generada por IA");
    ui.toggle.title = active ? "Detener y ocultar lectura" : "Leer en voz alta";
    ui.player.hidden = !active;
    viewport.classList.toggle("has-audio-player", active);
    if (!s) return;
    const t = clock(s), current = s.preview ?? position(s);
    ui.player.setAttribute("aria-busy", String(s.loading));
    ui.playback.disabled = !s.manifest;
    ui.playback.classList.toggle("is-playing", playing || (s.loading && s.intent));
    ui.playback.setAttribute("aria-label", s.intent ? "Pausar lectura" : "Reproducir lectura");
    ui.playback.title = s.intent ? "Pausar lectura" : "Reproducir lectura";
    ui.seek.disabled = !s.manifest;
    ui.back.disabled = !s.manifest;
    ui.forward.disabled = !s.manifest;
    ui.seek.max = String(t.total || 1);
    if (s.preview == null) ui.seek.value = String(Math.min(current, t.total));
    ui.seek.style.setProperty("--seek-progress", `${t.total ? Math.min(100, current / t.total * 100) : 0}%`);
    ui.seek.setAttribute("aria-valuetext", `${format(current)} de ${t.estimated ? "aproximadamente " : ""}${format(t.total)}`);
    ui.current.textContent = format(current);
    ui.duration.textContent = `${t.estimated ? "≈ " : ""}${format(t.total)}`;
    ui.duration.title = t.estimated ? "La duración se completa a medida que se prepara el audio." : "Duración total";
    ui.follow.hidden = s.follow;
  }

  function scrollToRange(s, range, force = false) {
    if (!s.follow || window.ViewerDialogs?.active()) return;
    const rect = range.getBoundingClientRect(), bounds = viewport.getBoundingClientRect();
    const bar = document.querySelector(".topbar");
    const top = Math.max(bounds.top, bar?.getClientRects().length ? bar.getBoundingClientRect().bottom : 0) + 36;
    const bottom = Math.min(bounds.bottom - 40, ui.player.getBoundingClientRect().top - 28);
    if (!rect.height || (rect.top >= top && rect.bottom <= bottom)) return;
    if (!force && performance.now() < s.scrollUntil) return;
    s.scrollUntil = performance.now() + 650;
    viewport.scrollTo({ top: Math.max(0, viewport.scrollTop + rect.top - top - (bottom - top) * 0.38),
      behavior: force || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  function track(s, force = false) {
    if (session !== s || !s.audio || s.loading || !s.timing) return;
    refreshDocument(s);
    const index = A.atTime(s.timing, s.audio.currentTime);
    const item = s.timing[index];
    const domIndex = item && item.expected >= 0 ? s.domMap[item.expected] : -1;
    const word = s.domWords[domIndex];
    if (!word?.range || !word.range.start.isConnected || !word.range.end.isConnected) {
      clearHighlight(); s.highlight = null; return;
    }
    if (s.highlight === word && !force) return;
    const r = word.range, range = document.createRange();
    range.setStart(r.start, r.from); range.setEnd(r.end, r.to);
    clearHighlight();
    if (window.CSS?.highlights && window.Highlight) CSS.highlights.set("read-aloud-word", new Highlight(range));
    else r.start.parentElement?.closest(blockSelector)?.classList.add("read-aloud-current-block");
    s.highlight = word;
    scrollToRange(s, range, force);
  }

  function tick(s) {
    if (session !== s) return;
    if (performance.now() - s.lastTick > 90) {
      track(s); sync(); s.lastTick = performance.now();
    }
    if (s.audio && !s.audio.paused) s.raf = requestAnimationFrame(() => tick(s));
  }

  async function responseJson(response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo preparar la lectura.");
    return data;
  }

  function fetchPart(s, part) {
    if (s.parts.has(part)) return s.parts.get(part);
    const params = new URLSearchParams({repo:s.context.repoId, path:s.context.path, part:String(part)});
    const promise = Promise.all([
      fetch(`/api/read-aloud-audio?${params}`, {signal:s.abort.signal}).then(async response => {
        if (!response.ok) await responseJson(response);
        const blob = await response.blob();
        if (session !== s) throw new DOMException("Lectura cancelada", "AbortError");
        const url = URL.createObjectURL(blob); s.urls.push(url); return url;
      }),
      fetch(`/api/read-aloud-alignment?${params}`, {signal:s.abort.signal}).then(responseJson),
    ]).then(([url, alignment]) => {
      const words = A.timedTokens(alignment.words);
      const expected = s.partWords[part];
      const mapped = A.align(words.map(w => w.key), expected.map(w => w.key));
      return {url, timing:words.map((w, i) => ({...w, expected:mapped[i] < 0 ? -1 : s.wordStarts[part] + mapped[i]}))};
    }).catch(error => { s.parts.delete(part); throw error; });
    s.parts.set(part, promise);
    return promise;
  }

  function detachAudio(s) {
    cancelAnimationFrame(s.raf);
    const audio = s.audio;
    s.audio = null;
    if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
  }

  async function loadPart(s, part, offset = 0) {
    const operation = ++s.operation;
    detachAudio(s); clearHighlight();
    s.part = part; s.loading = true;
    status("Preparando lectura…"); sync();
    const current = () => session === s && s.operation === operation;
    try {
      const data = await fetchPart(s, part);
      if (!current()) return;
      const audio = new Audio();
      s.audio = audio;
      audio.preload = "auto";
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => finish(new Error("No se pudo cargar el audio. Volvé a intentar.")), 20000);
        function finish(error) {
          clearTimeout(timer); s.abort.signal.removeEventListener("abort", aborted);
          audio.onloadedmetadata = null; audio.onerror = null; audio.onemptied = null;
          error ? reject(error) : resolve();
        }
        const aborted = () => finish(new DOMException("Lectura cancelada", "AbortError"));
        s.abort.signal.addEventListener("abort", aborted, {once:true});
        audio.onloadedmetadata = () => finish();
        audio.onerror = () => finish(new Error("No se pudo cargar el audio."));
        audio.onemptied = aborted;
        audio.src = data.url;
      });
      if (!current()) return;
      s.durations[part] = audio.duration;
      s.timing = data.timing; s.highlight = null;
      // Seeking to the end is allowed; the play action subsequently restarts.
      audio.currentTime = Math.min(offset, audio.duration);
      s.pendingTarget = null; s.loading = false;
      audio.onplay = () => { if (current()) { s.intent = true; tick(s); sync(); } };
      audio.onpause = () => { if (current()) { cancelAnimationFrame(s.raf); sync(); } };
      audio.onseeked = () => { if (current()) { s.highlight = null; track(s, true); sync(); } };
      audio.onended = () => {
        if (!current()) return;
        clearHighlight();
        if (part + 1 < s.manifest.parts && s.intent) void loadPart(s, part + 1);
        else { s.intent = false; status("Lectura finalizada."); sync(); }
      };
      audio.onerror = () => {
        if (current()) { s.intent = false; status("No se pudo reproducir el audio. Volvé a intentar.", true); sync(); }
      };
      track(s, true); sync(); status();
      if (s.intent && audio.currentTime < audio.duration) await audio.play();
      if (!current()) return;
      if (part + 1 < s.manifest.parts) void fetchPart(s, part + 1).catch(() => {});
    } catch (error) {
      if (!current() || error.name === "AbortError") return;
      s.loading = false; s.intent = false; s.pendingTarget = null;
      status(error.message, true); sync();
    }
  }

  function stop(preserveContext = true) {
    const s = session; session = null;
    if (s) {
      s.abort.abort(); s.observer?.disconnect(); detachAudio(s);
      s.urls.forEach(url => URL.revokeObjectURL(url));
    }
    if (!preserveContext) context = null;
    clearHighlight(); status(); sync();
  }

  async function start() {
    if (session) { stop(); return; }
    if (!context) return;
    const reader = viewport.querySelector(".reader");
    if (!reader) return;
    const s = {context:{...context}, reader, abort:new AbortController(), operation:0,
      parts:new Map(), urls:[], durations:[], estimates:[], partWords:[], wordStarts:[], expected:[],
      part:0, audio:null, timing:null, loading:true, intent:true, follow:true, dirty:true,
      lastTick:0, scrollUntil:0, preview:null, pendingTarget:null};
    session = s; sync(); status("Preparando lectura…");
    s.observer = new MutationObserver(records => {
      if (records.some(record => !(record.target.parentElement?.closest(excluded) ||
          record.target.nodeType === 1 && record.target.matches(excluded)))) s.dirty = true;
    });
    s.observer.observe(reader, {childList:true, characterData:true, subtree:true});
    try {
      const manifest = await fetch("/api/read-aloud", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({repo:context.repoId,path:context.path}), signal:s.abort.signal}).then(responseJson);
      if (session !== s) return;
      s.manifest = manifest;
      for (const text of manifest.parts_text) {
        s.wordStarts.push(s.expected.length);
        const words = A.tokens(text); s.partWords.push(words); s.expected.push(...words);
        s.estimates.push(Math.max(1, words.length * 0.4));
      }
      s.durations = manifest.durations || [];
      refreshDocument(s);
      await loadPart(s, 0);
    } catch (error) {
      if (session !== s || error.name === "AbortError") return;
      stop(); status(error.message, true);
    }
  }

  async function seek(seconds) {
    const s = session;
    if (!s?.manifest) return;
    const target = A.locate(clock(s), seconds);
    s.preview = null; s.follow = true;
    // Cancel an outstanding smooth scroll before placing the newly selected word.
    viewport.scrollTo({top:viewport.scrollTop, behavior:"instant"});
    if (target.part === s.part && s.audio?.readyState >= 1 && !s.loading) {
      s.audio.currentTime = Math.min(s.audio.duration, target.offset);
      s.highlight = null; track(s, true); sync();
      if (s.intent && s.audio.paused && s.audio.currentTime < s.audio.duration) {
        try { await s.audio.play(); }
        catch (error) { if (session === s) { s.intent = false; status(error.message, true); sync(); } }
      }
    } else {
      s.pendingTarget = seconds; await loadPart(s, target.part, target.offset);
    }
  }

  async function playback() {
    const s = session;
    if (!s) return;
    s.intent = !s.intent;
    if (s.loading) { sync(); return; }
    if (!s.intent) s.audio?.pause();
    else {
      s.follow = true;
      if (!s.audio || s.audio.error) await loadPart(s, s.part);
      else if (s.audio.ended || s.audio.currentTime >= s.audio.duration) await seek(0);
      else try { await s.audio.play(); track(s, true); } catch (e) { s.intent = false; status(e.message, true); }
    }
    sync();
  }

  function manualScroll() {
    if (!session || !session.follow) return;
    session.follow = false;
    viewport.scrollTo({top:viewport.scrollTop, behavior:"instant"});
    sync();
  }

  function init() {
    viewport = document.getElementById("viewport");
    ui = {toggle:get("toggle"), player:get("player"), status:get("status"), playback:get("playback"),
      stop:get("stop"), seek:get("seek"), back:get("back"), forward:get("forward"),
      current:get("current-time"), duration:get("duration"), follow:get("follow")};
    ui.toggle.addEventListener("click", start);
    ui.playback.addEventListener("click", playback);
    ui.stop.addEventListener("click", () => stop());
    ui.back.addEventListener("click", () => session && seek(position(session) - 30));
    ui.forward.addEventListener("click", () => session && seek(position(session) + 30));
    ui.seek.addEventListener("input", () => { if (session) { session.preview = Number(ui.seek.value); sync(); } });
    ui.seek.addEventListener("change", () => seek(Number(ui.seek.value)));
    ui.seek.addEventListener("pointercancel", () => { if (session) { session.preview = null; sync(); } });
    ui.follow.addEventListener("click", () => { if (session) { session.follow = true; track(session, true); sync(); } });
    viewport.addEventListener("wheel", manualScroll, {passive:true});
    viewport.addEventListener("touchmove", manualScroll, {passive:true});
    viewport.addEventListener("pointerdown", event => { if (event.target === viewport) manualScroll(); });
    document.addEventListener("keydown", event => {
      if (event.target.closest("input,textarea,select,button,[contenteditable='true']")) return;
      if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)) manualScroll();
    });
    window.addEventListener("pagehide", () => stop(false));
    sync();
  }
  window.ReadAloud = {
    setContext(repoId, path) { stop(false); context = {repoId,path}; sync(); },
    stop() { stop(false); },
  };
  document.addEventListener("DOMContentLoaded", init);
})();
