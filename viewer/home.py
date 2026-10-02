"""HOME payload: open TODOs, TPs, annotated books, exam dates, class fichas, cursada calendar events."""

from __future__ import annotations

import json
import re
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from storage import atomic_text, locked_repo_file

TODO_LINE_RE = re.compile(r"^([-*]\s+)\[([^\]]*)\](\s+)(.*\S)\s*$")
DATE_DIR_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DUE_TAIL_RE = re.compile(r"\s*·\s*(\d{4}-\d{2}-\d{2})\s*$")

TODO_STATUSES = ("por_hacer", "en_progreso", "completo")
TODO_STATUS_LABELS = {
    "por_hacer": "Por hacer",
    "en_progreso": "En progreso",
    "completo": "Completo",
}
# Marker written inside [ ] in TODO.md
TODO_STATUS_MARKERS = {
    "por_hacer": " ",
    "en_progreso": "/",
    "completo": "x",
}
TODO_MARKER_TO_STATUS = {
    "": "por_hacer",
    " ": "por_hacer",
    "todo": "por_hacer",
    "por_hacer": "por_hacer",
    "/": "en_progreso",
    "~": "en_progreso",
    "-": "en_progreso",
    "doing": "en_progreso",
    "en_progreso": "en_progreso",
    "x": "completo",
    "X": "completo",
    "done": "completo",
    "completo": "completo",
}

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

EXAMPLE_EXAM_EXTS = {".md", ".pdf"}
EXAMPLE_EXAM_SKIP = {"fechas.md", "readme.md"}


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


def _example_exam_title(md_path: Path, fallback: str) -> str:
    try:
        for line in md_path.read_text(encoding="utf-8").splitlines()[:40]:
            match = re.match(r"^#\s+(.+?)\s*$", line)
            if match:
                return match.group(1).strip()
    except (OSError, UnicodeError):
        pass
    return fallback.replace("_", " ").replace("-", " ").strip().title()


def load_example_exams(root: Path) -> list[dict[str, Any]]:
    """Discover example exams and group matching Markdown/PDF files by stem."""
    exam_root = root / "examenes"
    if not exam_root.is_dir():
        return []

    grouped: dict[tuple[str, str], dict[str, Any]] = {}
    try:
        paths = sorted(exam_root.rglob("*"), key=lambda p: str(p).lower())
    except OSError:
        return []

    for path in paths:
        if not path.is_file() or path.suffix.lower() not in EXAMPLE_EXAM_EXTS:
            continue
        if path.name.lower() in EXAMPLE_EXAM_SKIP or path.stem.upper().startswith("TEMPLATE_"):
            continue
        rel_inside = path.relative_to(exam_root)
        category = rel_inside.parts[0] if len(rel_inside.parts) > 1 else "otros"
        key = (str(rel_inside.parent), path.stem.lower())
        item = grouped.setdefault(
            key,
            {
                "id": "/".join((*rel_inside.parent.parts, path.stem)),
                "stem": path.stem,
                "category": category,
                "title": path.stem.replace("_", " ").replace("-", " ").strip().title(),
                "files": [],
            },
        )
        item["files"].append(
            {
                "name": path.name,
                "path": path.relative_to(root).as_posix(),
                "ext": path.suffix.lower(),
                "size": path.stat().st_size,
            }
        )
        if path.suffix.lower() == ".md":
            item["title"] = _example_exam_title(path, path.stem)

    result = list(grouped.values())
    for item in result:
        item["files"].sort(key=lambda file: (file["ext"] != ".md", file["ext"]))
    result.sort(key=lambda item: (item["category"].lower(), item["title"].lower()))
    return result

EXAM_SOON_DAYS = 10


def today() -> date:
    return date.today()


def normalize_todo_status(raw: str | None) -> str:
    key = (raw or "").strip().lower()
    if key in TODO_STATUSES:
        return key
    return TODO_MARKER_TO_STATUS.get((raw or "").strip(), "por_hacer")


def _split_title_due(raw: str) -> tuple[str, str | None]:
    due = None
    text = raw.strip()
    dm = DUE_TAIL_RE.search(text)
    if dm:
        due = dm.group(1)
        text = DUE_TAIL_RE.sub("", text).strip()
    return text, due


