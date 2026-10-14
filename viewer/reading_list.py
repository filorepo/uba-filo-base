"""Curated exam reading lists and self-reported document progress (no AI)."""
import json
import math
import re
from pathlib import Path
from storage import atomic_json, file_lock
from progress_scope import coverage
from content_tags import load_store

STATES = ["Por leer", "Iniciado", "Leído", "Aprendido", "Incorporado", "Omitido"]
PRIORITIES = ["Sin marcar", "★", "★★", "★★★"]
WORDS_PER_MINUTE = 200


def read_json(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def document(root, path):
    if not isinstance(path, str) or not path or any(p.startswith('.') for p in Path(path).parts):
        raise ValueError("Ruta de documento inválida")
    target = (root / path).resolve()
    if not target.is_relative_to(root.resolve()) or not target.is_file():
        raise ValueError("Documento no encontrado")
    return target


def _estimated_minutes(root, item):
    """Estimate silent reading time without changing the curated manifest."""
    explicit = item.get("estimated_minutes") or item.get("minutes")
    if isinstance(explicit, (int, float)) and explicit >= 0:
        return max(1, math.ceil(explicit))
    path = item.get("path")
    if not path:
        return None
    try:
        source = document(root, path)
    except ValueError:
        return None
    if source.suffix.lower() not in {".md", ".txt", ".html", ".htm"}:
        return None
    text = source.read_text(encoding="utf-8", errors="replace")
    words = re.findall(r"[\wÀ-ÿ]+(?:[’'-][\wÀ-ÿ]+)*", text, flags=re.UNICODE)
    return max(1, math.ceil(len(words) / WORDS_PER_MINUTE)) if words else 0


def advancement(root, projected, progress, scopes=None):
    """Return a transparent time-weighted snapshot of personal reading states."""
    scopes = scopes or {}
    items = (projected or {}).get("items", [])
    seen = set()
    totals = {state: 0 for state in STATES}
    counts = {state: 0 for state in STATES}
    unmeasured = 0
    for index, item in enumerate(items):
        ident = item.get("item_id") or ((item.get("path"), item.get("scope_ref")) if item.get("path") else ("missing", index))
        if ident in seen:
            continue
        seen.add(ident)
        scoped = bool(item.get("scope_ref"))
        saved = scopes.get(item.get("item_id"), {}) if scoped else progress.get(item.get("path"), {})
        state = saved.get("state", "Por leer" if not scoped else "Por leer")
        if state not in STATES:
            state = "Por leer"
        minutes = _estimated_minutes(root, item)
        counts[state] += 1
        if state == "Omitido":
            continue
        if minutes is None:
            unmeasured += 1
            continue
        totals[state] += minutes
    active_minutes = sum(totals.values())
    completed_minutes = sum(totals[state] for state in ("Leído", "Aprendido", "Incorporado"))
    started_minutes = totals["Iniciado"]
    percentage = round(completed_minutes * 100 / active_minutes) if active_minutes else 0
    started_percentage = round(started_minutes * 100 / active_minutes) if active_minutes else 0
    return {
        "words_per_minute": WORDS_PER_MINUTE,
        "active_minutes": active_minutes,
        "completed_minutes": completed_minutes,
        "started_minutes": started_minutes,
        "percentage": percentage,
        "started_percentage": started_percentage,
        "reading_minutes": totals,
        "counts": counts,
        "unmeasured": unmeasured,
    }


def _projected(root, tag, manifest=None):
    manifest = read_json(root / "examenes" / tag / "lecturas.json", None) if manifest is None else manifest
    if manifest is not None:
        return manifest
    return {'items': [{'path': assignment['path']} for assignment in load_store(root).get('assignments', []) if assignment.get('tag_id') == tag]}


def _order_keys(items):
    keys = []
    counts = {}
    for index, item in enumerate(items):
        base = item.get('item_id') or item.get('path') or f"missing:{item.get('title') or index}"
        count = counts.get(base, 0)
        counts[base] = count + 1
        keys.append(str(base) if count == 0 else f"{base}#{count + 1}")
    return keys


def catalog(root, tag):
    if not re.fullmatch(r"[\w-]+", tag):
        raise ValueError("Parcial inválido")
    manifest = read_json(root / "examenes" / tag / "lecturas.json", None)
    progress = read_json(root / ".meta/reading_progress.json", {"items": {}})
    # Tagged legacy lists also contribute to the document-state overview.
    # This projection does not declare mandatory scope or infer learning.
    projected = _projected(root, tag, manifest)
    scopes = progress.get("scopes", {})
    return {"manifest": manifest, "progress": progress["items"], "scopes":scopes, "order": progress.get("orders", {}).get(tag, []), "coverage":coverage(projected,progress["items"],scopes), "advancement": advancement(root, projected, progress["items"], scopes), "states": STATES, "priorities": PRIORITIES}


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


def update_order(root, body):
    tag = str(body.get('tag') or '')
    if not re.fullmatch(r"[\w-]+", tag):
        raise ValueError("Parcial inválido")
    order = body.get('order')
    if not isinstance(order, list) or not all(isinstance(key, str) and key for key in order):
        raise ValueError("Orden de lecturas inválido")
    expected = _order_keys(_projected(root, tag).get('items', []))
    if len(order) != len(expected) or set(order) != set(expected):
        raise ValueError("El orden no coincide con las lecturas del parcial")
    target = root / ".meta/reading_progress.json"
    with file_lock(target):
        data = read_json(target, {"version": 1, "items": {}})
        data.setdefault('items', {})
        data.setdefault('orders', {})[tag] = order
        atomic_json(target, data)
    return {"tag": tag, "order": order}
