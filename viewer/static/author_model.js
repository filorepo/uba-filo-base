/* Pure Unicode matching. Offsets always refer to original UTF-16 text. */
(function(root){
  'use strict';
  function normalize(text){
    let normalized='',offset=0;const starts=[],ends=[];
    for(const char of text){
      const value=char.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
      if(!value && ends.length)ends[ends.length-1]=offset+char.length;
      for(let i=0;i<value.length;i++){starts.push(offset);ends.push(offset+char.length);}
      normalized+=value;offset+=char.length;
    }
    return {text:normalized,starts,ends};
  }
  const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function compile(cards){
    const aliases=new Map(),ambiguous=new Set();
    cards.filter(a=>a.review_status==='reviewed').forEach(card=>{
      [card.name,...card.aliases].forEach(alias=>{
        const key=normalize(alias).text;
        if(aliases.has(key)&&aliases.get(key)!==card.id)ambiguous.add(key);
        else aliases.set(key,card.id);
      });
    });
    ambiguous.forEach(key=>aliases.delete(key));
    if(!aliases.size)return () => [];
    const pattern=new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...aliases.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|')})(?![\\p{L}\\p{N}_])`,'gu');
    return text => {
      const mapped=normalize(text);
      return [...mapped.text.matchAll(pattern)].map(match=>({id:aliases.get(match[0]),start:mapped.starts[match.index],end:mapped.ends[match.index+match[0].length-1]}));
    };
  }
  function find(text,cards){return compile(cards)(text);}
  const api={normalize,find,compile};root.AuthorModel=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
