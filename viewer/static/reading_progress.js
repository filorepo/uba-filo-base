/* Approximate silent reading time for the currently visible Markdown view. */
(() => {
  'use strict';
  const WORDS_PER_MINUTE = 200;
  let reader = null, words = 0, frame = 0, observer, countTimer = 0;
  const viewport = document.getElementById('viewport');
  const chips = document.createElement('div');
  chips.className = 'reading-progress-chips';
  chips.hidden = true;
  chips.innerHTML = `<span class="reading-progress-chip" data-reading-time aria-label="Tiempo de lectura restante">${window.ViewerIcons.icon("calendar-check")}<span data-reading-minutes></span></span><span class="reading-progress-chip" data-reading-completion aria-label="Progreso de lectura">${window.ViewerIcons.icon("check-circle")}<span data-reading-percent></span></span>`;
  const zen = chips.cloneNode(true);
  zen.classList.add('reading-progress-zen');
  document.querySelector('.main').append(zen);

  function placeInline() {
    const title = document.querySelector('.crumb-document');
    if (!title) return false;
    if (chips.parentElement !== title) title.append(chips);
    return true;
  }

  function countWords() {
    if (!reader) return;
    const walker = document.createTreeWalker(reader, NodeFilter.SHOW_TEXT);
    let text = '';
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (parent?.closest('script,style,button,textarea,input,.ocr-page,.katex-html,[aria-hidden="true"],[data-concept-ui],[data-reader-ui]:not([data-reader-ui="comments"])')) continue;
      text += ' ' + walker.currentNode.data;
    }
    words = (text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || []).length;
  }

  function update() {
    frame = 0;
    if (!reader?.isConnected || !placeInline()) { chips.hidden = zen.hidden = true; return; }
    const extent = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    const fraction = extent ? (extent - viewport.scrollTop <= 1 ? 1 : Math.max(0, Math.min(1, viewport.scrollTop / extent))) : 0;
    const percent = Math.floor(fraction * 100);
    const minutes = Math.ceil(words * (1 - fraction) / WORDS_PER_MINUTE);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    const duration = hours ? `${hours} h${remainingMinutes ? ` ${remainingMinutes} min` : ''}` : `${minutes} min`;
    for (const el of [chips, zen]) {
      el.hidden = false;
      el.querySelector('[data-reading-minutes]').textContent = `≈ ${duration}`;
      el.querySelector('[data-reading-percent]').textContent = `${percent}%`;
      el.querySelector('[data-reading-time]').setAttribute('aria-label', `Tiempo de lectura restante: aproximadamente ${duration}`);
      el.querySelector('[data-reading-completion]').setAttribute('aria-label', `Progreso de lectura: ${percent}%`);
      el.title = `Lectura estimada a ${WORDS_PER_MINUTE} palabras/minuto. Progreso según posición en la página.`;
    }
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  function mount(next) {
    observer?.disconnect();
    clearTimeout(countTimer);
    reader = next;
    if (!reader) chips.hidden = true;
    placeInline();
    countWords();
    if (reader) {
      observer = new MutationObserver(records => {
        const relevant = records.some(record => {
          const element = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
          return !element?.closest('[data-concept-ui],[data-reader-ui]:not([data-reader-ui="comments"])');
        });
        if (!relevant) return;
        // Coalesce async author/annotation updates instead of repeatedly counting
        // every word in a book while its marks are being installed.
        clearTimeout(countTimer);
        countTimer = setTimeout(() => { countWords(); schedule(); }, 200);
      });
      observer.observe(reader, {childList:true, subtree:true, characterData:true});
    }
    schedule();
  }
  document.addEventListener('viewer:md-ready', e => mount(e.detail.reader));
  document.addEventListener('viewer:md-leave', () => mount(null));
  document.addEventListener('viewer:reading-view-changed', e => mount(e.detail.reader));
  viewport.addEventListener('scroll', schedule, {passive:true});
  new ResizeObserver(schedule).observe(viewport);
  document.addEventListener('fullscreenchange', schedule);
})();
