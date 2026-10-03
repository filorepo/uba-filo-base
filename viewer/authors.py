"""Canonical author cards, optimistic edits, and an explicitly requested source index."""
from __future__ import annotations
import hashlib
import json
import re
import unicodedata
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from storage import atomic_json, atomic_bytes, file_lock
from media import safe_url

ID_RE=re.compile(r'^[a-z][a-z0-9-]{0,63}$')
ABSENT=hashlib.sha256(b'author:absent').hexdigest()

def normalized(text):
    return ''.join(c for c in unicodedata.normalize('NFD',text.casefold()) if not unicodedata.combining(c))


def path_for(root, ident):
    if not isinstance(ident,str) or not ID_RE.fullmatch(ident): raise ValueError('ID de autor inválido')
    folder=(root/'carrera/autores').resolve()
    if not folder.is_relative_to(root.resolve()): raise ValueError('Directorio de autores fuera del repositorio')
    path=(folder/(ident+'.json')).resolve()
    if path.parent!=folder: raise ValueError('Ruta de autor inválida')
    return path


def validate(body, ident):
    if not isinstance(body,dict) or body.get('version')!=1 or body.get('id')!=ident:
        raise ValueError('Ficha de autor inválida o versión no compatible')
    if not isinstance(body.get('name'),str) or not 1<=len(body['name'].strip())<=120:
        raise ValueError('Nombre inválido')
    aliases=body.get('aliases')
    if not isinstance(aliases,list) or not 1<=len(aliases)<=20 or any(not isinstance(a,str) or not a.strip() or len(a)>120 for a in aliases):
        raise ValueError('Aliases inválidos')
    if not isinstance(body.get('body_md'),str) or not 1<=len(body['body_md'].strip())<=100_000 or body.get('review_status') not in ('draft','reviewed'):
        raise ValueError('Texto o estado editorial inválido')
    sources=body.get('sources')
    if not isinstance(sources,list) or not sources or len(sources)>30: raise ValueError('La ficha necesita fuentes')
    for source in sources:
        if not isinstance(source,dict) or not isinstance(source.get('label'),str) or not source['label'].strip(): raise ValueError('Fuente inválida')
        if source.get('kind')=='url':
            if not safe_url(source.get('ref')): raise ValueError('URL de fuente inválida')
        elif source.get('kind')=='local':
            rel=source.get('path');repo=source.get('repo')
            if not isinstance(repo,str) or not isinstance(rel,str) or Path(rel).is_absolute() or '..' in Path(rel).parts or '\\' in rel: raise ValueError('Referencia local inválida')
        else: raise ValueError('Tipo de fuente inválido')
    return dict(body)


def get(root,ident):
    path=path_for(root,ident)
    if not path.is_file(): raise FileNotFoundError('Autor no encontrado')
    raw=path.read_bytes();body=validate(json.loads(raw),ident)
    return {**body,'revision':hashlib.sha256(raw).hexdigest()}


def catalog(root):
    folder=root/'carrera/autores';rows=[];digest=hashlib.sha256()
    if folder.exists():
        for path in sorted(folder.glob('*.json')):
            card=get(root,path.stem);rows.append(card);digest.update((path.name+card['revision']).encode())
    validate_aliases(rows)
    return {'items':[{k:a[k] for k in ('id','name','aliases','review_status','revision')} for a in rows], 'revision':digest.hexdigest()}


def validate_aliases(rows):
    owners={}
    for card in rows:
        for alias in [card['name'],*card['aliases']]:
            key=normalized(alias.strip())
            if key in owners and owners[key]!=card['id']: raise ValueError('Alias ambiguo entre autores: '+alias)
            owners[key]=card['id']


def save(root,ident,body,base_revision):
    path=path_for(root,ident);card=validate(body,ident)
    if not isinstance(base_revision,str): raise ValueError('base_revision requerida')
    with file_lock(root/'carrera/autores/.catalog.lock'):
        raw=path.read_bytes() if path.exists() else None
        current=hashlib.sha256(raw).hexdigest() if raw is not None else ABSENT
        if current!=base_revision: raise RuntimeError('author_conflict')
        if raw is not None: validate(json.loads(raw),ident)
        index=catalog(root)
        validate_aliases([row for row in index['items'] if row['id']!=ident]+[card])
        if raw is not None:
            backup=root/'.meta/.backups/authors'/ident/(current+'.json')
            if not backup.exists(): atomic_bytes(backup,raw)
        if (hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else ABSENT)!=base_revision: raise RuntimeError('author_conflict')
        card.pop('revision',None);card['updated_at']=datetime.now(timezone.utc).isoformat(timespec='seconds')
        atomic_json(path,card)
        return get(root,ident)


