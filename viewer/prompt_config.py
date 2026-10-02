"""Allowlisted prompt editor: pure effective previews and revisioned reversible writes."""
import copy,difflib,hashlib,json,re,string
from pathlib import Path
import audio_settings,config_store,generate,learning,training,study,super_guide,concepts
from storage import file_lock
SPECS={
 'viewer_generate':('Comentarios: acciones',1,'TEMPLATE_VIEWER_GENERATE.json','subject'),
 'comment_generation':('Comentarios: política',1,None,'shared'),
 'viewer_concepts':('Conceptos',2,'TEMPLATE_VIEWER_CONCEPTS.json','subject'),
 'study_questions':('Preguntas y evaluación',6,'TEMPLATE_STUDY_QUESTIONS.json','subject'),
 'super_guia':('Super Guía',1,'TEMPLATE_SUPER_GUIA.json','subject'),
 'learning':('Aprendizaje y evaluación oral',2,None,'shared'),
 'training':('Planes, simulacros y comprensión',2,None,'shared'),
 'read_aloud':('Audio',2,None,'audio'),
}
DOUBLE={'viewer_generate':{'selection','source','verified_media'},'comment_generation':{'selection','source','verified_media'},'viewer_concepts':{'items_json','document_path','instruction'}}
FIELDS={
 'generation.prompt':{'course','complexity','complexity_description','complexity_instruction','program_path','program','source_path','source','example_exam_paths','example_exams','exam_calibration','focus','recent_questions'},
 'evaluation.prompt':{'course','complexity','question','expected_points','ideal_answer','answer','rubric'},
 'questions.prompt':{'course','unit','unit_title','topic_code','topic_title','topic_description','minimum_questions','example_exam_paths','example_exams'},
 'answers.prompt':{'course','unit','unit_title','topic_code','topic_title','topic_description','questions','source_paths','sources'},
}

def safe(value):
    if isinstance(value,dict):
        for k,v in value.items():
            if re.search(r'(api.?key|secret|credential|password|access.?token)',k,re.I):raise ValueError('No guardar credenciales en prompts')
            safe(v)
    elif isinstance(value,list):
        for v in value:safe(v)
    elif isinstance(value,str) and re.search(r'\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}',value):raise ValueError('No guardar claves API en prompts')

def target(base,root,key,scope):
    if key not in SPECS:raise ValueError('Función de prompt no habilitada')
    if scope not in ('global','subject'):raise ValueError('Ámbito inválido')
    kind=SPECS[key][3]
    if kind=='subject' and (scope!='subject' or root.resolve()==base.resolve()):raise ValueError('Esta función sólo tiene configuración por materia')
    if kind=='audio' and scope!='global':raise ValueError('Audio utiliza la configuración global')
    owner=base if scope=='global' else root
    path=owner/'prompts'/(key+'.json')
    if not path.resolve().is_relative_to(owner.resolve()) or path.is_symlink():raise ValueError('Destino de configuración inválido')
    return path,owner

def raw(path):
    if not path.is_file():return None
    if path.stat().st_size>500_000:raise ValueError('Configuración demasiado grande')
    value=json.loads(path.read_text());safe(value)
    if not isinstance(value,dict):raise ValueError('El prompt debe contener un objeto JSON')
    return value

def defaults(base,key):
    template=SPECS[key][2]
    if template:return raw(base/'templates'/template)
    if key=='read_aloud':return dict(audio_settings.DEFAULT)
    return raw(base/'prompts'/(key+'.json'))

def effective(base,root,key,value,scope):
    if key=='read_aloud':return audio_settings.effective_config(audio_settings.validate(value))[0]
    if SPECS[key][3]=='subject':return copy.deepcopy(value)
    # Use the same loader functions used by generation and evaluation, including
    # their deliberately different override rules. No global monkeypatching.
    loader={'learning':learning.config,'training':training.config,'comment_generation':generate.generation_policy}[key]
    global_value=value if scope=='global' else raw(base/'prompts'/(key+'.json'))
    custom=raw(root/'prompts'/(key+'.json')) if scope=='global' and root.resolve()!=base.resolve() else value if scope=='subject' else {}
    return loader(root,global_config=copy.deepcopy(global_value),overrides=copy.deepcopy(custom or {}))

