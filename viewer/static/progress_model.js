/* Pure history ordering/filtering. Null scores remain missing. */
(function(root){
  const date=value=>{const n=Date.parse(value);return Number.isFinite(n)?n:-Infinity;};
  function ordered(rows){return [...rows].sort((a,b)=>{
    const at=date(a.status==='evaluated'?a.answered_at||a.created_at:a.created_at),bt=date(b.status==='evaluated'?b.answered_at||b.created_at:b.created_at);
    if(at!==bt)return bt>at?1:-1;
    const ac=date(a.created_at),bc=date(b.created_at);if(ac!==bc)return bc>ac?1:-1;
    return String(b.id||'').localeCompare(String(a.id||''));
  });}
  function page(rows,index=0,profile='',assistance=''){
    const filtered=ordered(rows.filter(a=>(!profile||(a.profile_id||'unknown')===profile)&&(!assistance||(a.conditions?.assistance||'unknown')===assistance)));
    const pages=Math.max(1,Math.ceil(filtered.length/10)),current=Math.max(0,Math.min(pages-1,index));
    return {items:filtered.slice(current*10,current*10+10),total:filtered.length,pages,index:current};
  }
  const api={ordered,page};if(typeof module==='object')module.exports=api;else root.ProgressModel=api;
})(globalThis);
