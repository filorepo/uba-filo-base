"""Read-only library projection. Editions are identified by directory + stem."""
import hashlib,json,re,subprocess,tempfile,threading,shutil
from functools import lru_cache
from pathlib import Path
import home,content_tags,reading_list
from resources import resolve
FORMATS={'.md','.pdf','.epub','.txt','.ppt','.pptx','.docx'}

def catalog(root):
    metadata=root/'.meta/library.json'
    data=json.loads(metadata.read_text()) if metadata.exists() else {'version':1,'items':{}}
    if not isinstance(data,dict) or data.get('version')!=1 or not isinstance(data.get('items'),dict):raise ValueError('Metadata de biblioteca inválida; se conservó')
    covers=json.loads(Path(__file__).with_name('book_covers.json').read_text())['items']
    repo=next((part for part in root.name.split('-') if part.isdigit()),'base')
    fichas=home.load_fichas(root);ficha_paths={f['path'] for item in fichas for f in item.get('files',[])}
    paths=set()
    if (root/'bibliografia').is_dir():
        paths.update(p for p in (root/'bibliografia').rglob('*') if p.is_file() and p.suffix.lower() in FORMATS and p.name.lower() not in {'readme.md','no_aplica.md'})
    paths.update(root/p for p in ficha_paths)
    groups={}
    for file in sorted(paths):
        try:target=resolve(root,file.relative_to(root).as_posix(),FORMATS)
        except (ValueError,OSError):continue
        rel=target.relative_to(root.resolve()).as_posix();edition=Path(rel).with_suffix('').as_posix()
        row=groups.setdefault(edition,{'id':hashlib.sha256(edition.encode()).hexdigest()[:24],'edition':edition,'title':target.stem.replace('_',' '),'author':None,'files':[],'kinds':[],'requirements':[],'exams':[],'topics':[],'states':[],'scope_notes':[],'cover':None,'warnings':[]})
        row['files'].append({'path':rel,'ext':target.suffix.lower()})
        if rel in ficha_paths or target.stem.startswith('ficha_de_clase'):row['kinds'].append('ficha');row['requirements'].append('required')
    tags=content_tags.load_store(root);labels={t['id']:t.get('label',t['id']) for t in tags['tags']};roles={t['id']:t.get('role') for t in tags['tags']}
    progress=reading_list.read_json(root/'.meta/reading_progress.json',{'items':{}}).get('items',{})
    for row in groups.values():
        raw=data['items'].get(row['edition'],data['items'].get(row['id'],{}))
        if not isinstance(raw,dict):raise ValueError('Ficha editorial inválida')
        for name in ('title','author'):
            if raw.get(name):
                if not isinstance(raw[name],str) or len(raw[name])>500:raise ValueError('Título/autor editorial inválido')
                row[name]=raw[name]
        for name in ('kinds','requirements','topics'):
            values=raw.get(name,[])
            if not isinstance(values,list) or any(not isinstance(v,str) for v in values):raise ValueError('Clasificación editorial inválida')
            row[name].extend(values)
        if raw.get('cover'):
            try:resolve(root,raw['cover'],{'.jpg','.jpeg','.png','.webp'});row['cover']=raw['cover']
            except ValueError:row['warnings'].append('Portada no disponible; se usa cubierta tipográfica')
        file_paths={f['path'] for f in row['files']}
        for assignment in tags.get('assignments',[]):
            if assignment.get('path') not in file_paths:continue
            ident=assignment.get('tag_id')
            if roles.get(ident)=='exam':row['exams'].append(ident)
            elif roles.get(ident)=='kind':row['kinds'].append(ident)
            if ident=='optativa':row['requirements'].append('optional')
            if not assignment.get('full',False):row['scope_notes'].append('Etiqueta referida a un fragmento; no al libro completo')
        for manifest in (root/'examenes').glob('*/lecturas.json'):
            payload=reading_list.read_json(manifest,{'items':[]})
            for item in payload.get('items',[]):
                if item.get('path') not in file_paths:continue
                row['exams'].append(manifest.parent.name)
                if item.get('requirement') in ('required','optional') and item.get('scope_confirmed') is True and (item.get('provenance') or payload.get('provenance')):row['requirements'].append(item['requirement'])
                if item.get('scope_ref'):row['scope_notes'].append('Alcance: '+str(item['scope_ref']))
        for path in file_paths:
            if path in progress:row['states'].append(progress[path].get('state','Por leer'))
        for name in ('kinds','requirements','topics','exams','states','scope_notes'):row[name]=sorted(set(row[name]))
        if not row['requirements']:row['requirements']=['unknown']
        if not row['states']:row['states']=['Sin registrar']
        row['files'].sort(key=lambda f:(f['ext']!='.md',f['ext']))
        md=next((f for f in row['files'] if f['ext']=='.md'),None)
        if md and not raw.get('title'):
            source=root/md['path'];heading=document_title(str(source),source.stat().st_mtime_ns,source.stat().st_size)
            if heading:row['title']=heading
        curated=covers.get(repo+'/'+row['edition'],{})
        for name in ('title','author','cover_url','cover_source'):
            if curated.get(name) and not raw.get(name):row[name]=curated[name]
        row['thumbnail_path']=next((f['path'] for f in row['files'] if f['ext']=='.pdf' and f['path'].startswith('bibliografia/')),None)
        if not row['topics']:
            match=re.search(r'/(unidad_\d+)(?:/|$)',row['edition'])
            if match:row['topics']=[match[1].replace('_',' ').capitalize()]
    items=sorted(groups.values(),key=lambda i:i['title'].casefold())
    return {'items':items,'exam_labels':labels,'note':'Las etiquetas y estados describen documentos o recortes; no certifican aprendizaje ni obligatoriedad del libro completo.'}

@lru_cache(maxsize=2048)
def document_title(path,mtime,size):
    with open(path,encoding='utf-8') as source:text=source.read(24000)
    match=re.search(r'^#\s+(.+)$',text,re.M)
    if not match:return None
    value=re.sub(r'[*_`]|<[^>]+>','',match[1]).strip()
    generic={'índice','indice','anexo','platon','platón','aristoteles','aristóteles','historia antigua de la filosofía','anales de filologia clasica'}
    return value if 4<len(value)<220 and value.casefold() not in generic else None

_COVER_WORKERS=threading.BoundedSemaphore(2)
def thumbnail(root,path):
    source=resolve(root,path,{'.pdf'})
    if not source.relative_to(root.resolve()).as_posix().startswith('bibliografia/'):
        raise ValueError('La miniatura debe corresponder a bibliografía')
    command=shutil.which('pdftoppm')
    if not command:raise ValueError('Miniaturas PDF no disponibles')
    stat=source.stat();key=hashlib.sha256(f'{source}:{stat.st_mtime_ns}:{stat.st_size}'.encode()).hexdigest()
    cache=Path(tempfile.gettempdir())/'uba-viewer-covers';cache.mkdir(exist_ok=True)
    output=cache/(key+'.jpg')
    if not output.exists():
        with _COVER_WORKERS:
            if not output.exists():
                with tempfile.TemporaryDirectory(dir=cache) as staging:
                    prefix=Path(staging)/'cover'
                    result=subprocess.run([command,'-f','1','-singlefile','-scale-to','520','-jpeg','-jpegopt','quality=82',str(source),str(prefix)],capture_output=True,timeout=30)
                    rendered=prefix.with_suffix('.jpg')
                    if result.returncode or not rendered.exists():raise ValueError('No se pudo preparar la miniatura')
                    rendered.replace(output)
    return output.read_bytes()
