"""Read-only guide projection and explicit, revisioned editorial operations."""
import difflib,hashlib,json,re,uuid
from pathlib import Path
from functools import lru_cache
from datetime import datetime,timezone
from storage import atomic_json,atomic_bytes,file_lock
from resources import resolve
STATE=Path('.meta/super_guia.json'); EDIT=Path('.meta/guide_editorial.json'); OUTPUT=Path('super_guia/README.md')
def digest(raw):return hashlib.sha256(raw).hexdigest()
@lru_cache(maxsize=2048)
def source_hash(path,mtime,size):return digest(Path(path).read_bytes())
def read(path,default):
    if not path.exists():return default
    value=json.loads(path.read_text())
    if not isinstance(value,dict):raise ValueError('Estado de guía inválido')
    return value

def qid(topic,index,q):return q.get('id') or 'q-'+digest((topic+':'+str(index)).encode())[:24]
def revision(root):return digest(b'\0'.join((root/p).read_bytes() if (root/p).exists() else b'absent' for p in (STATE,EDIT,OUTPUT)))
def rows(root):
    state=read(root/STATE,{});editor=read(root/EDIT,{'items':{}});items=[]
    if not isinstance(state.get('topics',{}),dict) or not isinstance(editor.get('items',{}),dict):raise ValueError('Estado editorial inválido; no se sobrescribió')
    if editor.get('version',1)!=1:raise ValueError('Versión editorial no compatible')
    for tid,t in state.get('topics',{}).items():
        if not isinstance(t,dict) or not isinstance(t.get('questions',[]),list) or not isinstance(t.get('answers',[]),list):raise ValueError('Tema de guía inválido')
        for n,q in enumerate(t.get('questions',[])):
            if not isinstance(q,dict) or not isinstance(q.get('question'),str):raise ValueError('Consigna inválida')
            ident=qid(tid,n,q);a=(t.get('answers',[])+[{}]*(n+1))[n];record=editor.get('items',{}).get(ident,{})
            if not isinstance(a,dict) or not isinstance(a.get('sources',[]),list) or not isinstance(record,dict):raise ValueError('Respuesta o revisión inválida')
            value={'id':ident,'topic_id':tid,'topic':t.get('title',tid),'index':n,'question':q.get('question',''),'original_question':q.get('question',''),'original_answer':a.get('answer',''),'answer':a.get('answer',''),'sources':[],'status':a.get('editorial_status','unreviewed'),'reason':a.get('premise_reason','')}
            seed=read(Path(__file__).with_name('guide_review_seed.json'),{}).get(digest(json.dumps([q,a],sort_keys=True,ensure_ascii=False).encode()),{})
            value.update(seed)
            value.update(record)
            if record.get('basis_hash') and record['basis_hash']!=digest(json.dumps([q,a],sort_keys=True,ensure_ascii=False).encode()):value.update(status='needs_review',reason='La pregunta o respuesta cambió desde la revisión')
            for path in a.get('sources',[]):
                try:
                    source=resolve(root,path);sha=source_hash(str(source),source.stat().st_mtime_ns,source.stat().st_size) if source.is_file() else None
                except (ValueError,OSError):sha=None
                old=t.get('source_hashes',{}).get(path)
                value['sources'].append({'path':path,'available':bool(sha),'changed':bool(old and sha!=old),'hash':sha})
            if not value['answer'].strip() or not value['sources'] or any(not x['available'] for x in value['sources']):value.update(status='needs_review',reason='Respuesta o fuente local no disponible')
            if any(x['changed'] for x in value['sources']):value.update(status='needs_review',reason='Cambió una fuente de la respuesta')
            value['basis_hash']=digest(json.dumps([q,a],sort_keys=True,ensure_ascii=False).encode());value['key_hash']=digest(json.dumps([value['question'],value['answer'],value['status'],value['basis_hash']],ensure_ascii=False).encode());items.append(value)
    return items

def catalog(root):return {'revision':revision(root),'items':rows(root),'history':read(root/EDIT,{}).get('history',[])[-30:]}
def find(root,ident=None,text=None):
    matches=[r for r in rows(root) if (r['id']==ident if ident else re.sub(r'\s+',' ',r['question']).strip()==re.sub(r'\s+',' ',text or '').strip())]
    if len(matches)!=1:raise ValueError('Pregunta no encontrada o ambigua; abrí su ID en la guía')
    return matches[0]
def check(root,ident=None,text=None):
    row=find(root,ident,text)
    if row['status'] in ('invalid','needs_review'):raise ValueError('Clave pendiente de revisión: '+row.get('reason',''))
    return row

