"""Content tags: label OCR page ranges in .md sources for exam packs."""

from __future__ import annotations

import json
import re
import uuid
from pathlib import Path
from typing import Any
from storage import atomic_json

OCR_PAGE_SPLIT_RE = re.compile(r'(?=<p class="ocr-page")')
OCR_PAGE_NUM_RE = re.compile(
    r'<p class="ocr-page"[^>]*>.*?<strong[^>]*>\s*(\d+)\s*</strong>',
    re.DOTALL | re.IGNORECASE,
)

META_DIR = ".meta"
TAGS_FILENAME = "content_tags.json"

# Kind tags every course store gets. Exam tags (primer_parcial, …) are per-course.
DEFAULT_KIND_TAGS: list[dict[str, Any]] = [
    {
        "id": "primaria",
        "name": "primaria",
        "label": "Primaria",
        "role": "kind",
        "examen": None,
    },
    {
        "id": "secundaria",
        "name": "secundaria",
        "label": "Secundaria",
        "role": "kind",
        "examen": None,
    },
    {
        "id": "optativa",
        "name": "optativa",
        "label": "Optativa",
        "role": "kind",
        "examen": None,
    },
]


def tags_path(root: Path) -> Path:
    return root / META_DIR / TAGS_FILENAME


def ensure_default_tags(store: dict[str, Any]) -> dict[str, Any]:
    """Insert kind tags if missing. Does not overwrite labels/examen of existing ids."""
    tags = [t for t in (store.get("tags") or []) if t]
    have = {t["id"] for t in tags}
    for spec in DEFAULT_KIND_TAGS:
        if spec["id"] not in have:
            tags.append(dict(spec))
            have.add(spec["id"])
    store["tags"] = tags
    store.setdefault("assignments", [])
    store.setdefault("version", 1)
    return store


def empty_store() -> dict[str, Any]:
    return ensure_default_tags({"version": 1, "tags": [], "assignments": []})


def load_store(root: Path) -> dict[str, Any]:
    path = tags_path(root)
    if not path.is_file():
        return empty_store()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return empty_store()
    if not isinstance(data, dict):
        return empty_store()
    tags = data.get("tags") if isinstance(data.get("tags"), list) else []
    assignments = (
        data.get("assignments") if isinstance(data.get("assignments"), list) else []
    )
    return ensure_default_tags(
        {
            "version": int(data.get("version") or 1),
            "tags": [_clean_tag(t) for t in tags if isinstance(t, dict) and _clean_tag(t)],
            "assignments": [
                a
                for a in (_clean_assignment(x) for x in assignments)
                if a is not None
            ],
        }
    )


def save_store(root: Path, store: dict[str, Any]) -> dict[str, Any]:
    path = tags_path(root)
    path.parent.mkdir(parents=True, exist_ok=True)
    cleaned = ensure_default_tags(
        {
            "version": 1,
            "tags": [_clean_tag(t) for t in (store.get("tags") or []) if _clean_tag(t)],
            "assignments": [
                a
                for a in (_clean_assignment(x) for x in (store.get("assignments") or []))
                if a is not None
            ],
        }
    )
    atomic_json(path, cleaned)
    return cleaned


def _slugify(name: str) -> str:
    s = (name or "").strip().lower()
    s = re.sub(r"[^\w\-]+", "_", s, flags=re.UNICODE)
    s = re.sub(r"_+", "_", s).strip("_")
    return s or "tag"


def _clean_tag(raw: dict[str, Any]) -> dict[str, Any] | None:
    name = str(raw.get("name") or raw.get("id") or "").strip()
    if not name:
        return None
    tid = str(raw.get("id") or _slugify(name)).strip() or _slugify(name)
    label = str(raw.get("label") or name).strip() or name
    examen = str(raw.get("examen") or "").strip() or None
    role = str(raw.get("role") or "").strip() or ("kind" if tid in {"primaria", "secundaria", "optativa"} else "custom")
    return {
        "id": tid,
        "name": name,
        "label": label,
        "examen": examen,
        "role": role,
    }


def _clean_ranges(raw: Any) -> list[list[int]]:
    out: list[list[int]] = []
    if not isinstance(raw, list):
        return out
    for item in raw:
        if not isinstance(item, (list, tuple)) or len(item) < 2:
            continue
        try:
            a, b = int(item[0]), int(item[1])
        except (TypeError, ValueError):
            continue
        if a < 1 or b < a:
            continue
        out.append([a, b])
    return out


def _clean_assignment(raw: dict[str, Any]) -> dict[str, Any] | None:
    tag_id = str(raw.get("tag_id") or raw.get("tag") or "").strip()
    path = str(raw.get("path") or "").strip().lstrip("/")
    if not tag_id or not path:
        return None
    if not path.lower().endswith(".md"):
        return None
    full = bool(raw.get("full"))
    ranges = [] if full else _clean_ranges(raw.get("ranges"))
    if not full and not ranges:
        return None
    aid = str(raw.get("id") or "").strip() or str(uuid.uuid4())
    title = str(raw.get("title") or "").strip()
    cleaned = {
        "id": aid,
        "tag_id": tag_id,
        "path": path,
        "full": full,
        "ranges": ranges,
    }
    if title:
        cleaned["title"] = title
    return cleaned


