"""Pure structural extraction for NEW audio only. No source writes or network."""
from __future__ import annotations
import hashlib
import re
import markdown
from bs4 import BeautifulSoup, Comment

DEFAULT={'tables':True,'footnotes':True,'image_descriptions':False}

def spoken_text(text):
    replacements={r'\therefore':' por lo tanto ',r'\leftrightarrow':' si y solo si ',r'\Rightarrow':' implica ',r'\rightarrow':' implica ',r'\leftarrow':' se sigue de ',r'\to':' implica ',r'\neg':' no ',r'\lnot':' no ',r'\land':' y ',r'\lor':' o '}
    text=re.sub(r'\\(?:text|mathrm)\{([^{}]*)\}',r'\1',text)
    for source,target in replacements.items():text=re.sub(re.escape(source)+r'(?![A-Za-z])',lambda _:target,text)
    text=re.sub(r'\\[A-Za-z]+',' ',text).replace('$','')
    return re.sub(r'\s+',' ',text).strip()

def extract(source,omissions=None,manual_ranges=None):
    policy={**DEFAULT,**(omissions or {})}
    if set(policy)!=set(DEFAULT) or any(type(v) is not bool for v in policy.values()):raise ValueError('Política de extracción inválida')
    original=source or '';source_hash=hashlib.sha256(original.encode()).hexdigest();skipped=[]
    ranges=manual_ranges or []
    if not isinstance(ranges,list) or len(ranges)>100:raise ValueError('Rangos manuales inválidos')
    if any(not isinstance(r,dict) or type(r.get('start')) is not int or type(r.get('end')) is not int for r in ranges):raise ValueError('Offsets manuales inválidos')
    previous=0
    for item in sorted(ranges,key=lambda r:r['start']):
        if not isinstance(item,dict) or type(item.get('start')) is not int or type(item.get('end')) is not int or not previous<=item['start']<item['end']<=len(original):raise ValueError('Rangos manuales superpuestos o fuera de fuente')
        previous=item['end'];skipped.append({'type':'manual','ref':f"chars:{item['start']}:{item['end']}",'source_start':item['start'],'source_end':item['end'],'reason':'Rango explícito del usuario'})
    for item in sorted(ranges,key=lambda r:r['start'],reverse=True):original=original[:item['start']]+'\n\n'+original[item['end']:]
    original=re.sub(r'\A---\s*\n.*?\n---\s*(?:\n|\Z)','',original,flags=re.S)
    # Tables immediately after prose are structural too; do not modify fenced code.
    lines=original.splitlines();prepared=[];fence=None
    for i,line in enumerate(lines):
        marker=re.match(r'^\s{0,3}(`{3,}|~{3,})',line)
        if marker:
            char=marker.group(1)[0]
            if fence is None:fence=char
            elif fence==char:fence=None
        if fence is None and i+1<len(lines) and re.search(r'(?<!\\)\|',line) and re.fullmatch(r'\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*',lines[i+1]):
            if prepared and prepared[-1].strip():prepared.append('')
        prepared.append(line)
    soup=BeautifulSoup(markdown.markdown('\n'.join(prepared),extensions=['extra','footnotes','sane_lists']),'html.parser')
    for comment in soup.find_all(string=lambda value:isinstance(value,Comment)):comment.extract()
    all_nodes=soup.find_all(True)
    for i,node in enumerate(all_nodes):node['data-speech-ref']=f'block-{i+1}'
    def omit(node,kind,reason):
        if node.parent is None:return
        skipped.append({'type':kind,'ref':node.get('data-speech-ref'),'source_block':str(node),'reason':reason});node.decompose()
    # Printed page boundaries are not paragraph boundaries in the narration.
    # Join only prose continuing an unfinished sentence; keep real paragraphs,
    # headings, lists, academic numbers and standalone thematic separators.
    for page in list(soup.select('p.ocr-page')):
        def neighbour(direction):
            node=getattr(page,direction)
            while node is not None:
                if isinstance(node,str) and not node.strip():node=getattr(node,direction);continue
                if getattr(node,'name',None)=='hr':
                    following=getattr(node,direction);omit(node,'pagination','Separador de página impresa');node=following;continue
                return node
            return None
        before=neighbour('previous_sibling');after=neighbour('next_sibling')
        if (getattr(before,'name',None)=='p' and getattr(after,'name',None)=='p'
                and 'ocr-page' not in before.get('class',[]) and 'ocr-page' not in after.get('class',[])
                and not re.search(r'[.!?…:;][»”"\')\]]*$',before.get_text(' ',strip=True))):
            before.append(' ')
            for child in list(after.contents):before.append(child.extract())
            after.decompose()
    for node in list(soup.select('script,style,.ocr-page,[data-reader-ui],[data-concept-ui]')):omit(node,'metadata','Metadato o interfaz')
    if policy['tables']:
        for node in list(soup.find_all('table')):omit(node,'table','Tabla omitida por política de escucha')
    if policy['footnotes']:
        for node in list(soup.select('.footnote, [role="doc-endnotes"], [role="doc-endnote"]')):omit(node,'footnote','Definición de nota identificada')
        for node in list(soup.find_all('sup')):
            link=node.find('a',href=True)
            if not link:continue
            href=link['href']
            if href.startswith(('#fn:','#fn-')) or link.get('role')=='doc-noteref' or node.get('id','').startswith('fnref:'):
                if href.startswith('#'):
                    destination=soup.find(id=href[1:])
                    if destination:omit(destination,'footnote','Destino de llamada inequívoca a nota')
                omit(node,'footnote_call','Llamada inequívoca a nota')
        for link in list(soup.select('a[role="doc-noteref"]')):
            if link.parent is not None:
                href=link.get('href','')
                if href.startswith('#'):
                    destination=soup.find(id=href[1:])
                    if destination:omit(destination,'footnote','Destino de llamada identificada a nota')
                omit(link,'footnote_call','Llamada identificada a nota')
    for img in list(soup.find_all('img')):
        if policy['image_descriptions']:img.replace_with(img.get('alt',''))
        else:omit(img,'image','Descripción de imagen desactivada')
    for node in soup.find_all('br'):node.replace_with('\n')
    tags=['h1','h2','h3','h4','h5','h6','p','li','blockquote','pre','table']
    blocks=[];mapping=[];paragraphs=[];offset=0
    # Raw HTML containers may mix unwrapped prose and recognised blocks.
    def append_block(ref,tag,original_text):
        nonlocal offset
        text=spoken_text(original_text)
        if not text:return
        if paragraphs:offset+=2
        blocks.append({'id':ref,'tag':tag,'original_text':original_text,'text':text})
        mapping.append({'start':offset,'end':offset+len(text),'source_block_id':ref})
        offset+=len(text);paragraphs.append(text)
    def walk(container):
        raw=[]
        def flush():
            if raw:
                append_block(f"{container.get('data-speech-ref','document')}-text-{len(blocks)+1}",'text',' '.join(raw));raw.clear()
        for node in container.children:
            if isinstance(node,str):raw.append(str(node));continue
            if node.name in tags:
                flush();append_block(node.get('data-speech-ref'),node.name,node.get_text(' ',strip=True))
            elif node.find(tags):
                flush();walk(node)
            else:raw.append(node.get_text(' ',strip=True))
        flush()
    walk(soup)
    text='\n\n'.join(paragraphs)
    return {'extraction_version':2,'pagination_flow_version':1,'source_hash':source_hash,'speech_hash':hashlib.sha256(text.encode()).hexdigest(),'text':text,'paragraphs':paragraphs,'blocks':blocks,'source_map':mapping,'offset_unit':'unicode_codepoints','skipped_blocks':skipped,'omissions':policy}
