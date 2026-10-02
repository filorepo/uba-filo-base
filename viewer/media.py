"""References supplied by the source or user. No fetch, scraping, or license inference."""
import hashlib
import re
from urllib.parse import urlsplit


def safe_url(value, relative=False):
    if not isinstance(value,str) or not value.strip() or any(ord(c)<32 for c in value):
        return False
    parsed=urlsplit(value.strip())
    if parsed.scheme in ('http','https'):
        return bool(parsed.netloc) and not parsed.username and not parsed.password
    return relative and not parsed.scheme and not value.startswith('//') and '\\' not in value


def validate_media(items):
    if not isinstance(items,list) or len(items)>8:
        raise ValueError('Máximo ocho referencias multimedia')
    result=[]
    for item in items:
        if not isinstance(item,dict) or item.get('kind') not in ('image','video') or not safe_url(item.get('url')):
            raise ValueError('Referencia multimedia inválida; usá http o https')
        row=dict(item)
        for key in ('title','reason','source_url','creator','license','language'):
            row.setdefault(key,'')
            if not isinstance(row[key],str) or len(row[key])>1000:
                raise ValueError('Metadatos multimedia inválidos')
        if not row['title'].strip() or not row['source_url'] or not safe_url(row['source_url']):
            raise ValueError('Indicá título y enlace de procedencia')
        row['id']='media-'+hashlib.sha256((row['kind']+'\0'+row['url']).encode()).hexdigest()[:16]
        row['provenance']='user_reference'
        result.append(row)
    return result


def source_references(text):
    result=[]; seen=set()
    for match in re.finditer(r'(!?)\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)', text):
        image,title,url=match.groups()
        if not safe_url(url,relative=True) or url in seen: continue
        seen.add(url)
        result.append({'id':'source-'+hashlib.sha256(url.encode()).hexdigest()[:16], 'kind':'image' if image else 'link','title':title or 'Referencia de la fuente','url':url,'provenance':'source_reference'})
    return result[:40]


def resolve_output(markdown, references):
    known={item['id']:item for item in references}
    def replace(match):
        ident=match.group(1)
        if ident not in known: raise ValueError('La salida incluyó un identificador de medio desconocido')
        return known[ident]['url']
    markdown=re.sub(r'media:([a-zA-Z0-9_-]+)',replace,markdown)
    allowed={item['url'] for item in references}
    for url in re.findall(r'(?:https?://|javascript:|data:)[^\s<>"\)\]]+',markdown,flags=re.I):
        if url not in allowed:
            raise ValueError('La salida incluyó una URL no suministrada por la fuente; revisá la generación')
    # Relative image links must also originate in the supplied source.
    for url in re.findall(r'!\[[^\]]*\]\(([^\s)]+)',markdown):
        if url not in allowed:
            raise ValueError('La salida incluyó una imagen sin referencia suministrada')
    return markdown
