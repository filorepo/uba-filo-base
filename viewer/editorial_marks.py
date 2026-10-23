"""Revision-aware editorial marks kept apart from reader annotations."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from storage import atomic_json, file_lock

ABSENT = hashlib.sha256(b'editorial-marks:absent').hexdigest()
KINDS = {'reviewed', 'needs_review', 'comment'}


def revision(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else ABSENT


def validate(marks):
    if not isinstance(marks, list) or len(marks) > 5000:
        raise ValueError('Lista de marcas inválida')
    ids = set()
    result = []
    for mark in marks:
        if not isinstance(mark, dict) or mark.get('kind') not in KINDS:
            raise ValueError('Tipo de marca inválido')
        ident, quote = mark.get('id'), mark.get('quote')
        if not isinstance(ident, str) or not ident or ident in ids or not isinstance(quote, str) or not quote or len(quote) > 20000:
            raise ValueError('ID o cita inválidos')
        ids.add(ident)
        for key in ('prefix', 'suffix', 'comment'):
            if not isinstance(mark.get(key, ''), str):
                raise ValueError(f'{key} inválido')
        comment = mark.get('comment', '')
        if len(comment) > 20000 or (mark['kind'] == 'comment' and not comment.strip()):
            raise ValueError('Comentario inválido')
        result.append({key: mark.get(key, '') for key in ('id', 'kind', 'quote', 'prefix', 'suffix', 'comment')})
    return result


def read(path: Path, source: str):
    raw = path.read_bytes() if path.exists() else None
    data = json.loads(raw) if raw is not None else {'version': 1, 'source': source, 'marks': []}
    if data.get('version') != 1 or data.get('source') != source:
        raise ValueError('Sidecar editorial inválido')
    return {'version': 1, 'source': source, 'marks': validate(data.get('marks')), 'revision': revision(path)}


def write(path: Path, source: str, marks, base_revision: str):
    checked = validate(marks)
    with file_lock(path):
        current = read(path, source)
        if current['revision'] != base_revision:
            raise RuntimeError('editorial_conflict')
        atomic_json(path, {'version': 1, 'source': source, 'marks': checked})
        return read(path, source)
