"""Local study resources; revisioned catalog and isolated HTML projection."""
from __future__ import annotations
import base64, hashlib, json, re, secrets, uuid
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit, urlencode
import markdown
from bs4 import BeautifulSoup
from storage import atomic_json, atomic_bytes, file_lock

TYPES={'map':'Mapa','comparison':'Comparación','outline':'Esquema','synthesis':'Síntesis','interactive':'Interactivo','other':'Otro'}
REL=Path('.meta/resources.json')
EXTS={'.md','.html','.htm','.pdf','.txt'}
ASSETS={'.png','.jpg','.jpeg','.webp','.gif','.svg','.css','.js','.woff','.woff2'}

def resolve(root,path,exts=EXTS,exists=True):
    if not isinstance(path,str) or not path or '\\' in path or urlsplit(path).scheme or Path(path).is_absolute() or any(p.startswith('.') or p=='__data' for p in Path(path).parts):raise ValueError('Ruta de recurso inválida')
    decoded=unquote(path)
    if any(p.startswith('.') or p=='__data' for p in Path(decoded).parts):raise ValueError('Ruta privada inválida')
    target=(root/decoded).resolve()
    if target.is_relative_to(root.resolve()) and any(p.startswith('.') or p=='__data' for p in target.relative_to(root.resolve()).parts):raise ValueError('Destino privado inválido')
    if not target.is_relative_to(root.resolve()) or target.suffix.lower() not in exts or (exists and not target.is_file()):raise ValueError('Archivo de recurso inválido o inexistente')
    return target

def revision(root):
    p=root/REL;return hashlib.sha256(p.read_bytes() if p.exists() else b'resources:absent').hexdigest()

def stored(root):
    p=root/REL;data=json.loads(p.read_text()) if p.exists() else {'version':1,'items':[]}
    if not isinstance(data,dict) or data.get('version')!=1 or not isinstance(data.get('items'),list):raise ValueError('Catálogo inválido; se conservó')
    order=data.get('order',[])
    if not isinstance(order,list) or any(not isinstance(i,str) for i in order) or len(order)!=len(set(order)):raise ValueError('Orden de recursos inválido; se conservó el catálogo')
    ids=set()
    for i in data['items']:
        if not isinstance(i,dict) or not isinstance(i.get('id'),str) or i['id'] in ids or not isinstance(i.get('path'),str):raise ValueError('Identidad de recurso inválida')
        ids.add(i['id'])
    return data

def derived(root):
    index=root/'resumenes/README.md'
    if not index.is_file():return []
    soup=BeautifulSoup(markdown.markdown(index.read_text(),extensions=['extra']),'html.parser');items={}
    # Historical indexes sometimes contain directory links; discover supported
    # files under resumenes as well, without moving or registering them.
    paths=set()
    for a in soup.find_all('a',href=True):
        raw=a['href'].split('#')[0]
        if urlsplit(raw).scheme:continue
        candidate=(index.parent/unquote(raw)).resolve()
        if candidate.is_relative_to((root/'resumenes').resolve()) and candidate.is_file() and candidate.suffix.lower() in EXTS:paths.add(candidate)
    for p in (root/'resumenes').rglob('*'):
        if p.is_file() and p.suffix.lower() in EXTS and p.name.lower()!='readme.md' and not any(s.startswith('.') for s in p.relative_to(root).parts):paths.add(p)
    for p in sorted(paths):
        try:path=resolve(root,p.relative_to(root).as_posix()).relative_to(root.resolve()).as_posix()
        except ValueError:continue
        title=p.stem.replace('_',' ')
        if p.suffix.lower()=='.md':
            m=re.search(r'^#{1,3}\s+(.+)$',p.read_text()[:4000],re.M)
            if m:title=m[1]
        if p.suffix.lower() in {'.html','.htm'}:
            page=BeautifulSoup(p.read_text()[:200000],'html.parser');heading=page.find('h1') or page.find('title')
            if heading:title=heading.get_text(' ',strip=True)[:300]
        fallback=p.with_suffix('.md') if p.suffix.lower() in {'.html','.htm'} else None
        items[path]={'id':hashlib.sha256(path.encode()).hexdigest()[:20],'title':title,'path':path,'type':'interactive' if fallback is not None else 'outline' if re.search(r'cuadro|esquema|sinoptico',path,re.I) else 'map' if 'mapa' in path.lower() else 'comparison' if 'compar' in path.lower() else 'synthesis','fallback_path':fallback.relative_to(root).as_posix() if fallback and fallback.is_file() else None,'topics':[],'exam_ids':[exam for exam in ('primer_parcial','segundo_parcial') if exam in path],'related_sources':[],'description':'','derived':True}
    return list(items.values())

