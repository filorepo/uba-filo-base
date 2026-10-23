/* UIW toolbar and editorial annotations for the existing Markdown editing host. */
(() => {
  'use strict';
  const bar = document.getElementById('editorial-bar');
  const menu = document.getElementById('editorial-menu');
  const dialog = document.getElementById('editorial-comment-dialog');
  const input = document.getElementById('editorial-comment-input');
  const list = document.getElementById('editorial-comments');
  let session = null, selected = null, visible = true, observer = null, drawing = false;
  const barObserver = new ResizeObserver(() => document.body.style.setProperty('--editorial-bar-height', `${bar.offsetHeight}px`));
  barObserver.observe(bar);
  const highlights = ['reviewed', 'needs_review', 'comment'];
  const host = () => session?.mode === 'raw' ? session.rawEditor : session?.preview;
  const url = () => `/api/editorial-marks?repo=${encodeURIComponent(session.repo)}&path=${encodeURIComponent(session.path)}`;
  const key = () => `editorial-${session.repo}-${session.path}`;
  const validText = node => node.parentElement && !node.parentElement.closest('.markdown-inline-remove,[data-concept-ui],[data-reader-ui]');
  function textMap(root) {
    const nodes = []; let text = '';
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: node => validText(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT});
    while (walker.nextNode()) { const node = walker.currentNode, start = text.length; text += node.nodeValue || ''; nodes.push({node,start,end:text.length}); }
    return {nodes,text};
  }
  function offset(map, container, index) {
    if (container.nodeType === Node.TEXT_NODE) { const part = map.nodes.find(x => x.node === container); return part ? part.start + index : null; }
    const range = document.createRange(); range.setStart(container, index); range.setEndAfter(map.nodes.at(-1)?.node || container);
    const first = map.nodes.find(x => range.intersectsNode(x.node));
    return first ? first.start : map.text.length;
  }
  function anchor() {
    const root = host(), sel = window.getSelection();
    if (!root || !sel?.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return null;
    const map = textMap(root), a = offset(map, range.startContainer, range.startOffset), b = offset(map, range.endContainer, range.endOffset);
    if (a == null || b == null || a >= b || !map.text.slice(a,b).trim()) return null;
    return {quote:map.text.slice(a,b),prefix:map.text.slice(Math.max(0,a-40),a),suffix:map.text.slice(b,b+40),range:range.cloneRange()};
  }
  function locate(map, mark) {
    let at = -1, best = -1, bestAt = -1;
    while ((at = map.text.indexOf(mark.quote, at + 1)) !== -1) {
      const before = map.text.slice(Math.max(0,at-mark.prefix.length),at);
      const after = map.text.slice(at+mark.quote.length,at+mark.quote.length+mark.suffix.length);
      const score = (before.endsWith(mark.prefix) ? 2 : 0) + (after.startsWith(mark.suffix) ? 2 : 0);
      if (score > best) { best = score; bestAt = at; if (score === 4) break; }
    }
    return bestAt;
  }
  function rangeFor(map, start, end) {
    const first = map.nodes.find(x => x.end > start), last = [...map.nodes].reverse().find(x => x.start < end);
    if (!first || !last) return null;
    const range = document.createRange(); range.setStart(first.node,Math.max(0,start-first.start)); range.setEnd(last.node,Math.min(last.end-last.start,end-last.start)); return range;
  }
  function clearMarks() { if (CSS.highlights) for (const kind of highlights) CSS.highlights.delete(`editorial-${kind}`); }
  function paint() {
    if (!session || drawing || !CSS.highlights) return;
    drawing = true; clearMarks();
    if (visible) {
      const map = textMap(host());
      for (const kind of highlights) {
        const ranges = [];
        for (const mark of session.editorial.marks.filter(x => x.kind === kind)) {
          const start = locate(map,mark);
          if (start >= 0) { const range = rangeFor(map,start,start+mark.quote.length); if (range) ranges.push(range); }
        }
        CSS.highlights.set(`editorial-${kind}`,new Highlight(...ranges));
      }
    }
    drawing = false;
  }
  function showComments() {
    list.replaceChildren();
    if (!visible || !session) return;
    for (const mark of session.editorial.marks.filter(x => x.kind === 'comment')) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'editorial-comment-chip';
      button.textContent = `${mark.quote.slice(0,50)} — ${mark.comment.slice(0,90)}`;
      button.title = mark.comment;
      button.addEventListener('click',()=>openComment(mark)); list.append(button);
    }
  }
  async function save() {
    const data = session.editorial;
    session.editorialDirty = true;
    const response = await fetch(url(),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({base_revision:data.revision,marks:data.marks})});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudieron guardar las marcas');
    data.revision = result.revision;
    session.editorialDirty = false;
    bar.querySelector('.editorial-status').textContent = '';
  }
  async function add(kind, comment = '') {
    if (!selected || !session) return;
    const data = session.editorial;
    const mark = {id:crypto.randomUUID(),kind,quote:selected.quote,prefix:selected.prefix,suffix:selected.suffix,comment};
    data.marks.push(mark); paint(); showComments(); hideMenu();
    try { await save(); } catch (error) { bar.querySelector('.editorial-status').textContent = error.message; }
  }
  function hideMenu() { menu.hidden = true; menu.querySelector('#editorial-synonym-results').replaceChildren(); }
  function openComment(mark = null) { dialog.hidden = false; dialog.dataset.markId = mark?.id || ''; input.value = mark?.comment || ''; dialog.querySelector('#editorial-comment-delete').hidden = !mark; input.focus(); }
  function format(command) {
    const root = host(); if (!root) return;
    const current = window.getSelection();
    if ((!current?.rangeCount || !root.contains(current.getRangeAt(0).commonAncestorContainer)) && selected?.range && root.contains(selected.range.commonAncestorContainer)) { current.removeAllRanges(); current.addRange(selected.range); }
    root.focus();
    const operations = {bold:['bold'],italic:['italic'],heading:['formatBlock','h2'],quote:['formatBlock','blockquote'],unordered:['insertUnorderedList'],ordered:['insertOrderedList'],link:['createLink','#'],code:['insertHTML',`<code>${window.getSelection()?.toString().replaceAll('&','&amp;').replaceAll('<','&lt;') || 'código'}</code>`]};
    const op = operations[command]; if (!op) return;
    if (session.mode === 'raw') {
      const sel = window.getSelection(), text = sel?.toString() || '';
      const [before,after] = {bold:['**','**'],italic:['*','*'],heading:['## ',''],quote:['> ',''],unordered:['- ',''],ordered:['1. ',''],link:['[','](#)'],code:['`','`']}[command];
      document.execCommand('insertText',false,before+text+after);
    } else document.execCommand(op[0],false,op[1]);
    root.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function mountToolbar() {
    if (!window.React || !window.ReactDOM || !window['@uiw/react-md-editor']) return;
    const React = window.React, Editor = window['@uiw/react-md-editor'].default;
    const commands = [['bold','B','Negrita'],['italic','I','Cursiva'],['heading','H₂','Encabezado'],['quote','❞','Cita'],['unordered','•','Lista'],['ordered','1.','Lista numerada'],['link','↗','Enlace'],['code','</>','Código']].map(([name,label,title])=>({name,keyCommand:name,buttonProps:{'aria-label':title,title},render:()=>React.createElement('button',{type:'button',title,'aria-label':title,onMouseDown:e=>e.preventDefault(),onClick:()=>format(name)},label)}));
    window.ReactDOM.render(React.createElement(Editor,{value:'',commands,extraCommands:[],preview:'edit',visibleDragbar:false,height:36}),bar.querySelector('#editorial-uiw'));
  }
  async function open(next) {
    close(); session = next; visible = next.editorialVisible !== false; document.body.classList.add('markdown-editing'); bar.hidden = false;
    try { if (!next.editorialDirty) { const response = await fetch(url()); const result = await response.json(); if (session !== next) return; if (!response.ok) throw new Error(result.error); next.editorial = result; } }
    catch (error) { next.editorial = {marks:[],revision:null}; bar.querySelector('.editorial-status').textContent = error.message; }
    if (session !== next) return;
    mountToolbar(); paint(); showComments();
    observer = new MutationObserver(()=>requestAnimationFrame(paint)); observer.observe(next.preview,{childList:true,subtree:true,characterData:true}); observer.observe(next.rawEditor,{childList:true,subtree:true,characterData:true});
  }
  function close() { observer?.disconnect(); observer = null; clearMarks(); hideMenu(); dialog.hidden = true; bar.hidden = true; document.body.classList.remove('markdown-editing'); session = null; selected = null; }
  function toggle() { if (!session) return false; visible = !visible; session.editorialVisible = visible; bar.querySelector('#editorial-visibility').setAttribute('aria-pressed',String(visible)); bar.querySelector('#editorial-visibility').textContent = visible ? 'Marcas visibles' : 'Marcas ocultas'; paint(); showComments(); hideMenu(); return true; }
  document.addEventListener('mouseup',ev=>{ if (!session || !visible || ev.target.closest?.('#editorial-bar,#editorial-menu,#editorial-comment-dialog')) return; selected = anchor(); if (!selected) { hideMenu(); return; } const rect = selected.range.getBoundingClientRect(); menu.style.left = `${Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))}px`; menu.style.top = `${Math.min(innerHeight-190,rect.bottom+8)}px`; menu.hidden = false; });
  document.addEventListener('keyup',ev=>{ if (!session || !visible || !ev.key.startsWith('Arrow')) return; selected = anchor(); if (selected) { const rect=selected.range.getBoundingClientRect();menu.style.left=`${Math.max(8,rect.left)}px`;menu.style.top=`${rect.bottom+8}px`;menu.hidden=false; } });
  function dismissMenuOnEdit(ev) {
    const root = host();
    if (!session || !root || !(ev.target === root || root.contains(ev.target))) return;
    hideMenu();
    selected = null;
  }
  // Cover typing, paste, deletion, dictation and IME in either editor surface.
  document.addEventListener('beforeinput', dismissMenuOnEdit, true);
  document.addEventListener('input', dismissMenuOnEdit, true);
  document.addEventListener('compositionstart', dismissMenuOnEdit, true);
  menu.addEventListener('mousedown',ev=>ev.preventDefault());
  menu.addEventListener('click',async ev=>{ const action=ev.target.closest('[data-editorial]')?.dataset.editorial; if (!action) return; if (action === 'reviewed' || action === 'needs_review') await add(action); else if (action === 'comment') openComment(); else if (action === 'synonyms') { const box=menu.querySelector('#editorial-synonym-results'); box.textContent='Buscando…'; try { const response=await fetch('/api/editorial-synonyms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:selected.quote,context:selected.prefix+' […] '+selected.suffix})}); const result=await response.json(); if (!response.ok) throw new Error(result.error); box.replaceChildren(); for (const word of result.synonyms) { const button=document.createElement('button');button.type='button';button.textContent=word;button.addEventListener('click',()=>{const sel=window.getSelection();sel.removeAllRanges();sel.addRange(selected.range);host().focus();document.execCommand('insertText',false,word);host().dispatchEvent(new Event('input',{bubbles:true}));hideMenu();});box.append(button); } if (!result.synonyms.length) box.textContent='Sin alternativas'; } catch(error) { box.textContent=error.message; } } });
  dialog.querySelector('#editorial-comment-cancel').addEventListener('click',()=>dialog.hidden=true);
  document.addEventListener('keydown',ev=>{ if (!dialog.hidden && ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); dialog.hidden = true; } },true);
  dialog.querySelector('#editorial-comment-save').addEventListener('click',async()=>{ const value=input.value.trim();if (!value)return;const id=dialog.dataset.markId;if (!id) await add('comment',value);else {const mark=session.editorial.marks.find(x=>x.id===id);mark.comment=value;showComments();try{await save();}catch(error){bar.querySelector('.editorial-status').textContent=error.message;} }dialog.hidden=true; });
  dialog.querySelector('#editorial-comment-delete').addEventListener('click',async()=>{const mark=session.editorial.marks.find(x=>x.id===dialog.dataset.markId);if(!mark)return;session.editorial.marks=session.editorial.marks.filter(x=>x!==mark);paint();showComments();dialog.hidden=true;try{await save();}catch(error){bar.querySelector('.editorial-status').textContent=error.message;} });
  bar.querySelector('#editorial-visibility').addEventListener('click',toggle);
  window.ViewerEditorial = {open,close,toggle,paint};
})();
