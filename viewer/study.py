"""AI study questions, strict grading, progress history, and bookmarks."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from generate import call_openai_json

CONFIG_REL = Path("prompts/study_questions.json")
PROGRESS_REL = Path(".meta/study_progress.json")
BOOKMARKS_REL = Path(".meta/bookmarks.json")
SOURCE_ROOTS = ("bibliografia", "resumenes", "cursada", "ejercicios", "tps")
SOURCE_EXTS = {".md", ".pdf", ".txt"}
# Keeps every current course program intact while bounding a selected book/file.
# Two contexts at this ceiling are roughly 25k input tokens, with ample room for prompts.
MAX_CONTEXT = 48_000
MAX_ANSWER = 60_000
MAX_FOCUS = 500
MAX_HISTORY = 2_000

QUESTION_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "question": {"type": "string"},
        "topic": {"type": "string"},
        "source_basis": {"type": "string"},
        "expected_points": {
            "type": "array",
            "items": {"type": "string"},
            "minItems": 2,
            "maxItems": 10,
        },
        "ideal_answer": {"type": "string"},
    },
    "required": ["question", "topic", "source_basis", "expected_points", "ideal_answer"],
}

EVALUATION_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "score": {"type": "integer", "minimum": 1, "maximum": 10},
        "verdict": {"type": "string"},
        "review": {"type": "string"},
        "strengths": {"type": "array", "items": {"type": "string"}, "maxItems": 8},
        "omissions": {"type": "array", "items": {"type": "string"}, "maxItems": 10},
        "correction": {"type": "string"},
    },
    "required": ["score", "verdict", "review", "strengths", "omissions", "correction"],
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _read_json(path: Path, default: dict[str, Any]) -> dict[str, Any]:
    if not path.is_file():
        return dict(default)
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return dict(default)
    return payload if isinstance(payload, dict) else dict(default)


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def load_config(repo_root: Path) -> dict[str, Any]:
    path = repo_root / CONFIG_REL
    payload = _read_json(path, {})
    levels = payload.get("complexity_levels")
    generation = payload.get("generation")
    evaluation = payload.get("evaluation")
    if not isinstance(levels, list) or not levels:
        return {"error": f"configuración inválida o ausente: {CONFIG_REL}"}
    if not isinstance(generation, dict) or not isinstance(evaluation, dict):
        return {"error": f"configuración inválida: {CONFIG_REL}"}
    cleaned: list[dict[str, Any]] = []
    for raw in levels:
        if not isinstance(raw, dict):
            continue
        try:
            value = int(raw.get("value"))
        except (TypeError, ValueError):
            continue
        label = str(raw.get("label") or "").strip()
        description = str(raw.get("description") or "").strip()
        instruction = str(raw.get("instruction") or "").strip()
        if 1 <= value <= 10 and label and instruction:
            cleaned.append(
                {"value": value, "label": label, "description": description, "instruction": instruction}
            )
    if not cleaned:
        return {"error": f"sin niveles válidos en {CONFIG_REL}"}
    payload["complexity_levels"] = sorted(cleaned, key=lambda item: item["value"])
    return payload


def public_config(repo_root: Path) -> dict[str, Any]:
    config = load_config(repo_root)
    if "error" in config:
        return config
    return {
        "version": config.get("version", 1),
        "levels": [
            {k: level[k] for k in ("value", "label", "description")}
            for level in config["complexity_levels"]
        ],
    }


def _safe_file(repo_root: Path, rel: str) -> Path | None:
    rel = (rel or "").replace("\\", "/").strip().lstrip("/")
    if not rel or rel.startswith("~") or Path(rel).is_absolute():
        return None
    root = repo_root.resolve()
    candidate = (root / rel).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    return candidate if candidate.is_file() else None


def source_catalog(repo_root: Path) -> list[dict[str, str]]:
    grouped: dict[str, dict[str, str]] = {}
    ext_rank = {".md": 0, ".pdf": 1, ".txt": 2}
    for dirname in SOURCE_ROOTS:
        base = repo_root / dirname
        if not base.is_dir():
            continue
        for path in base.rglob("*"):
            if not path.is_file() or path.suffix.lower() not in SOURCE_EXTS:
                continue
            rel = str(path.relative_to(repo_root)).replace("\\", "/")
            if any(part.startswith(".") for part in Path(rel).parts):
                continue
            if path.name.lower() == "readme.md":
                continue
            label = path.stem.replace("_", " ").replace("-", " ").strip().title()
            key = str(Path(rel).with_suffix("")).lower()
            current = grouped.get(key)
            if current is None or ext_rank[path.suffix.lower()] < ext_rank[Path(current["path"]).suffix.lower()]:
                grouped[key] = {"path": rel, "label": label, "group": dirname}
    items = list(grouped.values())
    items.sort(key=lambda item: (item["group"], item["label"].lower(), item["path"]))
    return items[:800]


def _latest_program(repo_root: Path) -> Path | None:
    folder = repo_root / "administracion/programa"
    if not folder.is_dir():
        return None
    candidates = [path for path in folder.glob("*.pdf") if path.is_file()]
    if not candidates:
        return None

    def rank(path: Path) -> tuple[int, float]:
        years = [int(value) for value in re.findall(r"(?:19|20)\d{2}", path.stem)]
        try:
            mtime = path.stat().st_mtime
        except OSError:
            mtime = 0
        return (max(years) if years else 0, mtime)

    return max(candidates, key=rank)


def _pdf_text(path: Path) -> str:
    binary = shutil.which("pdftotext")
    if not binary:
        return ""
    try:
        proc = subprocess.run(
            [binary, "-layout", str(path), "-"],
            check=True,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return proc.stdout[:MAX_CONTEXT]


def _file_text(path: Path) -> str:
    if path.suffix.lower() == ".pdf":
        return _pdf_text(path)
    try:
        return path.read_text(encoding="utf-8", errors="replace")[:MAX_CONTEXT]
    except OSError:
        return ""


def _program_context(repo_root: Path) -> tuple[str, str]:
    program = _latest_program(repo_root)
    if program:
        text = _pdf_text(program)
        if text.strip():
            rel = str(program.relative_to(repo_root)).replace("\\", "/")
            return rel, text
    parts: list[str] = []
    for rel in ("README.md", "BIBLIOGRAFIA.md", "CRONOGRAMA.md"):
        path = repo_root / rel
        if path.is_file():
            parts.append(f"\n--- {rel} ---\n{_file_text(path)}")
    return "README.md + BIBLIOGRAFIA.md + CRONOGRAMA.md", "".join(parts)[:MAX_CONTEXT]


def _history_path(repo_root: Path) -> Path:
    return repo_root / PROGRESS_REL


def load_progress(repo_root: Path) -> dict[str, Any]:
    payload = _read_json(_history_path(repo_root), {"version": 1, "attempts": []})
    attempts = payload.get("attempts")
    if not isinstance(attempts, list):
        attempts = []
    return {"version": int(payload.get("version") or 1), "attempts": [a for a in attempts if isinstance(a, dict)]}


def _save_progress(repo_root: Path, payload: dict[str, Any]) -> None:
    attempts = payload.get("attempts") or []
    payload["attempts"] = attempts[-MAX_HISTORY:]
    _write_json(_history_path(repo_root), payload)


def create_question(
    repo_root: Path,
    *,
    repo_id: str,
    course_label: str,
    complexity: int,
    source_path: str = "",
    focus: str = "",
) -> dict[str, Any]:
    config = load_config(repo_root)
    if "error" in config:
        return {"error": config["error"]}
    level = next((item for item in config["complexity_levels"] if item["value"] == complexity), None)
    if level is None:
        return {"error": "nivel de complejidad inválido"}
    focus = (focus or "").strip()
    if len(focus) > MAX_FOCUS:
        return {"error": f"el enfoque supera {MAX_FOCUS} caracteres"}
    program_rel, program_text = _program_context(repo_root)
    if not program_text.strip():
        return {"error": "no se pudo leer el programa vigente"}

    selected_rel = ""
    selected_text = ""
    if source_path:
        selected = _safe_file(repo_root, source_path)
        if selected is None or selected.suffix.lower() not in SOURCE_EXTS:
            return {"error": "fuente no encontrada"}
        selected_rel = str(selected.relative_to(repo_root.resolve())).replace("\\", "/")
        selected_text = _file_text(selected)
        if not selected_text.strip():
            return {"error": "no se pudo leer la fuente seleccionada"}

    history = load_progress(repo_root)
    recent = [
        str(item.get("question") or "")
        for item in history["attempts"][-12:]
        if item.get("question")
    ]
    generation = config["generation"]
    system = str(generation.get("system") or "").strip()
    template = str(generation.get("prompt") or "").strip()
    if not system or not template:
        return {"error": "prompt de generación incompleto"}
    try:
        user = template.format(
            course=course_label,
            complexity=level["label"],
            complexity_description=level.get("description") or "",
            complexity_instruction=level["instruction"],
            program_path=program_rel,
            program=program_text[:MAX_CONTEXT],
            source_path=selected_rel or "(sin fuente específica; usar el programa completo)",
            source=selected_text[:MAX_CONTEXT] if selected_text else "(sin fuente específica)",
            focus=focus or "(sin recorte adicional)",
            recent_questions="\n".join(f"- {q}" for q in recent) or "(ninguna)",
        )
    except (KeyError, ValueError) as exc:
        return {"error": f"placeholder inválido en prompt de generación: {exc}"}
    try:
        generated = call_openai_json(
            system,
            user,
            schema_name="study_question",
            schema=QUESTION_SCHEMA,
            timeout=120,
            max_output_tokens=2_500,
            reasoning_effort="low",
        )
    except RuntimeError as exc:
        return {"error": str(exc)}

    question = str(generated.get("question") or "").strip()
    ideal = str(generated.get("ideal_answer") or "").strip()
    expected = [str(value).strip() for value in generated.get("expected_points", []) if str(value).strip()]
    if not question or not ideal or not expected:
        return {"error": "la pregunta generada quedó incompleta"}
    record = {
        "id": str(uuid.uuid4()),
        "repo": repo_id,
        "course": course_label,
        "created_at": _now(),
        "status": "pending",
        "complexity": level["value"],
        "complexity_label": level["label"],
        "program_path": program_rel,
        "source_path": selected_rel,
        "focus": focus,
        "topic": str(generated.get("topic") or "").strip(),
        "source_basis": str(generated.get("source_basis") or "").strip(),
        "question": question,
        "expected_points": expected,
        "ideal_answer": ideal,
    }
    history["attempts"].append(record)
    try:
        _save_progress(repo_root, history)
    except OSError as exc:
        return {"error": str(exc)}
    return _public_attempt(record, include_key=False)


def evaluate_answer(repo_root: Path, *, attempt_id: str, answer: str) -> dict[str, Any]:
    answer = (answer or "").strip()
    if not answer:
        return {"error": "la respuesta está vacía"}
    if len(answer) > MAX_ANSWER:
        return {"error": f"la respuesta supera {MAX_ANSWER} caracteres"}
    config = load_config(repo_root)
    if "error" in config:
        return {"error": config["error"]}
    history = load_progress(repo_root)
    record = next((item for item in history["attempts"] if item.get("id") == attempt_id), None)
    if record is None:
        return {"error": "pregunta no encontrada"}
    if record.get("status") == "evaluated":
        return {"error": "esta respuesta ya fue evaluada"}
    evaluation = config["evaluation"]
    system = str(evaluation.get("system") or "").strip()
    template = str(evaluation.get("prompt") or "").strip()
    rubric = evaluation.get("rubric")
    rubric_text = "\n".join(str(value) for value in rubric) if isinstance(rubric, list) else str(rubric or "")
    if not system or not template or not rubric_text.strip():
        return {"error": "prompt de evaluación incompleto"}
    try:
        user = template.format(
            course=record.get("course") or "",
            complexity=record.get("complexity_label") or record.get("complexity") or "",
            question=record.get("question") or "",
            expected_points="\n".join(f"- {value}" for value in record.get("expected_points", [])),
            ideal_answer=record.get("ideal_answer") or "",
            answer=answer,
            rubric=rubric_text,
        )
    except (KeyError, ValueError) as exc:
        return {"error": f"placeholder inválido en prompt de evaluación: {exc}"}
    try:
        result = call_openai_json(
            system,
            user,
            schema_name="study_evaluation",
            schema=EVALUATION_SCHEMA,
            timeout=120,
            max_output_tokens=3_000,
            reasoning_effort="low",
        )
    except RuntimeError as exc:
        return {"error": str(exc)}

    score = result.get("score")
    if not isinstance(score, int) or not 1 <= score <= 10:
        return {"error": "la evaluación devolvió un puntaje inválido"}
    record.update(
        {
            "status": "evaluated",
            "answer": answer,
            "answered_at": _now(),
            "score": score,
            "verdict": str(result.get("verdict") or "").strip(),
            "review": str(result.get("review") or "").strip(),
            "strengths": [str(value).strip() for value in result.get("strengths", []) if str(value).strip()],
            "omissions": [str(value).strip() for value in result.get("omissions", []) if str(value).strip()],
            "correction": str(result.get("correction") or "").strip(),
        }
    )
    try:
        _save_progress(repo_root, history)
    except OSError as exc:
        return {"error": str(exc)}
    return _public_attempt(record, include_key=True)


def _public_attempt(record: dict[str, Any], *, include_key: bool) -> dict[str, Any]:
    out = dict(record)
    if not include_key and out.get("status") != "evaluated":
        out.pop("expected_points", None)
        out.pop("ideal_answer", None)
    return out


def public_progress(repo_root: Path) -> dict[str, Any]:
    payload = load_progress(repo_root)
    return {
        "version": payload["version"],
        "attempts": [
            _public_attempt(item, include_key=item.get("status") == "evaluated")
            for item in payload["attempts"]
        ],
    }


def load_bookmarks(repo_root: Path) -> dict[str, Any]:
    payload = _read_json(repo_root / BOOKMARKS_REL, {"version": 1, "items": []})
    items = payload.get("items")
    if not isinstance(items, list):
        items = []
    return {"version": 1, "items": [item for item in items if isinstance(item, dict) and item.get("path")]}


def toggle_bookmark(repo_root: Path, *, path: str, title: str = "") -> dict[str, Any]:
    source = _safe_file(repo_root, path)
    if source is None:
        return {"error": "archivo no encontrado"}
    rel = str(source.relative_to(repo_root.resolve())).replace("\\", "/")
    payload = load_bookmarks(repo_root)
    existing = next((item for item in payload["items"] if item.get("path") == rel), None)
    if existing:
        payload["items"] = [item for item in payload["items"] if item.get("path") != rel]
        active = False
    else:
        label = (title or source.stem.replace("_", " ").replace("-", " ")).strip()
        payload["items"].append({"path": rel, "title": label, "created_at": _now()})
        active = True
    try:
        _write_json(repo_root / BOOKMARKS_REL, payload)
    except OSError as exc:
        return {"error": str(exc)}
    return {"ok": True, "active": active, "items": payload["items"]}


def remove_bookmark(repo_root: Path, *, path: str) -> dict[str, Any]:
    rel = (path or "").replace("\\", "/").strip().lstrip("/")
    payload = load_bookmarks(repo_root)
    before = len(payload["items"])
    payload["items"] = [item for item in payload["items"] if item.get("path") != rel]
    if len(payload["items"]) == before:
        return {"ok": True, "active": False, "items": payload["items"]}
    try:
        _write_json(repo_root / BOOKMARKS_REL, payload)
    except OSError as exc:
        return {"error": str(exc)}
    return {"ok": True, "active": False, "items": payload["items"]}
