/* Footnote domains preserve DOM text and annotation offsets. */
(() => {
  'use strict';
  const domain=node=>(node?.nodeType===Node.ELEMENT_NODE?node:node?.parentElement)?.closest('[data-footnote-id]')?.dataset.footnoteId || '';
  function mark(root) {
    if(!root || root.dataset.footnotesReady)return;
    root.dataset.footnotesReady='true';
    // Explicit complete markup takes precedence over legacy number heuristics.
    if(root.querySelector('[data-footnote-id]'))return;
    let segment=[],previous='',sequence=0;
    function process() {
      if(!segment.length)return;
      const starts=segment.map((el,i)=>{
        if(el.matches('[data-footnote-id]'))return -1;
        if(el.tagName!=='P')return -1;
        const first=Array.from(el.childNodes).find(n=>n.textContent.trim());
        return /^[⁰¹²³⁴⁵⁶⁷⁸⁹]+(?:\s|[.,)])/.test(el.textContent.trim()) ||
          (first?.nodeName==='SUP' && /^\d+$/.test(first.textContent.trim())) ? i:-1;
      }).filter(i=>i>=0);
      let start=starts[0],note='';
      const separators=segment.map((n,i)=>n.tagName==='HR'?i:-1).filter(i=>i>=0);
      if(start!==undefined) {
        const before=separators.filter(i=>i<start);
        if(before.length){start=before.at(-1);note=previous;}
      } else if(previous && separators.length) {start=separators.at(-1);note=previous;}
      if(start===undefined){previous='';return;}
      const paged=Boolean(root.querySelector('.ocr-page'));
      for(let i=start;i<segment.length;i++) {
        const el=segment[i];
        if(/^H[1-6]$/.test(el.tagName))break;
        if(starts.includes(i))note='legacy-note-'+(++sequence);
        if(!note || el.tagName==='HR' || el.matches('[data-footnote-id]'))continue;
        if(!paged && !separators.length && !starts.includes(i))continue;
        el.dataset.footnoteId=note;
      }
      previous=paged?note:'';
    }
    for(const el of root.children) {
      if(el.matches('.ocr-page')){process();segment=[];}else segment.push(el);
    }
    process();
  }
  function segments(map,start,end,origin) {
    const out=[];
    for(const entry of map.nodes) {
      if(entry.end<=start)continue;
      if(entry.start>=end)break;
      if(domain(entry.node)!==origin)continue;
      const a=Math.max(start,entry.start),b=Math.min(end,entry.end);
      if(a>=b)continue;
      if(out.length && out.at(-1).end===a)out.at(-1).end=b;
      else out.push({start:a,end:b});
    }
    return out.filter(r=>map.text.slice(r.start,r.end).trim()).map(r=>({...r,quote:map.text.slice(r.start,r.end),prefix:map.text.slice(Math.max(0,r.start-40),r.start),suffix:map.text.slice(r.end,r.end+40)}));
  }
  function begin(root,node) {
    root.querySelectorAll('[data-footnote-selectable]').forEach(el=>delete el.dataset.footnoteSelectable);
    const origin=domain(node);root.dataset.selectionOrigin=origin?'note':'main';
    if(origin)root.querySelectorAll('[data-footnote-id]').forEach(el=>{if(el.dataset.footnoteId===origin)el.dataset.footnoteSelectable='true';});
  }
  window.ViewerFootnotes={mark,domain,segments,begin};
})();
