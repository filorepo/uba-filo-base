/* Cursor trail adapted from the Ink Cursor CodePen, without external libraries. */
(() => {
  'use strict';
  const finePointer=matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  if(!finePointer.matches||reducedMotion.matches)return;

  const cursor=document.createElement('div');
  cursor.className='ink-cursor';cursor.setAttribute('aria-hidden','true');
  cursor.innerHTML='<svg class="ink-cursor-filter" xmlns="http://www.w3.org/2000/svg"><filter id="ink-cursor-goo"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur"/><feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 30 -12" result="goo"/><feComposite in="SourceGraphic" in2="goo" operator="atop"/></filter></svg>';
  const count=18,quietDots=5,dots=[];
  for(let index=0;index<count;index++){
    const dot=document.createElement('span');
    dot.className='ink-cursor-dot';
    dot.style.setProperty('--dot-scale',String(1-index*.045));
    cursor.append(dot);dots.push({element:dot,x:0,y:0,scale:1-index*.045,range:2+index*.48,phase:Math.random()*Math.PI*2,speed:.035+Math.random()*.02});
  }
  document.body.append(cursor);

  let x=innerWidth/2,y=innerHeight/2,idle=false,visible=false,frame=0,idleTimer=0;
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
    x=event.clientX;y=event.clientY;cursor.classList.toggle('is-text',overSelectableText(event));setVisible(true);resetIdle();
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
  function draw(now){
    if(!visible||document.hidden||reducedMotion.matches){frame=0;return;}
    let nextX=x,nextY=y;
    dots.forEach((dot,index)=>{
      if(idle&&index>quietDots){
        dot.phase+=dot.speed;
        dot.x=dot.lockX+Math.sin(dot.phase)*dot.range;
        dot.y=dot.lockY+Math.cos(dot.phase*1.13)*dot.range;
      }else{
        dot.x+=(nextX-dot.x)*(index===0?1:.35);
        dot.y+=(nextY-dot.y)*(index===0?1:.35);
      }
      dot.element.style.transform=`translate3d(${dot.x}px,${dot.y}px,0) translate(-50%,-50%) scale(${dot.scale})`;
      if(!idle||index<=quietDots){nextX=dot.x;nextY=dot.y;}
    });
    frame=requestAnimationFrame(draw);
  }
  document.addEventListener('pointermove',move,{passive:true});
  document.addEventListener('pointerover',move,{passive:true});
  document.addEventListener('pointerdown',event=>{if(event.pointerType==='mouse')cursor.classList.add('is-pressed');},{passive:true});
  document.addEventListener('pointerup',()=>cursor.classList.remove('is-pressed'),{passive:true});
  document.addEventListener('keydown',event=>{if(event.key==='Tab'||event.key.startsWith('Arrow'))setVisible(false);},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)setVisible(false);});
  window.addEventListener('blur',()=>setVisible(false));
  window.addEventListener('focus',()=>{if(finePointer.matches&&!reducedMotion.matches)cursor.classList.remove('is-visible');});
  finePointer.addEventListener?.('change',event=>{if(!event.matches)setVisible(false);});
  reducedMotion.addEventListener?.('change',event=>{if(event.matches)setVisible(false);});
})();