def catalog(root):
    with file_lock(root/REL):return _catalog(root)
def _catalog(root):
    data=stored(root);paths={i['path'] for i in data['items']}
    items=[*data['items'],*(i for i in derived(root) if i['path'] not in paths)]
    result=[]
    for row in items:
        item=dict(row)
        try:resolve(root,item['path']);item['missing']=False
        except ValueError:item['missing']=True
        try:item['deletion_files']=deletion_files(root,item)
        except ValueError as exc:item['delete_error']=str(exc)
        result.append(item)
    return {'version':1,'items':result,'order':data.get('order',[]),'revision':revision(root),'types':TYPES}

def reorder(root,body):
    """Persist presentation order without registering or editing derived resources."""
    with file_lock(root/REL):
        current=_catalog(root)
        if body.get('base_revision')!=current['revision']:
            raise RuntimeError('El catálogo cambió; actualizalo antes de ordenar')
        ids=body.get('ids')
        if not isinstance(ids,list) or any(not isinstance(i,str) for i in ids) or len(set(ids))!=len(ids):
            raise ValueError('Orden de recursos inválido')
        if set(ids)!={i['id'] for i in current['items']}:
            raise RuntimeError('Los recursos cambiaron; actualizá el catálogo antes de ordenar')
        data=stored(root)
        if data.get('order',[])==ids:return current
        if (root/REL).exists():
            atomic_bytes(root/'.meta/.backups/resources'/(current['revision']+'.json'),(root/REL).read_bytes())
        data['order']=ids
        atomic_json(root/REL,data)
        return _catalog(root)


def save(root,body):
    with file_lock(root/REL):
        if body.get('base_revision')!=revision(root):raise RuntimeError('El catálogo cambió; recargá antes de guardar')
        data=stored(root);item=body.get('item')
        if not isinstance(item,dict):raise ValueError('Recurso inválido')
        title=item.get('title');path=item.get('path');kind=item.get('type','other')
        if not isinstance(title,str) or not title.strip() or len(title)>300 or kind not in TYPES:raise ValueError('Título o tipo inválido')
        mode=body.get('mode','existing');target=resolve(root,path,exists=mode=='existing')
        if mode not in ('existing','markdown','import'):raise ValueError('Modo de alta inválido')
        if mode!='existing':
            if not path.startswith('resumenes/') or target.exists():raise ValueError('Elegí un destino nuevo bajo resumenes; no se sobrescriben archivos')
            if mode=='markdown':
                if target.suffix!='.md':raise ValueError('El documento nuevo debe ser Markdown')
                raw=('# '+title.strip()+'\n\n').encode()
            else:
                try:raw=base64.b64decode(body.get('content_base64',''),validate=True)
                except (ValueError,TypeError):raise ValueError('Archivo importado inválido')
                if not raw or len(raw)>5*1024*1024:raise ValueError('Archivo importado: máximo 5 MiB')
        if any(i['path']==path for i in data['items']):raise ValueError('Ese archivo ya está registrado')
        fields={}
        for key in ('topics','exam_ids','related_sources'):
            value=item.get(key,[])
            if not isinstance(value,list) or len(value)>30 or any(not isinstance(v,str) or len(v)>300 for v in value):raise ValueError('Lista de etiquetas/fuentes inválida')
            if key=='related_sources':
                for v in value:resolve(root,v)
            fields[key]=value
        fallback=item.get('fallback_path')
        if fallback:resolve(root,fallback,{'.md'})
        description=item.get('description','')
        if not isinstance(description,str) or len(description)>2000:raise ValueError('Descripción inválida')
        row={'id':str(uuid.uuid4()),'title':title.strip(),'path':path,'type':kind,'fallback_path':fallback,'description':description,'updated_at':datetime.now(timezone.utc).isoformat(),**fields}
        if mode!='existing':atomic_bytes(target,raw)
        if (root/REL).exists():atomic_bytes(root/'.meta/.backups/resources'/(revision(root)+'.json'),(root/REL).read_bytes())
        data['items'].append(row);atomic_json(root/REL,data)
        return catalog(root)