def strings(value,prefix=''):
    if isinstance(value,str):yield prefix,value
    elif isinstance(value,dict):
        for k,v in value.items():yield from strings(v,prefix+'.'+k if prefix else k)
    elif isinstance(value,list):
        for i,v in enumerate(value):yield from strings(v,prefix+'.'+str(i))

def validate(base,root,key,scope,value,current=None):
    safe(value)
    json.dumps(value,allow_nan=False)
    if not isinstance(value,dict):raise ValueError('Se espera un objeto JSON')
    version=value.get('version')
    # version denotes the loader/schema, config_version denotes a new editable
    # revision. Audio and comment schemas cannot be incremented arbitrarily.
    if version is not None and (type(version) is not int or not 1<=version<=SPECS[key][1]):raise ValueError('Versión futura o inválida; no se sobrescribió')
    if 'config_version' in value and (type(value['config_version']) is not int or value['config_version']<0):raise ValueError('config_version inválida')
    result=effective(base,root,key,value,scope)
    if type(result.get('version')) is not int or not 1<=result['version']<=SPECS[key][1]:raise ValueError('Versión efectiva no compatible')
    for field,text in strings(value):
        if len(text)>100_000:raise ValueError(field+': texto demasiado largo')
        if key in DOUBLE and (field.endswith('.prompt') or field.startswith('items.')):
            unknown=set(re.findall(r'\{\{([^{}]+)\}\}',text))-DOUBLE[key]
            if unknown:raise ValueError(field+': placeholders desconocidos: '+', '.join(sorted(unknown)))
            remainder=re.sub(r'\{\{[^{}]+\}\}','',text)
            if '{{' in remainder or '}}' in remainder:raise ValueError(field+': placeholder incompleto')
        if key in ('study_questions','super_guia') and field in FIELDS:
            try:
                fields=list(string.Formatter().parse(text))
                if any(name and (name not in FIELDS[field] or spec or conv) for _,name,spec,conv in fields):raise ValueError('placeholder o formato no habilitado')
            except ValueError as exc:raise ValueError(field+': '+str(exc))
    if key in ('viewer_generate','comment_generation'):
        items=result.get('items')
        if not isinstance(items,list) or not items or len(items)>generate.MAX_ITEMS:raise ValueError('items: acciones requeridas, máximo 12')
        ids=[]
        for item in items:
            if not isinstance(item,dict) or any(not isinstance(item.get(k),str) or not item[k].strip() for k in ('id','title','prompt')):raise ValueError('items: id/title/prompt requeridos')
            ids.append(item['id'])
        if len(set(ids))!=len(ids) or any(generate._slug(i)!=i for i in ids):raise ValueError('IDs duplicados o inválidos')
    if key=='viewer_concepts':
        section=result.get('generation',{})
        if any(not isinstance(section.get(k),str) or not section[k].strip() for k in ('system','prompt')):raise ValueError('generation.system/prompt requeridos')
        if '{{items_json}}' not in section['prompt']:raise ValueError('generation.prompt requiere {{items_json}}')
        for name,low,high in [('batch_size',1,100),('min_paragraph_chars',1,10000),('timeout_seconds',1,1200),('max_output_tokens',1,32000)]:
            if name in result and (type(result[name]) is not int or not low<=result[name]<=high):raise ValueError(name+': fuera de rango')
    if key in ('study_questions','super_guia'):
        blocks=('generation','evaluation') if key=='study_questions' else ('questions','answers')
        for name in blocks:
            if not isinstance(result.get(name),dict) or any(not isinstance(result[name].get(k),str) or not result[name][k].strip() for k in ('system','prompt')):raise ValueError(name+'.system/prompt requeridos')
        loaded=study.load_config(root,result) if key=='study_questions' else super_guide.load_config(root,result)
        if 'error' in loaded:raise ValueError(loaded['error'])
        if key=='super_guia':
            for field,low,high in [('minimum_questions_per_topic',10,16),('max_sources_per_topic',3,14),('excerpt_chars_per_source',4000,24000)]:
                if field in result and (type(result[field]) is not int or not low<=result[field]<=high):raise ValueError(field+': fuera de rango')
            result=loaded
        if key=='study_questions':
            levels=result.get('complexity_levels',[])
            if any(not isinstance(i,dict) or type(i.get('value')) is not int or not 1<=i['value']<=10 or any(not isinstance(i.get(k),str) or not i[k].strip() for k in ('label','instruction')) for i in levels) or len({i['value'] for i in levels})!=len(levels) or result.get('default_complexity') not in {i['value'] for i in levels}:raise ValueError('Niveles/default_complexity inválidos')
            if not result['evaluation'].get('rubric'):raise ValueError('evaluation.rubric requerida')
    # Labels may change; stable IDs referenced by history must survive.
    if current:
        previous=effective(base,root,key,current,scope)
        for array,ident in [('items','id'),('profiles','id'),('skills','id'),('complexity_levels','value')]:
            if isinstance(previous.get(array),list) and {i.get(ident) for i in previous[array]}!={i.get(ident) for i in result.get(array,[])}:raise ValueError(array+': conservar los identificadores existentes')
    return result

