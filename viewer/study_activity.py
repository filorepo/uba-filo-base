"""Opt-in local observations; never updates reading states or questions."""
from __future__ import annotations
import hashlib,json,math,uuid
from datetime import datetime,timezone
from pathlib import Path
from storage import atomic_json,file_lock
from reading_list import document

SETTINGS=Path('.meta/activity_settings.json')
def now():return datetime.now(timezone.utc)
def settings(base):
    p=base/SETTINGS;raw=p.read_bytes() if p.exists() else b'activity:off'
    data=json.loads(raw) if p.exists() else {'version':1,'enabled':False}
    if not isinstance(data,dict) or data.get('version')!=1 or type(data.get('enabled')) is not bool:raise ValueError('Configuración de actividad inválida')
    return {**data,'revision':hashlib.sha256(raw).hexdigest()}
def configure(base,body):
    with file_lock(base/SETTINGS):
        if body.get('base_revision')!=settings(base)['revision']:raise RuntimeError('Los ajustes de actividad cambiaron')
        if type(body.get('enabled')) is not bool:raise ValueError('enabled debe ser booleano')
        atomic_json(base/SETTINGS,{'version':1,'enabled':body['enabled']});return settings(base)
def number(value):
    if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value):raise ValueError('Intervalo de actividad inválido')
    return float(value)
def validate(root,repo,event):
    if not isinstance(event,dict):raise ValueError('Evento inválido')
    for key in ('event_id','session_id'):
        if not isinstance(event.get(key),str):raise ValueError('Identidad del evento inválida')
        uuid.UUID(event[key])
    if event.get('repo')!=repo or event.get('mode','text') not in ('text','comments'):raise ValueError('Contexto de actividad inválido')
    path=event.get('path');document(root,path)
    kind=event.get('kind');payload=event.get('payload',{})
    if kind not in ('open','active_read','audio_interval','reading_state_changed') or not isinstance(payload,dict):raise ValueError('Tipo de actividad inválido')
    if not isinstance(event.get('client_timestamp'),str):raise ValueError('Fecha de evento inválida')
    timestamp=datetime.fromisoformat(event['client_timestamp'].replace('Z','+00:00'))
    if timestamp.tzinfo is None or abs((now()-timestamp).total_seconds())>172800:raise ValueError('Fecha del evento fuera de ventana')
    allowed={'open':set(),'active_read':{'start','end'},'audio_interval':{'start','end','content_start','content_end','part','duration'},'reading_state_changed':{'state'}}[kind]
    if set(payload)-allowed:raise ValueError('No se guardan cuerpos de documentos ni respuestas en actividad')
    if kind in ('active_read','audio_interval'):
        a,b=number(payload.get('start')),number(payload.get('end'))
        if not 0<b-a<=120 or abs(b-now().timestamp())>172800 or b>now().timestamp()+10:raise ValueError('Ventana activa inválida')
    ident=event.get('generation_id')
    if kind=='audio_interval':
        if not isinstance(ident,str):raise ValueError('Generación de audio inválida')
        if ident!='legacy':uuid.UUID(ident)
        a,b=number(payload.get('content_start')),number(payload.get('content_end'));duration=number(payload.get('duration'))
        if type(payload.get('part')) is not int or payload['part']<0 or not 0<=a<b<=duration+1 or duration>86400 or b-a>4*(payload['end']-payload['start'])+2:raise ValueError('Tramo de escucha inválido; seek no se acredita')
    if kind=='reading_state_changed':
        from reading_list import STATES
        if payload.get('state') not in STATES:raise ValueError('Estado inválido')
    return {k:event.get(k) for k in ('event_id','session_id','repo','path','mode','generation_id','kind','client_timestamp')}|{'server_timestamp':now().isoformat(),'payload':payload},timestamp.strftime('%Y-%m')
def append(root,repo,events,enabled):
    if not enabled:return {'accepted':0,'disabled':True}
    if not isinstance(events,list) or len(events)>100 or len(json.dumps(events))>65536:raise ValueError('Lote de actividad demasiado grande')
    rows=[validate(root,repo,e) for e in events];accepted=0
    with file_lock(root/'.meta/activity'):
        months={m for _,m in rows}
        for month in months:
            path=root/'.meta/activity'/(month+'.json')
            data=json.loads(path.read_text()) if path.exists() else {'version':1,'events':[]}
            if not isinstance(data,dict) or data.get('version')!=1 or not isinstance(data.get('events'),list):raise ValueError('Archivo de actividad inválido; se conservó')
            ids={e['event_id'] for e in data['events']}
            for event,m in rows:
                if m==month and event['event_id'] not in ids:ids.add(event['event_id']);data['events'].append(event);accepted+=1
            atomic_json(path,data)
    return {'accepted':accepted}
def events(root):
    rows=[]
    for p in sorted((root/'.meta/activity').glob('????-??.json')):
        data=json.loads(p.read_text())
        if not isinstance(data,dict) or data.get('version')!=1 or not isinstance(data.get('events'),list):raise ValueError('Archivo de actividad inválido')
        rows.extend(data['events'])
    return rows
def union(intervals):
    end=None;total=0
    for a,b in sorted(intervals):
        if end is None or a>end:total+=b-a;end=b
        elif b>end:total+=b-end;end=b
    return total
def summary(root):
    rows=events(root);active=[];audio=[];books={};coverage={}
    for e in rows:
        item=books.setdefault(e['path'],{'path':e['path'],'opens':0});p=e['payload']
        if e['kind']=='open':item['opens']+=1
        if e['kind']=='active_read':active.append((p['start'],p['end']))
        if e['kind']=='audio_interval':
            audio.append((p['start'],p['end']))
            key=(e['path'],e.get('generation_id'),p['part']);row=coverage.setdefault(key,{'path':e['path'],'generation_id':e.get('generation_id'),'part':p['part'],'duration':p['duration'],'ranges':[],'played_seconds':0})
            row['ranges'].append((p['content_start'],p['content_end']));row['played_seconds']+=p['content_end']-p['content_start']
    listening=[]
    for row in coverage.values():
        unique=union(row.pop('ranges'));row['covered_seconds']=unique;row['percent']=min(100,100*unique/row['duration']) if row['duration'] else None;listening.append(row)
    return {'opens':sum(b['opens'] for b in books.values()),'active_seconds':union(active),'audio_clock_seconds':union(audio),'books':list(books.values()),'listening':listening,'note':'Presencia y reproducción observadas; no prueban atención, aprendizaje ni lectura completa.'}
def clear(root):
    with file_lock(root/'.meta/activity'):
        for p in (root/'.meta/activity').glob('????-??.json'):p.unlink()
    return {'cleared':True}