def html_view(root,repo,path):
    target=resolve(root,path,{'.html','.htm'});soup=BeautifulSoup(target.read_text(),'html.parser');nonce=secrets.token_urlsafe(24);sources=set()
    for node in list(soup.select('iframe,object,embed,base,form,meta[http-equiv]')):node.decompose()
    def local(raw):
        if not raw or urlsplit(raw).scheme or raw.startswith('//'):return None
        p=(target.parent/unquote(raw.split('#')[0])).resolve()
        if not p.is_relative_to(root.resolve()):return None
        return p.relative_to(root.resolve()).as_posix()
    for node in soup.find_all(True):
        for attr in list(node.attrs):
            if attr.startswith('on'):del node[attr]
        for attr in ('src','href','poster'):
            raw=node.get(attr)
            if not isinstance(raw,str):continue
            if node.name=='a' and raw.startswith('#'):continue
            rel=local(raw)
            if node.name=='a':
                try:resolve(root,rel,{'.md','.pdf','.txt'})
                except (ValueError,TypeError):node.attrs.pop(attr,None);continue
                sources.add(rel);node['href']='#';node['data-open-source']=rel;node.attrs.pop('target',None)
            else:
                try:resolve(root,rel,ASSETS)
                except (ValueError,TypeError):node.attrs.pop(attr,None);continue
                # Assets must belong to the resource package, not arbitrary repo files.
                asset=resolve(root,rel,ASSETS)
                if not asset.is_relative_to(target.parent):node.attrs.pop(attr,None);continue
                node[attr]='/api/resource-asset?'+urlencode({'repo':repo,'path':path,'asset':rel})
        if node.name=='script':node['nonce']=nonce
    bridge=soup.new_tag('script',nonce=nonce)
    bridge.string="document.addEventListener('click',e=>{const a=e.target.closest('a[data-open-source]');if(a){e.preventDefault();parent.postMessage({type:'openSource',resource_path:"+json.dumps(path)+",path:a.dataset.openSource},'*');}});"
    (soup.body or soup).append(bridge)
    csp=f"default-src 'none'; script-src 'nonce-{nonce}'; style-src 'unsafe-inline' 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-scripts allow-modals"
    return str(soup).encode(),csp,sorted(sources)

def asset(root,path,name):
    target=resolve(root,path,{'.html','.htm'});p=resolve(root,name,ASSETS)
    if not p.is_relative_to(target.parent):raise ValueError('Asset fuera del paquete autorizado')
    return p

def deletion_files(root,item):
    paths=list(dict.fromkeys(p for p in (item['path'],item.get('fallback_path')) if p))
    files=[]
    for path in paths:
        if not path.startswith(('resumenes/','recursos/')) or Path(path).name.lower()=='readme.md':
            raise ValueError('Sólo se pueden borrar materiales bajo resumenes/ o recursos/; los índices y fuentes se conservan')
        target=resolve(root,path,exists=False)
        if (root/path).is_symlink():raise ValueError('No se borran enlaces simbólicos')
        if target.exists():files.append({'path':path,'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
    return files

def remove(root,body):
    with file_lock(root/REL):
        current=_catalog(root)
        if body.get('base_revision')!=current['revision']:raise RuntimeError('El catálogo cambió; actualizalo antes de borrar')
        item=next((i for i in current['items'] if i['id']==body.get('id')),None)
        if not item:raise ValueError('Recurso inexistente')
        files=deletion_files(root,item)
        if body.get('confirm') is not True or body.get('files')!=files:raise RuntimeError('Los archivos cambiaron; revisá de nuevo antes de borrar')
        paths={f['path'] for f in files}|{item['path']}
        for other in current['items']:
            if other['path'] not in paths and other.get('fallback_path') in paths:raise ValueError('Otro recurso comparte estos archivos; quitá primero esa vinculación')
        data=stored(root)
        data['items']=[i for i in data['items'] if i['path'] not in paths]
        originals={resolve(root,f['path']):resolve(root,f['path']).read_bytes() for f in files}
        catalog_raw=(root/REL).read_bytes() if (root/REL).exists() else None
        backup=root/'.meta/.backups/resources-deleted'/str(uuid.uuid4())
        for target,raw in originals.items():atomic_bytes(backup/target.relative_to(root.resolve()),raw)
        if catalog_raw:atomic_bytes(backup/'catalog.json',catalog_raw)
        try:
            for target in originals:target.unlink()
            atomic_json(root/REL,data)
        except OSError:
            for target,raw in originals.items():atomic_bytes(target,raw)
            if catalog_raw is not None:atomic_bytes(root/REL,catalog_raw)
            raise
        return _catalog(root)