def read(base,root,key,scope):
    path,owner=target(base,root,key,scope)
    with file_lock(path):
        saved=raw(path);value=saved if saved is not None else {} if scope=='subject' and SPECS[key][3]=='shared' else defaults(base,key)
        if value is None:raise ValueError('No hay plantilla disponible')
        result=validate(base,root,key,scope,value)
        overrides=audio_settings.effective_config(audio_settings.validate(value))[1] if key=='read_aloud' else {}
        backup=owner/'.meta/.backups/prompt-config'/key
        history=[{'revision':p.stem} for p in sorted(backup.glob('*.json'),key=lambda p:p.stat().st_mtime,reverse=True) if re.fullmatch('[0-9a-f]{64}',p.stem)]
        return {'key':key,'scope':scope,'label':SPECS[key][0],'content':value,'effective':result,'base_revision':config_store.revision(path,b'audio:absent' if key=='read_aloud' else b'prompt:absent'),'effective_hash':hashlib.sha256(json.dumps(result,sort_keys=True).encode()).hexdigest(),'source':str(path.relative_to(owner)) if saved is not None else 'Override ausente: herencia' if scope=='subject' and SPECS[key][3]=='shared' else 'Plantilla/default (aún no guardado)','merge': 'Se combinan las claves de cada sección (un nivel)' if key=='training' else 'Reemplazo de claves completas' if SPECS[key][3]=='shared' else 'Configuración propia; sin herencia de otra materia','overrides':overrides,'history':history}

def inventory(base,root):
    items=[]
    for key,(label,_,_,kind) in SPECS.items():
        scopes=['global'] if kind=='audio' or root.resolve()==base.resolve() else ['global','subject'] if kind=='shared' else ['subject']
        if root.resolve()==base.resolve() and kind=='subject':continue
        for scope in scopes:
            try:item=read(base,root,key,scope);items.append({k:item[k] for k in ('key','scope','label','source','merge','base_revision','effective_hash')})
            except (ValueError,OSError) as exc:items.append({'key':key,'scope':scope,'label':label,'error':str(exc)})
    return {'items':items,'note':'Guardar sólo cambia configuración futura; no genera ni regenera contenido. version es el esquema; config_version aumenta con cada cambio efectivo.'}

