/* Approximate silent reading time for the currently visible Markdown view. */
(() => {
  'use strict';
  const WORDS_PER_MINUTE = 200;
  let reader = null, words = 0, frame = 0, observer, countTimer = 0, pages = [], totalPages = 0;
  const viewport = document.getElementById('viewport');
  const chips = document.createElement('div');
  chips.className = 'reading-progress-chips';
  chips.hidden = true;
  chips.innerHTML = `<span class="reading-progress-indicator reading-time-indicator" data-reading-time aria-label="Tiempo de lectura restante"><span class="reading-stopwatch" aria-hidden="true"><span data-reading-minutes></span></span></span><span class="reading-progress-indicator" data-reading-completion aria-label="Progreso de lectura"><span class="reading-completion-disc" aria-hidden="true"><span data-reading-percent></span></span></span><span class="reading-progress-indicator" data-reading-pages aria-label="Página actual y total"><span class="reading-page-disc"><span data-reading-page-label>pag. <span data-reading-page-current></span> / <span data-reading-page-total></span></span></span></span>`;
  const zen = chips.cloneNode(true);
  zen.classList.add('reading-progress-zen');
  document.querySelector('.main').append(zen);

  function placeInline() {
    const crumb = document.querySelector('.crumb');
    const documentTitle = crumb?.querySelector('.crumb-document');
    if (!crumb || !documentTitle) return false;
    if (chips.parentElement !== crumb || chips.nextElementSibling !== documentTitle) crumb.insertBefore(chips, documentTitle);
    return true;
  }

  function countWords() {
    if (!reader) return;
    pages = [...reader.querySelectorAll('.ocr-page')].map(el => {
      const label = el.querySelector('strong') || el;
      const match = label.textContent.trim().match(/^(?:pag\.?\s*|pág\.?\s*)?(\d+)$/i);
      return {el, number:match ? Number(match[1]) : NaN};
    }).filter(p=>Number.isFinite(p.number));
    totalPages = pages.reduce((max,p)=>Math.max(max,p.number),0);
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
    const compactDuration = hours ? `${hours}:${String(remainingMinutes).padStart(2, '0')}` : `${minutes}m`;
    const top = viewport.getBoundingClientRect().top + 32;
    let current = pages[0]?.number;
    let low=0, high=pages.length-1;
    while(low<=high){const mid=(low+high)>>1;if(pages[mid].el.getBoundingClientRect().top<=top){current=pages[mid].number;low=mid+1;}else high=mid-1;}
    if (pages.length && fraction === 1) current = pages.at(-1).number;
    const total = totalPages;
    for (const el of [chips, zen]) {
      el.querySelector('[data-reading-pages]').hidden = !total;
      el.querySelector('[data-reading-page-current]').textContent = total ? current : '—';
      el.querySelector('[data-reading-page-total]').textContent = total || '—';
      el.querySelector('[data-reading-pages]').setAttribute('aria-label', total ? `Página ${current} de ${total}` : 'Documento sin numeración de páginas');
      el.hidden = false;
      el.querySelector('[data-reading-minutes]').textContent = compactDuration;
      el.querySelector('[data-reading-percent]').textContent = `${percent}%`;
      el.querySelector('.reading-completion-disc').classList.toggle('is-complete', percent === 100);
      el.querySelector('[data-reading-completion]').style.setProperty('--reading-progress', `${percent}%`);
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
