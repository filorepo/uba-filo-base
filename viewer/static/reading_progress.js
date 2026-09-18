/* Approximate silent reading time for the currently visible Markdown view. */
(() => {
  'use strict';
  const WORDS_PER_MINUTE = 200;
  let reader = null, words = 0, frame = 0, observer;
  const viewport = document.getElementById('viewport');
  const chips = document.createElement('div');
  chips.className = 'reading-progress-chips';
  chips.hidden = true;
  chips.innerHTML = '<span class="reading-progress-chip" data-reading-minutes></span><span class="reading-progress-chip" data-reading-percent></span>';
  const zen = chips.cloneNode(true);
  zen.classList.add('reading-progress-zen');
  document.querySelector('.topbar').insertBefore(chips, document.querySelector('.topbar-actions'));
  document.querySelector('.main').append(zen);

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
    if (!reader?.isConnected) { chips.hidden = zen.hidden = true; return; }
    const extent = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    const fraction = extent ? (extent - viewport.scrollTop <= 1 ? 1 : Math.max(0, Math.min(1, viewport.scrollTop / extent))) : 0;
    const percent = Math.floor(fraction * 100);
    const minutes = Math.ceil(words * (1 - fraction) / WORDS_PER_MINUTE);
    const remainingMinutes = minutes > 60 ? minutes % 60 : minutes;
    const duration = `${minutes > 60 ? `${Math.floor(minutes / 60)} hs ` : ''}${remainingMinutes} ${remainingMinutes === 1 ? 'minuto' : 'minutos'}`;
    for (const el of [chips, zen]) {
      el.hidden = false;
      el.querySelector('[data-reading-minutes]').textContent = `≈ ${duration} restantes`;
      el.querySelector('[data-reading-percent]').textContent = `${percent}%`;
      el.title = `Lectura estimada a ${WORDS_PER_MINUTE} palabras/minuto. Progreso según posición en la página.`;
    }
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  function mount(next) {
    observer?.disconnect();
    reader = next;
    countWords();
    if (reader) {
      observer = new MutationObserver(() => { countWords(); schedule(); });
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
