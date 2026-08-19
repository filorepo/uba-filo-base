"""HOME payload: open TODOs, TPs, annotated books, exam dates, cursada calendar events."""

from __future__ import annotations

import json
import re
from datetime import date, timedelta
from pathlib import Path
from typing import Any

TODO_OPEN_RE = re.compile(r"^[-*]\s+\[(?: |)?\]\s+(.*\S)\s*$")
DATE_DIR_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DUE_TAIL_RE = re.compile(r"\s*·\s*(\d{4}-\d{2}-\d{2})\s*$")

CLASS_KINDS = ("teorico", "practico", "teorico-practico")
EVENT_EXTS = {".md", ".txt", ".mp4", ".pdf", ".m4a", ".mp3"}
SKIP_NAMES = {".gitkeep", "NO_APLICA.md"}
TREE_IGNORE = {
    ".git",
    ".gitkeep",
    ".meta",
    ".assets",
    "__pycache__",
    ".DS_Store",
    "node_modules",
    ".venv",
    "venv",
    "books",
    ".cursor",
    ".idea",
    "__data",
    "viewer",
    "NO_APLICA.md",
}


def is_tree_empty(path: Path) -> bool:
    """True if the directory has no visible files (only .gitkeep / hidden / empty dirs)."""
    try:
        entries = list(path.iterdir())
    except OSError:
        return True
    for entry in entries:
        if entry.name in TREE_IGNORE or entry.name.startswith("."):
            continue
        if entry.is_file():
            return False
        if entry.is_dir() and not is_tree_empty(entry):
            return False
    return True

EXAM_SOON_DAYS = 10


def today() -> date:
    return date.today()


def parse_open_todos(text: str) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for line in text.splitlines():
        m = TODO_OPEN_RE.match(line.strip())
        if not m:
            continue
        raw = m.group(1).strip()
        due = None
        dm = DUE_TAIL_RE.search(raw)
        if dm:
            due = dm.group(1)
            raw = DUE_TAIL_RE.sub("", raw).strip()
        items.append({"text": raw, "due": due})
    return items


