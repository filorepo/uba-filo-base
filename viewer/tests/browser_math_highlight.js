async(page)=>{
 const checks=[];const check=(v,s)=>{if(!v)throw Error(s);checks.push(s);};
 const path='resumenes/gamut_introduccion_a_la_logica/parcial_teorico_2026/guia.md';
 await page.route('**/api/**',r=>['PUT','POST','DELETE'].includes(r.request().method())?r.abort():r.continue());
 try{
 await page.goto('http://127.0.0.1:8765/#/12005/'+path);
 await page.waitForFunction(()=>document.querySelector('.md-ann-math-highlight'));
 const result=await page.evaluate(()=>{
  const m=[...document.querySelectorAll('.md-ann-math-highlight')].find(m=>m.textContent.includes('supuestos'));
  if(!m)return null;
  const h=m.querySelector('.katex-html');
  return {text:m.textContent,internalMarks:h.querySelectorAll('mark.md-ann-highlight').length,accent:h.querySelectorAll('.accent').length,width:m.getBoundingClientRect().width,htmlWidth:h.getBoundingClientRect().width,padding:getComputedStyle(m).padding};
 });
 check(!!result,'existing saved annotation anchors to the real formula');
 check(result.internalMarks===0,'formula glyphs and accent tree remain intact');
 check(result.accent>0,'composed accent is preserved');
 check(result.width>=result.htmlWidth && result.padding==='0px','one continuous marker covers formula and spacing without internal padding');
 return {checks,result};
 }catch(e){return {checks,failure:e.message};}
}
