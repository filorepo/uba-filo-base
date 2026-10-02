"""Revision-protected TODO edits and explicit manual Now selection."""
import hashlib,json,re,uuid
from pathlib import Path
from storage import file_lock,atomic_json,atomic_bytes
import home

NOW=Path('.meta/todo_now.json')
def revision(root):
    p=root/'TODO.md';raw=p.read_bytes() if p.exists() else b'todo:absent'
    if (root/NOW).exists():raw+=b'\0'+(root/NOW).read_bytes()
    return hashlib.sha256(raw).hexdigest()
def key(item):return hashlib.sha256((str(item['line'])+'\0'+item['title']+'\0'+item.get('description','')).encode()).hexdigest()[:24]
def catalog(root):
    with file_lock(root/'TODO.md'):return _catalog(root)
def _catalog(root):
    data=json.loads((root/NOW).read_text()) if (root/NOW).exists() else {'version':1,'items':[]}
    if not isinstance(data,dict) or data.get('version')!=1 or not isinstance(data.get('items'),list) or len(data['items'])>3 or any(not isinstance(k,str) for k in data['items']):raise ValueError('Lista Ahora inválida')
    items=home.load_todos(root)
    return {'revision':revision(root),'items':[{**i,'key':key(i),'now':key(i) in data['items']} for i in items],'now':data['items']}
def mutate(root,body,label=''):
    with file_lock(root/'TODO.md'):
        if body.get('base_revision')!=revision(root):raise RuntimeError('TODO cambió en otra pestaña; recargá sin perder tu borrador')
        before=catalog(root)
        if body.get('action')=='now':
            keys=body.get('items')
            valid={i['key'] for i in before['items'] if i['status']!='completo'}
            if not isinstance(keys,list) or len(keys)>3 or len(set(keys))!=len(keys) or any(k not in valid for k in keys):raise ValueError('Ahora admite hasta tres tareas pendientes elegidas manualmente')
            atomic_json(root/NOW,{'version':1,'items':keys});return catalog(root)
        if (root/'TODO.md').exists():atomic_bytes(root/'.meta/.backups/todo'/(revision(root)+'.md'),(root/'TODO.md').read_bytes())
        if body.get('action')=='capture':
            from reading_list import document
            from urllib.parse import quote
            import annotation_store
            path=body.get('path');source=document(root,path)
            sidecar=root/'.meta'/(path+'.json')
            notes=annotation_store.read(sidecar,path,str(body.get('repo'))).get('annotations',[])
            ident=body.get('comment_id');note=next((a for a in notes if a.get('id')==ident and a.get('type')=='comment'),None)
            if not note or 'duda' not in [t.lower() for t in note.get('tags',[])]:raise ValueError('Comentario Duda no encontrado; recargá antes de capturarlo')
            href='#/'+quote(str(body.get('repo')),safe='')+'/__comment__/'+quote(quote(ident,safe=''),safe='')+'/'+quote(path,safe='/')
            description=str(body.get('description') or '')+'\n\n[Volver al comentario y su fuente]('+href+')'
            body={**body,'action':'add','description':description}
        before_lines=len((root/'TODO.md').read_text().splitlines()) if (root/'TODO.md').exists() else 0
        result=home.mutate_todo(root,body,label=label)
        if 'error' in result:raise ValueError(result['error'])
        # Preserve explicit selection through line shifts/title edits, without
        # attributing a deleted task to a new row at the same line.
        after=home.load_todos(root);chosen=[]
        action=body.get('action','status');line=body.get('line')
        delta=len((root/'TODO.md').read_text().splitlines())-before_lines
        for old in before['items']:
            if not old['now'] or (action in ('delete','remove') and old['line']==line):continue
            expected=old['line']+(delta if isinstance(line,int) and old['line']>line else 0)
            match=next((i for i in after if i['line']==expected and i['title']==old['title'] and i.get('description','')==old.get('description','')),None)
            if old['line']==line and action in ('update','edit'):match=result.get('todo')
            if match and match['status']!='completo':chosen.append(key(match))
        atomic_json(root/NOW,{'version':1,'items':chosen[:3]})
        return catalog(root)
