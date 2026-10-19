"""Canonical author cards, optimistic edits, and an explicitly requested source index."""
from __future__ import annotations
import hashlib
import json
import re
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from storage import atomic_json, atomic_bytes, file_lock
from media import safe_url

ID_RE=re.compile(r'^[a-z][a-z0-9-]{0,63}$')
ABSENT=hashlib.sha256(b'author:absent').hexdigest()
WIKIDATA_API='https://www.wikidata.org/w/api.php'
HONORIFICS=('st.','st','saint','san','santo','santa')
AUTHOR_CONTENT_SCHEMA_VERSION=1
AUTHOR_CONTENT_SECTIONS=('Perfil histórico','Contexto intelectual','Obras y transmisión','Tesis y conceptos centrales','Problemas e interpretaciones','Recepción e influencia','Cautelas historiográficas','Fuente editorial')

def normalized(text):
    return ''.join(c for c in unicodedata.normalize('NFD',text.casefold()) if not unicodedata.combining(c))


def matching_aliases(values):
    """Expand safe written variants while preserving explicit canonical aliases."""
    expanded=[]
    for raw in values:
        value=' '.join(str(raw).strip().split())
        if not value:continue
        expanded.append(value)
        plain=normalized(value)
        stripped=re.sub(r'^(?:st\.?|saint|san|santo|santa)\s+','',plain,flags=re.I)
        if stripped!=plain:
            expanded.append(stripped)
            expanded.extend(prefix+' '+stripped for prefix in HONORIFICS)
    return list(dict.fromkeys(expanded))


def _wikidata(params,opener=urllib.request.urlopen):
    query=urllib.parse.urlencode({**params,'format':'json','formatversion':2})
    request=urllib.request.Request(WIKIDATA_API+'?'+query,headers={'User-Agent':'uba-filo-viewer/1.0 (local author catalog)'})
    try:
        with opener(request,timeout=12) as response:return json.load(response)
    except Exception as exc:
        raise RuntimeError('No se pudo consultar Wikidata') from exc


@lru_cache(maxsize=4)
def _name_index(filename,mtime_ns):
    data=json.loads(Path(filename).read_text(encoding='utf-8'))
    if data.get('version')!=1 or not isinstance(data.get('items'),list):raise ValueError('Índice local de autores inválido')
    return data['items']


def search_candidates(root,query,opener=None):
    if not isinstance(query,str) or not 3<=len(query.strip())<=80:raise ValueError('Escribí al menos tres caracteres')
    query=query.strip();prefix=normalized(query);existing=catalog(root)['items'];owners={normalized(alias):row for row in existing for alias in [row['name'],*row['aliases']]}
    items=[];seen=set()
    def rank(name,aliases):
        values=[normalized(name),*(normalized(value) for value in aliases)]
        if values[0]==prefix:return (0,len(values[0]))
        if any(word.startswith(prefix) for word in values[0].split()):return (1,len(values[0]))
        if values[0].startswith(prefix):return (2,len(values[0]))
        if prefix in values[1:]:return (3,min((len(value) for value in values[1:] if value==prefix),default=999))
        if any(word.startswith(prefix) for value in values[1:] for word in value.split()):return (4,min(map(len,values[1:]),default=999))
        return (5,min(map(len,values[1:]),default=999))
    for row in existing:
        if not any(normalized(value).startswith(prefix) for value in [row['name'],*row['aliases']]):continue
        full=get(root,row['id']);qid=(full.get('wikidata') or {}).get('qid')
        items.append({'qid':qid,'name':row['name'],'description':'Ficha existente en el catálogo','aliases':row['aliases'][:8],'existing_id':row['id'],'_rank':rank(row['name'],row['aliases'])});seen.add(qid or row['id'])
    index_path=root/'carrera/author_names.json'
    if not index_path.is_file():raise ValueError('Falta el índice local de nombres de autores')
    for row in _name_index(str(index_path),index_path.stat().st_mtime_ns):
        label=str(row.get('name') or '').strip();aliases=[str(a).strip() for a in row.get('aliases',[]) if str(a).strip()]
        if not label or not any(normalized(value).startswith(prefix) for value in [label,*aliases]):continue
        owner=next((owners.get(normalized(value)) for value in [label,*aliases] if owners.get(normalized(value))),None)
        key=(owner or {}).get('id') or row.get('qid')
        if key in seen:continue
        items.append({'qid':row.get('qid'),'name':label,'description':'Índice local de Stanford Encyclopedia of Philosophy','aliases':aliases[:8],
          'existing_id':owner['id'] if owner else None,'_rank':rank(label,aliases)})
        seen.add(key)
    items.sort(key=lambda item:(item['_rank'],normalized(item['name'])))
    return {'query':query,'items':[{key:value for key,value in item.items() if key!='_rank'} for item in items[:10]],'source':'Stanford Encyclopedia of Philosophy'}


def _slug(value):
    value=re.sub(r'[^a-z0-9]+','-',normalized(value)).strip('-')
    return (value or 'autor')[:64].rstrip('-')


def _indexed_identity(root,qid):
    path=root/'carrera/author_names.json'
    if not path.is_file():return {}
    data=json.loads(path.read_text(encoding='utf-8'))
    return next((row for row in data.get('items',[]) if row.get('qid')==qid),{})