def _dedent_description(lines: list[str]) -> str:
    if not lines:
        return ""
    indents: list[int] = []
    for line in lines:
        if not line.strip():
            continue
        indents.append(len(line) - len(line.lstrip(" \t")))
    trim = min(indents) if indents else 0
    out: list[str] = []
    for line in lines:
        if not line.strip():
            out.append("")
            continue
        out.append(line[trim:] if trim else line)
    return "\n".join(out).strip("\n")


def format_todo_block(
    status: str,
    title: str,
    *,
    due: str | None = None,
    description: str = "",
    bullet: str = "- ",
) -> str:
    """Serialize one TODO item (checkbox line + nested markdown body)."""
    status = normalize_todo_status(status)
    marker = TODO_STATUS_MARKERS.get(status, " ")
    head = f"{bullet}[{marker}] {title.strip()}"
    if due:
        head = f"{head} · {due.strip()}"
    parts = [head]
    desc = (description or "").strip("\n")
    if desc:
        for raw in desc.splitlines():
            if not raw.strip():
                parts.append("")
                continue
            if raw.startswith(" ") or raw.startswith("\t"):
                parts.append(raw)
            else:
                parts.append(f"  {raw}")
    return "\n".join(parts)


def parse_todos(text: str) -> list[dict[str, Any]]:
    """Parse TODO.md items: title, optional due, nested description, status."""
    lines = text.splitlines()
    items: list[dict[str, Any]] = []
    i = 0
    while i < len(lines):
        m = TODO_LINE_RE.match(lines[i])
        if not m:
            i += 1
            continue
        start = i
        bullet = m.group(1)
        marker = m.group(2)
        title, due = _split_title_due(m.group(4))
        status = normalize_todo_status(marker)
        i += 1
        body_raw: list[str] = []
        while i < len(lines):
            nxt = lines[i]
            if TODO_LINE_RE.match(nxt):
                break
            if nxt.startswith(" ") or nxt.startswith("\t"):
                body_raw.append(nxt)
                i += 1
                continue
            break
        end = i - 1
        description = _dedent_description(body_raw)
        items.append(
            {
                "text": title,
                "title": title,
                "description": description,
                "due": due,
                "status": status,
                "status_label": TODO_STATUS_LABELS[status],
                "line": start,
                "end_line": end,
                "bullet": bullet,
            }
        )
    return items


def parse_open_todos(text: str) -> list[dict[str, Any]]:
    """Back-compat: open = por_hacer + en_progreso (not completo)."""
    return [t for t in parse_todos(text) if t["status"] != "completo"]


def count_in_progress(todos: list[dict[str, Any]]) -> int:
    return sum(1 for t in todos if t.get("status") == "en_progreso")


def _todo_path(root: Path) -> Path:
    return root / "TODO.md"


def _read_todo_lines(root: Path) -> tuple[Path, list[str]] | dict[str, Any]:
    path = _todo_path(root)
    if not path.is_file():
        return {"error": "TODO.md not found"}
    try:
        return path, path.read_text(encoding="utf-8").splitlines(keepends=True)
    except OSError as exc:
        return {"error": str(exc)}


def _write_todo_lines(path: Path, lines: list[str]) -> dict[str, Any] | None:
    try:
        atomic_text(path, "".join(lines))
    except OSError as exc:
        return {"error": str(exc)}
    return None


def _todo_payload(root: Path, updated_line: int | None = None) -> dict[str, Any]:
    todos = load_todos(root)
    updated = None
    if updated_line is not None:
        updated = next((t for t in todos if t["line"] == updated_line), None)
    return {
        "ok": True,
        "todo": updated,
        "todos": todos,
        "todo_in_progress": count_in_progress(todos),
    }


def _find_item(todos: list[dict[str, Any]], line: int) -> dict[str, Any] | None:
    return next((t for t in todos if t["line"] == line), None)


def _replace_block(lines: list[str], start: int, end: int, block: str) -> list[str]:
    ended = "\n"
    if start < len(lines):
        raw = lines[start]
        if raw.endswith("\r\n"):
            ended = "\r\n"
        elif raw.endswith("\n"):
            ended = "\n"
    block_lines = [ln + ended for ln in block.split("\n")]
    return lines[:start] + block_lines + lines[end + 1 :]


