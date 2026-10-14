/* Derived author appearances. Never stored in document annotations. */
(() => {
  'use strict';
  let context=null,index=[],epoch=0,blockedUntil=0;
  let matchAuthors=()=>[];
  const exclusions='script,style,pre,code,.katex,math,svg,button,input,textarea,select,.ocr-page,[data-reader-ui],[data-concept-ui]';
  const isCommentBody=element=>context?.comments&&element.closest('.comments-summary-segment > div');
  function unwrap(reader){reader.querySelectorAll('span.syn-author').forEach(span=>{span.replaceWith(...span.childNodes);});}
  function apply(){
    const reader=context?.reader;if(!reader?.isConnected)return;
    if(!/^(bibliografia|resumenes|evaluar)\//.test(context.path||'')&&!/^cursada\/.+\/.+\.md$/.test(context.path||'')){unwrap(reader);reader.querySelector('.reader-authors')?.remove();return;}
    unwrap(reader);
    const roots=context.comments
      ? [...reader.querySelectorAll('.comments-summary-segment > div')]
      : [reader];
    const blocks=new Map();
    const walkers=roots.map(root=>document.createTreeWalker(root,NodeFilter.SHOW_TEXT));
    for(const walker of walkers) while(walker.nextNode()){
      const node=walker.currentNode,parent=node.parentElement;if(!parent)continue;
      const block=parent.closest('p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,dt,dd') || reader;
      if(!blocks.has(block))blocks.set(block,{text:'',nodes:[]});const map=blocks.get(block);
      if(parent.closest(exclusions)&&!isCommentBody(parent)){map.text+='\0';continue;}
      map.nodes.push({node,start:map.text.length,end:map.text.length+node.length,linked:Boolean(parent.closest('a'))});map.text+=node.data;
    }
    const mentioned=new Set();
    for(const map of blocks.values()){
      const formulas=[...map.text.matchAll(/\$\$[\s\S]*?\$\$|\$(?:\\.|[^$])*?\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g)].map(m=>[m.index,m.index+m[0].length]);
      const matches=matchAuthors(map.text).filter(m=>!formulas.some(([start,end])=>m.start<end&&m.end>start));
      matches.forEach(match=>mentioned.add(match.id));
      for(const match of matches.reverse()){
        const entries=map.nodes.filter(n=>n.start<match.end&&n.end>match.start);
        if(entries.some(n=>n.linked))continue;
        for(const entry of entries.reverse()){
          const node=entry.node,start=Math.max(0,match.start-entry.start),end=Math.min(node.length,match.end-entry.start);
          if(!node.parentNode||start>=end)continue;
          if(end<node.length)node.splitText(end);const selected=start?node.splitText(start):node;
          const span=document.createElement('span');span.className='syn-author';span.dataset.authorId=match.id;span.title='Autor · '+(index.find(a=>a.id===match.id)?.name || match.id);
          selected.before(span);span.append(selected);
        }
      }
    }
    let nav=reader.querySelector(':scope > .reader-authors');const ids=[...mentioned].sort().join(',');
    window.CarreraReference?.follow(reader);
    if(context.comments){nav?.remove();return;}
    if(nav?.dataset.ids===ids)return;
    nav?.remove();if(!mentioned.size)return;
    nav=document.createElement('details');nav.className='reader-authors';nav.dataset.readerUi='authors';nav.dataset.ids=ids;
    const summary=document.createElement('summary');summary.textContent=`Autores mencionados (${mentioned.size})`;nav.append(summary);
    index.filter(a=>mentioned.has(a.id)).forEach(author=>{const button=document.createElement('button');button.type='button';button.dataset.authorTrigger=author.id;button.textContent='Autor · '+author.name;button.addEventListener('click',()=>window.AuthorsUI.openPopup(author.id,button,true));nav.append(button);});
    reader.append(nav);
  }
  async function refresh(){const generation=++epoch;
    try {const response=await fetch('/api/authors');if(!response.ok)throw Error('No se pudo cargar el catálogo de autores');const data=await response.json();if(generation!==epoch)return;
      const signature=rows=>JSON.stringify(rows.map(a=>[a.id,a.name,a.aliases,a.review_status]));const changed=signature(data.items)!==signature(index);index=data.items;if(changed)matchAuthors=window.AuthorModel.compile(index);context?.reader.querySelector('.authors-status')?.remove();
      if(changed||!context?.reader.querySelector('.syn-author'))apply();
    }catch(error){if(context?.reader){let status=context.reader.querySelector('.authors-status');if(!status){status=document.createElement('p');status.className='authors-status';status.dataset.readerUi='authors-status';context.reader.prepend(status);}status.textContent=error.message;}}
  }
  function activate(mark,explicit=false){
    if(!window.AnnPopups?.isEnabled()||!context?.reader.contains(mark)||(!explicit&&performance.now()<blockedUntil))return;
    if(context.reader.classList.contains('concept-mode')&&mark.closest('.md-ann-concept'))return;
    const personal=mark.closest('mark.md-ann-comment');
    if(personal){
      if(!explicit)return;
      window.PersonalComments.openFor(personal);
      const target=document.getElementById('ann-hover-body'),button=document.createElement('button');button.type='button';button.className='author-in-personal';button.textContent='Autor · '+(index.find(a=>a.id===mark.dataset.authorId)?.name || mark.dataset.authorId);button.addEventListener('click',()=>window.AuthorsUI.openPopup(mark.dataset.authorId,mark,true));target.prepend(button);
    } else window.AuthorsUI.openPopup(mark.dataset.authorId,mark,explicit);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.addEventListener('viewer:md-ready',event=>{context={...event.detail,comments:false};refresh();});
    document.addEventListener('viewer:md-leave',()=>{context=null;epoch++;});
    document.addEventListener('viewer:annotations-ready',event=>{if(context?.reader===event.detail.reader)apply();});
    document.addEventListener('viewer:reading-view-changed',event=>{if(context?.reader===event.detail.reader){if(typeof event.detail.comments==='boolean')context.comments=event.detail.comments;apply();if(context.comments)window.AuthorsUI.closePopup();}});
    document.addEventListener('viewer:authors-changed',refresh);
    document.addEventListener('mouseover',event=>{const mark=event.target.closest?.('.syn-author');if(mark)activate(mark);});
    document.addEventListener('click',event=>{const mark=event.target.closest?.('.syn-author');if(!mark||event.target.closest('[data-reader-ui]')&&!isCommentBody(mark)||window.getSelection()?.isCollapsed===false)return;event.preventDefault();event.stopImmediatePropagation();activate(mark,true);},true);
    document.getElementById('viewport').addEventListener('scroll',()=>{blockedUntil=performance.now()+180;},{passive:true});
  });
  window.SyntheticAuthors={refresh,apply};
})();
