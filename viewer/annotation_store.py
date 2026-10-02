"""Validated, revision-aware annotation sidecars shared by HTTP and CLI writers."""
from __future__ import annotations
from concept_maps import validate_map
from media import validate_media
import hashlib
import json
from pathlib import Path
from storage import atomic_json, atomic_bytes, file_lock

ABSENT_REVISION = hashlib.sha256(b'annotations:absent').hexdigest()


def revision(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else ABSENT_REVISION


def clean(item):
    if not isinstance(item, dict):
        raise ValueError('Cada anotación debe ser un objeto')
    rec = dict(item)  # Preserve extension fields: round trips must not lose data.
    if rec.get('type') not in {'highlight', 'comment', 'concept'} or not isinstance(rec.get('id'), str) or not rec['id'].strip() or not isinstance(rec.get('quote'), str) or not rec['quote']:
        raise ValueError('Anotación sin ID, tipo o cita válidos')
    for field in ('prefix', 'suffix', 'created', 'updated'):
        rec.setdefault(field, '')
        if not isinstance(rec[field], str):
            raise ValueError(f'{field} debe ser texto')
    if 'parent_id' in rec and (not isinstance(rec['parent_id'], str) or not rec['parent_id']):
        raise ValueError('parent_id inválido')
    if "concept_map" in rec: rec["concept_map"] = validate_map(rec["concept_map"])
    if "media" in rec: rec["media"] = validate_media(rec["media"])
    if rec['type'] == 'concept' and (not isinstance(rec.get('concept'), str) or not rec['concept'].strip()):
        raise ValueError('Concepto vacío')
    if rec['type'] == 'comment':
        rec.setdefault('comment', '')
        if not isinstance(rec['comment'], str):
            raise ValueError('Comentario inválido')
        title = rec.get('title', '')
        if not isinstance(title, str) or len(title) > 120:
            raise ValueError('Título: máximo 120 caracteres')
        tags = rec.get('tags', [])
        if not isinstance(tags, list) or len(tags) > 8:
            raise ValueError('Máximo ocho etiquetas')
        normalized = []
        for tag in tags:
            if not isinstance(tag, str):
                raise ValueError('Etiqueta inválida')
            tag = ' '.join(tag.split())
            if not tag or len(tag) > 32:
                raise ValueError('Etiquetas: entre 1 y 32 caracteres')
            if tag.casefold() not in [t.casefold() for t in normalized]:
                normalized.append(tag)
        order = rec.get('order', 0)
        if type(order) is not int or order < 0 or type(rec.get('pinned', False)) is not bool:
            raise ValueError('Orden o apertura inválidos')
        if 'group_id' in rec and (not isinstance(rec['group_id'], str) or not rec['group_id']):
            raise ValueError('Grupo inválido')
        provenance = rec.get('provenance', {'kind': 'user'})
        if not isinstance(provenance, dict) or provenance.get('kind') not in {'user', 'ai', 'teacher_quote'}:
            raise ValueError('Autoría inválida')
        rec.update(title=title, tags=normalized, order=order, pinned=rec.get('pinned', False))
    return rec


def validate(payload):
    if not isinstance(payload, dict) or type(payload.get('version', 1)) is not int or payload.get('version', 1) not in (1, 2):
        raise ValueError('Versión de anotaciones inválida o no compatible')
    raw = payload.get('annotations')
    if not isinstance(raw, list):
        raise ValueError('annotations must be a list')
    annotations = [clean(item) for item in raw]
    if len({a['id'] for a in annotations}) != len(annotations):
        raise ValueError('IDs de anotación duplicados')
    groups = {}
    for a in annotations:
        if a['type'] != 'comment' or not a.get('group_id'):
            continue
        anchor = tuple(a[k] for k in ('quote', 'prefix', 'suffix'))
        if a['group_id'] in groups and groups[a['group_id']] != anchor:
            raise ValueError('Los comentarios de un grupo deben compartir ancla')
        groups[a['group_id']] = anchor
    if sum(bool(a.get('pinned')) for a in annotations if a['type'] == 'comment') > 1:
        raise ValueError('Sólo un comentario puede ser apertura')
    return annotations


def read(path: Path, source: str, scope: str = ''):
    raw = path.read_bytes() if path.exists() else None
    payload = json.loads(raw) if raw is not None else {'version': 1, 'source': source, 'annotations': []}
    annotations = validate(payload)
    for a in annotations:
        if a['type'] == 'comment' and not a.get('group_id'):
            key = json.dumps([scope, source, a['quote'], a['prefix'], a['suffix']], ensure_ascii=False)
            a['group_id'] = 'legacy-' + hashlib.sha256(key.encode()).hexdigest()[:24]
    return {**payload, 'source': source, 'annotations': annotations, 'revision': hashlib.sha256(raw).hexdigest() if raw is not None else ABSENT_REVISION}


def write(path: Path, source: str, annotations, base_revision: str, scope: str = ''):
    with file_lock(path):
        current = read(path, source, scope)  # Refuse corrupt or future sidecars.
        if current['revision'] != base_revision:
            raise RuntimeError('annotation_conflict')
        payload = {'version': 2, 'source': source, 'annotations': validate({'version': 2, 'annotations': annotations})}
        if path.exists() and current.get('version', 1) == 1:
            backup = path.parents[len(Path(source).parts) - 1] / '.backups' / 'annotations' / hashlib.sha256(source.encode()).hexdigest()[:24] / (current['revision'] + '.json')
            if not backup.exists():
                original = path.read_bytes()
                if hashlib.sha256(original).hexdigest() != base_revision:
                    raise RuntimeError("annotation_conflict")
                atomic_bytes(backup, original)
        if revision(path) != base_revision:
            raise RuntimeError('annotation_conflict')
        atomic_json(path, payload)
        return read(path, source, scope)
