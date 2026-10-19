/* One document, one playback session. Navigation and seeks invalidate async work. */
(() => {
  "use strict";
  const A = window.ReadAloudAlignment;
  const get = (id) => document.getElementById(`read-aloud-${id}`);
  let context = null, session = null;
  let ui = {}, viewport;
  let rightShift = false, shownHold = null;
  let cacheInfo = null, resetBusy = false, cacheEpoch = 0;
  async function refreshCache() {
    const epoch=++cacheEpoch, ctx=context, button=document.getElementById("audio-regenerate");
    cacheInfo=null;if(button)button.hidden=true;
    if(!ctx||ctx.disabledReason)return;
    try {
      const params=new URLSearchParams({repo:ctx.repoId,path:ctx.path,mode:ctx.mode||"text"});
      const info=await fetch("/api/read-aloud-generations?"+params).then(responseJson);
      if(context!==ctx||epoch!==cacheEpoch)return;cacheInfo=info;
      button.hidden=!info.items.some(i=>i.prepared_parts>0);
    } catch (_) { /* A failed inventory never prevents normal playback. */ }
  }
  function expandControls(expanded) {
    get('details').hidden = !expanded;
    get('expand').setAttribute('aria-expanded', String(expanded));
    get('expand').title = expanded ? 'Contraer controles de lectura' : 'Expandir controles de lectura';
    get('expand').setAttribute('aria-label', get('expand').title);
  }
  const playbackRates = [1, 1.5, 2];
  let playbackRate = 1;
  try {
    const savedRate = Number(localStorage.getItem('uba-read-aloud-speed'));
    if (playbackRates.includes(savedRate)) playbackRate = savedRate;
  } catch (_) { /* Playback remains available without browser storage. */ }
  const excluded = "script,style,button,textarea,input,.ocr-page,.katex-html,[data-reader-ui]:not([data-reader-ui=comments]),[data-concept-ui],[aria-hidden='true']";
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
    const text = chunks.join("");
    const words = A.tokens(text);
    for (let i = 0; i < words.length; i++) {
      const gap = text.slice(words[i].end, words[i + 1]?.start ?? text.length);
      words[i].endsBlock = gap.includes("\n") || i === words.length - 1;
      words[i].endsAtPoint = gap.includes(".") && !(gap === "." && /\d$/.test(words[i].text) && /^\d/.test(words[i + 1]?.text || ""));
    }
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

  function expectedAtTarget(s, target) {
    refreshDocument(s);
    const block=target.block, candidates=[];
    for(let index=0;index<s.domWords.length;index++){
      const word=s.domWords[index],range=word.range;
      if(!range)continue;
      const wordBlock=range.start.parentElement?.closest(blockSelector);
      if(wordBlock!==block)continue;
      let distance=Math.abs(index-(target.fallbackIndex||index));
      if(range.start===target.node&&range.end===target.node){
        if(target.offset>=range.from&&target.offset<=range.to)distance=0;
        else distance=Math.min(Math.abs(target.offset-range.from),Math.abs(target.offset-range.to));
      }
      candidates.push({index,distance});
    }
    candidates.sort((a,b)=>a.distance-b.distance||a.index-b.index);
    for(const candidate of candidates){
      const expected=s.domMap.indexOf(candidate.index);
      if(expected>=0)return expected;
    }
    // The book-length aligner intentionally leaves very large ambiguous gaps
    // unmapped. A click inside one of those gaps can still be resolved safely
    // from a contiguous local phrase. This distinguishes an included but not
    // yet generated part from a block that the narration actually omitted.
    const targetIndex=candidates[0]?.index;
    if(targetIndex!=null){
      const blockIndexes=[];
      for(let index=0;index<s.domWords.length;index++){
        const range=s.domWords[index].range;
        if(range?.start.parentElement?.closest(blockSelector)===block)blockIndexes.push(index);
      }
      const localIndex=blockIndexes.indexOf(targetIndex);
      if(localIndex>=0&&blockIndexes.length>=3){
        const from=Math.max(0,localIndex-4),to=Math.min(blockIndexes.length,localIndex+5);
        const phrase=blockIndexes.slice(from,to).map(index=>s.domWords[index].key);
        const relative=localIndex-from,matches=[];
        for(let index=0;index+phrase.length<=s.expected.length;index++){
          if(phrase.every((key,offset)=>s.expected[index+offset].key===key))matches.push(index+relative);
        }
        if(matches.length){
          const projected=targetIndex/Math.max(1,s.domWords.length-1)*Math.max(0,s.expected.length-1);
          matches.sort((a,b)=>Math.abs(a-projected)-Math.abs(b-projected));
          return matches[0];
        }
      }
    }
    return -1;
  }

  function rangeAtTarget(s,target){
    const expected=expectedAtTarget(s,target),domIndex=expected>=0?s.domMap[expected]:-1,word=s.domWords[domIndex],r=word?.range;
    if(!r)return null;
    const range=document.createRange();range.setStart(r.start,r.from);range.setEnd(r.end,r.to);
    return {expected,range};
  }

  function clearDragTarget(){
    if(window.CSS?.highlights)CSS.highlights.delete('read-aloud-seek-target');
    document.querySelectorAll('.read-aloud-drag-outline').forEach(node=>node.remove());
  }

  function showDragTarget(range){
    clearDragTarget();
    if(window.CSS?.highlights&&window.Highlight)CSS.highlights.set('read-aloud-seek-target',new Highlight(range));
    for(const rect of range.getClientRects()){
      const outline=document.createElement('span');outline.className='read-aloud-drag-outline';outline.setAttribute('aria-hidden','true');
      Object.assign(outline.style,{left:`${rect.left-3}px`,top:`${rect.top-2}px`,width:`${rect.width+6}px`,height:`${rect.height+4}px`});document.body.append(outline);
    }
  }

  function partForExpected(s, expected) {
    for(let part=0;part<s.wordStarts.length;part++)if(expected<s.wordStarts[part]+s.partWords[part].length)return part;
    return Math.max(0,s.wordStarts.length-1);
  }

  function offsetForExpected(timing, expected) {
    const exact=timing.find(word=>word.expected===expected);
    if(exact)return exact.start;
    const next=timing.find(word=>word.expected>expected);
    if(next)return next.start;
    const previous=[...timing].reverse().find(word=>word.expected>=0);
    return previous?.start||0;
  }

  function clearHighlight() {
    if (window.CSS?.highlights) CSS.highlights.delete("read-aloud-word");
    clearDragTarget();
    document.body.classList.remove('read-aloud-word-hover');
    document.querySelectorAll(".read-aloud-current-block").forEach(e => e.classList.remove("read-aloud-current-block"));
  }

  function status(message = "", error = false) {
    ui.status.textContent = message;
    ui.status.hidden = !message;
    ui.status.classList.toggle("is-error", error);
    ui.status.classList.toggle("is-loading", Boolean(message) && !error && /Preparando audio/.test(message));
    ui.status.setAttribute("role", error ? "alert" : "status");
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
    const loadingIcon = ui.toggle?.querySelector('.iconoir-icon');
    const loading = Boolean(s?.loading);
    if (loadingIcon) {
      loadingIcon.classList.toggle('iconoir-refresh-circle', loading);
      loadingIcon.classList.toggle('iconoir-sound-high', !loading);
    }
    ui.toggle.disabled = !context || Boolean(context.disabledReason);
    ui.toggle.setAttribute("aria-pressed", String(active));
    ui.toggle.classList.toggle("is-loading", loading);
    ui.toggle.title = context?.disabledReason || (active ? "Detener y ocultar lectura" : context?.mode === "comments" ? "Leer comentarios en voz alta (voz IA)" : "Leer texto en voz alta (voz IA)");
    ui.toggle.setAttribute("aria-label", ui.toggle.title);
    ui.player.hidden = !active;
    ui.practicePrompt.hidden = !s?.practiceHold;
    ui.recall.setAttribute('aria-pressed', String(Boolean(s?.recallEnabled)));
    ui.recallPrompt.hidden = !s?.recallHold;
    const hold = s?.recallHold || s?.practiceHold;
    if (hold && hold !== shownHold) expandControls(true);
    shownHold = hold;
    ui.practice.disabled = context?.mode === "comments" || Boolean(s?.recallEnabled);
    ui.practiceFrequency.disabled = context?.mode === "comments" || Boolean(s?.recallEnabled);
    ui.recall.disabled = context?.mode === 'comments' || !s?.manifest || s.context.repoId === 'base';
    const count = s?.recallWindow?.count || 3, seconds = s?.recallWindow?.seconds || 300;
    const cadence = `${count} párrafos o ${format(seconds)} min, al terminar el párrafo`;
    ui.recall.title = `Comprensión oral: ${cadence}. Tres preguntas por ronda · consume API`;
    ui.recall.setAttribute('aria-label', `${s?.recallEnabled ? 'Desactivar' : 'Activar'} comprensión oral automática: ${cadence} (consume API)`);
    get('recall-label').textContent = `Comprensión oral · ${count} párrafos / ${format(seconds)} · API`;
    if (s?.recallHold) {
      ui.recallStatus.textContent = s.recallHold.error || (s.recallHold.loading ? 'Generando tres preguntas del tramo escuchado…' : 'Lectura en pausa · tres preguntas de comprensión oral');
      ui.recallOpen.disabled = s.recallHold.loading;
      ui.recallPrompt.setAttribute('aria-busy', String(s.recallHold.loading));
      ui.recallOpen.textContent = s.recallHold.error ? 'Reintentar ronda' : 'Abrir ronda';
    }
    viewport.classList.toggle("has-audio-player", active);
    if (!s) return;
    const t = clock(s), current = s.preview ?? position(s);
    ui.player.setAttribute("aria-busy", String(s.loading));
    ui.playback.disabled = !s.manifest;
    ui.playback.classList.toggle("is-playing", playing);
    ui.playback.setAttribute("aria-label", playing ? "Pausar lectura" : "Reproducir lectura");
    ui.playback.title = playing ? "Pausar lectura" : "Reproducir lectura";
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
    if (!rect.height || bottom <= top) return;
    // Crossing the threshold arms a single movement at the next spoken period.
    const center = top + (bottom - top) * 0.5;
    const wordCenter = rect.top + rect.height / 2;
    if (!force) {
      if (wordCenter >= top + (bottom - top) * 0.7) s.scrollPending = true;
      // Quotes, lists and long paragraphs can reach the player without a
      // sentence-ending period. Once the current word is on the last usable
      // line, wait for that word to finish and use the block boundary as a
      // safe fallback for every reading mode.
      const lastVisibleLine = wordCenter >= bottom - rect.height;
      const boundaryEnd = lastVisibleLine ? s.followWordEnd : s.followPointEnd;
      if (!s.scrollPending || boundaryEnd == null || s.audio.currentTime < boundaryEnd) return;
      // The spoken point is the idempotency guard. A fixed time lock is not
      // reliable under browser zoom or long smooth-scroll animations: it can
      // suppress a new point even after the current word reaches the player.
      if (s.scrolledPoint === s.followPoint) return;
    }
    const delta = wordCenter - center;
    if (Math.abs(delta) < 0.01) return;
    s.scrollPending = false;
    s.scrolledPoint = s.followPoint;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollTo({ top: Math.max(0, viewport.scrollTop + delta), behavior: force || reduced ? "instant" : "smooth" });
  }

  function track(s, force = false) {
    if (session !== s || !s.audio || s.loading || !s.timing) return;
    refreshDocument(s);
    // Do not miss a period when the next word starts before the next frame.
    if (!force && s.followRange) scrollToRange(s, s.followRange);
    const index = A.atTime(s.timing, s.audio.currentTime);
    const item = s.timing[index];
    const domIndex = item && item.expected >= 0 ? s.domMap[item.expected] : -1;
    const word = s.domWords[domIndex];
    if (!word?.range || !word.range.start.isConnected || !word.range.end.isConnected) {
      clearHighlight(); s.highlight = null;
      if (item) { s.followRange = null; s.followPointEnd = null; s.followWordEnd = null; }
      return;
    }
    if (s.highlight === word && !force) return;
    const r = word.range, range = document.createRange();
    range.setStart(r.start, r.from); range.setEnd(r.end, r.to);
    clearHighlight();
    if (window.CSS?.highlights && window.Highlight) CSS.highlights.set("read-aloud-word", new Highlight(range));
    else r.start.parentElement?.closest(blockSelector)?.classList.add("read-aloud-current-block");
    s.highlight = word;
    s.followRange = range;
    s.followWordEnd = item.end;
    const boundary = word.endsAtPoint || (s.context?.mode === "comments" && word.endsBlock);
    s.followPointEnd = boundary ? item.end : null;
    s.followPoint = `${s.part}:${index}`;
    if (force) scrollToRange(s, range, true);
  }

  function tick(s) {
    if (session !== s) return;
    if (s.resumeFollow && !document.hidden && !window.ViewerDialogs?.active() && !s.loading) {
      s.resumeFollow = false;
      if (s.follow) { s.dirty = true; track(s, true); }
    }
    if (performance.now() - s.lastTick > 90) {
      track(s); sync(); s.lastTick = performance.now();
    }
    if (s.followRange && !s.loading) scrollToRange(s, s.followRange);
    if (s.audio && !s.audio.paused) s.raf = requestAnimationFrame(() => tick(s));
  }

  async function responseJson(response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo preparar la lectura.");
    return data;
  }

  function fetchPart(s, part) {
    if (s.parts.has(part)) return s.parts.get(part);
    const params = new URLSearchParams({repo:s.context.repoId, path:s.context.path, mode:s.context.mode || "text", part:String(part),...(s.manifest?.generation_id?{generation_id:s.manifest.generation_id}:{})});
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
    s.followRange = null;
    s.followPointEnd = null;
    s.scrollPending = false;
    clearTimeout(s.recallTimer);
    cancelAnimationFrame(s.raf);
    const audio = s.audio;
    s.audio = null;
    if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
  }

  async function loadPart(s, part, offset = 0, expectedTarget = -1) {
    const operation = ++s.operation;
    emitPosition(s);
    detachAudio(s); clearHighlight();
    s.part = part; s.loading = true;
    s.practiceEligible = offset === 0 && expectedTarget < 0;
    status("Preparando audio…"); sync();
    const current = () => session === s && s.operation === operation;
    try {
      const data = await fetchPart(s, part);
      if (!current()) return;
      void refreshCache();
      const audio = new Audio();
      audio.defaultPlaybackRate = playbackRate;
      audio.playbackRate = playbackRate;
      audio.preservesPitch = true;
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
      audio.playbackRate = playbackRate;
      s.durations[part] = audio.duration;
      s.timing = data.timing; s.highlight = null;
      if(expectedTarget>=0)offset=offsetForExpected(s.timing,expectedTarget);
      s.recallEdges = window.AudioRecall.edges(s.paragraphs || [], s.timing, part,
        s.wordStarts[part] + s.partWords[part].length - 1, audio.duration);
      s.recallWindow?.enter(part, offset);
      // Seeking to the end is allowed; the play action subsequently restarts.
      audio.currentTime = Math.min(offset, audio.duration);
      s.pendingTarget = null; s.loading = false;
      window.StudyActivity?.audio(audio,{repoId:s.context.repoId,path:s.context.path,mode:s.context.mode||'text',generation_id:s.manifest.generation_id,part});
      audio.onplay = () => { if (current()) { document.dispatchEvent(new CustomEvent("viewer:audio-starting")); s.intent = true; tick(s); recallTick(s); sync(); } };
      audio.onpause = () => { if (current()) { cancelAnimationFrame(s.raf); clearTimeout(s.recallTimer); emitPosition(s); sync(); } };
      audio.ontimeupdate = () => { if (current()) {recallTick(s);if(Date.now()-(s.lastSavedPosition||0)>5000){s.lastSavedPosition=Date.now();emitPosition(s);}} };
      audio.onseeked = () => { if (current()) { s.highlight = null; track(s, true); emitPosition(s); sync(); } };
      audio.onended = () => {
        if (!current()) return;
        emitPosition(s);
        clearHighlight();
        if (s.recallEnabled) recallTick(s, true);
        if (s.recallHold) return;
        if (!s.recallEnabled && s.intent && s.practiceEligible && ui.practice.checked && s.context.mode !== "comments" && !s.practiced.has(part) &&
            ((part + 1) % Number(ui.practiceFrequency.value) === 0 || part + 1 === s.manifest.parts)) {
          s.intent = false; s.practiced.add(part); s.practiceHold = {part};
          status("Pausa de recuperación. Generar una pregunta consume API; continuar no."); sync(); return;
        }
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

  function positionKey(s) {
    return 'uba-audio-position:'+JSON.stringify([s.context.repoId,s.context.path,s.context.mode||'text',s.manifest.generation_id||'legacy']);
  }
  function savedPosition(s) {
    try {
      const saved=JSON.parse(localStorage.getItem(positionKey(s)));
      if(saved?.version===1&&Number.isInteger(saved.part)&&saved.part>=0&&saved.part<s.manifest.parts&&Number.isFinite(saved.offset)&&saved.offset>=0&&!saved.completed)return saved;
    } catch (_) { /* Playback works when storage is unavailable or corrupt. */ }
    return null;
  }
  function emitPosition(s) {
    if(!s?.manifest)return;
    if(s.audio&&!s.loading&&s.pendingTarget==null&&Number.isFinite(s.audio.currentTime)){
      try {localStorage.setItem(positionKey(s),JSON.stringify({version:1,part:s.part,offset:s.audio.currentTime,seconds:position(s),completed:s.part===s.manifest.parts-1&&s.audio.currentTime>=s.audio.duration,updated_at:Date.now()}));}catch (_) {}
    }
    window.dispatchEvent(new CustomEvent('viewer:audio-position',{detail:{repoId:s.context.repoId,path:s.context.path,mode:s.context.mode||'text',generation_id:s.manifest.generation_id,seconds:position(s)}}));
  }

  function stop(preserveContext = true) {
    const s = session; emitPosition(s); session = null;
    if (s) {
      cancelRecall(s);
      s.abort.abort(); s.observer?.disconnect(); detachAudio(s);
      s.urls.forEach(url => URL.revokeObjectURL(url));
    }
    if (!preserveContext) context = null;
    clearHighlight(); status(); sync();
  }

  async function start(options={}) {
    if (session) { stop(); return; }
    expandControls(false);
    if (!context || context.disabledReason) return;
    const reader = viewport.querySelector(".reader");
    if (!reader) return;
    document.dispatchEvent(new CustomEvent("viewer:audio-starting"));
    const s = {context:{...context}, reader, abort:new AbortController(), operation:0,
      parts:new Map(), urls:[], durations:[], estimates:[], partWords:[], wordStarts:[], expected:[],
      part:0, audio:null, timing:null, loading:true, intent:true, follow:true, dirty:true,
      lastTick:0, preview:null, pendingTarget:null, practiced:new Set(), practiceHold:null};
    session = s; sync(); status("Preparando audio…");
    fetch(`/api/training?repo=${encodeURIComponent(s.context.repoId)}`, {signal:s.abort.signal}).then(responseJson).then(data => {
      const frequency = data.config?.audio?.default_every_parts;
      if (session === s && !s.practiceFrequencyChanged && [1,2,3,4,5].includes(frequency)) ui.practiceFrequency.value=String(frequency);
      if (session === s) {
        s.recallConfig = data.config?.audio;
        if (s.recallWindow && s.recallConfig) {
          s.recallWindow.count = s.recallConfig.paragraphs || 3;
          s.recallWindow.seconds = s.recallConfig.seconds || 300;
        }
        sync();
      }
    }).catch(() => {});
    s.observer = new MutationObserver(records => {
      if (records.some(record => !(record.target.parentElement?.closest(excluded) ||
          record.target.nodeType === 1 && record.target.matches(excluded)))) s.dirty = true;
    });
    s.observer.observe(reader, {childList:true, characterData:true, subtree:true});
    try {
      const choice=options.choice || await window.AudioSettings.resolveSelection(s.context,s.abort.signal,options.forceOptions===true);
      if(session!==s)return;
      if(!choice){stop();status();return;}
      // The server is authoritative for the comment projection when loading an
      // existing generation. Sending the client-side ordering here can reject
      // valid cached audio after a projection normalization.
      const manifest = choice.parts_text?choice:await fetch("/api/read-aloud", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({repo:s.context.repoId,path:s.context.path,mode:s.context.mode || "text",generation_id:choice.generation_id}), signal:s.abort.signal}).then(responseJson);
      if (session !== s) return;
      void refreshCache();
      if (s.context.mode === "comments" && manifest.mode !== "comments") {
        throw new Error("Reiniciá el servidor del visor para habilitar el audio de comentarios.");
      }
      s.manifest = manifest;
      get("identity").textContent=`Voz IA: ${manifest.voice} · ${manifest.generation_id=== "legacy"?"audio original":new Date(manifest.created_at).toLocaleString()} · esta sesión conserva sus ajustes.`;
      s.paragraphs = window.AudioRecall.paragraphs(manifest);
      s.recallWindow = new window.AudioRecall.Window(s.paragraphs, s.recallConfig?.paragraphs || 3, s.recallConfig?.seconds || 300);
      for (const text of manifest.parts_text) {
        s.wordStarts.push(s.expected.length);
        const words = A.tokens(text); s.partWords.push(words); s.expected.push(...words);
        s.estimates.push(Math.max(1, words.length * 0.4));
      }
      s.durations = manifest.durations || [];
      refreshDocument(s);
      const expectedTarget=options.target?expectedAtTarget(s,options.target):-1;
      if(options.target&&expectedTarget<0)throw new Error("Ese punto no forma parte de la narración disponible.");
      const saved=expectedTarget<0?savedPosition(s):null;
      await loadPart(s, expectedTarget>=0?partForExpected(s,expectedTarget):(saved?.part||0), saved?.offset||0, expectedTarget);
    } catch (error) {
      if (session !== s || error.name === "AbortError") return;
      stop(); status(error.message, true);
    }
  }

  async function seek(seconds) {
    const s = session;
    if (!s?.manifest) return;
    s.practiceHold = null;
    cancelRecall(s);
    const target = A.locate(clock(s), seconds);
    s.practiceEligible = target.offset === 0;
    s.preview = null; s.follow = true;
    // Cancel an outstanding smooth scroll before placing the newly selected word.
    viewport.scrollTo({top:viewport.scrollTop, behavior:"instant"});
    if (target.part === s.part && s.audio?.readyState >= 1 && !s.loading) {
      s.audio.currentTime = Math.min(s.audio.duration, target.offset);
      resetRecall(s, target.offset);
      s.highlight = null; track(s, true); sync();
      if (s.intent && s.audio.paused && s.audio.currentTime < s.audio.duration) {
        try { await s.audio.play(); }
        catch (error) { if (session === s) { s.intent = false; status(error.message, true); sync(); } }
      }
    } else {
      s.recallWindow?.reset(Infinity);
      s.pendingTarget = seconds; await loadPart(s, target.part, target.offset);
      if (session === s) { resetRecall(s, target.offset); recallTick(s); }
    }
  }

  async function startFromTarget(target) {
    if(!context||context.disabledReason)return;
    if(!session){await start({target});return;}
    const s=session,expected=expectedAtTarget(s,target);
    if(expected<0){status("Ese punto no forma parte de la narración disponible.",true);return;}
    cancelRecall(s);s.practiceHold=null;s.intent=true;s.follow=true;
    const part=partForExpected(s,expected);
    if(part===s.part&&s.timing&&s.audio?.readyState>=1&&!s.loading){
      const offset=offsetForExpected(s.timing,expected);
      s.audio.currentTime=Math.min(s.audio.duration,offset);resetRecall(s,offset);s.highlight=null;track(s,true);sync();
      if(s.audio.paused&&s.audio.currentTime<s.audio.duration)try{await s.audio.play();}catch(error){if(session===s)status(error.message,true);}
    }else await loadPart(s,part,0,expected);
  }

  function clickTarget(event) {
    const element=event.target instanceof Element?event.target:null;
    const reader=element?.closest('.reader');
    if(!reader||reader!==viewport.querySelector('.reader')||element.closest('a,button,input,textarea,select,[contenteditable="true"],[data-reader-ui]:not([data-reader-ui="comments"]),[data-concept-ui]'))return null;
    const block=element.closest(blockSelector);if(!block)return null;
    const caret=document.caretPositionFromPoint?.(event.clientX,event.clientY);
    if(caret?.offsetNode&&block.contains(caret.offsetNode))return {node:caret.offsetNode,offset:caret.offset,block};
    const range=document.caretRangeFromPoint?.(event.clientX,event.clientY);
    if(range?.startContainer&&block.contains(range.startContainer))return {node:range.startContainer,offset:range.startOffset,block};
    return {node:block.firstChild,offset:0,block};
  }

  async function playback() {
    const s = session;
    if (!s) return;
    if (s.recallHold) { openRecall(s); return; }
    if (s.practiceHold) { await resumePractice(); return; }
    s.intent = !s.intent;
    if (s.loading) { sync(); return; }
    if (!s.intent) s.audio?.pause();
    else {
      s.follow = true;
      if (!s.audio || s.audio.error) await loadPart(s, s.part);
      else if (s.audio.ended || s.audio.currentTime >= s.audio.duration) {
        if (s.part + 1 < s.manifest.parts) await loadPart(s, s.part + 1);
        else await seek(0);
      }
      else try { await s.audio.play(); track(s, true); } catch (e) {
        if (e.name !== 'AbortError' || s.intent) { s.intent = false; status(e.message, true); }
      }
    }
    sync();
  }

  function manualScroll() {
    if (!session || !session.follow) return;
    session.follow = false;
    session.resumeFollow = false;
    viewport.scrollTo({top:viewport.scrollTop, behavior:"instant"});
    sync();
  }

  function restoreFollow() {
    const s = session;
    if (!s || document.hidden || !s.audio || s.audio.paused || !s.follow) return;
    s.resumeFollow = true;
    // Background tabs can suspend RAF while audio keeps advancing. Restart one
    // loop and align to currentTime, not to the last period seen before hiding.
    cancelAnimationFrame(s.raf);
    s.raf = requestAnimationFrame(() => tick(s));
  }

  async function resumePractice() {
    const s = session;
    if (!s?.practiceHold) return;
    const part = s.practiceHold.part;
    s.practiceHold = null;
    if (part + 1 < s.manifest.parts) { s.intent = true; await loadPart(s, part + 1); }
    else { s.intent = false; status("Lectura finalizada."); sync(); }
  }

  function resetRecall(s, offset = s.audio?.currentTime || 0) {
    const next = offset <= 0 ? s.wordStarts[s.part] : s.timing?.find(w => w.start >= offset && w.expected >= 0)?.expected;
    s.recallWindow?.reset(next ?? Infinity);
    s.recallWindow?.enter(s.part, offset);
  }

  function cancelRecall(s) {
    clearTimeout(s.recallTimer);
    const hold = s.recallHold;
    s.recallHold = null;
    if (hold) { hold.abort.abort(); window.StudyUI?.closeAudioRound(hold.id); }
  }

  function recallTick(s, ended = false) {
    clearTimeout(s.recallTimer);
    if (session !== s || !s.recallEnabled || s.recallHold || !s.audio || s.loading) return;
    const time = s.audio.currentTime;
    s.recallWindow.sample(s.part, time);
    for (const edge of s.recallEdges || []) {
      if (edge.time > time) break;
      const range = s.recallWindow.boundary(edge.index, edge.index === s.paragraphs.at(-1)?.index);
      if (!range) continue;
      // A background/throttled tab may deliver callbacks late. Never pause in
      // the next paragraph just to honor an already missed boundary.
      const nextWord = s.timing.find(w => w.expected > edge.endWord);
      if (time > (nextWord?.start ?? edge.time + .05)) continue;
      s.intent = false;
      const hold = {id:crypto.randomUUID(), ...range, part:s.part, offset:time, abort:new AbortController(), loading:false, attempts:null, index:0, drafts:{}};
      s.recallHold = hold;
      s.audio.pause();
      status('Pausa de comprensión oral. El audio continúa sólo cuando lo indiques.'); sync();
      void generateRecall(s, hold);
      return;
    }
    if (!s.audio.paused) {
      const next = s.recallEdges?.find(e => e.time > time);
      if (next) s.recallTimer = setTimeout(() => recallTick(s), Math.max(10, (next.time-time)*1000 / s.audio.playbackRate));
    }
  }

  async function generateRecall(s, hold) {
    if (hold.loading) return;
    hold.loading = true; hold.error = ''; sync();
    try {
      const data = await fetch('/api/study-audio-round', {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({repo:s.context.repoId, path:s.context.path, round_id:hold.id, start:hold.start, end:hold.end,generation_id:s.manifest.generation_id}),
        signal:hold.abort.signal}).then(responseJson);
      if (session !== s || s.recallHold !== hold) return;
      if (!Array.isArray(data.attempts) || data.attempts.length !== 3) throw new Error('La ronda recibida está incompleta. Reintentá.');
      hold.attempts = data.attempts; hold.loading = false;
      if (!window.ViewerDialogs?.active()) openRecall(s);
    } catch(error) {
      if (session === s && s.recallHold === hold && error.name !== 'AbortError') hold.error = error.message;
    } finally {
      if (session === s && s.recallHold === hold) { hold.loading = false; sync(); }
    }
  }

  function openRecall(s) {
    const hold = s.recallHold;
    if (!hold || hold.loading) return;
    if (!hold.attempts || hold.error) { void generateRecall(s, hold); return; }
    const i = hold.index;
    window.StudyUI?.openStudy({repo:s.context.repoId, attempt:hold.attempts[i], audioRoundId:hold.id,
      roundPosition:i+1,
      draft:hold.drafts[i], nextLabel:i === 2 ? 'Continuar lectura' : `Siguiente pregunta (${i+2}/3)`,
      onEvaluated(attempt) { if (s.recallHold === hold) hold.attempts[i] = attempt; },
      onClose(attempt, draft) { if (s.recallHold === hold) hold.drafts[i] = draft; },
      onNext() {
        if (session !== s || s.recallHold !== hold || hold.attempts[i].status !== 'evaluated') return;
        if (i < 2) { hold.index++; openRecall(s); }
        else void resumeRecall(s);
      }});
  }

  async function resumeRecall(s) {
    if (session !== s || !s.recallHold) return;
    const end = s.paragraphs.find(p => p.index === s.recallHold.end);
    cancelRecall(s);
    s.recallWindow.reset((end?.endWord ?? -1) + 1);
    s.recallWindow.enter(s.part, s.audio?.currentTime || 0);
    if (s.audio?.ended || s.audio?.currentTime >= s.audio?.duration) {
      if (s.part + 1 < s.manifest.parts) { s.intent=true; await loadPart(s,s.part+1); }
      else { s.intent=false; status('Lectura finalizada.'); }
    } else if (s.audio) {
      s.intent=true;
      try { await s.audio.play(); status(); } catch(error) { s.intent=false; status(error.message,true); }
    }
    sync();
  }

  function init() {
    viewport = document.getElementById("viewport");
    document.getElementById('audio-regenerate').addEventListener('click',async event=>{
      if(resetBusy||!cacheInfo||!context)return;
      const ctx=context, base=cacheInfo.active_generation_id, button=event.currentTarget;
      resetBusy=true;button.disabled=true;stop();
      try {
        await fetch('/api/read-aloud-reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo:ctx.repoId,path:ctx.path,mode:ctx.mode||'text',comment_ids:ctx.commentIds,base_generation_id:base})}).then(responseJson);
        if(context===ctx){status('Audio eliminado. Pulsá audio para generarlo nuevamente.');await refreshCache();}
      } catch(error){if(context===ctx){status(error.message,true);await refreshCache();}}
      finally{resetBusy=false;button.disabled=false;}
    });
    ui = {toggle:get("toggle"), player:get("player"), status:get("status"), playback:get("playback"),
      stop:get("stop"), seek:get("seek"), back:get("back"), forward:get("forward"),
      current:get("current-time"), duration:get("duration"), follow:get("follow"),
      practice:get("practice"), practiceFrequency:get("practice-frequency"), practicePrompt:get("practice-prompt")};
    Object.assign(ui, {recall:get('recall'), recallPrompt:get('recall-prompt'), recallStatus:get('recall-status'), recallOpen:get('recall-open')});
    const speed = get('speed');
    speed.value = String(playbackRate);
    speed.addEventListener('change', () => {
      const rate = Number(speed.value);
      if (!playbackRates.includes(rate)) return;
      playbackRate = rate;
      try { localStorage.setItem('uba-read-aloud-speed', String(rate)); } catch (_) {}
      if (session?.audio) {
        session.audio.defaultPlaybackRate = rate;
        session.audio.playbackRate = rate;
        clearTimeout(session.recallTimer);
        recallTick(session);
      }
    });
    window.ViewerSelects?.enhance(speed);
    get('expand').addEventListener('click', () => expandControls(get('details').hidden));
    ui.recall.addEventListener('click', () => {
      const s=session;
      if (!s?.manifest || s.context.mode === "comments") return;
      if (!s.paragraphs?.length) { status('No se pueden verificar los párrafos de este audio antiguo frente al Markdown actual. Se conserva el caché y no se activan pausas automáticas.', true); return; }
      s.recallEnabled=!s.recallEnabled;
      cancelRecall(s); resetRecall(s);
      if (s.recallEnabled) { ui.practice.checked=false; s.practiceHold=null; status(`Comprensión oral activada: cada ${s.recallWindow.count} párrafos o ${s.recallWindow.seconds / 60} minutos, al terminar el párrafo. Generación y evaluación consumen API.`); recallTick(s); }
      else status('Comprensión oral desactivada.');
      sync();
    });
    ui.recallOpen.addEventListener('click', () => { if(session?.recallHold) void generateRecall(session,session.recallHold); });
    get('recall-skip').addEventListener('click', () => { if(session) void resumeRecall(session); });
    get("practice-resume").addEventListener("click", resumePractice);
    ui.practiceFrequency.addEventListener("change", () => { if (session) session.practiceFrequencyChanged = true; });
    get("practice-answer").addEventListener("click", () => {
      if (session?.practiceHold) window.StudyUI?.openStudy({repo:session.context.repoId,
        audio_path:session.context.path, audio_part:session.practiceHold.part, audio_generation_id:session.manifest.generation_id});
    });
    get('versions').addEventListener('click',async()=>{const s=session;if(!s?.manifest)return;const playing=s.audio&&!s.audio.paused;s.audio?.pause();sync();try{const choice=await window.AudioSettings.resolveSelection(s.context,s.abort.signal,true);if(session!==s)return;if(!choice){if(playing&&s.audio)await s.audio.play();sync();return;}stop();await start({choice});}catch(error){if(session===s){status(error.message,true);if(playing&&s.audio)await s.audio.play();sync();}}});
    ui.toggle.addEventListener("click", () => start());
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
    viewport.addEventListener("pointerdown", event => {
      // A click on empty reader space (e.g. returning from another window) is
      // not a manual scroll. Only a native scrollbar drag disables following.
      const bounds = viewport.getBoundingClientRect();
      if (event.target === viewport && bounds.width > viewport.clientWidth &&
          event.clientX >= bounds.left + viewport.clientWidth) manualScroll();
    });
    viewport.addEventListener('pointerdown',event=>{
      if(event.shiftKey&&event.button===0&&clickTarget(event)){event.preventDefault();event.stopPropagation();}
    },true);
    viewport.addEventListener('pointermove',event=>{
      if(document.body.classList.contains('read-aloud-word-dragging'))return;
      const s=session,target=s?.highlight?clickTarget(event):null,located=target&&s?rangeAtTarget(s,target):null;
      const highlightIndex=s?.highlight?s.domWords.indexOf(s.highlight):-1,highlightExpected=highlightIndex>=0?s.domMap.indexOf(highlightIndex):-1;
      document.body.classList.toggle('read-aloud-word-hover',Boolean(located&&located.expected===highlightExpected));
    },true);
    viewport.addEventListener('pointerleave',()=>{if(!document.body.classList.contains('read-aloud-word-dragging'))document.body.classList.remove('read-aloud-word-hover');});
    viewport.addEventListener('pointerdown',event=>{
      if(event.button!==0||event.shiftKey||window.ViewerDialogs?.active()||!session?.highlight)return;
      const startTarget=clickTarget(event);if(!startTarget)return;
      const start=rangeAtTarget(session,startTarget),highlightIndex=session.domWords.indexOf(session.highlight),highlightExpected=session.domMap.indexOf(highlightIndex);
      if(!start||start.expected!==highlightExpected)return;
      event.preventDefault();event.stopPropagation();window.getSelection()?.removeAllRanges();
      const pointerId=event.pointerId,s=session;let destination=startTarget,moved=false;
      document.body.classList.add('read-aloud-word-dragging');
      const move=moveEvent=>{
        if(moveEvent.pointerId!==pointerId||session!==s)return;
        const target=clickTarget(moveEvent);if(!target)return;
        const located=rangeAtTarget(s,target);if(!located)return;
        moved=moved||Math.hypot(moveEvent.clientX-event.clientX,moveEvent.clientY-event.clientY)>4;destination=target;
        showDragTarget(located.range);
      };
      const finish=finishEvent=>{
        if(finishEvent.pointerId!==pointerId)return;
        viewport.removeEventListener('pointermove',move,true);viewport.removeEventListener('pointerup',finish,true);viewport.removeEventListener('pointercancel',cancel,true);
        document.body.classList.remove('read-aloud-word-dragging','read-aloud-word-hover');clearDragTarget();
        if(moved&&session===s)void startFromTarget(destination);
      };
      const cancel=cancelEvent=>{moved=false;finish(cancelEvent);};
      viewport.addEventListener('pointermove',move,true);viewport.addEventListener('pointerup',finish,true);viewport.addEventListener('pointercancel',cancel,true);
    },true);
    viewport.addEventListener('click',event=>{
      if(!event.shiftKey||event.button!==0||window.ViewerDialogs?.active())return;
      const target=clickTarget(event);if(!target)return;
      event.preventDefault();event.stopPropagation();window.getSelection()?.removeAllRanges();
      void startFromTarget(target);
    },true);
    document.addEventListener("keydown", event => {
      if (event.code === 'ShiftRight') rightShift = true;
      if (!event.shiftKey) rightShift = false;
      if (rightShift && event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)
          && !event.ctrlKey && !event.metaKey && !event.altKey
          && !event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),.viewer-select')
          && !window.ViewerDialogs?.active() && session?.manifest) {
        event.preventDefault();
        void seek(position(session) + (event.key === 'ArrowRight' ? 10 : -10));
        return;
      }
      if (event.target.closest("input,textarea,select,button,[contenteditable='true']")) return;
      if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)) manualScroll();
    });
    document.addEventListener('keyup', event => { if (event.code === 'ShiftRight') rightShift = false; });
    window.addEventListener('blur', () => { rightShift = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) {rightShift = false;emitPosition(session);} else restoreFollow(); });
    window.addEventListener('focus', restoreFollow);
    window.addEventListener('resize', restoreFollow);
    document.addEventListener('fullscreenchange', restoreFollow);
    window.addEventListener("pagehide", () => stop(false));
    sync();
  }
  window.ReadAloud = {
    setContext(repoId, path, mode = "text", disabledReason = "", commentIds = []) { stop(false); context = {repoId,path,mode,disabledReason,commentIds}; sync(); void refreshCache(); },
    stop() { stop(false); },
    pause() { if (!session) return; session.intent=false; session.audio?.pause(); emitPosition(session); sync(); },
    async resumeReference(reference) {
      await start();
      if(reference&&session?.manifest?.generation_id===reference.generation_id&&session.context.repoId===reference.repoId&&session.context.path===reference.path)await seek(reference.seconds||0);
    },
    resumePractice,
  };
  document.addEventListener("DOMContentLoaded", init);
})();
