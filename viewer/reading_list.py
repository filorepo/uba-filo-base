"""Curated exam reading lists and self-reported document progress (no AI)."""
import json
import re
from pathlib import Path
from storage import atomic_json, file_lock
from progress_scope import coverage
from content_tags import load_store

STATES = ["Por leer", "Iniciado", "Leído", "Aprendido", "Incorporado", "Omitido"]
PRIORITIES = ["Sin marcar", "★", "★★", "★★★"]


def read_json(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def document(root, path):
    if not isinstance(path, str) or not path or any(p.startswith('.') for p in Path(path).parts):
        raise ValueError("Ruta de documento inválida")
    target = (root / path).resolve()
    if not target.is_relative_to(root.resolve()) or not target.is_file():
        raise ValueError("Documento no encontrado")
    return target


def catalog(root, tag):
    if not re.fullmatch(r"[\w-]+", tag):
        raise ValueError("Parcial inválido")
    manifest = read_json(root / "examenes" / tag / "lecturas.json", None)
    progress = read_json(root / ".meta/reading_progress.json", {"items": {}})
    # Tagged legacy lists also contribute to the document-state overview.
    # This projection does not declare mandatory scope or infer learning.
    projected=manifest
    if manifest is None:
        projected={'items':[{'path':a['path']} for a in load_store(root).get('assignments',[]) if a.get('tag_id')==tag]}
    return {"manifest": manifest, "progress": progress["items"], "scopes":progress.get("scopes",{}), "coverage":coverage(projected,progress["items"],progress.get("scopes",{})), "states": STATES, "priorities": PRIORITIES}


def update(root, body):
    path = body.get("path")
    document(root, path)
    changes = {k: body[k] for k in ("state", "priority") if k in body}
    if not changes or ("state" in changes and changes["state"] not in STATES) or ("priority" in changes and changes["priority"] not in PRIORITIES):
        raise ValueError("Estado o criticidad inválidos")
    target = root / ".meta/reading_progress.json"
    with file_lock(target):
        data = read_json(target, {"version": 1, "items": {}})
        ident=body.get('item_id')
        if ident:
            tag=body.get('tag');manifest=catalog(root,tag)['manifest']
            matches=[i for i in (manifest or {}).get('items',[]) if i.get('item_id')==ident and i.get('path')==path and i.get('scope_ref')]
            if len(matches)!=1:raise ValueError('Alcance de lectura inválido')
            data['version']=2
            item=data.setdefault('scopes',{}).setdefault(ident,{'priority':PRIORITIES[0]})
        else:item = data["items"].setdefault(path, {"state": STATES[0], "priority": PRIORITIES[0]})
        item.update(changes)
        atomic_json(target, data)
    return {"path": path, "item": item}
