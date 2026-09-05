"""AI study questions, strict grading, progress history, and bookmarks."""

from __future__ import annotations

import base64
import json
import os
import re
import shutil
import ssl
import subprocess
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from generate import call_openai_json
from storage import atomic_json, file_lock, locked_repo_file

CONFIG_REL = Path("prompts/study_questions.json")
PROGRESS_REL = Path(".meta/study_progress.json")
BOOKMARKS_REL = Path(".meta/bookmarks.json")
SOURCE_ROOTS = ("bibliografia", "resumenes", "cursada", "ejercicios", "tps")
SOURCE_EXTS = {".md", ".pdf", ".txt"}
# Keeps every current course program intact while bounding a selected book/file.
# Two contexts at this ceiling are roughly 25k input tokens, with ample room for prompts.
MAX_CONTEXT = 48_000
MAX_EXAM_CONTEXT = 24_000
MAX_ANSWER = 60_000
MAX_FOCUS = 500
MAX_HISTORY = 2_000
MAX_ORAL_AUDIO = 12 * 1024 * 1024
OPENAI_TRANSCRIPTIONS_URL = "https://api.openai.com/v1/audio/transcriptions"
ORAL_MIME_EXTENSIONS = {
    "audio/webm": "webm",
    "audio/mp4": "m4a",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
}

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
    atomic_json(path, payload)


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
    valid_values = {item["value"] for item in payload["complexity_levels"]}
    try:
        default_complexity = int(payload.get("default_complexity"))
    except (TypeError, ValueError):
        default_complexity = payload["complexity_levels"][len(payload["complexity_levels"]) // 2]["value"]
    if default_complexity not in valid_values:
        default_complexity = payload["complexity_levels"][len(payload["complexity_levels"]) // 2]["value"]
    payload["default_complexity"] = default_complexity
    return payload


def public_config(repo_root: Path) -> dict[str, Any]:
    config = load_config(repo_root)
    if "error" in config:
        return config
    return {
        "version": config.get("version", 1),
        "default_complexity": config["default_complexity"],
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


def _example_exam_context(repo_root: Path) -> tuple[list[str], str]:
    """Return Markdown exams as a bounded style/difficulty reference corpus."""
    exam_root = repo_root / "examenes"
    if not exam_root.is_dir():
        return [], ""
    paths: list[str] = []
    parts: list[str] = []
    used = 0
    try:
        candidates = sorted(exam_root.rglob("*.md"), key=lambda path: str(path).lower())
    except OSError:
        return [], ""
    for path in candidates:
        if path.name.lower() in {"fechas.md", "readme.md"} or path.stem.upper().startswith("TEMPLATE_"):
            continue
        text = _file_text(path).strip()
        if not text:
            continue
        rel = path.relative_to(repo_root).as_posix()
        header = f"\n--- EXAMEN DE EJEMPLO: {rel} ---\n"
        remaining = MAX_EXAM_CONTEXT - used - len(header)
        if remaining <= 0:
            break
        excerpt = text[:remaining]
        paths.append(rel)
        parts.append(header + excerpt)
        used += len(header) + len(excerpt)
        if used >= MAX_EXAM_CONTEXT:
            break
    return paths, "".join(parts)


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


def _store_attempt(repo_root: Path, record: dict[str, Any]) -> None:
    # Reload after the slow API call; never save its stale snapshot over attempts
    # that another tab may have created or evaluated while it was running.
    with file_lock(_history_path(repo_root)):
        history = load_progress(repo_root)
        index = next((i for i, old in enumerate(history["attempts"]) if old.get("id") == record["id"]), None)
        if index is None:
            history["attempts"].append(record)
        else:
            history["attempts"][index] = record
        _save_progress(repo_root, history)


def _multipart_field(name: str, value: str, boundary: str) -> bytes:
    return (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
        f"{value}\r\n"
    ).encode("utf-8")


def transcribe_oral_answer(
    audio: bytes,
    *,
    mime_type: str,
    model: str,
    prompt: str,
) -> str:
    key = (os.environ.get("OPENAI_API_KEY") or "").strip()
    if not key:
        raise RuntimeError("Falta OPENAI_API_KEY en el entorno del viewer (no la pegues en el chat).")
    mime = (mime_type or "").split(";", 1)[0].strip().lower()
    extension = ORAL_MIME_EXTENSIONS.get(mime)
    if not extension:
        raise RuntimeError("El formato de audio del navegador no está soportado.")
    if not audio:
        raise RuntimeError("La grabación está vacía.")
    if len(audio) > MAX_ORAL_AUDIO:
        raise RuntimeError("La grabación supera el máximo de 12 MB.")
    boundary = f"----uba-filo-{uuid.uuid4().hex}"
    body = b"".join(
        [
            _multipart_field("model", model, boundary),
            _multipart_field("language", "es", boundary),
            _multipart_field("response_format", "json", boundary),
            _multipart_field("prompt", prompt[:1_000], boundary),
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="file"; filename="respuesta.{extension}"\r\n'
                f"Content-Type: {mime}\r\n\r\n"
            ).encode("utf-8"),
            audio,
            f"\r\n--{boundary}--\r\n".encode("utf-8"),
        ]
    )
    req = Request(
        OPENAI_TRANSCRIPTIONS_URL,
        data=body,
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    try:
        with urlopen(req, timeout=180, context=ssl.create_default_context()) as response:
            payload = json.load(response)
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", "ignore")[:800]
        raise RuntimeError(f"OpenAI API error {exc.code}: {detail}") from exc
    except URLError as exc:
        raise RuntimeError(f"No se pudo llamar a OpenAI: {exc}") from exc
    except TimeoutError as exc:
        raise RuntimeError("OpenAI tardó demasiado al transcribir el audio.") from exc
    text = str(payload.get("text") or "").strip() if isinstance(payload, dict) else ""
    if not text:
        raise RuntimeError("OpenAI no devolvió una transcripción.")
    return text


def _super_guide_question(repo_root: Path, question_text: str) -> dict[str, Any] | None:
    state = _read_json(repo_root / ".meta/super_guia.json", {})
    needle = re.sub(r"\s+", " ", question_text or "").strip()
    topics = state.get("topics") if isinstance(state.get("topics"), dict) else {}
    for topic_id, topic in topics.items():
        if not isinstance(topic, dict):
            continue
        questions = topic.get("questions") if isinstance(topic.get("questions"), list) else []
        answers = topic.get("answers") if isinstance(topic.get("answers"), list) else []
        for index, question in enumerate(questions):
            if not isinstance(question, dict):
                continue
            candidate = re.sub(r"\s+", " ", str(question.get("question") or "")).strip()
            if candidate != needle or index >= len(answers) or not isinstance(answers[index], dict):
                continue
            return {
                "state": state,
                "topic_id": topic_id,
                "topic": topic,
                "question": question,
                "answer": answers[index],
                "index": index + 1,
            }
    return None


def evaluate_super_guide_oral(
    repo_root: Path,
    *,
    repo_id: str,
    course_label: str,
    question_text: str,
    audio_base64: str,
    mime_type: str,
) -> dict[str, Any]:
    config = load_config(repo_root)
    if "error" in config:
        return {"error": config["error"]}
    found = _super_guide_question(repo_root, question_text)
    if not found:
        return {"error": "La pregunta no pertenece a la Super Guía vigente."}
    try:
        audio = base64.b64decode(audio_base64 or "", validate=True)
    except (ValueError, TypeError):
        return {"error": "La grabación recibida es inválida."}
    oral = config.get("oral") if isinstance(config.get("oral"), dict) else {}
    model = str(oral.get("transcription_model") or "gpt-4o-transcribe").strip()
    vocabulary = str(oral.get("transcription_prompt") or "").strip()
    prompt = f"{vocabulary}\nPregunta de examen: {question_text}".strip()
    try:
        transcript = transcribe_oral_answer(
            audio, mime_type=mime_type, model=model, prompt=prompt
        )
    except RuntimeError as exc:
        return {"error": str(exc)}

    level = next(
        (
            item
            for item in config["complexity_levels"]
            if item["value"] == config["default_complexity"]
        ),
        None,
    )
    if level is None:
        return {"error": "No se encontró el nivel estándar de parcial."}
    question = found["question"]
    topic = found["topic"]
    guide_answer = found["answer"]
    expected = [str(value).strip() for value in question.get("operations", []) if str(value).strip()]
    scope = str(question.get("scope") or "").strip()
    if scope:
        expected.insert(0, f"Cubrir el alcance indicado: {scope}")
    if len(expected) < 2:
        expected.append("Responder integralmente la consigna con precisión conceptual.")
    sources = [str(value) for value in guide_answer.get("sources", []) if str(value).strip()]
    record = {
        "id": str(uuid.uuid4()),
        "repo": repo_id,
        "course": course_label,
        "created_at": _now(),
        "status": "pending",
        "complexity": level["value"],
        "complexity_label": level["label"],
        "program_path": str(found["state"].get("program_path") or ""),
        "source_path": "super_guia/README.md",
        "example_exam_paths": found["state"].get("example_exam_paths") or [],
        "focus": f"Super Guía · {topic.get('code', '')} — {topic.get('title', '')}",
        "topic": str(topic.get("title") or "").strip(),
        "source_basis": " · ".join(sources),
        "question": str(question.get("question") or "").strip(),
        "expected_points": expected,
        "ideal_answer": str(guide_answer.get("answer") or "").strip(),
        "answer_mode": "oral",
        "origin": "super_guia",
        "oral_transcription_model": model,
        "super_guide_topic_id": found["topic_id"],
        "super_guide_question_index": found["index"],
    }
    history = load_progress(repo_root)
    history["attempts"].append(record)
    try:
        _store_attempt(repo_root, record)
    except OSError as exc:
        return {"error": str(exc)}
    evaluated = evaluate_answer(repo_root, attempt_id=record["id"], answer=transcript)
    if "error" not in evaluated:
        evaluated["transcript"] = transcript
    return evaluated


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
    exam_paths, exam_text = _example_exam_context(repo_root)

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
    calibration = config.get("exam_calibration")
    if isinstance(calibration, (dict, list)):
        calibration_text = json.dumps(calibration, ensure_ascii=False, indent=2)
    else:
        calibration_text = str(calibration or "").strip()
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
            example_exam_paths="\n".join(f"- {path}" for path in exam_paths) or "(ninguno disponible)",
            example_exams=exam_text or "(sin exámenes de ejemplo disponibles)",
            exam_calibration=calibration_text or "(sin calibración manual adicional)",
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
        "example_exam_paths": exam_paths,
        "focus": focus,
        "topic": str(generated.get("topic") or "").strip(),
        "source_basis": str(generated.get("source_basis") or "").strip(),
        "question": question,
        "expected_points": expected,
        "ideal_answer": ideal,
    }
    history["attempts"].append(record)
    try:
        _store_attempt(repo_root, record)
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
    if record.get("answer_mode") == "oral":
        oral = config.get("oral") if isinstance(config.get("oral"), dict) else {}
        oral_evaluation = str(oral.get("evaluation_instruction") or "").strip()
        if not oral_evaluation:
            oral_evaluation = (
                "Esta respuesta fue transcripta automáticamente desde audio. Evaluá el contenido "
                "semántico recuperable y no penalices artefactos plausibles del reconocimiento de voz."
            )
        user += f"\n\nCriterio obligatorio para esta respuesta oral transcripta:\n{oral_evaluation}"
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
        _store_attempt(repo_root, record)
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


@locked_repo_file(BOOKMARKS_REL)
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


@locked_repo_file(BOOKMARKS_REL)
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
