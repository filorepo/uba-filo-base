/* Shared native card sorting: transient insertion preview, never writes data. */
(()=>{
 const controls='a,button,input,select,textarea,summary,[contenteditable]:not([contenteditable="false"])';
 function mount(host,{grid:findGrid,cardSelector,getId,disabled=()=>false,onMove,status}){
  let active=null,interactiveStart=false;
  const grid=()=>typeof findGrid==='function'?findGrid():findGrid;
  const announce=text=>{const target=typeof status==='function'?status():status;if(target)target.textContent=text;};
  function restore(){
   const state=active;if(!state)return null;active=null;
   cancelAnimationFrame(state.frame);state.animations.forEach(a=>a.cancel());
   state.cards.forEach(card=>state.grid.append(card));state.placeholder.remove();
   if(state.style==null)state.source.removeAttribute('style');else state.source.setAttribute('style',state.style);
   state.source.classList.remove('is-dragging','is-lifted');state.grid.classList.remove('is-sorting');
   document.removeEventListener('keydown',escape,true);window.removeEventListener('resize',cancel);
   document.removeEventListener('viewer:md-leave',cancel);
   interactiveStart=false;return state;
  }
  function cancel(){const state=restore();if(state){announce('Movimiento cancelado. Se conserva el orden.');if(host.isConnected)state.source.focus({preventScroll:true});}}
  function escape(event){if(event.key==='Escape')cancel();}
  function lift(state){
   if(active!==state||state.lifted)return;state.lifted=true;
   state.source.before(state.placeholder);
   const box=state.source.getBoundingClientRect(),parent=state.grid.getBoundingClientRect();
   Object.assign(state.source.style,{position:'absolute',left:`${box.left-parent.left}px`,top:`${box.top-parent.top}px`,width:`${box.width}px`,height:`${box.height}px`});
   state.source.classList.add('is-lifted');
  }
  function preview(target,after,x,y){
   const state=active;if(!state||target===state.source)return;
   // Repeated native dragover events at a stationary pointer must not shuffle
   // the cards again after their animation changes hit testing.
   if(state.point&&Math.hypot(x-state.point.x,y-state.point.y)<7)return;
   const siblings=state.cards.filter(card=>card!==state.source);
   const nextIndex=siblings.indexOf(target)+(after?1:0);
   if(nextIndex===state.index)return;
   const before=new Map(siblings.map(card=>[card,card.getBoundingClientRect()]));
   state.animations.forEach(a=>a.cancel());state.animations=[];
   if(after)target.after(state.placeholder);else target.before(state.placeholder);
   state.index=nextIndex;state.target=getId(target);state.after=after;state.point={x,y};
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const duration=parseFloat(getComputedStyle(state.grid).getPropertyValue('--reorder-motion-duration'))||210;
    for(const card of siblings){const start=before.get(card),end=card.getBoundingClientRect(),dx=start.left-end.left,dy=start.top-end.top;
     if(Math.abs(dx)+Math.abs(dy)>1)state.animations.push(card.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0,0)'}],{duration,easing:'cubic-bezier(.2,.8,.2,1)'}));
    }
   }
   state.placeholder.querySelector('strong').textContent=`Soltar aquí · ${nextIndex+1} de ${state.cards.length}`;
   announce(`Posición ${nextIndex+1} de ${state.cards.length}. Soltá para guardar; Escape para cancelar.`);
  }
  host.addEventListener('pointerdown',event=>{interactiveStart=!!event.target.closest(controls);});
  host.addEventListener('dragstart',event=>{
   const source=event.target.closest(cardSelector),area=grid();
   if(!source||!area?.contains(source))return;
   if(disabled()||interactiveStart||event.target.closest(controls)||!source.draggable){event.preventDefault();return;}
   restore();const cards=[...area.querySelectorAll(cardSelector)],box=source.getBoundingClientRect();
   const placeholder=document.createElement('div');placeholder.className='reorder-placeholder';placeholder.setAttribute('aria-hidden','true');placeholder.style.minHeight=`${box.height}px`;
   const label=document.createElement('strong');label.textContent=`Soltar aquí · ${cards.indexOf(source)+1} de ${cards.length}`;
   const title=document.createElement('span');title.textContent=source.querySelector('h2')?.textContent||source.getAttribute('aria-label')||'Tarjeta';placeholder.append(label,title);
   const state={source,grid:area,cards,placeholder,style:source.getAttribute('style'),index:cards.indexOf(source),animations:[],target:null,after:false,point:null,lifted:false};active=state;
   event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',getId(source));event.dataTransfer.setDragImage(source,24,24);
   area.classList.add('is-sorting');source.classList.add('is-dragging');
   state.frame=requestAnimationFrame(()=>lift(state));
   document.addEventListener('keydown',escape,true);window.addEventListener('resize',cancel);document.addEventListener('viewer:md-leave',cancel);
   announce('Moviendo tarjeta. Elegí un espacio; Escape para cancelar.');
  });
  host.addEventListener('dragover',event=>{
   const state=active;if(!state||disabled()||!state.grid.contains(event.target))return;
   event.preventDefault();event.dataTransfer.dropEffect='move';lift(state);
   if(event.target.closest('.reorder-placeholder'))return;
   const target=event.target.closest(cardSelector);if(!target||target===state.source)return;
   const rect=target.getBoundingClientRect();
   const columns=getComputedStyle(state.grid).gridTemplateColumns.split(/\s+/).length;
   preview(target,columns>1?event.clientX>rect.left+rect.width/2:event.clientY>rect.top+rect.height/2,event.clientX,event.clientY);
  });
  host.addEventListener('drop',event=>{
   if(!active||!active.grid.contains(event.target))return;
   event.preventDefault();const state=restore();
   announce('Se conserva el orden.');
   if(state.target&&!disabled())onMove(getId(state.source),state.target,state.after);
  });
  host.addEventListener('dragend',()=>{if(active)cancel();});
  return {cancel};
 }
 window.ViewerReorder={mount};
})();
