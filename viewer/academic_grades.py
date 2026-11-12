"""Editable projection of the canonical CALIFICACIONES.md; no grade mirror."""
import hashlib
import re
import unicodedata
from datetime import datetime
from pathlib import Path
from career_status import parse_grades, _cells, _SEPARATOR
from storage import atomic_bytes, atomic_text, file_lock

REL = Path('CALIFICACIONES.md')
FIELDS = {'instance':'instancia','type':'tipo','date':'fecha','grade':'nota','observations':'observaciones'}

def revision(raw):
    return hashlib.sha256(raw).hexdigest()

def load(root):
    path = root / REL
    raw = path.read_bytes() if path.exists() else b''
    text = raw.decode('utf-8')
    match = re.search(r'<!-- grades-pass-mark: ([\d.]+) -->', text)
    return {'revision':revision(raw),'items':parse_grades(text),'pass_mark':float(match[1]) if match else 4}

def evaluation_key(value):
    """Normalize spelling, not academic identity (never match by date alone)."""
    value = ''.join(c for c in unicodedata.normalize('NFD', str(value or '').casefold()) if not unicodedata.combining(c))
    value = re.sub(r'\b(?:primer|primero|1[º°ª])\b', '1', value)
    value = re.sub(r'\b(?:segundo|2[º°ª])\b', '2', value)
    return re.sub(r'[^a-z0-9]+', ' ', value).strip()

def _tp_key(value):
    match = re.fullmatch(r'(\d+)\.(\d+)', str(value or '').strip())
    if match:
        return int(match[1]), int(match[2])
    match = re.fullmatch(r'(?:tp )?bloque ([ivx]+|\d+) consigna (\d+)', evaluation_key(value))
    if not match:
        return None
    block = match[1]
    romans = {'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5, 'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9, 'x': 10}
    number = int(block) if block.isdigit() else romans.get(block)
    return (number, int(match[2])) if number is not None else None

def match_evaluation(items, names, kind=None, tp_id=None):
    """Return a unique canonical row; ambiguous or absent identities stay unknown."""
    keys = {evaluation_key(name) for name in names if name}
    tp = _tp_key(tp_id) if tp_id else None
    matches = [row for row in items
               if (not kind or evaluation_key(row.get('type')) == evaluation_key(kind))
               and (evaluation_key(row.get('instance')) in keys
                    or (tp is not None and _tp_key(row.get('instance')) == tp))]
    return dict(matches[0]) if len(matches) == 1 else None

def project_results(root, rows, kind=None):
    """Read-only projection: retain scheduling/delivery status separately from grades."""
    grades = load(root)['items']
    for row in rows:
        result = match_evaluation(grades, [row.get('instance')], kind or row.get('kind'), row.get('id') if kind == 'tp' else None)
        if result is not None:
            row['academic_result'] = result
    return rows

def save(root, body):
    path = root / REL
    with file_lock(path):
        raw = path.read_bytes() if path.exists() else b''
        if body.get('base_revision') != revision(raw):
            raise RuntimeError('Las calificaciones cambiaron. Recargá antes de guardar; tu borrador sigue disponible.')
        text = raw.decode('utf-8')
        if path.is_symlink():
            raise ValueError('No se edita una fuente enlazada')
        if body.get('action') == 'configure':
            value = body.get('pass_mark')
            if isinstance(value,bool) or not isinstance(value,(int,float)) or not 0 <= value <= 10:
                raise ValueError('El umbral visual debe estar entre 0 y 10')
            marker = f'<!-- grades-pass-mark: {value:g} -->'
            text = re.sub(r'<!-- grades-pass-mark: [\d.]+ -->', marker, text) if '<!-- grades-pass-mark:' in text else text.rstrip()+'\n\n'+marker+'\n'
        else:
            lines = text.splitlines()
            header = None
            for i,line in enumerate(lines[:-1]):
                names = [v.casefold() for v in _cells(line)]
                if 'instancia' in names and 'nota' in names and len(_cells(lines[i+1])) == len(names) and all(_SEPARATOR.match(c) for c in _cells(lines[i+1])):
                    header=i;break
            if header is None:
                if text.strip():raise ValueError('No se encontró una tabla de calificaciones compatible; se conservó el archivo')
                lines=['# Calificaciones','','| Instancia | Tipo | Fecha | Nota | Observaciones |','| --- | --- | --- | --- | --- |'];header=2
            names=[v.casefold() for v in _cells(lines[header])]
            rows=[]
            end=header+2
            while end<len(lines) and lines[end].strip().startswith('|'):
                rows.append(end);end+=1
            index=body.get('index')
            if index is not None and (type(index) is not int or not 0<=index<len(rows)):
                raise ValueError('Evaluación inexistente')
            if body.get('action') == 'remove':
                if index is None:raise ValueError('Falta la evaluación')
                lines.pop(rows[index])
            else:
                item=body.get('item')
                if not isinstance(item,dict):raise ValueError('Evaluación inválida')
                values={}
                for field,name in FIELDS.items():
                    value=item.get(field,'')
                    if not isinstance(value,str) or len(value)>2000 or any(c in value for c in '\r\n|<>'):
                        raise ValueError('Usá texto de una línea, sin barras verticales ni HTML')
                    values[name]=value.strip()
                if not values['instancia']:raise ValueError('Indicá el nombre de la evaluación')
                date=values['fecha']
                if date and date!='TBD':
                    try:
                        d=datetime.strptime(date,'%Y-%m-%d')
                        values['fecha']=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][d.weekday()]+' '+d.strftime('%d/%m/%y')
                    except ValueError:
                        if not re.fullmatch(r'(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d{2}/\d{2}/\d{2}',date):raise ValueError('Fecha: AAAA-MM-DD o DDD DD/MM/AA')
                grade=values['nota']
                if grade.casefold() not in ('','tbd','aprobado','desaprobado'):
                    m=re.fullmatch(r'(\d+(?:[.,]\d+)?)(?:\s*/\s*10)?',grade)
                    if not m or not 0<=float(m[1].replace(',','.'))<=10:raise ValueError('Nota: 0 a 10, Aprobado, Desaprobado o TBD')
                old=_cells(lines[rows[index]]) if index is not None else ['']*len(names)
                old+=['']*(len(names)-len(old))
                row='| '+' | '.join(values.get(name,old[k]) or ('TBD' if name in ('fecha','nota') else '') for k,name in enumerate(names))+' |'
                if index is None:lines.insert(end,row)
                else:lines[rows[index]]=row
            text='\n'.join(lines)+'\n'
        if not re.search(r'^# ',text,re.M):text='# Calificaciones\n\n'+text
        if raw:atomic_bytes(root/'.meta/.backups/grades'/(revision(raw)+'.md'),raw)
        atomic_text(path,text)
        return load(root)