def _ensure_todo_file(root: Path, label: str = "") -> Path:
    path = _todo_path(root)
    if path.is_file():
        return path
    heading = f"# TODO — {label}" if label else "# TODO"
    atomic_text(path, f"{heading}\n\n## Items\n\n")
    return path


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
    path = _todo_path(root)
    if not path.is_file():
        return []
    try:
        return parse_todos(path.read_text(encoding="utf-8"))
    except OSError:
        return []


def set_todo_status(root: Path, line: int, status: str) -> dict[str, Any]:
    """Update checkbox marker for a TODO.md item. Persists to disk."""
    status = normalize_todo_status(status)
    if status not in TODO_STATUSES:
        return {"error": "invalid status"}
    got = _read_todo_lines(root)
    if isinstance(got, dict):
        return got
    path, lines = got
    plain = [ln.rstrip("\r\n") for ln in lines]
    todos = parse_todos("\n".join(plain))
    item = _find_item(todos, line)
    if not item:
        return {"error": "line is not a TODO item"}
    block = format_todo_block(
        status,
        item["title"],
        due=item.get("due"),
        description=item.get("description") or "",
        bullet=item.get("bullet") or "- ",
    )
    new_lines = _replace_block(lines, item["line"], item["end_line"], block)
    err = _write_todo_lines(path, new_lines)
    if err:
        return err
    return _todo_payload(root, item["line"])


def update_todo(
    root: Path,
    line: int,
    *,
    title: str | None = None,
    due: str | None = None,
    description: str | None = None,
    status: str | None = None,
) -> dict[str, Any]:
    """Rewrite title / due / description / status for one item."""
    got = _read_todo_lines(root)
    if isinstance(got, dict):
        return got
    path, lines = got
    plain = [ln.rstrip("\r\n") for ln in lines]
    todos = parse_todos("\n".join(plain))
    item = _find_item(todos, line)
    if not item:
        return {"error": "line is not a TODO item"}
    new_title = item["title"] if title is None else str(title).strip()
    if not new_title:
        return {"error": "title is required"}
    if due is None:
        new_due = item.get("due")
    else:
        due_s = str(due).strip()
        new_due = due_s if due_s else None
    new_desc = item.get("description") or "" if description is None else str(description)
    new_status = normalize_todo_status(status) if status is not None else item["status"]
    if new_status not in TODO_STATUSES:
        return {"error": "invalid status"}
    block = format_todo_block(
        new_status,
        new_title,
        due=new_due,
        description=new_desc,
        bullet=item.get("bullet") or "- ",
    )
    new_lines = _replace_block(lines, item["line"], item["end_line"], block)
    err = _write_todo_lines(path, new_lines)
    if err:
        return err
    return _todo_payload(root, item["line"])


def add_todo(
    root: Path,
    title: str,
    *,
    due: str | None = None,
    description: str = "",
    status: str = "por_hacer",
    label: str = "",
) -> dict[str, Any]:
    """Append a new TODO item under ## Items (creates TODO.md if missing)."""
    title = (title or "").strip()
    if not title:
        return {"error": "title is required"}
    status = normalize_todo_status(status)
    if status not in TODO_STATUSES:
        return {"error": "invalid status"}
    path = _ensure_todo_file(root, label=label)
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        return {"error": str(exc)}
    lines = text.splitlines(keepends=True)
    if not lines:
        lines = ["# TODO\n", "\n", "## Items\n", "\n"]
    ended = "\n"
    for ln in lines:
        if ln.endswith("\r\n"):
            ended = "\r\n"
            break
        if ln.endswith("\n"):
            ended = "\n"
            break
    due_s = (due or "").strip() or None
    block = format_todo_block(
        status, title, due=due_s, description=description or "", bullet="- "
    )
    # Insert after last existing todo block, else after ## Items, else EOF.
    plain = [ln.rstrip("\r\n") for ln in lines]
    todos = parse_todos("\n".join(plain))
    insert_at = len(lines)
    if todos:
        insert_at = todos[-1]["end_line"] + 1
    else:
        for i, ln in enumerate(plain):
            if ln.strip().lower() in {"## items", "## ítems", "## item"}:
                insert_at = i + 1
                break
    # Skip trailing blanks at insert point, then ensure one blank before new item if needed.
    while insert_at < len(lines) and not lines[insert_at].strip():
        insert_at += 1
    prefix: list[str] = []
    if insert_at > 0 and lines[insert_at - 1].strip():
        prefix.append(ended)
    block_lines = [ln + ended for ln in block.split("\n")]
    # trailing newline after block
    block_lines.append(ended)
    new_lines = lines[:insert_at] + prefix + block_lines + lines[insert_at:]
    err = _write_todo_lines(path, new_lines)
    if err:
        return err
    todos = load_todos(root)
    updated = next((t for t in reversed(todos) if t.get("title") == title), None)
    return {
        "ok": True,
        "todo": updated,
        "todos": todos,
        "todo_in_progress": count_in_progress(todos),
    }