def author_body_template(name,description,sep_url=None):
    source=(f'Fuente principal: [Stanford Encyclopedia of Philosophy]({sep_url}). ' if sep_url else 'No se encontró una entrada individual de SEP en el índice local. ')
    sections=(
      ('Perfil histórico','[Redactar una síntesis biográfica prudente y distinguir datos firmes, testimonios y tradición.]'),
      ('Contexto intelectual','[Situar problemas, interlocutores, escuelas y marco histórico.]'),
      ('Obras y transmisión','[Describir obras, fragmentos, testimonios y estado de conservación.]'),
      ('Tesis y conceptos centrales','[Exponer las posiciones principales con subsecciones `####` cuando haya más de un núcleo.]'),
      ('Problemas e interpretaciones','[Presentar debates académicos y alternativas interpretativas sin convertirlas en hechos.]'),
      ('Recepción e influencia','[Explicar la recepción posterior y su alcance.]'),
      ('Cautelas historiográficas','[Declarar límites de las fuentes, atribuciones discutidas y anacronismos que deben evitarse.]'),
      ('Fuente editorial',source+'El texto final debe ser una síntesis original y fiel en español, no una traducción ni reproducción íntegra. Indicar la entrada y la edición consultadas.'),
    )
    body=f'## {name}\n\n{description[:1].upper()+description[1:].rstrip(".")}.\n'
    return body+''.join(f'\n### {heading}\n\n{text}\n' for heading,text in sections)


def create_from_wikidata(root,qid,repo=None,path=None,opener=urllib.request.urlopen):
    if not isinstance(qid,str) or not re.fullmatch(r'Q[1-9]\d*',qid):raise ValueError('Identificador Wikidata inválido')
    data=_wikidata({'action':'wbgetentities','ids':qid,'props':'labels|aliases|descriptions|sitelinks','languages':'es|en','languagefallback':1},opener)
    entity=(data.get('entities') or {}).get(qid) or {}
    def term(group,language):return str(((entity.get(group) or {}).get(language) or {}).get('value') or '').strip()
    name=term('labels','es') or term('labels','en')
    if not name:raise ValueError('Wikidata no devolvió un nombre utilizable')
    existing=catalog(root)['items']
    for row in existing:
        try:
            full=get(root,row['id'])
        except (OSError,ValueError):continue
        if (full.get('wikidata') or {}).get('qid')==qid or normalized(name) in {normalized(v) for v in [row['name'],*row['aliases']]}:
            return {**full,'created':False}
    aliases=[]
    for language in ('es','en'):
        label=term('labels',language)
        if label:aliases.append(label)
        aliases.extend(str(item.get('value') or '').strip() for item in (entity.get('aliases') or {}).get(language,[]) if item.get('value'))
    aliases=[value for value in dict.fromkeys(aliases) if value]
    description=term('descriptions','es') or term('descriptions','en') or 'Autor registrado en Wikidata.'
    ident=_slug(name);base=ident;suffix=2
    occupied={row['id'] for row in existing}
    while ident in occupied:ident=(base[:60]+'-'+str(suffix));suffix+=1
    indexed=_indexed_identity(root,qid);sep_url=indexed.get('sep_url')
    wikidata_url='https://www.wikidata.org/wiki/'+qid
    sources=[{'kind':'url','ref':wikidata_url,'label':f'Wikidata · {qid}'}]
    if sep_url:sources.insert(0,{'kind':'url','ref':sep_url,'label':f'Stanford Encyclopedia of Philosophy · {name}'})
    sitelinks=entity.get('sitelinks') or {};wiki=sitelinks.get('eswiki') or sitelinks.get('enwiki')
    if wiki and wiki.get('title'):
        language='es' if 'eswiki' in sitelinks else 'en'
        sources.append({'kind':'url','ref':f'https://{language}.wikipedia.org/wiki/'+urllib.parse.quote(wiki['title'].replace(' ','_')),'label':f'Wikipedia ({language}) · {wiki["title"]}'})
    if repo and path:sources.append({'kind':'local','repo':repo,'path':path,'label':'Mención local desde la que se creó la ficha'})
    body_md=author_body_template(name,description,sep_url)
    card={'version':1,'id':ident,'name':name,'aliases':aliases[:20] or [name],'body_md':body_md,'sources':sources,
      'review_status':'draft','editorial_note':'Borrador inicial creado desde Wikidata; requiere revisión académica y editorial.',
      'content_schema_version':AUTHOR_CONTENT_SCHEMA_VERSION,
      'wikidata':{'qid':qid,'url':wikidata_url,'description':description},
      **({'sep':{'url':sep_url,'mode':'sintesis-original-es'}} if sep_url else {})}
    return {**save(root,ident,card,ABSENT),'created':True}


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
    schema_version=body.get('content_schema_version')
    if schema_version is not None and schema_version!=AUTHOR_CONTENT_SCHEMA_VERSION:
        raise ValueError('Versión de estructura de contenido de autor no compatible')
    if schema_version==AUTHOR_CONTENT_SCHEMA_VERSION and body.get('review_status')=='reviewed':
        headings=re.findall(r'(?m)^### ([^#\n].*?)\s*$',body['body_md'])
        if tuple(headings)!=AUTHOR_CONTENT_SECTIONS:
            raise ValueError('La ficha revisada debe respetar exactamente la estructura canónica de autores')
        if re.search(r'(?m)^\[(?:Redactar|Situar|Describir|Exponer|Presentar|Explicar|Declarar)',body['body_md']):
            raise ValueError('La ficha revisada todavía contiene instrucciones de la plantilla')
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
    keys=tuple(dict.fromkeys(normalized(a) for a in matching_aliases(aliases)))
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
