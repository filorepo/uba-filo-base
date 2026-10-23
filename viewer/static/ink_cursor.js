/* Cursor trail adapted from the Ink Cursor CodePen, without external libraries. */
(() => {
  'use strict';
  const finePointer=matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  if(!finePointer.matches||reducedMotion.matches)return;

  const cursor=document.createElement('div');
  cursor.className='ink-cursor';cursor.setAttribute('aria-hidden','true');
  cursor.innerHTML='<svg class="ink-cursor-filter" xmlns="http://www.w3.org/2000/svg"><filter id="ink-cursor-goo"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur"/><feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 30 -12"/></filter></svg><span class="ink-cursor-read-icon">'+window.ViewerIcons.icon('sound-high')+'</span>';
  const count=2,quietDots=1,dots=[];
  for(let index=0;index<count;index++){
    const dot=document.createElement('span');
    dot.className='ink-cursor-dot';
    dot.style.setProperty('--dot-scale',String(1-index*.045));
    cursor.append(dot);dots.push({element:dot,x:0,y:0,scale:1-index*.045,range:2+index*.48,phase:Math.random()*Math.PI*2,speed:.035+Math.random()*.02});
  }
  document.body.append(cursor);

  let x=innerWidth/2,y=innerHeight/2,idle=false,visible=false,frame=0,idleTimer=0,positioned=false,isText=false,shift=false,lastTarget=null;
  function syncReadCursor(){
    const target=lastTarget instanceof Element?lastTarget:null;
    const eligible=shift&&!document.getElementById('read-aloud-toggle')?.disabled&&Boolean(target?.closest('.reader'))&&!target?.closest('a,button,input,textarea,select,[contenteditable="true"],[data-reader-ui]:not([data-reader-ui="comments"]),[data-concept-ui]');
    cursor.classList.toggle('is-read-from-here',eligible);
    document.body.classList.toggle('read-from-here-cursor',eligible);
  }
  function setVisible(value){
    visible=value;cursor.classList.toggle('is-visible',value);
    if(value&&!frame)frame=requestAnimationFrame(draw);
  }
  function resetIdle(){
    idle=false;clearTimeout(idleTimer);
    idleTimer=setTimeout(()=>{
      setVisible(false);
      idle=true;
      dots.forEach(dot=>{dot.lockX=dot.x;dot.lockY=dot.y;});
    },5000);
  }
  function move(event){
    if(event.pointerType!=='mouse'||reducedMotion.matches)return;
    x=event.clientX;y=event.clientY;
    cursor.style.setProperty('--cursor-x',x+'px');cursor.style.setProperty('--cursor-y',y+'px');
    lastTarget=event.target;syncReadCursor();
    const cursorLayer=event.target instanceof Element?event.target.closest('dialog[open]'):null;
    const desiredParent=cursorLayer||document.body;if(cursor.parentElement!==desiredParent)desiredParent.append(cursor);
    const nativeTarget=event.target instanceof Element&&event.target.closest('input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="password"],input[type="url"],input[type="tel"],input[type="number"],textarea,select,[contenteditable="true"]');
    if(nativeTarget){setVisible(false);return;}
    isText=overSelectableText(event);cursor.classList.toggle('is-text',isText);
    if(!positioned){dots.forEach(dot=>{dot.x=x;dot.y=y;});positioned=true;}
    setVisible(true);resetIdle();
  }
  function overSelectableText(event){
    const target=event.target instanceof Element?event.target:null;
    if(!target)return false;
    // The reader is selectable text too. Keep links and controls as their
    // native pointer affordance, while making plain Markdown text visibly
    // indicate that it can be selected.
    const interactive=target.closest('a,button,input,textarea,select,[contenteditable="true"]');
    if(interactive)return false;
    return Boolean(target.closest('.reader,#prompt-text'));
  }
  function convexHull(points){
    const sorted=points.slice().sort((a,b)=>a.x-b.x||a.y-b.y);
    const cross=(origin,a,b)=>(a.x-origin.x)*(b.y-origin.y)-(a.y-origin.y)*(b.x-origin.x);
    const half=[];
    for(const point of sorted){
      while(half.length>1&&cross(half[half.length-2],half[half.length-1],point)<=0)half.pop();
      half.push(point);
    }
    const lower=half.slice(0,-1);
    half.length=0;
    for(let index=sorted.length-1;index>=0;index--){
      const point=sorted[index];
      while(half.length>1&&cross(half[half.length-2],half[half.length-1],point)<=0)half.pop();
      half.push(point);
    }
    return lower.concat(half.slice(0,-1));
  }
  function clearTextSegment(dot){
    dot.element.style.removeProperty('width');
    dot.element.style.removeProperty('height');
    dot.element.style.removeProperty('border-radius');
    dot.element.style.removeProperty('clip-path');
  }
  function drawTextSegment(dot,previous){
    const currentHalfWidth=1.5*dot.scale,currentHalfHeight=10.5*dot.scale;
    const previousHalfWidth=1.5*previous.scale,previousHalfHeight=10.5*previous.scale;
    const points=[
      {x:dot.x-currentHalfWidth,y:dot.y-currentHalfHeight},
      {x:dot.x+currentHalfWidth,y:dot.y-currentHalfHeight},
      {x:dot.x+currentHalfWidth,y:dot.y+currentHalfHeight},
      {x:dot.x-currentHalfWidth,y:dot.y+currentHalfHeight},
      {x:previous.x-previousHalfWidth,y:previous.y-previousHalfHeight},
      {x:previous.x+previousHalfWidth,y:previous.y-previousHalfHeight},
      {x:previous.x+previousHalfWidth,y:previous.y+previousHalfHeight},
      {x:previous.x-previousHalfWidth,y:previous.y+previousHalfHeight}
    ];
    const left=Math.min(...points.map(point=>point.x));
    const top=Math.min(...points.map(point=>point.y));
    const right=Math.max(...points.map(point=>point.x));
    const bottom=Math.max(...points.map(point=>point.y));
    const hull=convexHull(points);
    dot.element.style.width=`${right-left}px`;
    dot.element.style.height=`${bottom-top}px`;
    dot.element.style.borderRadius='0';
    dot.element.style.clipPath=`polygon(${hull.map(point=>`${point.x-left}px ${point.y-top}px`).join(',')})`;
    dot.element.style.transform=`translate3d(${left}px,${top}px,0)`;
  }
  function draw(now){
    if(!visible||document.hidden||reducedMotion.matches){frame=0;return;}
    const jump=Math.hypot(x-dots[0].x,y-dots[0].y);
    if(jump>180)dots.forEach(dot=>{dot.x=x;dot.y=y;});
    const steps=Math.max(1,Math.min(10,Math.ceil(jump/18)));
    const follow=1-Math.pow(1-.35,1/steps);
    for(let step=0;step<steps;step++){
      let nextX=x,nextY=y;
      dots.forEach((dot,index)=>{
        if(idle&&index>quietDots){
          dot.phase+=dot.speed/steps;
          dot.x=dot.lockX+Math.sin(dot.phase)*dot.range;
          dot.y=dot.lockY+Math.cos(dot.phase*1.13)*dot.range;
        }else{
          dot.x+=(nextX-dot.x)*(index===0?1:follow);
          dot.y+=(nextY-dot.y)*(index===0?1:follow);
        }
        if(!idle||index<=quietDots){nextX=dot.x;nextY=dot.y;}
      });
    }
    dots.forEach((dot,index)=>{
      const previous=index?dots[index-1]:null;
      const dx=previous?previous.x-dot.x:0,dy=previous?previous.y-dot.y:0;
      const distance=Math.hypot(dx,dy);
      const textConnect=previous&&isText&&!idle&&distance>1;
      const inkConnect=previous&&!isText&&!idle&&distance>1;
      const connect=textConnect||inkConnect;
      const drawX=connect?(dot.x+previous.x)/2:dot.x;
      const drawY=connect?(dot.y+previous.y)/2:dot.y;
      const angle=connect?Math.atan2(dy,dx):0;
      if(isText&&index>0){
        const trailOpacity=Math.min(.48,Math.max(0,(distance-1)*.096));
        dot.element.style.opacity=String(trailOpacity);
      }else{
        dot.element.style.removeProperty('opacity');
      }
      if(textConnect){
        drawTextSegment(dot,previous);
      }else{
        clearTextSegment(dot);
        const stretch=inkConnect?(distance+24*dot.scale)/(24*dot.scale):1;
        dot.element.style.transform=`translate3d(${drawX}px,${drawY}px,0) translate(-50%,-50%) rotate(${angle}rad) scale(${stretch*dot.scale},${dot.scale})`;
      }
    });
    frame=requestAnimationFrame(draw);
  }
  document.addEventListener('pointermove',move,{passive:true});
  document.addEventListener('pointerover',move,{passive:true});
  document.addEventListener('pointerdown',event=>{if(event.pointerType==='mouse')cursor.classList.add('is-pressed');},{passive:true});
  document.addEventListener('pointerup',()=>cursor.classList.remove('is-pressed'),{passive:true});
  document.addEventListener('keydown',event=>{if(event.key==='Shift'){shift=true;syncReadCursor();}if(event.key==='Tab'||event.key.startsWith('Arrow'))setVisible(false);},true);
  document.addEventListener('keyup',event=>{if(event.key==='Shift'){shift=false;syncReadCursor();}},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)setVisible(false);});
  window.addEventListener('blur',()=>{shift=false;syncReadCursor();setVisible(false);});
  window.addEventListener('focus',()=>{if(finePointer.matches&&!reducedMotion.matches)cursor.classList.remove('is-visible');});
  finePointer.addEventListener?.('change',event=>{if(!event.matches)setVisible(false);});
  reducedMotion.addEventListener?.('change',event=>{if(event.matches)setVisible(false);});
})();