def delete_todo(root: Path, line: int) -> dict[str, Any]:
    """Delete a TODO item and its nested description lines."""
    got = _read_todo_lines(root)
    if isinstance(got, dict):
        return got
    path, lines = got
    plain = [ln.rstrip("\r\n") for ln in lines]
    todos = parse_todos("\n".join(plain))
    item = _find_item(todos, line)
    if not item:
        return {"error": "line is not a TODO item"}
    start, end = item["line"], item["end_line"]
    new_lines = lines[:start] + lines[end + 1 :]
    # Drop a leftover blank line left behind.
    if start < len(new_lines) and not new_lines[start].strip():
        new_lines = new_lines[:start] + new_lines[start + 1 :]
    err = _write_todo_lines(path, new_lines)
    if err:
        return err
    return _todo_payload(root)


@locked_repo_file(Path("TODO.md"))
def mutate_todo(root: Path, body: dict[str, Any], *, label: str = "") -> dict[str, Any]:
    """Dispatch TODO mutations from /api/todo."""
    action = str(body.get("action") or "status").strip().lower()
    if action in {"status", "set_status", "set"}:
        try:
            line = int(body.get("line"))
        except (TypeError, ValueError):
            return {"error": "line must be an integer"}
        return set_todo_status(root, line, str(body.get("status") or ""))
    if action in {"update", "edit"}:
        try:
            line = int(body.get("line"))
        except (TypeError, ValueError):
            return {"error": "line must be an integer"}
        title = body.get("title", body.get("text"))
        return update_todo(
            root,
            line,
            title=None if title is None else str(title),
            due=None if "due" not in body else str(body.get("due") or ""),
            description=None if "description" not in body else str(body.get("description") or ""),
            status=None if body.get("status") is None else str(body.get("status")),
        )
    if action in {"add", "create"}:
        title = str(body.get("title") or body.get("text") or "").strip()
        return add_todo(
            root,
            title,
            due=str(body.get("due") or "").strip() or None,
            description=str(body.get("description") or ""),
            status=str(body.get("status") or "por_hacer"),
            label=label,
        )
    if action in {"delete", "remove"}:
        try:
            line = int(body.get("line"))
        except (TypeError, ValueError):
            return {"error": "line must be an integer"}
        return delete_todo(root, line)
    return {"error": f"unknown action: {action}"}


def load_exams(root: Path) -> list[dict[str, Any]]:
    path = root / "examenes" / "fechas.md"
    if not path.is_file():
        return []
    try:
        return parse_fechas_md(path.read_text(encoding="utf-8"))
    except OSError:
        return []


FICHA_EXTS = {".pdf", ".md", ".epub", ".txt"}
FICHA_STEM_RE = re.compile(r"^ficha_de_clase", re.I)
FICHA_PRESENTACION_RE = re.compile(r"^ficha_presentacion", re.I)
FICHA_HEAD_RE = re.compile(r"^-\s+Ficha de clase:\s+(.+?)\s*$", re.I)
MD_HREF_RE = re.compile(
    r'(?:\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)|href="([^"]+)")',
    re.I,
)
FICHA_DATE_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b")


def _rel_posix(path: Path, root: Path) -> str:
    return str(path.resolve().relative_to(root.resolve())).replace("\\", "/")


def _humanize_ficha_stem(stem: str) -> str:
    s = re.sub(r"^ficha_de_clase_?", "", stem, flags=re.I)
    s = re.sub(r"_2o?c_?\d{4}$", "", s, flags=re.I)
    s = re.sub(r"_+", " ", s).strip()
    return s[:1].upper() + s[1:] if s else stem


def _ficha_sort_date(title: str) -> tuple[int, int, int]:
    matches = list(FICHA_DATE_RE.finditer(title or ""))
    if not matches:
        return (9999, 12, 31)
    day_s, month_s, year_s = matches[-1].groups()
    year = int(year_s) if year_s else today().year
    if year < 100:
        year += 2000
    return (year, int(month_s), int(day_s))