@lru_cache(maxsize=512)
def _indexed_file(filename,mtime,size):
    path=Path(filename)
    if size>2_500_000:return None
    raw=path.read_bytes();decoded=raw.decode('utf-8',errors='replace');text=normalized(decoded)
    heading=re.search(r'(?m)^#\s+(.+?)\s*$',decoded)
    title=heading.group(1).strip() if heading else path.stem.replace('_',' ').replace('-',' ')
    title=re.sub(r'\[([^]]+)\]\([^)]+\)',r'\1',title)
    title=re.sub(r'[*_`#]+','',title).strip()
    return (text,hashlib.sha256(raw).hexdigest(),title[:180])


@lru_cache(maxsize=1024)
def _file_hits(filename,mtime,size,aliases):
    indexed=_indexed_file(filename,mtime,size)
    if indexed is None:return None
    text,source_hash,title=indexed
    keys=tuple(dict.fromkeys(normalized(a) for a in aliases))
    if not any(key in text for key in keys):
        return {'count':0,'source_hash':source_hash,'title':title}
    pattern='|'.join(re.escape(key) for key in sorted(keys,key=len,reverse=True))
    count=sum(1 for _ in re.finditer(r'(?<!\w)(?:'+pattern+r')(?!\w)',text))
    return {'count':count,'source_hash':source_hash,'title':title}


def warm_occurrence_index(repos):
    """Read and normalize the local corpus once before serving author lookups."""
    for repo,info in repos.items():
        if repo=='base' or not info.get('exists',True):continue
        source_root=info['root'].resolve()
        for path in source_root.rglob('*.md'):
            resolved=path.resolve()
            if not resolved.is_relative_to(source_root):continue
            rel=resolved.relative_to(source_root)
            if any(part.startswith('.') or part in ('node_modules','__data','output','prompts','templates') for part in rel.parts):continue
            stat=resolved.stat()
            _indexed_file(str(resolved),stat.st_mtime_ns,stat.st_size)


def occurrences(root,ident,repos,offset=0,limit=20):
    card=get(root,ident);results=[];skipped=0
    for repo,info in repos.items():
        if repo=='base': continue
        for path in sorted(info['root'].rglob('*.md')):
            rel=path.relative_to(info['root'])
            if any(part.startswith('.') or part in ('node_modules','__data','output','prompts','templates') for part in rel.parts): continue
            if not path.resolve().is_relative_to(info['root'].resolve()) or any(part.startswith('.') or part=='__data' for part in path.resolve().relative_to(info['root'].resolve()).parts): continue
            stat=path.stat();hit=_file_hits(str(path),stat.st_mtime_ns,stat.st_size,tuple([card['name'],*card['aliases']]))
            if hit is None: skipped+=1;continue
            if hit['count']:
                pdf=path.with_suffix('.pdf')
                results.append({'repo':repo,'path':rel.as_posix(),'count':hit['count'],'source_hash':hit['source_hash'],'title':hit['title'],'modified_at':datetime.fromtimestamp(stat.st_mtime,timezone.utc).isoformat(timespec='seconds'),'pdf_path':pdf.relative_to(info['root']).as_posix() if pdf.is_file() else None})
    results.sort(key=lambda item:(item['modified_at'],item['repo'],item['path']),reverse=True)
    return {'id':ident,'total':len(results),'offset':offset,'limit':limit,'items':results[offset:offset+limit],'skipped_large_files':skipped}


def connections(root,ident,repos,offset=0,limit=20):
    """Derived lexical connections; never infer official academic status."""
    import resources
    card=get(root,ident);aliases=[normalized(a) for a in [card['name'],*card['aliases']]];rows=[]
    for repo,info in repos.items():
        if not info.get('exists',True):continue
        matches=occurrences(root,ident,{repo:info},0,100000)['items']
        occurrence_paths={i['path'] for i in matches}
        seen=set()
        for item in resources.catalog(info['root'])['items']:
            text=normalized(' '.join([item.get('title',''),item.get('description',''),*item.get('topics',[])]))
            if occurrence_paths.intersection(item.get('related_sources',[])) or any(re.search(r'(?<!\w)'+re.escape(a)+r'(?!\w)',text) for a in aliases):
                try:resources.resolve(info['root'],item['path']);available=True
                except (ValueError,OSError):available=False
                rows.append({'repo':repo,'path':item['path'],'title':item['title'],'available':available,'relation':'Coincidencia local; no implica equivalencia conceptual'})
                seen.add(item['path'])
        for item in matches:
            if not item['path'].startswith('bibliografia/') or item['path'] in seen:continue
            rows.append({'repo':repo,'path':item['path'],'title':item['title'],'available':True,'relation':'Mención textual en bibliografía'})
            seen.add(item['path'])
    return {'total':len(rows),'offset':offset,'items':rows[offset:offset+limit]}