def parse_fechas_md(text: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    in_table = False
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped.startswith("|"):
            continue
        cells = [c.strip() for c in stripped.strip("|").split("|")]
        if len(cells) < 2:
            continue
        head = [c.lower() for c in cells]
        if "instancia" in head[0] and "fecha" in head[1]:
            in_table = True
            continue
        if not in_table:
            continue
        if set(stripped.replace("|", "").replace("-", "").replace(" ", "")) == set():
            continue
        instancia = cells[0]
        fecha = cells[1] if len(cells) > 1 else "TBD"
        tipo = cells[2] if len(cells) > 2 else "otro"
        estado = cells[3] if len(cells) > 3 else "pendiente"
        iso = fecha if ISO_DATE_RE.match(fecha) else None
        item: dict[str, Any] = {
            "instance": instancia,
            "date": iso,
            "date_raw": fecha,
            "kind": tipo.lower(),
            "status": estado.lower(),
        }
        if iso:
            d = date.fromisoformat(iso)
            item["days_until"] = (d - today()).days
        else:
            item["days_until"] = None
        rows.append(item)
    return rows


def exam_soon(exams: list[dict[str, Any]]) -> bool:
    for ex in exams:
        days = ex.get("days_until")
        if isinstance(days, int) and 0 <= days <= EXAM_SOON_DAYS:
            return True
    return False


def next_exam(exams: list[dict[str, Any]]) -> dict[str, Any] | None:
    upcoming = [
        ex
        for ex in exams
        if isinstance(ex.get("days_until"), int) and ex["days_until"] >= 0
    ]
    upcoming.sort(key=lambda e: e["days_until"])
    return upcoming[0] if upcoming else None


def load_todos(root: Path) -> list[dict[str, Any]]:
    path = root / "TODO.md"
    if not path.is_file():
        return []
    try:
        return parse_open_todos(path.read_text(encoding="utf-8"))
    except OSError:
        return []


def load_exams(root: Path) -> list[dict[str, Any]]:
    path = root / "examenes" / "fechas.md"
    if not path.is_file():
        return []
    try:
        return parse_fechas_md(path.read_text(encoding="utf-8"))
    except OSError:
        return []


def _header_index(head: list[str], *names: str) -> int | None:
    for i, cell in enumerate(head):
        if cell in names:
            return i
    return None


def parse_tps_md(text: str) -> list[dict[str, Any]]:
    """Parse the index table in tps/README.md (Id | Enunciado | Entrega | Tema | Estado | Path)."""
    rows: list[dict[str, Any]] = []
    in_table = False
    col: dict[str, int] = {}
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped.startswith("|"):
            in_table = False
            continue
        cells = [c.strip() for c in stripped.strip("|").split("|")]
        if len(cells) < 3:
            continue
        head = [c.lower() for c in cells]
        if "entrega" in head and _header_index(head, "id", "tp", "consigna") is not None:
            in_table = True
            col = {
                "id": _header_index(head, "id", "tp", "consigna") or 0,
                "enunciado": _header_index(head, "enunciado") or 1,
                "entrega": _header_index(head, "entrega") or 2,
                "tema": _header_index(head, "tema") or 3,
                "estado": _header_index(head, "estado") or 4,
                "path": _header_index(head, "path", "ruta") if _header_index(head, "path", "ruta") is not None else 5,
            }
            continue
        if not in_table:
            continue
        if set(stripped.replace("|", "").replace("-", "").replace(" ", "")) == set():
            continue

        def cell(key: str, default: str = "") -> str:
            idx = col.get(key)
            if idx is None or idx >= len(cells):
                return default
            return cells[idx]

        tid = cell("id")
        announced = cell("enunciado")
        due = cell("entrega")
        tema = cell("tema")
        estado = cell("estado") or "pendiente"
        path = cell("path") or "tps/README.md"
        if not tid and not tema:
            continue
        iso_due = due if ISO_DATE_RE.match(due) else None
        iso_ann = announced if ISO_DATE_RE.match(announced) else None
        item: dict[str, Any] = {
            "id": tid,
            "instance": tema or tid,
            "announced": iso_ann,
            "announced_raw": announced,
            "date": iso_due,
            "date_raw": due,
            "kind": "tp",
            "status": estado.lower(),
            "path": path,
        }
        if iso_due:
            item["days_until"] = (date.fromisoformat(iso_due) - today()).days
        else:
            item["days_until"] = None
        rows.append(item)
    return rows


def load_tps(root: Path) -> list[dict[str, Any]]:
    path = root / "tps" / "README.md"
    if not path.is_file():
        return []
    try:
        return parse_tps_md(path.read_text(encoding="utf-8"))
    except OSError:
        return []


def load_annotated_books(root: Path, info: dict[str, Any]) -> list[dict[str, Any]]:
    """Markdown files with highlight/comment sidecars under <repo>/.meta/."""
    meta_root = root / ".meta"
    if not meta_root.is_dir():
        return []
    books: list[dict[str, Any]] = []
    try:
        json_files = list(meta_root.rglob("*.md.json"))
    except OSError:
        return []
    for json_path in json_files:
        try:
            rel_meta = json_path.relative_to(meta_root).as_posix()
        except ValueError:
            continue
        if not rel_meta.endswith(".md.json"):
            continue
        source = rel_meta[: -len(".json")]
        try:
            payload = json.loads(json_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError, UnicodeDecodeError):
            continue
        anns = payload.get("annotations") if isinstance(payload, dict) else None
        if not isinstance(anns, list):
            continue
        comments = 0
        highlights = 0
        for item in anns:
            if not isinstance(item, dict):
                continue
            typ = item.get("type")
            if typ == "comment":
                comments += 1
            elif typ == "highlight":
                highlights += 1
        if comments + highlights == 0:
            continue
        books.append(
            {
                "path": source,
                "name": Path(source).stem,
                "comments": comments,
                "highlights": highlights,
                "repo": info["id"],
                "repo_label": info["label"],
            }
        )
    books.sort(
        key=lambda b: (
            -(b["comments"] + b["highlights"]),
            b.get("repo_label") or "",
            b["path"],
        )
    )
    return books


def scan_cursada(root: Path) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    cursada = root / "cursada"
    if not cursada.is_dir():
        return events
    for kind in CLASS_KINDS:
        kind_dir = cursada / kind
        if not kind_dir.is_dir():
            continue
        try:
            dates = sorted(kind_dir.iterdir())
        except OSError:
            continue
        for day_dir in dates:
            if not day_dir.is_dir() or not DATE_DIR_RE.match(day_dir.name):
                continue
            if is_tree_empty(day_dir):
                continue
            files: list[dict[str, str]] = []
            title = None
            try:
                children = sorted(day_dir.iterdir(), key=lambda p: p.name.lower())
            except OSError:
                children = []
            for child in children:
                if not child.is_file() or child.name in SKIP_NAMES:
                    continue
                ext = child.suffix.lower()
                if ext not in EVENT_EXTS and child.name != "notas.md":
                    continue
                rel = str(child.relative_to(root)).replace("\\", "/")
                files.append({"name": child.name, "path": rel, "ext": ext})
                if title is None and ext == ".md" and child.name != "notas.md":
                    stem = child.stem
                    prefix = f"{day_dir.name}_{kind}_"
                    title = stem[len(prefix) :] if stem.startswith(prefix) else stem
                    title = title.replace("_", " ")
            if not files:
                continue
            if title is None:
                title = kind.replace("-", " ")
            events.append(
                {
                    "date": day_dir.name,
                    "kind": "clase",
                    "tipo": kind,
                    "title": title,
                    "folder": str(day_dir.relative_to(root)).replace("\\", "/"),
                    "files": files,
                }
            )
    events.sort(key=lambda e: (e["date"], e["tipo"]))
    return events


def annotate_repo(items: list[dict[str, Any]], info: dict[str, Any]) -> list[dict[str, Any]]:
    out = []
    for item in items:
        row = dict(item)
        row["repo"] = info["id"]
        row["repo_label"] = info["label"]
        out.append(row)
    return out


def repo_home(info: dict[str, Any]) -> dict[str, Any]:
    root: Path = info["root"]
    todos = annotate_repo(load_todos(root), info)
    exams = annotate_repo(load_exams(root), info)
    tps = annotate_repo(load_tps(root), info)
    events = annotate_repo(scan_cursada(root), info)
    for ex in exams:
        if ex.get("date"):
            events.append(
                {
                    "date": ex["date"],
                    "kind": "examen",
                    "tipo": ex.get("kind") or "examen",
                    "title": ex["instance"],
                    "folder": "examenes/fechas.md",
                    "files": [{"name": "fechas.md", "path": "examenes/fechas.md", "ext": ".md"}],
                    "repo": info["id"],
                    "repo_label": info["label"],
                    "status": ex.get("status"),
                }
            )
    for tp in tps:
        if tp.get("date"):
            path = tp.get("path") or "tps/README.md"
            events.append(
                {
                    "date": tp["date"],
                    "kind": "tp",
                    "tipo": "tp",
                    "title": tp.get("instance") or tp.get("id") or "TP",
                    "folder": path,
                    "files": [{"name": Path(path).name, "path": path, "ext": Path(path).suffix or ".md"}],
                    "repo": info["id"],
                    "repo_label": info["label"],
                    "status": tp.get("status"),
                }
            )
    events.sort(key=lambda e: (e["date"], e.get("kind", ""), e.get("tipo", "")))
    nxt = next_exam(exams)
    annotated = load_annotated_books(root, info)
    return {
        "repo": info["id"],
        "label": info["label"],
        "todos": todos,
        "exams": exams,
        "tps": tps,
        "events": events,
        "annotated": annotated,
        "todo_open": len(todos),
        "exam_soon": exam_soon(exams),
        "next_exam": nxt,
    }


def aggregate_home(repos: list[dict[str, Any]]) -> dict[str, Any]:
    todos: list[dict[str, Any]] = []
    exams: list[dict[str, Any]] = []
    tps: list[dict[str, Any]] = []
    events: list[dict[str, Any]] = []
    annotated: list[dict[str, Any]] = []
    for info in repos:
        if not info.get("exists"):
            continue
        payload = repo_home(info)
        todos.extend(payload["todos"])
        exams.extend(payload["exams"])
        tps.extend(payload.get("tps") or [])
        events.extend(payload["events"])
        annotated.extend(payload.get("annotated") or [])
    events.sort(key=lambda e: (e["date"], e.get("repo", ""), e.get("tipo", "")))
    annotated.sort(
        key=lambda b: (
            -(b["comments"] + b["highlights"]),
            b.get("repo_label") or "",
            b["path"],
        )
    )
    nxt = next_exam(exams)
    return {
        "repo": "base",
        "label": "Carrera (todas las materias)",
        "aggregate": True,
        "todos": todos,
        "exams": exams,
        "tps": tps,
        "events": events,
        "annotated": annotated,
        "todo_open": len(todos),
        "exam_soon": exam_soon(exams),
        "next_exam": nxt,
    }


def week_bounds(anchor: date | None = None) -> tuple[str, str]:
    d = anchor or today()
    monday = d - timedelta(days=d.weekday())
    sunday = monday + timedelta(days=6)
    return monday.isoformat(), sunday.isoformat()