def preview(root,body):
    if body.get('base_revision')!=revision(root):raise RuntimeError('La guía cambió; recargá conservando el borrador')
    row=find(root,body.get('question_id'));status=body.get('status');reason=body.get('reason','');answer=body.get('answer',row['answer'])
    if status not in ('verified','needs_review','invalid') or not isinstance(reason,str) or not reason.strip() or len(reason)>3000:raise ValueError('Estado y motivo editorial obligatorios')
    if not isinstance(answer,str) or not answer.strip() or len(answer)>100000:raise ValueError('Respuesta editorial inválida')
    question=body.get('question',row['question'])
    if not isinstance(question,str) or not question.strip() or len(question)>12000:raise ValueError('Consigna inválida')
    return {'revision':revision(root),'question':question,'question_id':row['id'],'status':status,'reason':reason,'answer':answer,'diff':'\n'.join(difflib.unified_diff(json.dumps({k:row[k] for k in ('question','answer','status','reason')},ensure_ascii=False,indent=2).splitlines(),json.dumps({'question':question,'answer':answer,'status':status,'reason':reason},ensure_ascii=False,indent=2).splitlines(),fromfile='Actual',tofile='Borrador')),'basis_hash':row['basis_hash']}
def save(root,body):
    with file_lock(root/EDIT):
        draft=preview(root,body);data=read(root/EDIT,{'version':1,'items':{},'history':[]});old=(root/EDIT).read_bytes() if (root/EDIT).exists() else None
        if old:atomic_bytes(root/'.meta/.backups/guide-editorial'/ (digest(old)+'.json'),old)
        data.setdefault('history',[]).append({'question_id':draft['question_id'],'previous':data.setdefault('items',{}).get(draft['question_id']) or {k:find(root,draft['question_id'])[k] for k in ('question','answer','status','reason','basis_hash')},'at':datetime.now(timezone.utc).isoformat()})
        data['items'][draft['question_id']]={k:draft[k] for k in ('status','reason','question','answer','basis_hash')};atomic_json(root/EDIT,data)
        return catalog(root)
def impact(root,body):
    if body.get('base_revision')!=revision(root):raise RuntimeError('La guía cambió; revisá el impacto nuevamente')
    state=read(root/STATE,{});tid=body.get('topic_id')
    if tid not in state.get('topics',{}):raise ValueError('Tema no encontrado')
    topic=state['topics'][tid];marker=f"### {topic['code']} — {topic['title']}"
    if not (root/OUTPUT).exists() or len(re.findall('^'+re.escape(marker)+r'$',(root/OUTPUT).read_text(),re.M))!=1:raise ValueError('El tema no coincide con una sección única del Markdown; se conserva la guía')
    metadata=root/'.meta/super_guia/README.md.json';raw=json.loads(metadata.read_text()) if metadata.exists() else {};annotations=raw if isinstance(raw,list) else raw.get('annotations',[])
    return {'topic_id':tid,'base_revision':revision(root),'questions':len(state['topics'][tid].get('questions',[])),'annotations_total':len(annotations),'notice':'Consume API. Reemplaza sólo este tema; conserva los demás. Se respaldan guía y checkpoint. Anclas que ya no coincidan quedarán pendientes.'}
def regenerate(root,body,course):
    import super_guide as sg
    expected=impact(root,body);state=read(root/STATE,{});tid=body['topic_id'];topic=state['topics'][tid];cfg=sg.load_config(root)
    if 'error' in cfg:raise ValueError(cfg['error'])
    paths,text=sg._example_exam_context(root);new=sg._generate_topic(root,course,topic,cfg,paths,text)
    old={q.get('question'):qid(tid,n,q) for n,q in enumerate(topic.get('questions',[]))}
    for q in new['questions']:q['id']=old.get(q['question'],str(uuid.uuid4()))
    original=(root/OUTPUT).read_text()
    marker=f"### {topic['code']} — {topic['title']}"
    starts=[m.start() for m in re.finditer('^'+re.escape(marker)+r'$',original,re.M)]
    if len(starts)!=1:raise ValueError('El tema no coincide con una sección única del Markdown; se conserva la guía')
    start=starts[0];boundaries=[]
    for other in state['topics'].values():
        heading=f"### {other['code']} — {other['title']}"
        boundaries.extend(m.start() for m in re.finditer('^'+re.escape(heading)+r'$',original,re.M) if m.start()>start)
    boundaries.extend(m.start() for m in re.finditer(r'^## Unidad .*$',original,re.M) if m.start()>start)
    end=min(boundaries) if boundaries else len(original)
    rendered=sg.render_markdown(course_label=course,program_path=state.get('program_path',''),config=cfg,topics=[new],generated_at=sg._now())
    new_start=rendered.index(marker)
    markdown=original[:start]+rendered[new_start:].rstrip()+'\n\n'+original[end:]
    state['topics'][tid]=new
    diff='\n'.join(difflib.unified_diff(original.splitlines(),markdown.splitlines()))
    with file_lock(root/EDIT):
        if expected['base_revision']!=revision(root):raise RuntimeError('La guía cambió durante la generación; no se sobrescribió')
        for rel in (STATE,OUTPUT):
            if (root/rel).exists():
                raw=(root/rel).read_bytes();atomic_bytes(root/'.meta/.backups/guide-generation'/expected['base_revision']/rel.name,raw)
        sg._write_text(root/OUTPUT,markdown);atomic_json(root/STATE,state)
    return {'ok':True,'diff':diff,'revision':revision(root),'topic_id':tid}
