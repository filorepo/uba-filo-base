// Hermetic regression: Discuss in mode 8 must retain the selected comment parent.
async (page) => {
  const checks=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const origin='http://127.0.0.1:8765';
  const source='Pasaje original de la fuente.';
  const parent={id:'parent',type:'comment',quote:source,prefix:'',suffix:'',group_id:'group',title:'Lectura',tags:[],order:0,pinned:false,comment:'> Cita inicial.\n\nPrimer párrafo explicativo.\n\nSegundo párrafo explicativo.'};
  let annotations=[parent],revision='fixture';
  const route=async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.pathname==='/api/file'&&url.searchParams.get('path')==='discuss-comment.md')return route.fulfill({json:{content:'# Prueba\n\n'+source}});
    if(url.pathname==='/api/annotations'&&url.searchParams.get('path')==='discuss-comment.md'){
      if(request.method()==='PUT'){const body=request.postDataJSON();annotations=body.annotations;revision='saved';}
      return route.fulfill({json:{version:2,revision,annotations}});
    }
    if(url.pathname==='/api/conversations')return route.fulfill({json:{version:1,chats:[],recordings:[]}});
    if(['POST','PUT','DELETE'].includes(request.method()))return route.abort();
    return route.continue();
  };
  await page.route('**/api/**',route);
  try{
    await page.goto(origin+'/?fixture='+Date.now()+'#/12001/discuss-comment.md');
    await page.waitForFunction(()=>!document.getElementById('comments-view-toggle').disabled);
    await page.locator('#comments-view-toggle').click();
    const context=await page.evaluate(async()=>{
      const original=window.ViewerTextChat.askSelection;
      let captured=null;
      window.ViewerTextChat.askSelection=value=>{captured=value;};
      const body=document.querySelector('.comments-summary-segment[data-ann-id="parent"] > div');
      const first=body.querySelector('blockquote p').firstChild;
      const last=[...body.querySelectorAll('p')].at(-1).firstChild;
      const range=document.createRange();range.setStart(first,0);range.setEnd(last,last.data.length);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
      await new Promise(resolve=>setTimeout(resolve,20));
      document.getElementById('ann-discuss').click();
      window.ViewerTextChat.askSelection=original;
      return captured;
    });
    check(context?.parent_id==='parent','Discuss preserves the selected comment parent');
    check(context.text.includes('Cita inicial.')&&context.text.includes('Segundo párrafo explicativo.'),'Selection may cross a blockquote and multiple paragraphs');
    await page.evaluate(context=>window.ViewerAnnotations.addConversationComment({repo:'12001',path:'discuss-comment.md',quote:context.text,prefix:context.prefix,suffix:context.suffix,parent_id:context.parent_id,comment:'Respuesta persistida desde el chat.'}),context);
    check(annotations.some(item=>item.parent_id==='parent'&&item.comment==='Respuesta persistida desde el chat.'),'Chat answer is persisted and rendered as a nested comment on the selected passage');
    return {checks};
  }catch(error){return {checks,failure:error.message};}
  finally{await page.unroute('**/api/**',route);}
}
