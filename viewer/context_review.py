"""Opt-in, self-assessed comment review; separate from academic grades."""
import hashlib,json,uuid
from datetime import datetime,timedelta,timezone
from pathlib import Path
import learning
from resources import resolve
from storage import file_lock,atomic_json,atomic_bytes
REL=Path('.meta/context_review.json')
def load(root):
    p=root/REL;v=json.loads(p.read_text()) if p.exists() else {'version':1,'events':[]}
    if v.get('version')!=1 or not isinstance(v.get('events'),list):raise ValueError('Repaso local inválido')
    ids=set()
    for e in v['events']:
        if not isinstance(e,dict) or any(not isinstance(e.get(k),str) or not e[k] for k in ('id','path','comment_id','comment_hash','choice','at','due_at')) or e['choice'] not in ('easy','hard','later') or e['id'] in ids:raise ValueError('Evento de repaso inválido; se conservó el archivo')
        ids.add(e['id'])
        for k in ('at','due_at'):
            if datetime.fromisoformat(e[k]).tzinfo is None:raise ValueError('Fecha de repaso sin zona horaria')
    return v

def comment(root,path,ident):
    resolve(root,path);p=root/'.meta'/(path+'.json')
    if not p.resolve().is_relative_to((root/'.meta').resolve()):raise ValueError('Ruta inválida')
    import annotation_store
    items=annotation_store.read(p,path)['annotations']
    found=next((a for a in items if a.get('id')==ident and a.get('type')=='comment'),None)
    if not found:raise ValueError('Comentario perdido o eliminado')
    return found

def catalog(root):
    data=load(root);latest={}
    for e in data['events']:latest[(e['path'],e['comment_id'])]=e
    rows=[]
    for key,e in latest.items():
        row=dict(e)
        try:
            c=comment(root,*key);row.update(available=True,title=c.get('title') or c.get('quote','')[:120],changed=e['comment_hash']!=learning.digest(c.get('comment','')))
        except (ValueError,OSError,json.JSONDecodeError):row.update(available=False,title='Comentario no disponible')
        rows.append(row)
    return {'items':sorted(rows,key=lambda e:e['due_at']),'note':'Autoevaluación voluntaria; no es una nota ni acredita aprendizaje'}
def save(root,body):
    choice=body.get('choice');path=body.get('path');ident=body.get('comment_id')
    if choice not in ('easy','hard','later') or body.get('revealed') is not True:raise ValueError('Revelá el comentario antes de autoevaluar')
    c=comment(root,path,ident);now=datetime.now(timezone.utc);days=learning.config(root)['review_days'];interval=days[-1] if choice=='easy' else days[0]
    event={'id':str(uuid.uuid4()),'path':path,'comment_id':ident,'comment_hash':learning.digest(c.get('comment','')),'choice':choice,'at':now.isoformat(),'due_at':(now+timedelta(days=interval)).isoformat(),'feedback':str(body.get('feedback') or '')[:500]}
    with file_lock(root/REL):
        data=load(root);data['events'].append(event);atomic_json(root/REL,data)
    return catalog(root)

def errors(root):
    from study import load_progress
    rows=[]
    for attempt in load_progress(root)['attempts']:
        for finding in attempt.get('findings',[]):
            # Evidence confirms the quoted passage, not the interpretation. Label conservatively.
            quote=finding.get('evidence_quote');eid=finding.get('evidence_id');e=next((e for e in attempt.get('evidence',[]) if e.get('id')==eid),None)
            if quote and e and quote in e.get('excerpt',''):
                try:available=resolve(root,e.get('path')).is_file()
                except (ValueError,OSError,TypeError):available=False
                rows.append({'attempt_id':attempt['id'],'question':attempt.get('question',''),'path':e.get('path'),'available':available,'finding':finding,'score':attempt.get('score'),'label':'Hallazgo con cita; interpretación por revisar'})
    return {'items':rows,'note':'Sólo hallazgos con una cita local comprobable; no confirma automáticamente un error conceptual'}