def preview(base,root,body):
    key,scope=body.get('key'),body.get('scope');current=read(base,root,key,scope)
    if body.get('base_revision')!=current['base_revision']:raise RuntimeError('La configuración cambió; recargá conservando el borrador')
    content=body.get('content')
    if not isinstance(content,str) or len(content.encode())>500_000:raise ValueError('Contenido JSON requerido, máximo 500 KB')
    value=json.loads(content);result=validate(base,root,key,scope,value,current['content'])
    old=json.dumps(current['content'],ensure_ascii=False,indent=2).splitlines();new=json.dumps(value,ensure_ascii=False,indent=2).splitlines()
    resolved={};fragment=str(body.get('fragment') or '')[:12000]
    for field,text in strings(result):
        if field.endswith('.prompt') or field in ('generation','evaluation','hint','retry','oral_evaluation','system','concepts','instructions'):
            if key in DOUBLE:
                text=text.replace('{{selection}}',fragment).replace('{{source}}','(contexto de muestra)').replace('{{verified_media}}','[]').replace('{{items_json}}',json.dumps([{'id':'muestra','section':'Muestra','paragraph':fragment}],ensure_ascii=False)).replace('{{document_path}}','muestra.md').replace('{{instruction}}','(sin instrucción adicional)')
            elif field in FIELDS:
                values={name:'[muestra: '+name+']' for name in FIELDS[field]};values.update(source=fragment,answer=fragment,sources=fragment)
                text=text.format(**values)
            resolved[field]=text
    return {'effective':result,'resolved':resolved,'diff':'\n'.join(difflib.unified_diff(old,new,fromfile='Guardado',tofile='Borrador',lineterm='')),'base_revision':current['base_revision'],'effective_hash':current['effective_hash'],'note':'Vista previa local. Los contextos rotulados muestra son ilustrativos; no se llama a IA.'}

def save(base,root,body):
    key,scope=body.get('key'),body.get('scope');path,owner=target(base,root,key,scope)
    with file_lock(path):
        current=read(base,root,key,scope)
        if body.get('base_revision')!=current['base_revision']:raise RuntimeError('La configuración cambió; recargá conservando el borrador')
        if current['overrides']:raise ValueError('Hay overrides de entorno; no se puede cambiar la configuración efectiva desde el editor')
        if body.get('restore_revision'):
            ident=body['restore_revision']
            if not isinstance(ident,str) or not re.fullmatch('[0-9a-f]{64}',ident):raise ValueError('Revisión de respaldo inválida')
            backup=owner/'.meta/.backups/prompt-config'/key/(ident+'.json')
            if not backup.resolve().is_relative_to(owner.resolve()) or backup.is_symlink():raise ValueError('Respaldo inválido')
            value=raw(backup)
            if value is None:raise ValueError('Respaldo no encontrado')
        else:
            content=body.get('content')
            if not isinstance(content,str) or len(content.encode())>500_000:raise ValueError('Contenido inválido')
            value=json.loads(content)
        validate(base,root,key,scope,value,current['content'])
        equal=lambda v:{k:x for k,x in v.items() if k!='config_version'}
        if equal(value)==equal(current['content']):return {**current,'changed':False}
        changed=config_store.write(path,owner,key,value,current['base_revision'],b'audio:absent' if key=='read_aloud' else b'prompt:absent')
        return {**read(base,root,key,scope),'changed':changed}


def read_backup(base,root,key,scope,revision):
    _,owner=target(base,root,key,scope)
    if not isinstance(revision,str) or not re.fullmatch('[0-9a-f]{64}',revision):raise ValueError('Revisión inválida')
    path=owner/'.meta/.backups/prompt-config'/key/(revision+'.json')
    if path.is_symlink() or not path.resolve().is_relative_to(owner.resolve()):raise ValueError('Respaldo inválido')
    value=raw(path)
    if value is None:raise ValueError('Respaldo no encontrado')
    validate(base,root,key,scope,value)
    return {'content':value}