def _collect_ficha_files(root: Path, rel: str) -> list[dict[str, str]]:
    path = (root / rel).resolve()
    try:
        path.relative_to(root.resolve())
    except ValueError:
        return []
    if not path.is_file():
        return []
    parent = path.parent
    stem = path.stem
    files: list[dict[str, str]] = []
    try:
        siblings = sorted(parent.iterdir(), key=lambda p: p.name.lower())
    except OSError:
        siblings = [path]
    for child in siblings:
        if not child.is_file() or child.stem != stem:
            continue
        ext = child.suffix.lower()
        if ext not in FICHA_EXTS:
            continue
        files.append(
            {
                "name": child.name,
                "path": _rel_posix(child, root),
                "ext": ext,
            }
        )
    return files


def _scan_ficha_named_files(root: Path) -> list[tuple[str, str]]:
    """Return (rel_path, stem) for class-ficha files on disk."""
    found: list[tuple[str, str]] = []
    for base_name, matcher in (
        ("bibliografia", FICHA_STEM_RE),
        ("administracion", FICHA_PRESENTACION_RE),
    ):
        base = root / base_name
        if not base.is_dir():
            continue
        for path in base.rglob("*"):
            if not path.is_file():
                continue
            if any(part in TREE_IGNORE or part.startswith(".") for part in path.parts):
                continue
            if path.suffix.lower() not in FICHA_EXTS:
                continue
            if not matcher.match(path.stem):
                continue
            found.append((_rel_posix(path, root), path.stem))
    return found


def _parse_biblio_fichas(root: Path) -> list[dict[str, str]]:
    path = root / "BIBLIOGRAFIA.md"
    if not path.is_file():
        return []
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    items: list[dict[str, str]] = []
    i = 0
    while i < len(lines):
        m = FICHA_HEAD_RE.match(lines[i])
        if not m:
            i += 1
            continue
        title = m.group(1).strip().rstrip(".")
        i += 1
        hrefs: list[str] = []
        while i < len(lines):
            nxt = lines[i]
            if FICHA_HEAD_RE.match(nxt) or (
                nxt.startswith("- ") and not nxt.startswith("  ")
            ):
                break
            if nxt.startswith(" ") or nxt.startswith("\t"):
                for mm in MD_HREF_RE.finditer(nxt):
                    href = (mm.group(1) or mm.group(2) or "").strip()
                    if (
                        href
                        and not href.startswith(("http://", "https://", "mailto:", "#"))
                        and "ai-sparkle" not in href
                        and (
                            href.startswith("bibliografia/")
                            or href.startswith("administracion/")
                        )
                    ):
                        hrefs.append(href.split("#", 1)[0])
                i += 1
                continue
            break
        items.append({"title": title, "hrefs": hrefs})
    return items