def max_ocr_page(text: str) -> int:
    nums = [int(n) for n in OCR_PAGE_NUM_RE.findall(text)]
    return max(nums) if nums else 0


def parse_ocr_pages(text: str) -> tuple[str, dict[int, str]]:
    """Return (preamble, {page_num: chunk including marker})."""
    parts = OCR_PAGE_SPLIT_RE.split(text)
    preamble = ""
    pages: dict[int, str] = {}
    for i, chunk in enumerate(parts):
        if not chunk:
            continue
        if not chunk.lstrip().startswith('<p class="ocr-page"'):
            if i == 0:
                preamble = chunk
            continue
        m = OCR_PAGE_NUM_RE.search(chunk)
        if not m:
            continue
        pages[int(m.group(1))] = chunk
    return preamble, pages


def slice_markdown(
    text: str,
    *,
    ranges: list[list[int]] | None = None,
    full: bool = False,
) -> str:
    if full or not ranges:
        return text
    preamble, pages = parse_ocr_pages(text)
    if not pages:
        return text
    out: list[str] = []
    if preamble.strip():
        out.append(preamble.strip())
    for pair in ranges:
        a, b = int(pair[0]), int(pair[1])
        for n in range(a, b + 1):
            chunk = pages.get(n)
            if chunk:
                out.append(chunk.rstrip())
    return "\n\n".join(out).strip() + ("\n" if out else "")


def format_ranges_label(ranges: list[list[int]], *, full: bool) -> str:
    if full:
        return "completo"
    bits = []
    for a, b in ranges:
        bits.append(f"{a}" if a == b else f"{a}–{b}")
    return ", ".join(bits) if bits else "—"


_SUMMARY_TITLE_RE = re.compile(r"^##\s+(.+)$", re.MULTILINE)


def _as_summary_title(title: str) -> str:
    t = (title or "").strip() or "sin título"
    if re.match(r"^resumen\b", t, flags=re.IGNORECASE):
        return t
    return f"Resumen — {t}"


def _summary_title(text: str, fallback: str) -> str:
    m = _SUMMARY_TITLE_RE.search(text or "")
    raw = m.group(1).strip() if m else fallback
    return _as_summary_title(raw or fallback)


def find_summaries(root: Path, source_rel: str) -> list[dict[str, Any]]:
    """Summaries live in resumenes/<source_stem>/*.md (same stem as the OCR source)."""
    stem = Path(source_rel).stem
    if not stem:
        return []
    folder = root / "resumenes" / stem
    if not folder.is_dir():
        return []
    out: list[dict[str, Any]] = []
    for path in sorted(folder.glob("*.md")):
        if path.name.lower() in {"readme.md", "index.md"}:
            continue
        try:
            rel = str(path.relative_to(root.resolve())).replace("\\", "/")
        except ValueError:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        fallback = path.stem.replace("_", " ")
        out.append(
            {
                "path": rel,
                "title": _summary_title(text, fallback),
                "markdown": text,
            }
        )
    return out


def assemble_tag(
    root: Path,
    tag_id: str,
    *,
    repo_id: str = "",
    repo_label: str = "",
) -> dict[str, Any]:
    store = load_store(root)
    tag = next((t for t in store["tags"] if t["id"] == tag_id or t["name"] == tag_id), None)
    if not tag:
        return {"error": "tag not found"}
    root_r = root.resolve()
    fragments: list[dict[str, Any]] = []
    for asn in store["assignments"]:
        if asn["tag_id"] not in {tag["id"], tag["name"]}:
            continue
        rel = asn["path"]
        src = (root / rel).resolve()
        try:
            src.relative_to(root_r)
        except ValueError:
            continue
        summaries = find_summaries(root_r, rel)
        base = {
            "id": asn["id"],
            "path": rel,
            "title": asn.get("title") or Path(rel).stem.replace("_", " "),
            "ranges_label": format_ranges_label(asn["ranges"], full=asn["full"]),
            "full": asn["full"],
            "ranges": asn["ranges"],
            "summaries": summaries,
        }
        if not src.is_file() or src.suffix.lower() != ".md":
            fragments.append({**base, "title": Path(rel).name, "error": "missing .md", "markdown": ""})
            continue
        try:
            raw = src.read_text(encoding="utf-8")
        except OSError as exc:
            fragments.append({**base, "title": Path(rel).name, "error": str(exc), "markdown": ""})
            continue
        md = slice_markdown(raw, ranges=asn["ranges"], full=asn["full"])
        fragments.append({**base, "markdown": md})
    return {
        "ok": True,
        "repo": repo_id,
        "repo_label": repo_label,
        "tag": tag,
        "fragments": fragments,
    }


def paths_for_tags(root: Path, tag_ids: list[str]) -> set[str]:
    if not tag_ids:
        return set()
    store = load_store(root)
    wanted = set(tag_ids)
    # also match by name
    id_map = {t["id"]: t["id"] for t in store["tags"]}
    for t in store["tags"]:
        id_map[t["name"]] = t["id"]
    resolved = {id_map.get(x, x) for x in wanted}
    out: set[str] = set()
    for asn in store["assignments"]:
        if asn["tag_id"] in resolved or asn["tag_id"] in wanted:
            out.add(asn["path"])
    return out
