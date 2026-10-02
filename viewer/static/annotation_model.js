/* Pure annotation operations; DOM and network belong to annotations.js. */
(function (root) {
  'use strict';
  function locate(text, ann) {
    if (!ann.quote) return null;
    const hits = []; let from = 0;
    while (from <= text.length) {
      const i = text.indexOf(ann.quote, from); if (i < 0) break;
      const before = text.slice(Math.max(0, i - (ann.prefix || '').length), i);
      const after = text.slice(i + ann.quote.length, i + ann.quote.length + (ann.suffix || '').length);
      const score = (ann.prefix && before === ann.prefix ? 3 : ann.prefix && before.endsWith(ann.prefix.slice(-16)) ? 1 : 0)
        + (ann.suffix && after === ann.suffix ? 3 : ann.suffix && after.startsWith(ann.suffix.slice(0,16)) ? 1 : 0);
      hits.push({i, score}); from = i + 1;
    }
    hits.sort((a,b) => b.score - a.score);
    return !hits.length || (hits.length > 1 && hits[0].score === hits[1].score) ? null : hits[0].i;
  }
  function anchor(text, start, end) {
    return {quote:text.slice(start,end),prefix:text.slice(Math.max(0,start-40),start),suffix:text.slice(end,end+40)};
  }
  function affected(text, annotations, start, end) {
    return annotations.filter(a => {const i=locate(text,a); return a.type==='highlight' && i!==null && i<end && i+a.quote.length>start;});
  }
  function subtract(text, annotations, start, end, uid, now) {
    return annotations.flatMap(a => {
      if (a.type !== 'highlight') return [a];
      const i=locate(text,a), j=i===null ? null : i+a.quote.length;
      if (i===null || i>=end || j<=start) return [a];
      const spans=[[i,Math.min(j,start)],[Math.max(i,end),j]].filter(([x,y])=>x<y);
      return spans.map(([x,y],n)=>({...a,...anchor(text,x,y),id:n?uid():a.id,...(n?{parent_id:a.id}:{}),updated:now}));
    });
  }
  function ordered(text, annotations) {
    return annotations.filter(a=>a.type==='comment').map(ann=>({ann,offset:locate(text,ann)??Infinity})).sort((a,b)=>
      Number(Boolean(b.ann.pinned))-Number(Boolean(a.ann.pinned)) || a.offset-b.offset || (a.ann.order||0)-(b.ann.order||0)
      || String(a.ann.created||'').localeCompare(String(b.ann.created||'')) || a.ann.id.localeCompare(b.ann.id));
  }
  const api={locate,anchor,affected,subtract,ordered};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  root.AnnotationModel=api;
})(typeof window==='undefined'?globalThis:window);
