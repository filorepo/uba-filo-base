#!/usr/bin/env python3
"""Local dynamic viewer for uba-filo-base + sibling subject repos."""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from functools import lru_cache

mimetypes.add_type("application/epub+zip", ".epub")

VIEWER_DIR = Path(__file__).resolve().parent
if str(VIEWER_DIR) not in sys.path:
    sys.path.insert(0, str(VIEWER_DIR))
from content_tags import (
    assemble_tag,
    load_store as load_content_tags,
    max_ocr_page,
    paths_for_tags,
    save_store as save_content_tags,
)
import authors
import audio_settings
import audio_samples
import audio_generations
import philosopher
import conversations
from speech_document import extract as extract_speech
import annotation_store
import editorial_marks
import reading_list
import resources
import academic_grades
import library
import coursework
import career_status
import prompt_files
import prompt_config
import exams as exam_catalog
import task_context
import study_activity
from generate import generate_markdown, public_prompt_items, call_openai_json
from export_docx import DOCX_MIME, export_markdown_file
from home import (
    TREE_IGNORE,
    aggregate_home,
    count_in_progress,
    exam_soon,
    is_tree_empty,
    load_example_exams,
    load_exams,
    load_todos,
    mutate_todo,
    next_exam,
    repo_home,
)
from study import (
    learning_catalog,
    study_hint,
    human_review,
    transcribe_attempt,
    create_question,
    expire_attempt,
    evaluate_answer,
    load_bookmarks,
    public_config as public_study_config,
    public_progress,
    remove_bookmark,
    source_catalog,
    toggle_bookmark,
)
from comment_audio import comment_audio_source
from read_aloud import generate_part as generate_read_aloud_part
from read_aloud import generate_alignment as generate_read_aloud_alignment
from read_aloud import markdown_to_speech_text
from read_aloud import prepare_manifest as prepare_read_aloud_manifest
from read_aloud import public_manifest as public_read_aloud_manifest
from storage import atomic_bytes, atomic_json, atomic_text, file_lock
import training

STATIC_DIR = VIEWER_DIR / "static"
BASE_REPO = VIEWER_DIR.parent
EDU_ROOT = BASE_REPO.parent

REPO_CATALOG: list[dict[str, str]] = [
    {"id": "base", "label": "Carrera (filo-base)", "dirname": "uba-filo-base"},
    {
        "id": "12001",
        "label": "Historia Antigua",
        "dirname": "uba-12001-historia-filo-antigua",
    },
    {"id": "extras", "label": "Extras", "dirname": "extras"},
    {"id": "12005", "label": "Lógica", "dirname": "uba-12005-logica"},
    {
        "id": "12012",
        "label": "Fundamentos",
        "dirname": "uba-12012-fundamentos-filo",
    },
]

IGNORE_NAMES = TREE_IGNORE

SEARCHABLE_EXTS = {
    ".md",
    ".txt",
    ".pdf",
    ".mp4",
    ".mp3",
    ".m4a",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".json",
    ".csv",
    ".epub",
}

CONTENT_SEARCH_EXTS = {".md", ".txt"}
MAX_SEARCH_HITS = 60

TEXT_EXTENSIONS = {
    ".md",
    ".txt",
    ".json",
    ".csv",
    ".py",
    ".html",
    ".css",
    ".js",
    ".ts",
    ".yml",
    ".yaml",
    ".toml",
    ".sh",
    ".gitignore",
}


def repo_map() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for entry in REPO_CATALOG:
        root = (EDU_ROOT / entry["dirname"]).resolve()
        out[entry["id"]] = {
            "id": entry["id"],
            "label": entry["label"],
            "dirname": entry["dirname"],
            "root": root,
            "exists": root.is_dir(),
        }
    return out


def audio_source(repo,rel,mode):
    source=safe_resolve(repo,rel);info=repo_map().get(repo)
    if not info or source is None or not source.is_file() or source.suffix.lower()!='.md':raise ValueError('Documento Markdown de audio no encontrado')
    key=source.relative_to(info['root']).as_posix()
    if mode not in ('text','comments'):raise ValueError('Modo de audio inválido')
    if mode=='comments':
        annotations=load_annotations(repo,key)
        if 'error' in annotations:raise ValueError(annotations['error'])
        source=comment_audio_source(source,annotations.get('annotations',[]));key+='\0comments'
    return source,key


def json_bytes(payload: Any, status: int = 200) -> tuple[int, bytes, str]:
    body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
    return status, body, "application/json; charset=utf-8"


def _normalize_rel(rel: str) -> str | None:
    """Collapse . / .. without following symlinks. None if it escapes the root."""
    parts: list[str] = []
    for part in Path(rel.replace("\\", "/")).parts:
        if part in ("", "."):
            continue
        if part == "..":
            if not parts:
                return None
            parts.pop()
            continue
        parts.append(part)
    return "/".join(parts)


def conversation_source(repo_id: str, rel: str, *, allow_application: bool = False):
    info = repo_map().get(repo_id)
    if not info or not info.get("exists"):
        raise ValueError("Materia no encontrada")
    root = info["root"]
    if rel == conversations.APP_SCOPE and allow_application:
        return root / conversations.APP_SCOPE, root
    source = safe_resolve(repo_id, rel)
    if source is None or not source.is_file() or source.suffix.lower() != ".md":
        raise ValueError("Documento Markdown no encontrado")
    return source, root


def safe_resolve(repo_id: str, rel: str) -> Path | None:
    repos = repo_map()
    info = repos.get(repo_id)
    if not info or not info["exists"]:
        return None
    root: Path = info["root"]
    rel = urllib.parse.unquote(rel or "").lstrip("/")
    if rel.startswith("~") or Path(rel).is_absolute():
        return None
    rel_norm = _normalize_rel(rel)
    if rel_norm is None:
        return None
    private_names = {".git", ".venv", "__pycache__"}
    def private(parts):
        return any(part in private_names or part == ".env" or part.startswith(".env.") for part in parts)
    if private(Path(rel_norm).parts):
        return None

    candidate = (root / rel_norm).resolve()
    try:
        relative = candidate.relative_to(root)
    except ValueError:
        return None
    if private(relative.parts):
        return None
    return candidate


