/* Small, navigable overview of the rendered review; no editable DOM mutations. */
(() => {
  'use strict';
  function mount(session,reader,host) {
    const viewport=session.shell.parentElement;
    const canvas=document.createElement('canvas');canvas.className='markdown-minimap-canvas';
    canvas.tabIndex=0;canvas.setAttribute('role','button');canvas.setAttribute('aria-label','Minimapa del texto; clic para navegar');
    const visible=document.createElement('div');visible.className='markdown-minimap-visible';visible.setAttribute('aria-hidden','true');
    host.append(canvas,visible);
    let frame=0,closed=false,drag=null;
    function indicator(){
      if(closed||!reader.isConnected)return;
      const rect=reader.getBoundingClientRect(),port=viewport.getBoundingClientRect();
      const height=canvas.clientHeight,total=Math.max(1,rect.height);
      const top=Math.max(0,Math.min(total,port.top-rect.top));
      const bottom=Math.max(top,Math.min(total,port.bottom-rect.top));
      visible.style.top=`${top/total*height}px`;
      visible.style.height=`${Math.max(5,(bottom-top)/total*height)}px`;
    }
    function paint(){
      frame=0;if(closed||!reader.isConnected)return;
      const rect=reader.getBoundingClientRect(),width=host.clientWidth;
      if(!width||!rect.width||!rect.height)return;
      const height=Math.max(80,Math.min(viewport.clientHeight-40,rect.height*width/rect.width));
      const ratio=Math.min(devicePixelRatio||1,2);
      canvas.style.height=`${height}px`;canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
      const ctx=canvas.getContext('2d'),sx=width/rect.width,sy=height/rect.height;
      ctx.setTransform(ratio*sx,0,0,ratio*sy,0,0);ctx.clearRect(0,0,rect.width,rect.height);
      const lines=new Map();
      for(const mark of reader.querySelectorAll('.markdown-inline-add,.markdown-inline-remove')){
        const range=document.createRange();range.selectNodeContents(mark);
        for(const box of range.getClientRects()){
          const top=box.top-rect.top,key=Math.round(top);
          const line=lines.get(key)||{top,height:box.height,added:false,removed:false};
          line[mark.classList.contains('markdown-inline-add')?'added':'removed']=true;lines.set(key,line);
        }
      }
      for(const line of lines.values()){
        // Color the entire affected visual line and keep a solid edge marker.
        ctx.fillStyle=line.added?'rgba(124,255,0,.46)':'rgba(248,81,73,.36)';
        ctx.fillRect(0,line.top,rect.width,Math.max(line.height,2/sy));
        ctx.fillStyle=line.added?'#7cff00':'#f85149';ctx.fillRect(rect.width-4/sx,line.top,4/sx,Math.max(line.height,2/sy));
        if(line.added&&line.removed){ctx.fillStyle='#f85149';ctx.fillRect(0,line.top,3/sx,Math.max(line.height,2/sy));}
      }
      const walker=document.createTreeWalker(reader,NodeFilter.SHOW_TEXT);let node;
      while(node=walker.nextNode()){
        if(!node.nodeValue.trim())continue;
        const range=document.createRange();range.selectNodeContents(node);
        const boxes=Array.from(range.getClientRects()).filter(box=>box.width>0&&box.height>0);
        const total=boxes.reduce((n,box)=>n+box.width,0);if(!total)continue;
        const style=getComputedStyle(node.parentElement),text=node.nodeValue;
        ctx.font=style.font||`${style.fontSize} ${style.fontFamily}`;
        const changeText=node.parentElement?.closest('.markdown-inline-add,.markdown-inline-remove');
        ctx.fillStyle=document.body.dataset.theme==='dark'?style.color:'#f5f7fa';let cursor=0;
        for(let index=0;index<boxes.length;index++){
          const box=boxes[index],end=index===boxes.length-1?text.length:Math.min(text.length,cursor+Math.round(text.length*box.width/total));
          const piece=text.slice(cursor,end).replaceAll('\n',' ');cursor=end;
          ctx.fillText(piece,box.left-rect.left,box.bottom-rect.top-parseFloat(style.fontSize)*.18,box.width);
        }
      }
      canvas.dataset.changedLines=String(lines.size);
      canvas.setAttribute('aria-label',`Minimapa del texto: ${lines.size} líneas con cambios. Clic, arrastre o flechas para navegar`);
      indicator();
    }
    function resize(){if(!frame&&!closed)frame=requestAnimationFrame(paint);}
    function jump(fraction){
      const rect=reader.getBoundingClientRect(),port=viewport.getBoundingClientRect();
      viewport.scrollTop+=rect.top-port.top+Math.max(0,Math.min(1,fraction))*rect.height-viewport.clientHeight/2;
      indicator();
    }
    function overIndicator(event){
      const rect=visible.getBoundingClientRect();return event.clientY>=rect.top&&event.clientY<=rect.bottom;
    }
    function down(event){
      if(closed||event.button!==0||event.isPrimary===false||drag)return;
      event.preventDefault();canvas.focus({preventScroll:true});
      // Grabbing the visible passage must preserve the point under the pointer.
      // Clicking elsewhere first centers that passage, then allows dragging it.
      if(!overIndicator(event)){
        const rect=canvas.getBoundingClientRect();jump((event.clientY-rect.top)/rect.height);
      }
      drag={id:event.pointerId,y:event.clientY,scroll:viewport.scrollTop,scale:reader.getBoundingClientRect().height/Math.max(1,canvas.clientHeight)};
      canvas.setPointerCapture(event.pointerId);canvas.style.cursor='grabbing';host.classList.add('is-dragging');
    }
    function move(event){
      if(!drag){canvas.style.cursor=overIndicator(event)?'grab':'pointer';return;}
      if(event.pointerId!==drag.id)return;
      event.preventDefault();
      viewport.scrollTop=drag.scroll+(event.clientY-drag.y)*drag.scale;
      indicator();
    }
    function end(event){
      if(!drag||(event&&event.pointerId!==drag.id))return;
      const id=drag.id;drag=null;host.classList.remove('is-dragging');canvas.style.cursor='grab';
      if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
      if(session.reviewAfterDrag&&!closed){session.reviewAfterDrag=false;window.ViewerMarkdownReview.schedule(session);}
    }
    function key(event){
      if(!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End','Enter',' '].includes(event.key))return;
      event.preventDefault();
      if(event.key==='Home')jump(0);
      else if(event.key==='End')jump(1);
      else if(event.key==='Enter'||event.key===' ')jump(.5);
      else viewport.scrollTop+=(event.key.endsWith('Up')?-1:1)*(event.key.startsWith('Page')?viewport.clientHeight*.8:60);
    }
    const observer=new ResizeObserver(resize);observer.observe(reader);observer.observe(viewport);
    viewport.addEventListener('scroll',indicator,{passive:true});
    window.addEventListener('resize',resize);
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);
    canvas.addEventListener('keydown',key);resize();
    return ()=>{end();closed=true;cancelAnimationFrame(frame);observer.disconnect();viewport.removeEventListener('scroll',indicator);window.removeEventListener('resize',resize);
      canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',end);canvas.removeEventListener('pointercancel',end);canvas.removeEventListener('lostpointercapture',end);canvas.removeEventListener('keydown',key);
    };
  }
  window.ViewerMarkdownMinimap={mount};
})();
