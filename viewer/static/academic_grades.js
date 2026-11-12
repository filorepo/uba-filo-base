/* Human grades are edited directly in the course's canonical Markdown table. */
(()=>{
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function api(repo,body){const r=await fetch('/api/academic-grades'+(body?'':'?repo='+encodeURIComponent(repo)),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo,...body})}:{});const data=await r.json();if(!r.ok)throw Error(data.error||'No se pudieron cargar las calificaciones');return data;}
  function tone(grade,pass){const v=String(grade).trim().toLowerCase();if(v==='aprobado')return 'passed';if(v==='desaprobado')return 'failed';const match=v.match(/^(\d+(?:[.,]\d+)?)(?:\s*\/\s*10)?$/);if(!match)return 'pending';return Number(match[1].replace(',','.'))>=pass?'passed':'failed';}
  let celebration=null,celebrationTimer;
  function clearCelebration(){clearTimeout(celebrationTimer);celebration?.remove();celebration=null;}
  function celebrate(){
    clearCelebration();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    celebration=document.createElement('div');celebration.className='grade-confetti';celebration.setAttribute('aria-hidden','true');
    const colors=['#24965c','#44b8f3','#ffc547','#ee729e','#9972ef'];
    for(let i=0;i<70;i++){
      const piece=document.createElement('i');
      piece.style.cssText=`--x:${Math.random()*100}vw;--drift:${(Math.random()-.5)*26}vw;--spin:${(Math.random()-.5)*1080}deg;--delay:${Math.random()*250}ms;--color:${colors[i%colors.length]}`;
      celebration.append(piece);
    }
    document.body.append(celebration);celebrationTimer=setTimeout(clearCelebration,2200);
  }
  document.addEventListener('viewer:md-leave',clearCelebration);
  async function mount(host,repo){
    host.className='academic-grades';host.innerHTML='<p role="status">Cargando calificaciones…</p>';
    let data;try{data=await api(repo);}catch(e){host.textContent=e.message;return;}if(!host.isConnected)return;
    function paint(){
      host.innerHTML=`<header class="screen-header"><div><p class="page-eyebrow">Evaluaciones de la materia</p><h2>Mis calificaciones</h2><p>Parciales, finales y trabajos prácticos.</p></div><button type="button" class="ui-button grade-add">Añadir evaluación</button></header><div class="grade-tiles">${data.items.map((item,index)=>`<button type="button" class="grade-tile grade-${tone(item.grade,data.pass_mark)}" data-grade="${index}" aria-label="Editar ${esc(item.instance)}: ${esc(item.grade)}"><span class="grade-kind">${esc(item.type||'Evaluación')}</span><strong class="grade-value">${esc(!item.graded?'Pendiente':item.grade)}</strong><span class="grade-name">${esc(item.instance)}</span><span class="grade-date">${esc(item.date==='TBD'?'Fecha a confirmar':item.date)}</span><span class="grade-edit">Editar ↗</span></button>`).join('')||'<p class="muted">Todavía no hay evaluaciones. Añadí las que correspondan a tu materia.</p>'}</div><div class="grade-editor" hidden></div><details class="grade-settings"><summary>Configurar colores</summary><form><label>Umbral visual de aprobado (escala de 0 a 10)<input name="pass_mark" type="number" min="0" max="10" step="0.1" value="${esc(data.pass_mark)}" required></label><p class="muted">Sólo define el color de las notas numéricas; no determina regularidad ni promoción. Aprobado y Desaprobado tienen colores propios.</p><button class="ui-button" type="submit">Guardar configuración</button></form></details><p class="grade-status" role="status"></p>`;
      host.querySelector('.grade-add').onclick=()=>edit(null);
      host.querySelectorAll('[data-grade]').forEach(b=>b.onclick=()=>edit(Number(b.dataset.grade)));
      host.querySelector('.grade-settings form').onsubmit=async e=>{e.preventDefault();if(!host.querySelector('.grade-editor').hidden){host.querySelector('.grade-status').textContent='Guardá o cancelá la edición antes de configurar los colores.';return;}const b=e.target.querySelector('button');b.disabled=true;try{data=await api(repo,{action:'configure',base_revision:data.revision,pass_mark:Number(e.target.elements.pass_mark.value)});paint();}catch(e){host.querySelector('.grade-status').textContent=e.message;b.disabled=false;}};
    }
    function edit(index){
      const item=index===null?{instance:'',type:'parcial',date:'',grade:'TBD',observations:''}:data.items[index];
      const editor=host.querySelector('.grade-editor');editor.hidden=false;
      editor.innerHTML=`<form><h3>${index===null?'Nueva evaluación':'Editar evaluación'}</h3><div class="grade-form-grid"><label>Evaluación<input name="instance" value="${esc(item.instance)}" required maxlength="300"></label><label>Tipo<input name="type" value="${esc(item.type)}" list="grade-types"><datalist id="grade-types"><option value="parcial"><option value="final"><option value="tp"><option value="recuperatorio"></datalist></label><label>Fecha<input name="date" value="${esc(item.date==='TBD'?'':item.date)}" placeholder="AAAA-MM-DD o DDD DD/MM/AA"></label></div><fieldset class="grade-picker"><legend>Calificación</legend><div class="grade-mode-picker">${[['numeric','Numérica'],['outcome','Aprobado / Desaprobado'],['pending','Sin nota todavía']].map(([value,label])=>`<label class="grade-choice"><input type="radio" name="grade_mode" value="${value}"><span>${label}</span></label>`).join('')}</div><div class="grade-numeric-panel"><div class="grade-score-preview"><label>Nota sobre 10<input type="number" name="numeric_grade" min="0" max="10" step="0.1" inputmode="decimal" placeholder="—"></label><strong class="grade-score-display" aria-hidden="true">— / 10</strong></div><div class="grade-number-picker" role="group" aria-label="Elegir nota de 0 a 10">${Array.from({length:11},(_,n)=>`<button type="button" data-score="${n}" aria-pressed="false">${n}</button>`).join('')}</div></div><fieldset class="grade-outcome-panel"><legend>Resultado</legend><div class="grade-outcome-picker">${[['Aprobado','✓'],['Desaprobado','×']].map(([value,icon])=>`<label class="grade-choice grade-outcome-choice" data-outcome="${value}"><input type="radio" name="outcome_grade" value="${value}"><span><b aria-hidden="true">${icon}</b>${value}</span></label>`).join('')}</div></fieldset><p class="grade-pending-note muted">La evaluación queda pendiente hasta que recibas la nota.</p></fieldset><label>Observaciones<textarea name="observations" rows="2">${esc(item.observations)}</textarea></label><div class="grade-form-actions"><button type="submit" class="ui-button primary-button">Guardar calificación</button><button type="button" class="ui-button grade-cancel">Cancelar</button>${index!==null?'<button type="button" class="ui-button grade-remove">Quitar evaluación</button>':''}</div><p role="alert" class="grade-error"></p><button type="button" class="ui-button grade-refresh" hidden>Recargar notas conservando el borrador</button></form>`;
      const form=editor.querySelector('form');
      const numeric=form.elements.numeric_grade;
      const match=String(item.grade).match(/^(\d+(?:[.,]\d+)?)(?:\s*\/\s*10)?$/);
      const initialMode=match?'numeric':['aprobado','desaprobado'].includes(String(item.grade).toLowerCase())?'outcome':'pending';
      form.elements.grade_mode.value=initialMode;
      numeric.value=match?match[1].replace(',','.'):'';
      form.elements.outcome_grade.value=String(item.grade).toLowerCase()==='desaprobado'?'Desaprobado':'Aprobado';
      function syncPicker(){
        const mode=form.elements.grade_mode.value;
        editor.querySelector('.grade-numeric-panel').hidden=mode!=='numeric';
        const outcomes=editor.querySelector('.grade-outcome-panel');outcomes.hidden=outcomes.disabled=mode!=='outcome';
        numeric.disabled=mode!=='numeric';numeric.required=mode==='numeric';
        editor.querySelector('.grade-pending-note').hidden=mode!=='pending';
        editor.querySelector('.grade-score-display').textContent=(numeric.value||'—')+' / 10';
        editor.querySelectorAll('[data-score]').forEach(b=>b.setAttribute('aria-pressed',String(numeric.value!==''&&Number(numeric.value)===Number(b.dataset.score))));
      }
      editor.querySelectorAll('[name=grade_mode]').forEach(r=>r.onchange=syncPicker);
      numeric.oninput=syncPicker;
      editor.querySelectorAll('[data-score]').forEach(b=>b.onclick=()=>{numeric.value=b.dataset.score;syncPicker();});
      syncPicker();form.elements.instance.focus();
      editor.querySelector('.grade-cancel').onclick=()=>{editor.hidden=true;host.querySelector('.grade-add').focus();};
      async function save(action){
        const revision=data.revision,original=index===null?null:JSON.stringify(data.items[index]);
        const values=Object.fromEntries(new FormData(form));
        const grade=values.grade_mode==='numeric'?`${values.numeric_grade}/10`:values.grade_mode==='outcome'?values.outcome_grade:'TBD';
        const submitted={instance:values.instance,type:values.type,date:values.date,observations:values.observations,grade};
        form.querySelectorAll('button,input,textarea,fieldset').forEach(b=>b.disabled=true);
        try{
          if(index!==null&&JSON.stringify(data.items[index])!==original)throw Error('La evaluación cambió. Volvé a abrirla.');
          data=await api(repo,{action,index,base_revision:revision,item:submitted});
          if(host.isConnected){
            const happy=action==='save'&&(grade==='Aprobado'||(values.grade_mode==='numeric'&&Number(values.numeric_grade)>7));
            paint();host.querySelector('.grade-status').textContent=happy?'¡Calificación guardada!':'Calificaciones guardadas.';
            host.querySelector(index===null?'.grade-add':`[data-grade="${index}"]`)?.focus({preventScroll:true});
            if(happy)celebrate();
          }
          document.dispatchEvent(new CustomEvent('viewer:grades-changed',{detail:{repo}}));
        }catch(e){editor.querySelector('.grade-error').textContent=e.message;editor.querySelector('.grade-refresh').hidden=false;form.querySelectorAll('button,input,textarea,fieldset').forEach(b=>b.disabled=false);syncPicker();}
      }
      form.onsubmit=e=>{e.preventDefault();void save('save');};
      const remove=editor.querySelector('.grade-remove');if(remove)remove.onclick=()=>{if(confirm('¿Quitar esta evaluación del registro de calificaciones?'))void save('remove');};
      editor.querySelector('.grade-refresh').onclick=async()=>{try{const fresh=await api(repo);if(index!==null&&JSON.stringify(fresh.items[index])!==JSON.stringify(item))throw Error('Esta evaluación cambió de contenido o posición. Cancelá y volvé a abrirla para evitar sobrescribirla.');data=fresh;editor.querySelector('.grade-error').textContent='Notas actualizadas. Revisá el borrador antes de guardar.';}catch(e){editor.querySelector('.grade-error').textContent=e.message;}};
    }
    paint();
  }
  window.AcademicGrades={mount};
})();
