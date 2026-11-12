// Isolated component fixture; mock recordings, no paid APIs or personal metadata.
async page => {
  page.setDefaultTimeout(5000);
  const checks=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const origin='http://127.0.0.1:8765';
  const source=Array.from({length:18},(_,i)=>`<p data-p="${i}" style="margin:0;height:100px">Pasaje ${i}: texto de prueba para fijar la posición.</p>`).join('');
  const comments='<section class="comments-summary">'+[0,1,2,3,4,5].map(i=>`<section class="comments-summary-segment" data-ann-id="c${i}"><span class="comments-summary-quote" hidden>Pasaje ${i}: texto de prueba para fijar la posición.</span><div style="height:180px"><p>Comentario ${i} con explicación.</p></div></section>`).join('')+'</section>';
  const recordings=[
    {id:'text',reading_mode:'text',anchor:'Pasaje 1:',page:1,section:'Libro',ordinal:1},
    {id:'comments',reading_mode:'comments',comment_id:'c0',anchor:'Pasaje 0:',page:null,section:'',ordinal:0},
    {id:'legacy-comments',anchor:'Pasaje 2:',page:null,section:'',ordinal:2},
    {id:'legacy-text',anchor:'Pasaje 3:',page:1,section:'Libro',ordinal:3},
  ].map(r=>({...r,complete:true,bytes:256}));
  const html=`<style>:root{--sidebar-w:240px;--bg-main:white;--ink:black;--line:gray}.topbar{position:fixed;inset:0 0 auto;height:60px;z-index:30;background:green}#viewport{position:absolute;inset:0;overflow:auto;padding:60px 0 0 240px}.reader{margin:0 70px}p{margin:0}.conversation-marker{box-sizing:border-box}</style>
    <link rel="stylesheet" href="/conversations_ui.css"><header class="topbar"></header><button id="text-chat-toggle"></button><div id="viewport"><main class="reader"></main></div>
    <script>window.ViewerIcons={icon:()=>'<svg></svg>'};window.ViewerShortcuts={key:()=>null};window.__recordingAudio=[];window.Audio=class{constructor(){this.paused=true;window.__recordingAudio.push(this)}play(){this.paused=false;this.onplaying?.();return Promise.resolve()}pause(){this.paused=true;this.onpause?.()}};</script><script src="/conversations_ui.js"></script>`;
  const legacyKey='uba-viewer-conversation-orb:fixture:markers.md:legacy-text';
  const legacyPosition={docLeft:680,docTop:520,anchorDx:900,anchorDy:900};
  await page.addInitScript(({key,value})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(value));},{key:legacyKey,value:legacyPosition});
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.pathname==='/marker-fixture')return route.fulfill({contentType:'text/html',body:html});
    if(u.pathname==='/api/conversations')return route.fulfill({json:{chats:[],recordings}});
    if(u.pathname.startsWith('/api/'))return route.abort();
    return route.continue();
  });
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  async function view(mode){
    await page.evaluate(({content,mode})=>{
      document.querySelector('.reader').innerHTML=content;document.getElementById('viewport').scrollTop=0;
      document.dispatchEvent(new CustomEvent('viewer:reading-view-changed',{detail:{comments:mode==='comments'}}));
    },{content:mode==='comments'?comments:source,mode});
    await settle();
  }
  const marker=id=>page.locator(`.conversation-marker[data-recording-id="${id}"]`);
  const ids=()=>page.locator('.conversation-marker').evaluateAll(nodes=>nodes.map(n=>n.dataset.recordingId).sort());
  async function drag(id,dx,dy){
    const b=await marker(id).boundingBox();
    await page.mouse.move(b.x+16,b.y+16);await page.mouse.down();await page.mouse.move(b.x+16+dx,b.y+16+dy,{steps:5});await page.mouse.up();await settle();
    return marker(id).evaluate(el=>{const r=el.getBoundingClientRect(),a=el._anchor.getBoundingClientRect();return {x:r.left,y:r.top,dx:r.left-a.left,dy:r.top-a.top};});
  }
  async function start(){
    await page.goto(origin+'/marker-fixture');
    await page.evaluate(content=>{
      const reader=document.querySelector('.reader');reader.innerHTML=content;
      document.dispatchEvent(new CustomEvent('viewer:md-ready',{detail:{repoId:'fixture',path:'markers.md',reader}}));
    },source);
    await page.waitForFunction(()=>document.querySelectorAll('.conversation-marker').length===2);
  }
  try{
    await page.setViewportSize({width:1280,height:900});await start();
    check(JSON.stringify(await ids())===JSON.stringify(['legacy-text','text']),'Source view contains only source recordings, including legacy');
    const legacy=await marker('legacy-text').boundingBox();
    check(Math.abs(legacy.x-680)<2&&Math.abs(legacy.y-520)<2,'Legacy document coordinates are preserved without applying stale relative offsets');
    const moved=await drag('text',85,260);
    check(await marker('text').evaluate(el=>el._anchor.dataset.p==='3'),'Drop anchors to the paragraph at the chosen location, not the recording start');
    await view('comments');
    check(JSON.stringify(await ids())===JSON.stringify(['comments','legacy-comments']),'Mode 8 contains only comments recordings, including legacy captures');
    const cmoved=await drag('comments',55,240);
    check(await marker('comments').evaluate(el=>el._placement.comment_id==='c1'),'Comments position saves the destination comment identity');
    await view('text');
    const restored=await marker('text').boundingBox();
    check(Math.abs(restored.x-moved.x)<2&&Math.abs(restored.y-moved.y)<2,'Switching views restores the exact source drop position');
    await page.evaluate(()=>{document.querySelector('[data-p="0"]').style.height='220px';});await settle();
    let box=await marker('text').boundingBox();
    check(Math.abs(box.y-restored.y-120)<2,'Marker follows its paragraph when preceding content changes height');
    await page.evaluate(()=>document.getElementById('viewport').scrollTop=150);await settle();
    const offset=await marker('text').evaluate(el=>{const r=el.getBoundingClientRect(),a=el._anchor.getBoundingClientRect();return {x:r.left-a.left,y:r.top-a.top};});
    check(Math.abs(offset.x-moved.dx)<2&&Math.abs(offset.y-moved.dy)<2,'Native scrolling preserves the offset from the destination paragraph');
    await page.waitForTimeout(360);
    await marker('text').click();await settle();
    check(await page.evaluate(()=>window.__recordingAudio.length===1&&!window.__recordingAudio[0].paused),'Clicking a moved marker starts playback');
    check(await marker('text').evaluate(el=>el.classList.contains('is-playing')),'Playing event activates marker animation');
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('viewer:reading-view-changed',{detail:{comments:false}})));await settle();
    await page.evaluate(()=>window.__recordingAudio[0].pause());
    check(await marker('text').evaluate(el=>!el.classList.contains('is-playing')),'Pause clears animation on the redrawn marker');
    await marker('text').click();await settle();
    check(await page.evaluate(()=>window.__recordingAudio.length===1&&!window.__recordingAudio[0].paused),'Paused playback resumes the same recording');
    await page.evaluate(()=>window.__recordingAudio[0].onended());
    check(await marker('text').evaluate(el=>!el.classList.contains('is-playing')),'Ended event clears animation');
    check(await marker('text').evaluate(el=>el.classList.contains('is-document-anchored')),'Clicking a moved marker leaves it anchored in the document');
    await page.evaluate(()=>document.getElementById('viewport').scrollTop=600);await settle();
    check(await marker('text').evaluate(el=>el.hidden),'Marker leaves the reading area instead of floating over the header');
    await view('comments');
    box=await marker('comments').boundingBox();
    check(Math.abs(box.x-cmoved.x)<2&&Math.abs(box.y-cmoved.y)<2,'Comments restore their own drop position');
    await start();
    box=await marker('text').boundingBox();
    check(Math.abs(box.x-moved.x)<2&&Math.abs(box.y-moved.y)<2,'Source placement survives a browser reload');
    await view('comments');box=await marker('comments').boundingBox();
    check(Math.abs(box.x-cmoved.x)<2&&Math.abs(box.y-cmoved.y)<2,'Comment placement survives a browser reload');
    await page.evaluate(()=>{document.querySelector('[data-ann-id="c1"]').remove();document.dispatchEvent(new CustomEvent('viewer:reading-view-changed'));});
    check(await marker('comments').count()===0,'Filtering out the destination comment hides its marker without deleting the recording');
    check(await page.evaluate(key=>localStorage.getItem(key),legacyKey)===JSON.stringify(legacyPosition),'Mode changes preserve the original legacy placement record');
    await page.evaluate(()=>{document.dispatchEvent(new CustomEvent('viewer:md-leave'));});
    check(await page.locator('.conversation-marker').count()===0,'Navigation cleans up both marker containers');
    return {checks};
  }catch(e){return {checks,failure:e.stack};}
};
