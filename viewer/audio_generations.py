"""Immutable narration generations alongside untouched historical caches."""
from __future__ import annotations
import json
from contextlib import ExitStack
import uuid
from pathlib import Path
import audio_settings
import read_aloud
from speech_document import extract
from storage import atomic_json, file_lock

LEGACY='legacy'

def generation_dir(root,repo,path,ident):
    folder=read_aloud._cache_dir(root,repo,path)
    if ident in (None,LEGACY):return folder
    try:
        if str(uuid.UUID(str(ident)))!=ident:raise ValueError()
    except (ValueError,TypeError,AttributeError):raise ValueError('generation_id inválido')
    result=(folder/'generations'/ident).resolve()
    if not result.is_relative_to(folder.resolve()):raise ValueError('Ruta de generación inválida')
    return result

def read_manifest(root,repo,path,ident=LEGACY):
    target=generation_dir(root,repo,path,ident)/'manifest.json'
    if not target.is_file():raise ValueError('Generación de audio no encontrada')
    value=json.loads(target.read_text(encoding='utf-8'))
    if not isinstance(value,dict) or value.get('version',1) not in (1,2) or not isinstance(value.get('chunks'),list) or not value['chunks'] or any(not isinstance(s,str) or not s.strip() for s in value['chunks']):raise ValueError('Manifiesto de audio inválido; se conservó sin regenerar')
    if ident!=LEGACY and (value.get('generation_id')!=ident or value.get('repo')!=repo or value.get('path')!=path or value.get('version')!=2):raise ValueError('Identidad de generación incompatible')
    return {**value,'generation_id':ident}

def load_index(root,repo,path):
    target=read_aloud._cache_dir(root,repo,path)/'index.json'
    if not target.exists():return {'version':1,'active_generation_id':LEGACY if (target.parent/'manifest.json').exists() else None,'generations':[],'requests':{}}
    value=json.loads(target.read_text())
    if not isinstance(value,dict) or value.get('version')!=1 or not isinstance(value.get('generations'),list) or any(not isinstance(i,str) or i==LEGACY for i in value['generations']) or len(set(value['generations']))!=len(value['generations']) or not isinstance(value.get('requests'),dict):raise ValueError('Índice de audio inválido; se conservó')
    for ident in value['generations']:generation_dir(root,repo,path,ident)
    if value.get('active_generation_id') not in [None,LEGACY,*value['generations']]:raise ValueError('Generación activa inválida')
    for request,row in value['requests'].items():
        uuid.UUID(request)
        if not isinstance(row,dict) or row.get('generation_id') not in value['generations']:raise ValueError('Request de generación inválido')
    return value

def _summary(root,repo,path,ident):
    payload=read_manifest(root,repo,path,ident);folder=generation_dir(root,repo,path,ident)
    prepared=[(folder/f'part-{i+1:04d}.mp3').is_file() and (folder/f'part-{i+1:04d}.mp3').stat().st_size>0 for i in range(len(payload['chunks']))]
    config=payload.get('config_snapshot') or {key:payload.get(key) for key in ('model','voice','instructions','speed')}
    return {'generation_id':ident,'voice':payload.get('voice'),'model':payload.get('model'),'profile':payload.get('profile','academic'),'created_at':payload.get('created_at'),'config_hash':payload.get('config_hash') or audio_settings.digest(config),'source_hash':payload.get('source_hash'),'speech_hash':payload.get('speech_hash'),'parts':len(prepared),'prepared_parts':sum(prepared),'ready':bool(prepared[0]),'prepared':prepared,'legacy':ident==LEGACY,'config_snapshot':config,'bytes':sum(p.stat().st_size for p in folder.glob('part-*') if p.is_file())}

def inventory(root,repo,path,source):
    index=load_index(root,repo,path);identifiers=list(index['generations'])
    if (read_aloud._cache_dir(root,repo,path)/'manifest.json').exists():identifiers.insert(0,LEGACY)
    items=[_summary(root,repo,path,ident) for ident in identifiers]
    settings=audio_settings.read(root)
    raw=source.read_text(encoding='utf-8');source_hash=audio_settings.hashlib.sha256(raw.encode()).hexdigest()
    for item in items:
        if item['source_hash']:item['source_changed']=item['source_hash']!=source_hash
        else:
            legacy=read_manifest(root,repo,path,item['generation_id'])
            item['source_changed']=' '.join(' '.join(legacy['chunks']).split())!=' '.join(read_aloud.markdown_to_speech_text(raw).split())
    return {'items':items,'active_generation_id':index['active_generation_id'],'settings':settings,'source_hash':source_hash,'projection_hash':getattr(source,'projection_hash',None)}