def load_fichas(root: Path) -> list[dict[str, Any]]:
    """Class handouts: `ficha_de_clase*` in bibliografia/ + 'Ficha de clase' in BIBLIOGRAFIA.md."""
    by_stem: dict[str, dict[str, Any]] = {}

    def ensure(stem: str, title: str | None, rel: str) -> dict[str, Any]:
        row = by_stem.get(stem)
        if row is None:
            files = _collect_ficha_files(root, rel)
            preferred = None
            for ext in (".md", ".pdf", ".epub", ".txt"):
                for f in files:
                    if f["ext"] == ext:
                        preferred = f["path"]
                        break
                if preferred:
                    break
            if not files:
                return {}
            folder = str(Path(preferred or files[0]["path"]).parent).replace("\\", "/")
            row = {
                "stem": stem,
                "title": title or _humanize_ficha_stem(stem),
                "path": preferred or files[0]["path"],
                "folder": folder,
                "files": files,
            }
            by_stem[stem] = row
        elif title:
            row["title"] = title
        return row

    for rel, stem in _scan_ficha_named_files(root):
        ensure(stem, None, rel)

    for idx, item in enumerate(_parse_biblio_fichas(root)):
        for href in item.get("hrefs") or []:
            candidate = (root / href).resolve()
            if not candidate.is_file():
                continue
            ensure(candidate.stem, item["title"], href)
            row = by_stem.get(candidate.stem)
            if row is not None and "seq" not in row:
                row["seq"] = idx

    fichas = list(by_stem.values())
    fichas.sort(
        key=lambda f: (
            _ficha_sort_date(f.get("title") or ""),
            f.get("seq", 999),
            f.get("title") or "",
        )
    )
    return fichas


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
                "enunciado": _header_index(head, "enunciado") if _header_index(head, "enunciado") is not None else 1,
                "entrega": _header_index(head, "entrega") if _header_index(head, "entrega") is not None else 2,
                "tema": _header_index(head, "tema") if _header_index(head, "tema") is not None else 3,
                "estado": _header_index(head, "estado") if _header_index(head, "estado") is not None else 4,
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
        path_cell = cell("path") or "tps/README.md"
        path_link = re.fullmatch(r"\[([^\]]+)\]\(([^)]+)\)", path_cell)
        path = path_link.group(2).strip() if path_link else path_cell
        from coursework import normalize_path
        path = normalize_path("tps/README.md", path) or path.strip("`")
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
        rows=parse_tps_md(path.read_text(encoding="utf-8"))
        from coursework import index_link
        for row in rows:
            ref=index_link(root,'tps/README.md',row['path'])
            if ref and ref.get('path'):
                row['path']=ref['path']
                folder=root/ref['path'];folder=folder if folder.is_dir() else folder.parent
                index=folder/'README.md';text=index.read_text() if index.is_file() else ''
                row['requirement']='optional' if re.search(r'\|\s*(?:Modalidad|Tipo|Carácter)\s*\|\s*(?:\*\*)?Optativ[oa]',text,re.I) else 'unknown'
        return rows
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
        concepts = 0
        for item in anns:
            if not isinstance(item, dict):
                continue
            typ = item.get("type")
            if typ == "comment":
                comments += 1
            elif typ == "highlight":
                highlights += 1
            elif typ == "concept":
                concepts += 1
        if comments + highlights + concepts == 0:
            continue
        books.append(
            {
                "path": source,
                "name": Path(source).stem,
                "comments": comments,
                "highlights": highlights,
                "concepts": concepts,
                "repo": info["id"],
                "repo_label": info["label"],
            }
        )
    books.sort(
        key=lambda b: (
            -(b["comments"] + b["highlights"] + b.get("concepts", 0)),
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
    fichas = annotate_repo(load_fichas(root), info)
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
        "fichas": fichas,
        "events": events,
        "annotated": annotated,
        "todo_open": count_in_progress(todos),
        "todo_in_progress": count_in_progress(todos),
        "exam_soon": exam_soon(exams),
        "next_exam": nxt,
    }


def aggregate_home(repos: list[dict[str, Any]]) -> dict[str, Any]:
    todos: list[dict[str, Any]] = []
    exams: list[dict[str, Any]] = []
    tps: list[dict[str, Any]] = []
    fichas: list[dict[str, Any]] = []
    events: list[dict[str, Any]] = []
    annotated: list[dict[str, Any]] = []
    for info in repos:
        if not info.get("exists"):
            continue
        payload = repo_home(info)
        todos.extend(payload["todos"])
        exams.extend(payload["exams"])
        tps.extend(payload.get("tps") or [])
        fichas.extend(payload.get("fichas") or [])
        events.extend(payload["events"])
        annotated.extend(payload.get("annotated") or [])
    fichas.sort(
        key=lambda f: (
            f.get("repo_label") or "",
            _ficha_sort_date(f.get("title") or ""),
            f.get("seq", 999),
            f.get("title") or "",
        )
    )
    events.sort(key=lambda e: (e["date"], e.get("repo", ""), e.get("tipo", "")))
    annotated.sort(
        key=lambda b: (
            -(b["comments"] + b["highlights"] + b.get("concepts", 0)),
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
        "fichas": fichas,
        "events": events,
        "annotated": annotated,
        "todo_open": count_in_progress(todos),
        "todo_in_progress": count_in_progress(todos),
        "exam_soon": exam_soon(exams),
        "next_exam": nxt,
    }


def week_bounds(anchor: date | None = None) -> tuple[str, str]:
    d = anchor or today()
    monday = d - timedelta(days=d.weekday())
    sunday = monday + timedelta(days=6)
    return monday.isoformat(), sunday.isoformat()
