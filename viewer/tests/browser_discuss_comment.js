// Hermetic regression: Discuss in mode 8 must retain the selected comment parent.
async (page) => {
  const checks=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const origin='http://127.0.0.1:8765';
  const source='Pasaje original de la fuente.';
  const parent={id:'parent',type:'comment',quote:source,prefix:'',suffix:'',group_id:'group',title:'Lectura',tags:[],order:0,pinned:false,comment:'> Cita inicial.\n\nPrimer párrafo explicativo.\n\nSegundo párrafo explicativo.'};
  let annotations=[parent],revision='fixture';
  await page.addInitScript(()=>localStorage.removeItem('uba-text-chat-width'));
  const route=async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.pathname==='/api/file'&&url.searchParams.get('path')==='discuss-comment.md')return route.fulfill({json:{content:'# Prueba\n\n'+source}});
    if(url.pathname==='/api/annotations'&&url.searchParams.get('path')==='discuss-comment.md'){
      if(request.method()==='PUT'){const body=request.postDataJSON();annotations=body.annotations;revision='saved';}
      return route.fulfill({json:{version:2,revision,annotations}});
    }
    if(url.pathname==='/api/conversations')return route.fulfill({json:{version:1,chats:[{id:'chat-1',title:'Chat de prueba',messages:[{role:'user',text:'¿Qué sostiene?'},{role:'assistant',text:'La respuesta se puede seleccionar.'}]}],recordings:[]}});
    if(['POST','PUT','DELETE'].includes(request.method()))return route.abort();
    return route.continue();
  };
  await page.route('**/api/**',route);
  try{
    await page.goto(origin+'/?fixture='+Date.now()+'#/12001/discuss-comment.md');
    await page.waitForFunction(()=>!document.getElementById('comments-view-toggle').disabled);
    await page.locator('#text-chat-toggle').click();
    const answer=page.locator('.text-chat-answer .text-chat-message');
    await answer.waitFor({state:'visible'});
    check(await answer.evaluate(node=>getComputedStyle(node).cursor==='text'&&getComputedStyle(node).userSelect==='text'),'Chat responses expose native text selection on hover');
    check(await answer.evaluate(node=>{const range=document.createRange();range.selectNodeContents(node);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);const text=selection.toString();selection.removeAllRanges();return text==='La respuesta se puede seleccionar.';}),'Chat response text remains selectable');
    await page.waitForTimeout(400); // Allow the opening transform to finish before dragging.
    check(await page.locator('#text-chat').evaluate(node=>Math.abs(node.getBoundingClientRect().height-innerHeight)<2),'Chat uses the full viewport height');
    check(await page.locator('#text-chat').evaluate(node=>Math.abs(node.getBoundingClientRect().width-Math.min(innerWidth,2*parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w'))))<2),'Default chat width doubles the sidebar width');
    check(await answer.evaluate(node=>parseFloat(getComputedStyle(node).fontSize)>=16),'Chat responses use readable text size');
    const handle=page.locator('#text-chat-resize'),before=await page.locator('#text-chat').evaluate(node=>node.getBoundingClientRect().width),box=await handle.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+180,box.y+box.height/2);await page.mouse.up();
    const resized=await page.locator('#text-chat').evaluate(node=>node.getBoundingClientRect().width);
    check(resized>before+150&&await page.evaluate(()=>Number(localStorage.getItem('uba-text-chat-width'))>0),'Dragging the right edge resizes and remembers the chat width');
    await handle.focus();await page.keyboard.press('ArrowLeft');
    check(await page.locator('#text-chat').evaluate((node,width)=>node.getBoundingClientRect().width<width,resized),'Resize handle supports keyboard compaction');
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
    await page.evaluate(context=>window.ViewerTextChat.askSelection(context),context);
    const excerpt=page.locator('#text-chat-selection');
    check(await excerpt.isVisible()&&await excerpt.evaluate(node=>node.open),'Discuss opens a dedicated visible selection preview');
    check(await excerpt.locator('blockquote').textContent()===context.text,'Preview preserves the complete selected passage');
    check(await page.locator('#text-chat-input').inputValue()==='','Discuss leaves the composer empty while retaining the selected context');
    check(await page.locator('#text-chat-send').isVisible(),'Composer exposes an explicit send button');
    await page.setViewportSize({width:390,height:720});
    check(await excerpt.evaluate(node=>node.getBoundingClientRect().right<=innerWidth),'Selection preview fits a mobile viewport');
    check(await page.locator('#text-chat-input').evaluate(node=>node.getBoundingClientRect().bottom<=innerHeight),'Composer remains inside the mobile viewport');
    await page.evaluate(context=>window.ViewerAnnotations.addConversationComment({repo:'12001',path:'discuss-comment.md',quote:context.text,prefix:context.prefix,suffix:context.suffix,parent_id:context.parent_id,comment:'Respuesta persistida desde el chat.'}),context);
    check(annotations.some(item=>item.parent_id==='parent'&&item.comment==='Respuesta persistida desde el chat.'),'Chat answer is persisted and rendered as a nested comment on the selected passage');
    return {checks};
  }catch(error){return {checks,failure:error.message};}
  finally{await page.unroute('**/api/**',route);}
}