def create(root,repo,path,source,body):
    request=str(uuid.UUID(str(body.get('request_id') or '')))
    base=body.get('base_generation_id');index_path=read_aloud._cache_dir(root,repo,path)/'index.json'
    with file_lock(index_path):
        index=load_index(root,repo,path);old=index['requests'].get(request)
        if old:
            if old.get('base_generation_id')!=base or old.get('config_revision')!=body.get('config_revision') or old.get('manual_ranges',[])!=(body.get('manual_ranges') or []):raise RuntimeError('request_id ya corresponde a otra generación')
            ident=old['generation_id']
        else:
            settings=audio_settings.read(root)
            if body.get('config_revision')!=settings['revision']:raise RuntimeError('Los ajustes cambiaron; revisalos antes de generar')
            if base!=index['active_generation_id']:raise RuntimeError('La versión activa cambió en otra pestaña')
            # Fail closed even when the previous generation is not being selected.
            if base is not None:read_manifest(root,repo,path,base)
            raw=source.read_text(encoding='utf-8');extracted=extract(raw,settings['effective']['omissions'],body.get('manual_ranges'))
            chunks=read_aloud.split_speech_text(extracted['text'])
            if not chunks:raise ValueError('No queda texto para narrar; no se llamó al proveedor')
            config=audio_settings.snapshot(settings['effective']);ident=str(uuid.uuid4());folder=generation_dir(root,repo,path,ident)
            payload={**extracted,'version':2,'repo':repo,'path':path,'generation_id':ident,'created_at':read_aloud._now(),'chunks':chunks,'source_chars':len(extracted['text']),'config_snapshot':config,'config_hash':settings['config_hash'],'profile':settings['effective']['profile'],'profile_version':settings['effective'].get('profile_version',1),'projection_hash':getattr(source,'projection_hash',None),'comment_ids':list(getattr(source,'comment_ids',())),'request_id':request,**{key:config[key] for key in ('model','voice','instructions','speed')}}
            atomic_json(folder/'manifest.json',payload)
            index['generations'].append(ident);index['requests'][request]={'generation_id':ident,'base_generation_id':base,'config_revision':settings['revision'],'manual_ranges':body.get('manual_ranges') or []};atomic_json(index_path,index)
    # Provider calls are outside the index lock; the per-part lock coalesces retries.
    result=read_aloud.generate_part(root,repo,path,source,0,generation_id=ident)
    if 'error' in result:return {**result,'generation_id':ident,'request_id':request,'previous_generation_id':base}
    if body.get('_sample'):return read_manifest(root,repo,path,ident)
    with file_lock(index_path):
        index=load_index(root,repo,path)
        if ident not in index['generations']:raise RuntimeError('El audio fue eliminado mientras se preparaba')
        if index['active_generation_id'] not in (base,ident):raise RuntimeError('Otra pestaña activó una versión; la nueva quedó disponible para elegir')
        index['active_generation_id']=ident;atomic_json(index_path,index)
    return read_manifest(root,repo,path,ident)

def activate(root,repo,path,ident,base):
    target=read_aloud._cache_dir(root,repo,path)/'index.json'
    with file_lock(target):
        index=load_index(root,repo,path)
        if index['active_generation_id']!=base:raise RuntimeError('La versión activa cambió en otra pestaña')
        if ident!=LEGACY and ident not in index['generations']:raise ValueError('Generación no registrada')
        if not _summary(root,repo,path,ident)['ready']:raise ValueError('Prepará la primera parte antes de activar esta versión')
        index['active_generation_id']=ident;atomic_json(target,index)
    return read_manifest(root,repo,path,ident)


def reset(root,repo,path,base):
    """Retire this document's cache; retain a recoverable copy outside its lookup path."""
    folder=read_aloud._cache_dir(root,repo,path)
    with file_lock(folder/'index.json'):
        index=load_index(root,repo,path)
        if index['active_generation_id']!=base:raise RuntimeError('El audio cambió en otra pestaña; volvé a intentar')
        with ExitStack() as locks:
            locks.enter_context(file_lock(folder/'manifest.json'))
            for manifest in sorted(folder.rglob('manifest.json')):
                payload=json.loads(manifest.read_text())
                for i in range(len(payload.get('chunks',[]))):
                    locks.enter_context(read_aloud._part_lock(manifest.parent/f'part-{i+1:04d}.mp3'))
            if folder.exists():
                archive=folder.parent/'retired'
                archive.mkdir(parents=True,exist_ok=True)
                folder.rename(archive/(folder.name+'-'+str(uuid.uuid4())))
    return {'deleted':True}