def list_tree(repo_id: str, rel: str) -> dict[str, Any]:
    path = safe_resolve(repo_id, rel)
    if path is None:
        return {"error": "repo or path not found", "repo": repo_id, "path": rel}
    if not path.exists():
        return {"error": "path does not exist", "repo": repo_id, "path": rel}
    if not path.is_dir():
        return {"error": "not a directory", "repo": repo_id, "path": rel}

    children: list[dict[str, Any]] = []
    try:
        entries = sorted(path.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except OSError as exc:
        return {"error": str(exc), "repo": repo_id, "path": rel}

    for entry in entries:
        name = entry.name
        if name in IGNORE_NAMES or name.startswith("."):
            continue
        if name == "books":
            continue
        if entry.is_dir() and is_tree_empty(entry):
            continue
        kind = "dir" if entry.is_dir() else "file"
        item: dict[str, Any] = {
            "name": name,
            "type": kind,
            "path": str(Path(rel) / name).replace("\\", "/") if rel else name,
        }
        if kind == "file":
            item["ext"] = entry.suffix.lower()
            try:
                item["size"] = entry.stat().st_size
            except OSError:
                item["size"] = None
        children.append(item)

    return {
        "repo": repo_id,
        "path": rel or "",
        "children": children,
    }


def read_text_file(repo_id: str, rel: str) -> dict[str, Any]:
    path = safe_resolve(repo_id, rel)
    if path is None or not path.is_file():
        return {"error": "file not found", "repo": repo_id, "path": rel}
    ext = path.suffix.lower()
    if ext not in TEXT_EXTENSIONS and path.name not in {
        "Makefile",
        "Dockerfile",
        "LICENSE",
        "AGENTS.md",
    }:
        if ext and ext not in TEXT_EXTENSIONS:
            return {
                "error": "not a text file; use /raw/",
                "repo": repo_id,
                "path": rel,
                "ext": ext,
            }
    try:
        raw = path.read_bytes()
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        try:
            text = raw.decode("latin-1")
        except OSError as exc:
            return {"error": str(exc), "repo": repo_id, "path": rel}
    except OSError as exc:
        return {"error": str(exc), "repo": repo_id, "path": rel}

    return {
        "repo": repo_id,
        "path": rel,
        "name": path.name,
        "ext": ext,
        "size": path.stat().st_size,
        "content": text,
        "base_revision": hashlib.sha256(raw).hexdigest(),
    }


def save_markdown_file(repo_id: str, rel: str, body: Any) -> dict[str, Any]:
    path = safe_resolve(repo_id, rel)
    info = repo_map().get(repo_id)
    if path is None or info is None or not path.is_file() or path.suffix.lower() != ".md":
        raise ValueError("Documento Markdown no encontrado")
    if not isinstance(body, dict) or not isinstance(body.get("content"), str):
        raise ValueError("Contenido Markdown requerido")
    encoded = body["content"].encode("utf-8")
    if len(encoded) > 8_000_000:
        raise ValueError("Markdown demasiado grande (máximo 8 MB)")
    with file_lock(path):
        raw = path.read_bytes()
        revision = hashlib.sha256(raw).hexdigest()
        if body.get("base_revision") != revision:
            raise RuntimeError("El Markdown cambió en otra pestaña o editor. Tu borrador se conserva; recargá para comparar.")
        if encoded == raw:
            return {**read_text_file(repo_id, rel), "changed": False}
        rel_norm = path.relative_to(info["root"]).as_posix()
        backup = info["root"] / ".meta/.backups/markdown-files" / hashlib.sha256(rel_norm.encode()).hexdigest() / f"{revision}.md"
        atomic_bytes(backup, raw)
        atomic_bytes(path, encoded)
        return {**read_text_file(repo_id, rel), "changed": True}


def open_in_editor(repo_id: str, rel: str) -> dict[str, Any]:
    path = safe_resolve(repo_id, rel)
    if path is None or not path.is_file():
        return {"error": "file not found", "repo": repo_id, "path": rel}
    if path.suffix.lower() != ".md":
        return {"error": "only markdown files", "repo": repo_id, "path": rel}

    abs_path = str(path)
    attempts: list[list[str]] = [
        ["open", "-a", "Cursor", abs_path],
        ["open", "-b", "com.todesktop.230313mzl4w4u92", abs_path],
    ]
    cursor_bin = shutil.which("cursor")
    if cursor_bin:
        attempts.append([cursor_bin, "-g", abs_path])
    code_bin = shutil.which("code")
    if code_bin:
        attempts.append([code_bin, "-g", abs_path])
    attempts.append(["open", "-a", "Visual Studio Code", abs_path])

    last_err = ""
    for cmd in attempts:
        try:
            subprocess.run(cmd, check=True, capture_output=True, timeout=8)
            return {"ok": True, "editor": cmd[0], "abs": abs_path}
        except (FileNotFoundError, subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as exc:
            last_err = str(exc)
            continue
    return {
        "error": "no se pudo abrir el editor",
        "detail": last_err,
        "abs": abs_path,
        "repo": repo_id,
        "path": rel,
    }


META_DIR = ".meta"
# Concept annotations can make a document sidecar substantially larger than a
# typical highlight-only payload. Keep a bounded limit, but leave enough room
# for the client to round-trip a concept-rich document when adding highlights.
ANN_MAX_BODY = 2_000_000
GENERATE_MAX_BODY = 80_000
STUDY_MAX_BODY = 100_000
ORAL_STUDY_MAX_BODY = 18_000_000
EDIT_MD_MAX_BODY = 160_000
READ_ALOUD_MAX_BODY = 12_000
ANN_TYPES = {"highlight", "comment", "concept"}


def annotations_paths(repo_id: str, rel: str) -> tuple[Path | None, Path | None, str | None]:
    """Map a markdown file to its sidecar: <repo>/.meta/<relpath>.json."""
    source = safe_resolve(repo_id, rel)
    if source is None:
        return None, None, "repo or path not found"
    if not source.is_file():
        return None, None, "file not found"
    if source.suffix.lower() != ".md":
        return None, None, "only markdown files"
    repos = repo_map()
    root: Path = repos[repo_id]["root"]
    rel_norm = str(source.relative_to(root)).replace("\\", "/")
    meta_root = (root / META_DIR).resolve()
    meta = (root / META_DIR / (rel_norm + ".json")).resolve()
    try:
        meta.relative_to(meta_root)
        source.relative_to(root)
    except ValueError:
        return None, None, "forbidden"
    return source, meta, None


def editorial_path(repo_id: str, rel: str):
    source, _meta, err = annotations_paths(repo_id, rel)
    if err:
        raise ValueError(err)
    root = repo_map()[repo_id]['root']
    normalized = source.relative_to(root).as_posix()
    target = (root / META_DIR / 'editorial' / (normalized + '.json')).resolve()
    target.relative_to((root / META_DIR / 'editorial').resolve())
    return target, normalized


def _prune_empty_meta_dirs(meta: Path, repo_root: Path) -> None:
    meta_root = (repo_root / META_DIR).resolve()
    current = meta.parent
    while True:
        try:
            current.resolve().relative_to(meta_root)
        except ValueError:
            break
        try:
            current.rmdir()
        except OSError:
            break
        if current.resolve() == meta_root:
            break
        current = current.parent


def empty_annotations(rel: str, meta_rel: str | None = None) -> dict[str, Any]:
    return {
        "version": 1,
        "source": rel,
        "meta": meta_rel,
        "annotations": [],
    }


def meta_rel_path(repo_id: str, meta: Path) -> str:
    root: Path = repo_map()[repo_id]["root"]
    return str(meta.relative_to(root)).replace("\\", "/")


def load_annotations(repo_id: str, rel: str) -> dict[str, Any]:
    source, meta, err = annotations_paths(repo_id, rel)
    if err or source is None or meta is None:
        return {"error": err or "not found"}
    rel_norm = source.relative_to(repo_map()[repo_id]["root"]).as_posix()
    try:
        return {**annotation_store.read(meta, rel_norm, repo_id), "meta": meta_rel_path(repo_id, meta)}
    except (OSError, ValueError) as exc:
        return {"error": f"invalid annotations file: {exc}", "code": "annotation_invalid"}


def _clean_annotation(item):
    try:
        return annotation_store.clean(item)
    except ValueError:
        return None


def save_annotations(repo_id: str, rel: str, body: Any) -> dict[str, Any]:
    source, meta, err = annotations_paths(repo_id, rel)
    if err or source is None or meta is None:
        return {"error": err or "not found"}
    if not isinstance(body, dict) or not isinstance(body.get("base_revision"), str):
        return {"error": "base_revision requerida; recargá las anotaciones antes de guardar", "code": "annotation_invalid"}
    rel_norm = source.relative_to(repo_map()[repo_id]["root"]).as_posix()
    try:
        return {**annotation_store.write(meta, rel_norm, body.get("annotations"), body["base_revision"], repo_id), "meta": meta_rel_path(repo_id, meta)}
    except RuntimeError:
        return {"error": "Las anotaciones cambiaron en otra pestaña. Conservá tu borrador y recargá antes de guardar.", "code": "annotation_conflict"}
    except (OSError, ValueError) as exc:
        return {"error": str(exc), "code": "annotation_invalid"}


def edit_markdown_selection(repo_id: str, rel: str, body: Any) -> dict[str, Any]:
    """Replace one selected literal fragment, using nearby text to disambiguate repeats."""
    source, _meta, err = annotations_paths(repo_id, rel)
    if err or source is None:
        return {"error": err or "not found", "repo": repo_id, "path": rel}
    if not isinstance(body, dict):
        return {"error": "body must be a JSON object", "repo": repo_id, "path": rel}
    quote = body.get("quote")
    replacement = body.get("replacement")
    if not isinstance(quote, str) or not quote:
        return {"error": "selection required", "repo": repo_id, "path": rel}
    if not isinstance(replacement, str):
        return {"error": "replacement must be text", "repo": repo_id, "path": rel}
    prefix = str(body.get("prefix") or "")
    suffix = str(body.get("suffix") or "")
    try:
        text = source.read_text(encoding="utf-8")
    except OSError as exc:
        return {"error": str(exc), "repo": repo_id, "path": rel}

    hits: list[int] = []
    start = 0
    while True:
        idx = text.find(quote, start)
        if idx < 0:
            break
        hits.append(idx)
        start = idx + 1
    # Browser rendering may collapse Markdown line breaks and repeated spaces
    # when producing `window.getSelection().toString()`.  Accept that harmless
    # normalization while still selecting a unique occurrence below.
    match_lengths: dict[int, int] = {idx: len(quote) for idx in hits}
    if not hits:
        flexible_quote = r"\s+".join(re.escape(part) for part in re.split(r"\s+", quote.strip()))
        if flexible_quote:
            for match in re.finditer(flexible_quote, text):
                hits.append(match.start())
                match_lengths[match.start()] = match.end() - match.start()
    if body.get("math"):
        delimiters = (("$$", "$$"), (r"\[", r"\]"), (r"\(", r"\)"), ("$", "$"))
        hits = [idx for idx in hits if any(text[:idx].rstrip().endswith(left) and text[idx + match_lengths[idx]:].lstrip().startswith(right) for left, right in delimiters)]
    if not hits:
        return {"error": "la selección ya no coincide con el Markdown", "repo": repo_id, "path": rel}

    def context_text(value: str) -> str:
        # Compare visible context across emphasis, links, HTML and line wrapping.
        import html
        value = re.sub(r"<[^>]*>|<!--.*?-->", "", value, flags=re.S)
        value = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", value)
        return re.sub(r"[\s*_`#$]", "", html.unescape(value))

    def shared_context(left: str, right: str, reverse: bool = False) -> int:
        left, right = context_text(left), context_text(right)
        if reverse:
            left, right = left[::-1], right[::-1]
        count = 0
        for a, b in zip(left, right):
            if a != b:
                break
            count += 1
        return count if count >= 8 else 0

    selected: int | None = None
    if len(hits) == 1:
        selected = hits[0]
    else:
        scored: list[tuple[int, int]] = []
        for idx in hits:
            length = match_lengths[idx]
            before = text[max(0, idx - max(512, len(prefix) * 4)) : idx]
            after = text[idx + length : idx + length + max(512, len(suffix) * 4)]
            if body.get("math"):
                before = re.sub(r"(?:\$\$?|\\[([])\s*$", "", before)
                after = re.sub(r"^\s*(?:\$\$?|\\[)\]])", "", after)
            score = (len(prefix) if prefix and before.endswith(prefix) else shared_context(before, prefix, reverse=True)) + (len(suffix) if suffix and after.startswith(suffix) else shared_context(after, suffix))
            scored.append((score, idx))
        best_score = max(score for score, _idx in scored)
        best = [idx for score, idx in scored if score == best_score]
        if best_score <= 0 or len(best) != 1:
            return {
                "error": "la selección aparece varias veces y no pudo identificarse de forma segura; abrila en el editor",
                "repo": repo_id,
                "path": rel,
            }
        selected = best[0]

    selected_length = match_lengths.get(selected, len(quote))
    if body.get("math") and not replacement.strip():
        # Delete delimiters too, otherwise empty $$ can consume adjacent math.
        for opening, closing in (("$$", "$$"), (r"\[", r"\]"), (r"\(", r"\)"), ("$", "$")):
            before, after = text[:selected], text[selected + selected_length:]
            if before.rstrip().endswith(opening) and after.lstrip().startswith(closing):
                begin = len(before.rstrip()) - len(opening)
                finish = selected + selected_length + len(after) - len(after.lstrip()) + len(closing)
                selected, selected_length = begin, finish - begin
                break
    updated = text[:selected] + replacement + text[selected + selected_length :]
    try:
        atomic_text(source, updated)
    except OSError as exc:
        return {"error": str(exc), "repo": repo_id, "path": rel}
    return {"ok": True, "repo": repo_id, "path": rel, "replacement": replacement}


def _snippet(text: str, query: str, radius: int = 70) -> str | None:
    lower = text.lower()
    idx = lower.find(query)
    if idx < 0:
        return None
    start = max(0, idx - radius)
    end = min(len(text), idx + len(query) + radius)
    chunk = text[start:end].replace("\n", " ").strip()
    if start > 0:
        chunk = "…" + chunk
    if end < len(text):
        chunk = chunk + "…"
    return chunk


@lru_cache(maxsize=512)
def _search_content(path: Path, mtime_ns: int, size: int, tokens: tuple[str, ...]) -> tuple[bool, str | None]:
    """Stream entire books with bounded memory; cache small results, not their text."""
    missing = set(tokens)
    overlap = max(140, max(map(len, tokens), default=0) + 70)
    tail = ""
    snippet = None
    try:
        with path.open(encoding="utf-8", errors="ignore") as stream:
            while chunk := stream.read(64 * 1024):
                text = tail + chunk
                lowered = text.lower()
                missing.difference_update(token for token in tokens if token in lowered)
                if snippet is None and tokens and tokens[0] in lowered:
                    snippet = _snippet(text, tokens[0])
                if not missing:
                    return True, snippet
                tail = text[-overlap:]
    except OSError:
        pass
    return False, None


def _search_files(root: Path):
    for directory, folders, files in os.walk(root):
        folders[:] = sorted(name for name in folders if name not in IGNORE_NAMES and not name.startswith("."))
        for name in sorted(files):
            if name in IGNORE_NAMES or name.startswith("."):
                continue
            path = Path(directory) / name
            if not path.is_symlink() and path.is_file():
                yield path


@lru_cache(maxsize=512)
def _search_title(path: Path, mtime_ns: int, size: int) -> str:
    """Bounded heading lookup; never cache the contents of whole books."""
    if path.suffix.lower() == '.md':
        try:
            with path.open(encoding='utf-8', errors='ignore') as stream:
                head = stream.read(16 * 1024)
            match = re.search(r'^#\s+(.+?)\s*#*\s*$', head, re.M)
            if match:
                title = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', match[1])
                title = re.sub(r'<[^>]+>', '', title)
                title = re.sub(r'(\*\*|__|`)(.*?)\1', r'\2', title).strip('*_` ')
                if title:
                    return title
        except OSError:
            pass
    stem = path.stem
    if stem.lower() in {'resumen', 'readme', 'notas'}:
        stem += ' · ' + path.parent.name
    title = stem.replace('_', ' ').strip()
    return title[:1].upper() + title[1:]


def search_docs(
    query: str,
    repo_filter: str | None = None,
    tag_ids: list[str] | None = None,
) -> dict[str, Any]:
    q = (query or "").strip().lower()
    if len(q) < 2 and not tag_ids:
        return {"error": "query too short", "q": query, "results": []}

    tokens = [t for t in re.split(r"\s+", q) if t] if q else []
    hits: list[dict[str, Any]] = []
    tag_filter = [t for t in (tag_ids or []) if t]

    for info in repo_map().values():
        if not info["exists"]:
            continue
        if repo_filter and info["id"] != repo_filter:
            continue
        root: Path = info["root"]
        allowed_paths: set[str] | None = None
        if tag_filter:
            allowed_paths = paths_for_tags(root, tag_filter)
            if not allowed_paths:
                continue
        for path in _search_files(root):
            ext = path.suffix.lower()
            if ext and ext not in SEARCHABLE_EXTS:
                continue

            rel = str(path.relative_to(root)).replace("\\", "/")
            if allowed_paths is not None and rel not in allowed_paths:
                continue
            name_l = path.name.lower()
            rel_l = rel.lower()
            score = 0
            match = "name"
            snippet = None

            if not tokens:
                score = 10
                match = "tag"
            elif q in name_l:
                score += 100
            elif all(t in name_l for t in tokens):
                score += 80
            elif q in rel_l or all(t in rel_l for t in tokens):
                score += 50
            elif ext in CONTENT_SEARCH_EXTS:
                try:
                    stat = path.stat()
                    found, snippet = _search_content(path, stat.st_mtime_ns, stat.st_size, tuple(tokens))
                except OSError:
                    continue
                if found:
                    score += 25
                    match = "content"
                else:
                    continue
            else:
                continue

            hits.append(
                {
                    "repo": info["id"],
                    "repo_label": info["label"],
                    "path": rel,
                    "name": path.name,
                    "ext": ext,
                    "score": score,
                    "match": match,
                    "snippet": snippet,
                }
            )

    def rank(hit):
        parts = hit['path'].lower().split('/')
        technical = any(part in {'administracion', 'auditorias', 'backups', 'templates', 'prompts', 'viewer'} for part in parts[:-1])
        study = parts[0] in {'bibliografia', 'cursada', 'resumenes', 'recursos', 'examenes'}
        return (technical, -hit['score'], not study, hit['repo'], hit['path'])
    hits.sort(key=rank)
    selected = hits[:MAX_SEARCH_HITS]
    repos = repo_map()
    for hit in selected:
        path = repos[hit['repo']]['root'] / hit['path']
        try:
            stat = path.stat()
            hit['title'] = _search_title(path, stat.st_mtime_ns, stat.st_size)
        except OSError:
            hit['title'] = path.stem.replace('_', ' ')
    return {"q": query, "results": selected, "tags": tag_filter}


def parse_range(header: str | None, size: int) -> tuple[int, int] | None:
    if not header or not header.startswith("bytes="):
        return None
    spec = header[len("bytes=") :].strip()
    if "," in spec:
        spec = spec.split(",", 1)[0].strip()
    if "-" not in spec:
        return None
    start_s, end_s = spec.split("-", 1)
    try:
        if start_s == "":
            # suffix bytes: bytes=-N
            length = int(end_s)
            if length <= 0:
                return None
            start = max(0, size - length)
            end = size - 1
        else:
            start = int(start_s)
            end = int(end_s) if end_s else size - 1
    except ValueError:
        return None
    if start < 0 or end < start or start >= size:
        return None
    end = min(end, size - 1)
    return start, end


class ViewerHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def _send(
        self,
        status: int,
        body: bytes,
        content_type: str,
        extra: dict[str, str] | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if self.close_connection:
            self.send_header("Connection", "close")
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _send_json(self, payload: Any, status: int = 200) -> None:
        status, body, ctype = json_bytes(payload, status)
        self._send(status, body, ctype)

    def do_HEAD(self) -> None:  # noqa: N802
        self.do_GET(head_only=True)

    def do_GET(self, head_only: bool = False) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        # Opaque resources cannot call app APIs by fetching, navigating their
        # iframe or loading a side-effecting endpoint as an image/script.
        restricted=self.headers.get('Origin')=='null' or self.headers.get('Sec-Fetch-Dest') in {'iframe','image','script','style','font','object','embed'}
        cover_image=parsed.path=='/api/library-cover' and self.headers.get('Origin')!='null' and self.headers.get('Sec-Fetch-Dest')=='image' and self.headers.get('Sec-Fetch-Site')=='same-origin'
        if restricted and not cover_image and parsed.path.startswith('/api/') and parsed.path not in {'/api/resource-html','/api/resource-asset'}:
            self._send_json({'error':'Contenido aislado no puede consultar APIs de la aplicación'},403);return
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path in {"/api/conversations", "/api/conversations/audio"}:
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            try:
                source, root = conversation_source(repo, rel, allow_application=path == "/api/conversations")
                if path == "/api/conversations":
                    self._send_json(conversations.listing(source, root))
                else:
                    audio, mime = conversations.recording_file(source, root, (qs.get("id") or [""])[0])
                    self._send(200, audio.read_bytes(), mime)
            except (OSError, ValueError) as exc:
                self._send_json({"error": str(exc)}, 404)
            return

        if path == "/api/repos":
            repos = []
            for r in repo_map().values():
                todos = load_todos(r["root"]) if r["exists"] else []
                exams = load_exams(r["root"]) if r["exists"] else []
                nxt = next_exam(exams) if exams else None
                repos.append(
                    {
                        "id": r["id"],
                        "label": r["label"],
                        "dirname": r["dirname"],
                        "exists": r["exists"],
                        "todo_open": count_in_progress(todos),
                        "todo_in_progress": count_in_progress(todos),
                        "exam_soon": exam_soon(exams) if exams else False,
                        "next_exam": nxt,
                    }
                )
            self._send_json({"repos": repos})
            return

        if path == "/api/home":
            repo = (qs.get("repo") or [""])[0]
            repos = repo_map()
            if repo == "base":
                payload = aggregate_home(list(repos.values()))
                payload["bookmarks"] = []
                self._send_json(payload)
                return
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            payload = repo_home(info)
            payload["bookmarks"] = load_bookmarks(info["root"]).get("items", [])
            self._send_json(payload)
            return

        if path == "/api/example-exams":
            repo = (qs.get("repo") or [""])[0]
            info = repo_map().get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            self._send_json({"repo": repo, "exams": load_example_exams(info["root"])})
            return

        if path == "/api/tree":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            payload = list_tree(repo, rel)
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/file":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            payload = read_text_file(repo, rel)
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/markdown-base":
            import markdown_git
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            source = safe_resolve(repo, rel)
            if source is None or not source.is_file() or source.suffix.lower() != ".md":
                self._send_json({"error": "Documento Markdown no encontrado"}, 404)
                return
            try:
                self._send_json(markdown_git.checkpoint(repo_map()[repo]["root"], source))
            except (OSError, ValueError, UnicodeError, subprocess.TimeoutExpired) as exc:
                self._send_json({"error": str(exc)}, 400)
            return

        if path == "/api/open":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            payload = open_in_editor(repo, rel)
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/search":
            q = (qs.get("q") or [""])[0]
            repo = (qs.get("repo") or [""])[0] or None
            tags_raw = (qs.get("tags") or [""])[0]
            tag_ids = [t.strip() for t in tags_raw.split(",") if t.strip()]
            payload = search_docs(q, repo, tag_ids or None)
            status = 200 if "error" not in payload else 400
            self._send_json(payload, status)
            return

        if path == '/api/library-cover':
            try:
                info=repo_map().get((qs.get('repo') or [''])[0])
                if not info or not info['exists']:raise ValueError('Materia no encontrada')
                self._send(200,library.thumbnail(info['root'],(qs.get('path') or [''])[0]),'image/jpeg',{'X-Content-Type-Options':'nosniff'})
            except (ValueError,OSError,subprocess.TimeoutExpired) as exc:self._send_json({'error':str(exc)},400)
            return

        if path in ('/api/library','/api/cursada','/api/tps','/api/prompt-configs','/api/prompt-config','/api/prompt-files','/api/prompt-file'):
            try:
                repo=(qs.get('repo') or [''])[0];info=repo_map().get(repo)
                if not info or not info['exists']:raise ValueError('Materia no encontrada')
                root=info['root']
                if path=='/api/library':payload=library.catalog(root)
                elif path=='/api/cursada':payload=coursework.sessions(root)
                elif path=='/api/tps':payload=coursework.tps(root)
                elif path=='/api/prompt-files':payload=prompt_files.inventory(BASE_REPO,root)
                elif path=='/api/prompt-file':payload=prompt_files.read(BASE_REPO,root,(qs.get('scope') or [''])[0],(qs.get('path') or [''])[0])
                elif path=='/api/prompt-configs':payload=prompt_config.inventory(BASE_REPO,root)
                elif qs.get('restore_revision'):payload=prompt_config.read_backup(BASE_REPO,root,(qs.get('key') or [''])[0],(qs.get('scope') or [''])[0],qs['restore_revision'][0])
                else:payload=prompt_config.read(BASE_REPO,root,(qs.get('key') or [''])[0],(qs.get('scope') or [''])[0])
                self._send_json(payload)
            except (ValueError,OSError,TypeError,KeyError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path == "/api/career-status":
            self._send_json(career_status.catalog(repo_map()))
            return

        if path in ('/api/academic-grades','/api/resources','/api/resource-html','/api/resource-asset','/api/resource-sources','/api/exams','/api/task-context','/api/activity','/api/activity-export'):
            try:
                repo=(qs.get('repo') or [''])[0];info=repo_map().get(repo)
                if not info or not info['exists']:raise ValueError('Materia no encontrada')
                root=info['root'];rel=(qs.get('path') or [''])[0]
                if path=='/api/academic-grades':payload=academic_grades.load(root)
                elif path=='/api/resources':payload=resources.catalog(root)
                elif path=='/api/resource-html':
                    raw,csp,_=resources.html_view(root,repo,rel)
                    self._send(200,raw,'text/html; charset=utf-8',{'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff'});return
                elif path=='/api/resource-sources':payload={'paths':resources.html_view(root,repo,rel)[2]}
                elif path=='/api/resource-asset':
                    asset=resources.asset(root,rel,(qs.get('asset') or [''])[0])
                    self._send(200,asset.read_bytes(),mimetypes.guess_type(asset.name)[0] or 'application/octet-stream',{'X-Content-Type-Options':'nosniff'});return
                elif path=='/api/exams':payload=exam_catalog.catalog(root)
                elif path=='/api/task-context':payload=task_context.catalog(root)
                elif path=='/api/activity':payload={'settings':study_activity.settings(BASE_REPO),'summary':study_activity.summary(root)}
                else:payload={'version':1,'events':study_activity.events(root)}
                self._send_json(payload)
            except (ValueError,OSError,TypeError,KeyError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path == "/api/reading-list":
            info = repo_map().get((qs.get("repo") or [""])[0])
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            try:
                self._send_json(reading_list.catalog(info["root"], (qs.get("tag") or [""])[0]))
            except (ValueError, OSError, KeyError) as exc:
                self._send_json({"error": str(exc)}, 400)
            return

        if path == "/api/content-tags":
            repo = (qs.get("repo") or [""])[0]
            repos = repo_map()
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            store = load_content_tags(info["root"])
            store["repo"] = info["id"]
            self._send_json(store)
            return

        if path == "/api/content-tag-view":
            repo = (qs.get("repo") or [""])[0]
            tag_id = (qs.get("tag") or [""])[0]
            repos = repo_map()
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            if not tag_id:
                self._send_json({"error": "tag required"}, 400)
                return
            payload = assemble_tag(
                info["root"],
                tag_id,
                repo_id=info["id"],
                repo_label=str(info.get("label") or ""),
            )
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/md-pages":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            source = safe_resolve(repo, rel)
            if source is None or not source.is_file():
                self._send_json({"error": "file not found"}, 404)
                return
            if source.suffix.lower() != ".md":
                self._send_json({"error": "solo .md"}, 400)
                return
            try:
                text = source.read_text(encoding="utf-8")
            except OSError as exc:
                self._send_json({"error": str(exc)}, 500)
                return
            self._send_json(
                {
                    "repo": repo,
                    "path": rel,
                    "pages": max_ocr_page(text),
                }
            )
            return

        if path in {"/api/authors", "/api/author", "/api/author-suggestions", "/api/author-occurrences", "/api/author-connections"}:
            try:
                ident=(qs.get("id") or [""])[0]
                if path=="/api/authors": payload=authors.catalog(BASE_REPO)
                elif path=="/api/author": payload=authors.get(BASE_REPO,ident)
                elif path=="/api/author-suggestions": payload=authors.search_candidates(BASE_REPO,(qs.get("q") or [""])[0])
                else:
                    offset=max(0,int((qs.get("offset") or ["0"])[0]));limit=max(1,min(100000,int((qs.get("limit") or ["20"])[0])))
                    payload=authors.connections(BASE_REPO,ident,repo_map(),offset,limit) if path=='/api/author-connections' else authors.occurrences(BASE_REPO,ident,repo_map(),offset,limit)
                self._send_json(payload)
            except FileNotFoundError as exc: self._send_json({"error":str(exc)},404)
            except RuntimeError as exc: self._send_json({"error":str(exc)},502)
            except (OSError,ValueError) as exc: self._send_json({"error":str(exc)},400)
            return

        if path == "/api/annotations":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            payload = load_annotations(repo, rel)
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/editorial-marks":
            try:
                target, rel = editorial_path((qs.get('repo') or [''])[0], (qs.get('path') or [''])[0])
                self._send_json(editorial_marks.read(target, rel))
            except (ValueError, OSError, TypeError) as exc:
                self._send_json({'error': str(exc)}, 400)
            return

        if path == "/api/generate-prompts":
            repo = (qs.get("repo") or [""])[0]
            repos = repo_map()
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found", "items": []}, 404)
                return
            try:
                self._send_json({"repo": repo, "items": public_prompt_items(info["root"])})
            except (OSError,ValueError) as exc:
                self._send_json({"error":str(exc),"items":[]},400)
            return

        if path == "/api/training":
            repo = (qs.get("repo") or [""])[0]
            info = repo_map().get(repo)
            payload = training.dashboard(info["root"], repo) if info and info["exists"] and repo != "base" else {"error": "Materia no encontrada"}
            self._send_json(payload, 400 if "error" in payload else 200)
            return

        if path == "/api/learning":
            repo = (qs.get("repo") or [""])[0]
            info = repo_map().get(repo)
            if not info or not info["exists"] or repo == "base":
                self._send_json({"error": "materia no encontrada"}, 404)
                return
            try:
                payload = learning_catalog(info["root"], repo, (qs.get("profile") or [""])[0])
                payload.update({"repo": repo, "exams": load_exams(info["root"])})
                self._send_json(payload, 400 if "error" in payload else 200)
            except (ValueError, RuntimeError, OSError) as exc:
                self._send_json({"error": str(exc)}, 400)
            return

        if path == "/api/study-config":
            repo = (qs.get("repo") or [""])[0]
            info = repo_map().get(repo)
            if not info or not info["exists"] or repo == "base":
                self._send_json({"error": "materia no encontrada"}, 404)
                return
            payload = public_study_config(info["root"])
            if "error" in payload:
                self._send_json(payload, 404)
                return
            payload.update(
                {
                    "repo": info["id"],
                    "label": info["label"],
                    "sources": source_catalog(info["root"]),
                }
            )
            self._send_json(payload)
            return

        if path == "/api/progress":
            repo = (qs.get("repo") or [""])[0]
            repos = repo_map()
            if repo == "base":
                attempts: list[dict[str, Any]] = []
                for info in repos.values():
                    if info["id"] == "base" or not info["exists"]:
                        continue
                    payload = public_progress(info["root"])
                    if "error" in payload:
                        self._send_json({"error": f"{info['label']}: {payload['error']}"}, 400)
                        return
                    for item in payload.get("attempts", []):
                        item.setdefault("repo", info["id"])
                        item.setdefault("course", info["label"])
                        attempts.append(item)
                attempts.sort(key=lambda item: str(item.get("created_at") or ""))
                self._send_json({"version": 1, "repo": "base", "attempts": attempts})
                return
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            payload = public_progress(info["root"])
            payload.update({"repo": info["id"], "label": info["label"]})
            self._send_json(payload, 400 if "error" in payload else 200)
            return

        if path == "/api/bookmarks":
            repo = (qs.get("repo") or [""])[0]
            info = repo_map().get(repo)
            if not info or not info["exists"] or repo == "base":
                self._send_json({"repo": repo, "items": []})
                return
            payload = load_bookmarks(info["root"])
            payload.update({"repo": info["id"], "label": info["label"]})
            self._send_json(payload)
            return

        if path=='/api/audio-samples':
            try:self._send_json(audio_samples.catalog(BASE_REPO))
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path=='/api/audio-profile-sample-audio':
            try:self._send(200,audio_samples.audio(BASE_REPO,(qs.get('generation_id') or [''])[0]),'audio/mpeg')
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path=='/api/audio-sample-audio':
            try:
                ident=(qs.get('generation_id') or [''])[0]
                audio_generations.read_manifest(BASE_REPO,'samples','voice-comparison-v1.md',ident)
                target=audio_generations.generation_dir(BASE_REPO,'samples','voice-comparison-v1.md',ident)/'part-0001.mp3'
                if not target.is_file() or not target.stat().st_size:raise ValueError('Muestra no preparada')
                self._send(200,target.read_bytes(),'audio/mpeg')
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path in ('/api/audio-settings','/api/read-aloud-generations','/api/read-aloud-preview'):
            try:
                if path=='/api/audio-settings':payload=audio_settings.read(BASE_REPO)
                else:
                    repo=(qs.get('repo') or [''])[0];rel=(qs.get('path') or [''])[0];mode=(qs.get('mode') or ['text'])[0]
                    source,key=audio_source(repo,rel,mode)
                    if path=='/api/read-aloud-generations':payload=audio_generations.inventory(BASE_REPO,repo,key,source)
                    else:payload=extract_speech(source.read_text(encoding='utf-8'),audio_settings.read(BASE_REPO)['effective']['omissions'])
                self._send_json(payload)
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path == "/api/read-aloud-audio":
            if head_only:
                self._send_json({"error": "HEAD no disponible para audio generado"}, 405)
                return
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            try:
                part = int((qs.get("part") or ["0"])[0])
            except ValueError:
                self._send_json({"error": "fragmento inválido"}, 400)
                return
            source = safe_resolve(repo, rel)
            if source is None or not source.is_file():
                self._send_json({"error": "file not found"}, 404)
                return
            if source.suffix.lower() != ".md":
                self._send_json({"error": "solo .md"}, 400)
                return
            info = repo_map().get(repo)
            if not info:
                self._send_json({"error": "repo not found"}, 404)
                return
            rel_norm = str(source.relative_to(info["root"])).replace("\\", "/")
            mode = (qs.get("mode") or ["text"])[0]
            if mode not in ("text", "comments"):
                self._send_json({"error": "modo de lectura inválido"}, 400)
                return
            if mode == "comments":
                annotations = load_annotations(repo, rel_norm)
                if "error" in annotations:
                    self._send_json(annotations, 400)
                    return
                source = comment_audio_source(source, annotations.get("annotations", []))
                # NUL is impossible in a real path: no collision with existing book caches.
                rel_norm += "\0comments"
            generation_id=(qs.get("generation_id") or [None])[0]
            payload = generate_read_aloud_part(BASE_REPO, repo, rel_norm, source, part, **({"generation_id":generation_id} if generation_id is not None else {}))
            if "error" in payload:
                message = str(payload.get("error") or "")
                status = 503 if "OPENAI_API_KEY" in message else 502
                if "inválido" in message:
                    status = 400
                self._send_json(payload, status)
                return
            filename = str(payload.get("filename") or "lectura.mp3")
            self._send(
                200,
                payload["bytes"],
                str(payload.get("content_type") or "audio/mpeg"),
                {"Content-Disposition": f'inline; filename="{filename}"'},
            )
            return

        if path == "/api/read-aloud-alignment":
            if head_only:
                self._send_json({"error": "HEAD no disponible para alineación"}, 405)
                return
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            try:
                part = int((qs.get("part") or ["0"])[0])
            except ValueError:
                self._send_json({"error": "fragmento inválido"}, 400)
                return
            source = safe_resolve(repo, rel)
            if source is None or not source.is_file():
                self._send_json({"error": "file not found"}, 404)
                return
            if source.suffix.lower() != ".md":
                self._send_json({"error": "solo .md"}, 400)
                return
            info = repo_map().get(repo)
            if not info:
                self._send_json({"error": "repo not found"}, 404)
                return
            rel_norm = str(source.relative_to(info["root"])).replace("\\", "/")
            mode = (qs.get("mode") or ["text"])[0]
            if mode not in ("text", "comments"):
                self._send_json({"error": "modo de lectura inválido"}, 400)
                return
            if mode == "comments":
                annotations = load_annotations(repo, rel_norm)
                if "error" in annotations:
                    self._send_json(annotations, 400)
                    return
                source = comment_audio_source(source, annotations.get("annotations", []))
                # NUL is impossible in a real path: no collision with existing book caches.
                rel_norm += "\0comments"
            generation_id=(qs.get("generation_id") or [None])[0]
            payload = generate_read_aloud_alignment(BASE_REPO, repo, rel_norm, source, part, **({"generation_id":generation_id} if generation_id is not None else {}))
            status = 200 if "error" not in payload else 502
            self._send_json(payload, status)
            return

        if path == "/api/export-docx":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            source = safe_resolve(repo, rel)
            if source is None or not source.is_file():
                self._send_json({"error": "file not found"}, 404)
                return
            payload = export_markdown_file(source)
            if "error" in payload:
                status = 501 if "dependencia" in str(payload.get("error") or "") else 400
                self._send_json(payload, status)
                return
            filename = str(payload.get("filename") or "documento.docx")
            data = payload["bytes"]
            ascii_name = filename.encode("ascii", "replace").decode("ascii").replace("?", "_")
            quoted = urllib.parse.quote(filename)
            extra = {
                "Content-Disposition": (
                    f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{quoted}'
                )
            }
            self._send(200, data, DOCX_MIME, extra)
            return

        if path.startswith("/raw/"):
            self._serve_raw(path[len("/raw/") :], head_only=head_only)
            return

        self._serve_static(path)

    def _read_json_body(self, max_body: int | None = None) -> tuple[Any | None, str | None]:
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            self.close_connection = True
            return None, "invalid Content-Length"
        if length <= 0:
            self.close_connection = True
            return None, "empty body"
        limit = ANN_MAX_BODY if max_body is None else max_body
        if length > limit:
            # Unread bytes must never become the next HTTP request line.
            self.close_connection = True
            return None, "body too large"
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8")), None
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return None, f"invalid JSON: {exc}"

    def do_POST(self) -> None:  # noqa: N802
        if self.headers.get('Origin')=='null':
            self.close_connection=True
            self._send_json({'error':'Contenido aislado no puede modificar la aplicación'},403);return
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path == "/api/conversations/chunk":
            origin = self.headers.get("Origin")
            if self.headers.get("Sec-Fetch-Site") == "cross-site" or (origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host")):
                self._send_json({"error": "Origen no permitido"}, 403); return
            try:
                length = int(self.headers.get("Content-Length") or 0)
                if not 0 < length <= conversations.MAX_CHUNK:
                    raise ValueError("Fragmento de audio inválido")
                qs = urllib.parse.parse_qs(parsed.query)
                repo, rel = (qs.get("repo") or [""])[0], (qs.get("path") or [""])[0]
                source = safe_resolve(repo, rel)
                if source is None or not source.is_file() or source.suffix.lower() != ".md":
                    raise ValueError("Documento Markdown no encontrado")
                payload = conversations.append_recording(source, repo_map()[repo]["root"], (qs.get("id") or [""])[0], int((qs.get("index") or [""])[0]), self.rfile.read(length))
                self._send_json(payload)
            except (ValueError, OSError) as exc:
                self._send_json({"error": str(exc)}, 400)
            return
        # Always drain the body first so a failed route cannot corrupt the next request.
        max_body = (
            3_200_000
            if path == "/api/philosopher/align"
            else 180_000
            if path.startswith("/api/philosopher/")
            else 7_100_000
            if path == "/api/resources"
            else GENERATE_MAX_BODY
            if path == "/api/generate"
            else ORAL_STUDY_MAX_BODY
            if path in {"/api/study-transcribe", "/api/study-manuscript"}
            else STUDY_MAX_BODY
            if path in {"/api/study-question", "/api/study-evaluate", "/api/study-expire", "/api/study-hint", "/api/study-human-review", "/api/bookmarks"}
            else EDIT_MD_MAX_BODY
            if path == "/api/edit-md"
            else READ_ALOUD_MAX_BODY
            if path == "/api/read-aloud"
            else None
        )
        body, err = self._read_json_body(max_body)

        if path == '/api/editorial-synonyms':
            try:
                if err or not isinstance(body, dict):
                    raise ValueError(err or 'Body inválido')
                word = body.get('text')
                if not isinstance(word, str) or not 1 <= len(word.strip()) <= 120 or len(word.split()) > 5:
                    raise ValueError('Seleccioná una palabra o expresión breve')
                result = call_openai_json(
                    'Sos un diccionario de sinónimos en español. Devolvé hasta ocho alternativas naturales para la selección, adecuadas al contexto. No incluyas explicaciones ni repitas la selección.',
                    json.dumps({'selección': word, 'contexto': str(body.get('context') or '')[:500]}, ensure_ascii=False),
                    schema_name='editorial_synonyms',
                    schema={'type': 'object', 'properties': {'synonyms': {'type': 'array', 'items': {'type': 'string'}}}, 'required': ['synonyms'], 'additionalProperties': False},
                    max_output_tokens=200,
                )
                words = [x.strip() for x in result.get('synonyms', []) if isinstance(x, str) and x.strip()]
                self._send_json({'synonyms': words[:8]})
            except (ValueError, RuntimeError, OSError) as exc:
                self._send_json({'error': str(exc)}, 400)
            return

        if path == "/api/markdown-publish":
            origin = self.headers.get("Origin")
            if self.headers.get("Sec-Fetch-Site") == "cross-site" or (origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host")):
                self._send_json({"error": "Origen no permitido"}, 403); return
            try:
                import markdown_git
                if err or not isinstance(body, dict):
                    raise ValueError(err or "JSON inválido")
                repo, rel = str(body.get("repo") or ""), str(body.get("path") or "")
                source = safe_resolve(repo, rel)
                if source is None or not source.is_file() or source.suffix.lower() != ".md":
                    raise ValueError("Documento Markdown no encontrado")
                payload = markdown_git.publish(repo_map()[repo]["root"], source, body.get("base_revision"))
                self._send_json(payload, 200 if payload.get("ok") else 502)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, 400)
            except (OSError, subprocess.TimeoutExpired):
                self._send_json({"error": "No se pudo completar la operación Git. Revisá el estado del repositorio antes de reintentar"}, 400)
            return

        if path=="/api/author-create":
            try:
                if err or not isinstance(body,dict):raise ValueError(err or "JSON inválido")
                repo=str(body.get('repo') or '');rel=str(body.get('path') or '')
                if repo or rel:
                    source=safe_resolve(repo,rel)
                    if source is None or not source.is_file() or source.suffix.lower()!='.md':raise ValueError('Documento Markdown no encontrado')
                self._send_json(authors.create_from_wikidata(BASE_REPO,body.get('qid'),repo or None,rel or None))
            except RuntimeError as exc:self._send_json({'error':str(exc)},502)
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path in {"/api/conversations/new", "/api/conversations/message", "/api/conversations/start", "/api/conversations/finish", "/api/conversations/delete", "/api/conversations/delete-chat"}:
            origin = self.headers.get("Origin")
            if self.headers.get("Sec-Fetch-Site") == "cross-site" or (origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host")):
                self._send_json({"error": "Origen no permitido"}, 403); return
            try:
                if err or not isinstance(body, dict):
                    raise ValueError(err or "JSON inválido")
                repo, rel = str(body.get("repo") or ""), str(body.get("path") or "")
                source, root = conversation_source(repo, rel, allow_application=path in {
                    "/api/conversations/new", "/api/conversations/message", "/api/conversations/delete-chat"
                })
                if path.endswith("/new"):
                    payload = conversations.new_chat(source, root, body.get("selection"))
                elif path.endswith("/message"):
                    payload = conversations.send_message(source, root, body, BASE_REPO)
                elif path.endswith("/start"):
                    payload = conversations.start_recording(source, root, body)
                elif path.endswith("/delete-chat"):
                    payload = conversations.delete_chat(source, root, body.get("id"))
                elif path.endswith("/delete"):
                    payload = conversations.delete_recording(source, root, body.get("id"))
                else:
                    payload = conversations.finish_recording(source, root, body.get("id"))
                self._send_json(payload)
            except (ValueError, OSError) as exc:
                self._send_json({"error": str(exc)}, 400)
            except RuntimeError as exc:
                self._send_json({"error": str(exc)}, 503 if "OPENAI_API_KEY" in str(exc) else 502)
            return

        if path in {"/api/philosopher/connect", "/api/philosopher/context", "/api/philosopher/search", "/api/philosopher/stop", "/api/philosopher/align"}:
            origin = self.headers.get("Origin")
            if self.headers.get("Sec-Fetch-Site") == "cross-site" or (origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host")):
                self._send_json({"error": "Conversar requiere el origen local del viewer"}, 403)
                return
            try:
                if err or not isinstance(body, dict):
                    raise ValueError(err or "JSON inválido")
                if path.endswith("/align"):
                    payload = philosopher.align(body)
                elif path.endswith("/stop"):
                    payload = philosopher.stop(body.get("session_id"))
                else:
                    source = safe_resolve(str(body.get("repo") or ""), str(body.get("path") or ""))
                    if source is None or not source.is_file() or source.suffix.lower() != ".md":
                        raise ValueError("Documento Markdown no encontrado")
                    if path.endswith("/connect"):
                        payload = philosopher.connect(source, body, BASE_REPO)
                    elif path.endswith("/search"):
                        payload = philosopher.search(source, body.get("query"))
                    else:
                        payload = philosopher.context(source, body, BASE_REPO)
                self._send_json(payload)
            except (ValueError, OSError, TypeError, UnicodeError) as exc:
                self._send_json({"error": str(exc)}, 400)
            except RuntimeError as exc:
                self._send_json({"error": str(exc)}, 503 if "OPENAI_API_KEY" in str(exc) else 502)
            return

        if path in {"/api/study-plan", "/api/simulation-create", "/api/simulation", "/api/study-manuscript", "/api/study-audio-question", "/api/study-audio-round"}:
            if err or not isinstance(body, dict):
                self._send_json({"error": err or "JSON inválido"}, 400)
                return
            repo = str(body.get("repo") or "")
            info = repo_map().get(repo)
            if not info or not info["exists"] or repo == "base":
                self._send_json({"error": "Materia no encontrada"}, 404)
                return
            if path == "/api/study-plan":
                payload = training.save_plan(info["root"], repo, body)
            elif path == "/api/simulation-create":
                payload = training.create_simulation(info["root"], repo, body, course_label=info["label"])
            elif path == "/api/simulation":
                payload = training.simulation_action(info["root"], repo, body)
            elif path == "/api/study-manuscript":
                payload = training.manuscript(info["root"], body)
            elif path == "/api/study-audio-round":
                payload = training.audio_round(info["root"], BASE_REPO, repo, body, course_label=info["label"])
            else:
                payload = training.audio_question(info["root"], BASE_REPO, repo, body, course_label=info["label"])
            self._send_json(payload, 400 if "error" in payload else 200)
            return

        if path=='/api/read-aloud-preview':
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                source,key=audio_source(str(body.get('repo') or ''),str(body.get('path') or ''),body.get('mode','text'))
                payload=extract_speech(source.read_text(encoding='utf-8'),audio_settings.read(BASE_REPO)['effective']['omissions'],body.get('manual_ranges'))
                self._send_json(payload)
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path=='/api/audio-profile-sample':
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                sample=audio_samples.prepare(BASE_REPO,body.get('voice'),body.get('profile'))
                self._send_json(sample,502 if 'error' in sample else 200)
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path in ('/api/read-aloud-generation','/api/read-aloud-activate','/api/read-aloud-reset','/api/audio-sample'):
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                if path=='/api/audio-sample':
                    repo='samples';key='voice-comparison-v1.md'
                    from comment_audio import CommentSource
                    source=CommentSource('La filosofía examina las razones de nuestras afirmaciones. Una distinción precisa permite comprender el argumento. Heráclito, Sócrates, Platón y Aristóteles invitan a leer con atención, sin confundir una pregunta con su respuesta.')
                    settings=audio_settings.read(BASE_REPO)
                    # Stable per effective configuration, retained for A/B comparison.
                    body={**body,'request_id':str(__import__('uuid').uuid5(__import__('uuid').NAMESPACE_URL,'uba-voice-sample:'+settings['config_hash'])),'base_generation_id':audio_generations.load_index(BASE_REPO,repo,key)['active_generation_id'],'_sample':True}
                    old=audio_generations.load_index(BASE_REPO,repo,key)['requests'].get(body['request_id'])
                    if old:body.update({k:old[k] for k in ('base_generation_id','config_revision')})
                else:
                    body.pop('_sample',None)
                    repo=str(body.get('repo') or '');mode=body.get('mode','text');source,key=audio_source(repo,str(body.get('path') or ''),mode)
                    if mode=='comments' and body.get('comment_ids')!=list(source.comment_ids):raise ValueError('Cambió la proyección de comentarios; recargá la vista')
                if path=='/api/read-aloud-reset':
                    self._send_json(audio_generations.reset(BASE_REPO,repo,key,body.get('base_generation_id')))
                    return
                if path=='/api/read-aloud-activate':payload=audio_generations.activate(BASE_REPO,repo,key,body.get('generation_id'),body.get('base_generation_id'))
                else:payload=audio_generations.create(BASE_REPO,repo,key,source,body)
                if 'error' in payload:self._send_json(payload,502);return
                result=public_read_aloud_manifest(payload,BASE_REPO,source)
                result['mode']=body.get('mode','text');self._send_json(result)
            except RuntimeError as exc:self._send_json({'error':str(exc),'code':'audio_generation_conflict'},409)
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path == "/api/read-aloud":
            if err:
                self._send_json({"error": err}, 400)
                return
            if not isinstance(body, dict):
                self._send_json({"error": "body must be a JSON object"}, 400)
                return
            repo = str(body.get("repo") or "").strip()
            rel = str(body.get("path") or "").strip()
            source = safe_resolve(repo, rel)
            if source is None or not source.is_file():
                self._send_json({"error": "file not found"}, 404)
                return
            if source.suffix.lower() != ".md":
                self._send_json({"error": "solo .md"}, 400)
                return
            info = repo_map().get(repo)
            if not info:
                self._send_json({"error": "repo not found"}, 404)
                return
            rel_norm = str(source.relative_to(info["root"])).replace("\\", "/")
            mode = body.get("mode", "text")
            if mode not in ("text", "comments"):
                self._send_json({"error": "modo de lectura inválido"}, 400)
                return
            if mode == "comments":
                annotations = load_annotations(repo, rel_norm)
                if "error" in annotations:
                    self._send_json(annotations, 400)
                    return
                source = comment_audio_source(source, annotations.get("annotations", []))
                # NUL is impossible in a real path: no collision with existing book caches.
                rel_norm += "\0comments"
            if mode == "comments" and "comment_ids" in body and body["comment_ids"] != list(source.comment_ids):
                self._send_json({"error": "Cambió el orden de los comentarios. Recargá la vista antes de escuchar.", "code": "comment_projection_conflict"}, 409)
                return
            generation_id=body.get('generation_id')
            if generation_id is not None:
                try:payload=audio_generations.read_manifest(BASE_REPO,repo,rel_norm,generation_id)
                except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400);return
            else:payload = prepare_read_aloud_manifest(BASE_REPO, repo, rel_norm, source)
            if generation_id is None and mode == "comments" and "error" not in payload:
                cached = " ".join(" ".join(payload.get("chunks", [])).split())
                current = " ".join(markdown_to_speech_text(source.text).split())
                if cached != current:
                    self._send_json({"error": "La grabación corresponde a una versión anterior de los comentarios. Se conservó el audio; la nueva generación por versión todavía no está habilitada.", "code": "comment_audio_previous_version"}, 409)
                    return
            status = 200 if "error" not in payload else 400
            result = public_read_aloud_manifest(payload, BASE_REPO, source)
            result["mode"] = mode
            if mode == "comments" and generation_id is None:
                result["comment_ids"] = list(source.comment_ids)
                result["projection_hash"] = source.projection_hash
            self._send_json(result, status)
            return

        if path in {"/api/study-question", "/api/study-evaluate", "/api/study-expire", "/api/study-hint", "/api/study-human-review", "/api/study-transcribe", "/api/bookmarks"}:
            if err:
                self._send_json({"error": err}, 400)
                return
            if not isinstance(body, dict):
                self._send_json({"error": "body must be a JSON object"}, 400)
                return
            repo = str(body.get("repo") or "").strip()
            info = repo_map().get(repo)
            if not info or not info["exists"] or repo == "base":
                self._send_json({"error": "materia no encontrada"}, 404)
                return
            if path == "/api/study-transcribe":
                payload = transcribe_attempt(info["root"], str(body.get("attempt_id") or ""), str(body.get("audio_base64") or ""), str(body.get("mime_type") or ""))
            elif path == "/api/study-hint":
                payload = study_hint(info["root"], str(body.get("attempt_id") or ""))
            elif path == "/api/study-human-review":
                payload = human_review(info["root"], str(body.get("attempt_id") or ""), body.get("score"), str(body.get("note") or ""))
            elif path == "/api/study-question":
                try:
                    complexity = int(body.get("complexity"))
                except (TypeError, ValueError):
                    self._send_json({"error": "complejidad inválida"}, 400)
                    return
                payload = create_question(
                    info["root"],
                    repo_id=info["id"],
                    course_label=str(info.get("label") or ""),
                    complexity=complexity,
                    source_path=str(body.get("source_path") or "").strip(),
                    focus=str(body.get("focus") or "").strip(),
                    topic_id=str(body.get("topic_id") or ""),
                    skill_id=str(body.get("skill_id") or "explain"),
                    profile_id=str(body.get("profile_id") or ""),
                    parent_id=str(body.get("parent_id") or ""),
                    retry_kind=str(body.get("retry_kind") or ""),
                    time_budget=body.get("time_budget", 0),
                    plan_id=str(body.get("plan_id") or ""),
                )
            elif path == "/api/study-evaluate":
                payload = evaluate_answer(
                    info["root"],
                    attempt_id=str(body.get("attempt_id") or "").strip(),
                    answer=str(body.get("answer") or ""),
                    conditions=body.get("conditions"),
                )
            elif path == "/api/study-expire":
                payload = expire_attempt(info["root"], str(body.get("attempt_id") or "").strip())
            else:
                action = str(body.get("action") or "toggle").strip().lower()
                if action == "remove":
                    payload = remove_bookmark(info["root"], path=str(body.get("path") or ""))
                else:
                    payload = toggle_bookmark(
                        info["root"],
                        path=str(body.get("path") or ""),
                        title=str(body.get("title") or ""),
                    )
            if "error" in payload:
                err_text = str(payload.get("error") or "")
                status = 400
                if "OPENAI_API_KEY" in err_text:
                    status = 503
                elif err_text.startswith("OpenAI") or err_text.startswith("No se pudo"):
                    status = 502
                self._send_json(payload, status)
                return
            self._send_json(payload)
            return

        if path == "/api/reading-progress":
            if err or not isinstance(body, dict):
                self._send_json({"error": err or "body must be an object"}, 400)
                return
            info = repo_map().get(str(body.get("repo") or ""))
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            try:
                self._send_json(reading_list.update(info["root"], body))
            except (ValueError, OSError, KeyError) as exc:
                self._send_json({"error": str(exc)}, 400)
            return

        if path == "/api/reading-order":
            if err or not isinstance(body, dict):
                self._send_json({"error": err or "body must be an object"}, 400)
                return
            info = repo_map().get(str(body.get("repo") or ""))
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            try:
                self._send_json(reading_list.update_order(info["root"], body))
            except (ValueError, OSError, KeyError) as exc:
                self._send_json({"error": str(exc)}, 400)
            return

        if path == "/api/content-tags":
            if err:
                self._send_json({"error": err}, 400)
                return
            if not isinstance(body, dict):
                self._send_json({"error": "body must be a JSON object"}, 400)
                return
            repo = str(body.get("repo") or "").strip()
            repos = repo_map()
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            saved = save_content_tags(info["root"], body)
            saved["repo"] = info["id"]
            saved["ok"] = True
            self._send_json(saved)
            return

        if path in ('/api/prompt-preview','/api/prompt-sample'):
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                info=repo_map().get(body.get('repo'))
                if not info or not info['exists']:raise ValueError('Materia no encontrada')
                if path=='/api/prompt-preview':payload=prompt_config.preview(BASE_REPO,info['root'],body)
                else:
                    if body.get('confirm_api') is not True or body.get('key') not in ('viewer_generate','comment_generation'):raise ValueError('Muestra de comentario requiere acción explícita y configuración guardada')
                    current=prompt_config.read(BASE_REPO,info['root'],body.get('key'),body.get('scope'))
                    if current['base_revision']!=body.get('base_revision') or current['effective_hash']!=body.get('effective_hash'):raise RuntimeError('La configuración cambió; revisá antes de generar una muestra')
                    payload=generate_markdown(info['root'],str(body.get('action_id') or ''),str(body.get('fragment') or ''),'',str(info.get('label') or ''))
                    if 'error' in payload:raise ValueError(payload['error'])
                self._send_json(payload)
            except RuntimeError as exc:self._send_json({'error':str(exc)},409)
            except (ValueError,OSError,TypeError,KeyError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path in ('/api/academic-grades','/api/resources','/api/tps','/api/task-context','/api/activity','/api/activity-settings','/api/activity-clear'):
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                repo=body.get('repo');info=repo_map().get(repo)
                if not info or not info['exists']:raise ValueError('Materia no encontrada')
                root=info['root']
                if path=='/api/academic-grades':payload=academic_grades.save(root,body)
                elif path=='/api/resources':
                    action=body.get('action')
                    payload=resources.remove(root,body) if action=='remove' else resources.reorder(root,body) if action=='reorder' else resources.save(root,body)
                elif path=='/api/tps':payload=coursework.update_view(root,body)
                elif path=='/api/task-context':payload=task_context.mutate(root,body,str(info.get('label') or ''))
                elif path=='/api/activity-settings':payload=study_activity.configure(BASE_REPO,body)
                elif path=='/api/activity-clear':
                    if body.get('confirm') is not True:raise ValueError('Confirmá borrar la actividad local')
                    payload=study_activity.clear(root)
                else:payload=study_activity.append(root,repo,body.get('events'),study_activity.settings(BASE_REPO)['enabled'])
                self._send_json(payload)
            except RuntimeError as exc:self._send_json({'error':str(exc)},409)
            except (ValueError,OSError,TypeError,KeyError) as exc:self._send_json({'error':str(exc)},400)
            return

        if path == "/api/todo":
            if err:
                self._send_json({"error": err}, 400)
                return
            if not isinstance(body, dict):
                self._send_json({"error": "body must be a JSON object"}, 400)
                return
            repo = str(body.get("repo") or "").strip()
            repos = repo_map()
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            payload = mutate_todo(
                info["root"],
                body,
                label=str(info.get("label") or ""),
            )
            if "error" in payload:
                err_text = str(payload.get("error") or "")
                code = 400
                if err_text in {"TODO.md not found", "repo not found"}:
                    code = 404
                self._send_json(payload, code)
                return
            todos = payload.get("todos") or []
            for t in todos:
                t["repo"] = info["id"]
                t["repo_label"] = info["label"]
            if payload.get("todo"):
                payload["todo"]["repo"] = info["id"]
                payload["todo"]["repo_label"] = info["label"]
            payload["repo"] = info["id"]
            self._send_json(payload)
            return

        if path == "/api/edit-md":
            if err:
                self._send_json({"error": err}, 400)
                return
            if not isinstance(body, dict):
                self._send_json({"error": "body must be a JSON object"}, 400)
                return
            repo = str(body.get("repo") or "").strip()
            rel = str(body.get("path") or "").strip()
            payload = edit_markdown_selection(repo, rel, body)
            status = 200 if "error" not in payload else 400
            if payload.get("error") in {"repo or path not found", "file not found", "not found"}:
                status = 404
            if payload.get("error") == "forbidden":
                status = 403
            self._send_json(payload, status)
            return

        if path != "/api/generate":
            self._send_json({"error": "not found"}, 404)
            return
        if err:
            self._send_json({"error": err}, 400)
            return
        if not isinstance(body, dict):
            self._send_json({"error": "body must be a JSON object"}, 400)
            return
        repo = str(body.get("repo") or "").strip()
        item_id = str(body.get("id") or "").strip()
        selection = str(body.get("selection") or "")
        rel_path = str(body.get("path") or "").strip()
        repos = repo_map()
        info = repos.get(repo)
        if not info or not info["exists"]:
            self._send_json({"error": "repo not found"}, 404)
            return
        if not item_id:
            self._send_json({"error": "falta id de prompt"}, 400)
            return
        payload = generate_markdown(
            info["root"],
            item_id,
            selection,
            rel_path=rel_path,
            course_label=str(info.get("label") or ""),
        )
        if "error" in payload:
            err_text = str(payload.get("error") or "")
            status = 400
            if "OPENAI_API_KEY" in err_text:
                status = 503
            elif err_text.startswith("OpenAI") or err_text.startswith("No se pudo"):
                status = 502
            self._send_json(payload, status)
            return
        self._send_json(payload)

    def do_PUT(self) -> None:  # noqa: N802
        if self.headers.get('Origin')=='null':
            self.close_connection=True
            self._send_json({'error':'Contenido aislado no puede modificar la aplicación'},403);return
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        if path == '/api/editorial-marks':
            body, err = self._read_json_body(1_000_000)
            try:
                if err or not isinstance(body, dict) or not isinstance(body.get('base_revision'), str):
                    raise ValueError(err or 'Revisión editorial requerida')
                target, rel = editorial_path((qs.get('repo') or [''])[0], (qs.get('path') or [''])[0])
                self._send_json(editorial_marks.write(target, rel, body.get('marks'), body['base_revision']))
            except RuntimeError:
                self._send_json({'error': 'Las marcas cambiaron en otra pestaña; conservá tu borrador y recargá.', 'code': 'editorial_conflict'}, 409)
            except (ValueError, OSError, TypeError) as exc:
                self._send_json({'error': str(exc)}, 400)
            return
        if path == '/api/file':
            # 8 MB of source can expand sixfold when JSON-escaped.
            body,err=self._read_json_body(50_000_000)
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                repo=str(body.get('repo') or '');rel=str(body.get('path') or '')
                self._send_json(save_markdown_file(repo,rel,body))
            except RuntimeError as exc:self._send_json({'error':str(exc),'code':'markdown_conflict'},409)
            except (ValueError,OSError,TypeError,KeyError,UnicodeError) as exc:self._send_json({'error':str(exc)},400)
            return
        if path=='/api/prompt-file':
            body,err=self._read_json_body()
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                info=repo_map().get(body.get('repo'))
                if not info or not info['exists']:raise ValueError('Materia no encontrada')
                self._send_json(prompt_files.save(BASE_REPO,info['root'],body))
            except RuntimeError as exc:self._send_json({'error':str(exc)},409)
            except (ValueError,OSError,TypeError,KeyError,UnicodeError) as exc:self._send_json({'error':str(exc)},400)
            return
        if path=='/api/prompt-config':
            body,err=self._read_json_body()
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                info=repo_map().get(body.get('repo'))
                if not info or not info['exists']:raise ValueError('Materia no encontrada')
                self._send_json(prompt_config.save(BASE_REPO,info['root'],body))
            except RuntimeError as exc:self._send_json({'error':str(exc)},409)
            except (ValueError,OSError,TypeError,KeyError) as exc:self._send_json({'error':str(exc)},400)
            return
        if path=='/api/audio-settings':
            body,err=self._read_json_body()
            try:
                if err or not isinstance(body,dict):raise ValueError(err or 'Body inválido')
                self._send_json(audio_settings.save(BASE_REPO,body.get('settings'),body.get('base_revision')))
            except RuntimeError:self._send_json({'error':'Los ajustes cambiaron; tu borrador se conservó. Recargá los ajustes antes de guardar.','code':'audio_settings_conflict'},409)
            except (OSError,ValueError) as exc:self._send_json({'error':str(exc)},400)
            return
        if path=="/api/author":
            body,err=self._read_json_body()
            if err: self._send_json({"error":err},400);return
            try:
                if not isinstance(body,dict):raise ValueError("Body inválido")
                payload=authors.save(BASE_REPO,body.get("id"),body.get("body"),body.get("base_revision"))
                self._send_json(payload)
            except RuntimeError: self._send_json({"error":"La ficha cambió en otra pestaña. Tu borrador se conservó; cargá la versión actual para comparar.","code":"author_conflict"},409)
            except (OSError,ValueError) as exc: self._send_json({"error":str(exc)},400)
            return
        if path != "/api/annotations":
            self.close_connection = True
            self._send_json({"error": "not found"}, 404)
            return
        repo = (qs.get("repo") or [""])[0]
        rel = (qs.get("path") or [""])[0]
        body, err = self._read_json_body()
        if err:
            self._send_json({"error": err}, 400)
            return
        payload = save_annotations(repo, rel, body)
        status = 200 if "error" not in payload else 404
        if payload.get("code"):
            status = 409 if payload["code"] == "annotation_conflict" else 400
        if payload.get("error") in {
            "body must be a JSON object",
            "annotations must be a list",
            "only markdown files",
            "empty body",
            "body too large",
            "invalid Content-Length",
        } or str(payload.get("error") or "").startswith("invalid JSON"):
            status = 400
        if payload.get("error") == "forbidden":
            status = 403
        self._send_json(payload, status)

    def _serve_raw(self, rest: str, head_only: bool = False) -> None:
        rest = urllib.parse.unquote(rest)
        parts = rest.split("/", 1)
        if len(parts) != 2 or not parts[0] or not parts[1]:
            self._send_json({"error": "usage: /raw/<repo>/<path>"}, 400)
            return
        repo_id, rel = parts[0], parts[1]
        path = safe_resolve(repo_id, rel)
        if path is None or not path.is_file():
            self._send_json({"error": "file not found"}, 404)
            return
        ctype, _ = mimetypes.guess_type(str(path))
        if not ctype:
            ctype = "application/octet-stream"
        try:
            size = path.stat().st_size
        except OSError as exc:
            self._send_json({"error": str(exc)}, 500)
            return

        disposition = (
            "inline"
            if ctype.startswith(("application/pdf", "image/", "text/", "audio/", "video/"))
            else "attachment"
        )
        range_hdr = self.headers.get("Range")
        byte_range = parse_range(range_hdr, size)

        if byte_range is not None:
            start, end = byte_range
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(length))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header(
                "Content-Disposition", f'{disposition}; filename="{path.name}"'
            )
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if head_only or self.command == "HEAD":
                return
            with path.open("rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(64 * 1024, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
            return

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(size))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Disposition", f'{disposition}; filename="{path.name}"')
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if head_only or self.command == "HEAD":
            return
        with path.open("rb") as fh:
            while True:
                chunk = fh.read(64 * 1024)
                if not chunk:
                    break
                self.wfile.write(chunk)

    def _serve_static(self, url_path: str) -> None:
        if url_path in ("", "/"):
            url_path = "/index.html"
        rel = url_path.lstrip("/")
        candidate = (STATIC_DIR / rel).resolve()
        try:
            candidate.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self._send_json({"error": "forbidden"}, 403)
            return
        if not candidate.is_file():
            index = STATIC_DIR / "index.html"
            if index.is_file():
                data = index.read_bytes()
                self._send(200, data, "text/html; charset=utf-8")
                return
            self._send_json({"error": "not found"}, 404)
            return
        ctype, _ = mimetypes.guess_type(str(candidate))
        if not ctype:
            ctype = "application/octet-stream"
        if candidate.suffix.lower() in {".html", ".css", ".js", ".md", ".txt", ".svg", ".ico"}:
            ctype = {
                ".html": "text/html; charset=utf-8",
                ".css": "text/css; charset=utf-8",
                ".js": "text/javascript; charset=utf-8",
                ".md": "text/markdown; charset=utf-8",
                ".txt": "text/plain; charset=utf-8",
                ".svg": "image/svg+xml",
                ".ico": "image/x-icon",
            }.get(candidate.suffix.lower(), ctype)
        self._send(200, candidate.read_bytes(), ctype)


def main() -> int:
    parser = argparse.ArgumentParser(description="UBA Filo local viewer")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--no-open", action="store_true", help="Do not open the browser")
    args = parser.parse_args()

    if not STATIC_DIR.is_dir():
        print(f"Missing static dir: {STATIC_DIR}", file=sys.stderr)
        return 1

    present = [r for r in repo_map().values() if r["exists"]]
    print(f"Education root: {EDU_ROOT}")
    print(f"Repos found: {len(present)}")
    for r in present:
        print(f"  - {r['id']}: {r['label']} → {r['root']}")

    authors.warm_occurrence_index(repo_map())

    class ReusableServer(ThreadingHTTPServer):
        allow_reuse_address = True

    server = ReusableServer((args.host, args.port), ViewerHandler)
    url = f"http://{args.host}:{args.port}/"
    print(f"Serving {url}")
    print("Ctrl+C to stop.")
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
