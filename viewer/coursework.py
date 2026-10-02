"""Sessions and practical assignments derived from existing indexes, without writes."""
import hashlib,re,posixpath
from pathlib import Path
from urllib.parse import urlsplit,unquote
import markdown
from bs4 import BeautifulSoup
import home
from library import document_title

def normalize_path(index,href):
    raw=unquote(urlsplit(href.strip().strip('`')).path)
    if not raw or raw.startswith('/') or '\\' in raw:return None
    rel=posixpath.normpath(raw if raw.startswith(('tps/','bibliografia/','cursada/','administracion/','resumenes/')) else posixpath.join(posixpath.dirname(index),raw))
    if any(p.startswith('.') or p=='__data' for p in Path(rel).parts):return None
    return rel

def index_link(root,index,href):
    """Public paths relative to an index; legacy root paths remain supported."""
    if not isinstance(href,str) or not href:return None
    href=href.strip().strip('`');parts=urlsplit(href)
    if parts.scheme or href.startswith('//'):return {'url':href,'external':True} if parts.scheme in ('http','https') else None
    rel=normalize_path(index,href)
    if not rel:return None
    target=(root/rel).resolve()
    if not target.is_relative_to(root.resolve()) or any(p.startswith('.') or p=='__data' for p in target.relative_to(root.resolve()).parts):return None
    if target.is_dir() and (target/'README.md').is_file():target=target/'README.md'
    return {'path':target.relative_to(root.resolve()).as_posix(),'ext':target.suffix.lower(),'missing':not target.exists(),'directory':target.is_dir(),'anchor':parts.fragment}

def sessions(root):
    path=root/'cursada/README.md'
    if not path.exists():return {'items':[],'note':'Sin índice de Cursada.'}
    soup=BeautifulSoup(markdown.markdown(path.read_text(),extensions=['extra']),'html.parser');items={}
    for table in soup.find_all('table'):
        heads=[c.get_text(' ',strip=True).casefold() for c in table.select('thead th')]
        if 'fecha' not in heads or 'contenido' not in heads:continue
        for tr in table.select('tbody tr'):
            cells=tr.find_all('td',recursive=False)
            if len(cells)!=len(heads):continue
            day=cells[heads.index('fecha')].get_text(strip=True)
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',day):continue
            kind=cells[heads.index('tipo')].get_text(strip=True) if 'tipo' in heads else ''
            links=[]
            for cell in cells:
                for a in cell.find_all('a',href=True):
                    ref=index_link(root,'cursada/README.md',a['href'])
                    if ref:
                        ref['label']=a.get_text(' ',strip=True) or Path(ref.get('path','')).name;links.append(ref)
                        if not kind and ref.get('path','').startswith('cursada/'):kind=Path(ref['path']).parts[1]
            if not links:continue
            key=(day,kind);row=items.setdefault(key,{'id':day+'/'+kind,'date':day,'tipo':kind or 'Sin tipo','title':None,'resources':[]})
            if 'tema' in heads:row['title']=cells[heads.index('tema')].get_text(' ',strip=True) or row['title']
            for ref in links:
                if not any((i.get('path'),i.get('url'))==(ref.get('path'),ref.get('url')) for i in row['resources']):row['resources'].append(ref)
    for row in items.values():
        note=next((r for r in row['resources'] if Path(r.get('path','')).name=='notas.md'),None)
        row['notes']=note
        central=next((r for r in row['resources'] if r.get('ext')=='.md' and r.get('path','').startswith('cursada/') and r is not note),None)
        audio=next((r for r in row['resources'] if r.get('ext') in ('.m4a','.mp3','.wav')),None)
        if not row['title']:
            ref=central or next((r for r in row['resources'] if r.get('path') and r!=note and r.get('ext') in ('.md','.pdf')),None) or note or audio
            row['title']=ref.get('label') or Path(ref['path']).stem.replace('_',' ') if ref else 'Material de la clase'
            if ref and ref.get('ext')=='.md' and not ref.get('missing'):
                source=root/ref['path']
                metadata=re.search(r'^\|\s*(?:Tema|Unidad)\s*\|\s*(.+?)\s*\|',source.read_text()[:8000],re.M|re.I)
                row['title']=metadata[1].strip('* ') if metadata else document_title(str(source),source.stat().st_mtime_ns,source.stat().st_size) or row['title']
            row['title']=row['title'].replace('_',' ')
            row['title']=re.sub(r'^(?:teorico[ _-]*practico|teorico|practico|Notas?(?: de clase)?)\s*[-—:·_]*\s*','',row['title'],flags=re.I).strip() or 'Material de la clase'
        row['audio']=[r for r in row['resources'] if r.get('ext') in ('.m4a','.mp3','.wav','.ogg')]
        row['resources']=[r for r in row['resources'] if r not in row['audio'] and r is not note]
    return {'items':sorted(items.values(),key=lambda i:(i['date'],i['tipo']),reverse=True),'note':'Sesiones derivadas del índice; los archivos y las tablas originales se conservan.'}

def tps(root):
    rows=home.load_tps(root)
    for row in rows:
        ref=index_link(root,'tps/README.md',row['path'])
        row['target']=ref;row['development']=[];row['statement']=[];row['writing_state']='Sin desarrollo localizado'
        if ref and ref.get('path') and not ref['missing']:
            target=root/ref['path'];row['writing_state']='Archivo de trabajo disponible; entrega no confirmada'
            if target.suffix=='.md' and target.name!='README.md':row['development'].append(ref)
            folder=target if target.is_dir() else target.parent
            for p in folder.iterdir():
                if p.is_file() and p.suffix.lower() in ('.md','.pdf') and any(v in p.stem.lower() for v in ('enunciado','cuadernillo')) and p!=target:
                    valid=index_link(root,'tps/README.md',p.relative_to(root).as_posix())
                    if valid:row['statement'].append(valid)
            # Explicit optional wording in the TP folder, never assume a deadline
            # makes an optional training assignment mandatory.
            index=folder/'README.md'
            text=index.read_text() if index.is_file() else ''
            if re.search(r'\|\s*(?:Modalidad|Tipo|Carácter)\s*\|\s*(?:\*\*)?Optativ[oa]',text,re.I):row['requirement']='optional'
        for field,dest in [('announced_raw','statement'),('date_raw','development')]:
            m=re.fullmatch(r'\[([^\]]+)\]\(([^)]+)\)',row.get(field,''))
            if m:
                linked=index_link(root,'tps/README.md',m[2])
                if linked and linked not in row[dest]:row[dest].append(linked)
        row.setdefault('requirement','unknown')
        row['stable_id']=hashlib.sha256((row['id']+'\0'+row['path']).encode()).hexdigest()[:24]
    return {'items':rows,'note':'El estado es el declarado en el índice. Un archivo de desarrollo no acredita entrega ni aprobación.'}
