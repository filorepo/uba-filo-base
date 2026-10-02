#!/usr/bin/env python3
"""Generate and persist source-grounded, exam-oriented course super guides."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import threading
import unicodedata
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from generate import call_openai_json
from study import _example_exam_context, _file_text, _latest_program, _pdf_text

CONFIG_REL = Path("prompts/super_guia.json")
OUTPUT_REL = Path("super_guia/README.md")
STATE_REL = Path(".meta/super_guia.json")
SOURCE_ROOTS = ("bibliografia", "resumenes", "cursada", "tps")
SOURCE_EXTS = {".md", ".txt"}
MAX_EXAM_CONTEXT = 24_000

QUESTION_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "questions": {
            "type": "array",
            "minItems": 10,
            "maxItems": 16,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "properties": {
                    "question": {"type": "string"},
                    "scope": {"type": "string"},
                    "operations": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["question", "scope", "operations"],
            },
        }
    },
    "required": ["questions"],
}

ANSWER_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "answers": {
            "type": "array",
            "minItems": 10,
            "maxItems": 16,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "properties": {
                    "number": {"type": "integer"},
                    "answer": {"type": "string"},
                    "sources": {"type": "array", "items": {"type": "string"}},
                    "quotes": {
                        "type": "array",
                        "maxItems": 2,
                        "items": {
                            "type": "object",
                            "additionalProperties": False,
                            "properties": {
                                "path": {"type": "string"},
                                "quote": {"type": "string"},
                            },
                            "required": ["path", "quote"],
                        },
                    },
                },
                "required": ["number", "answer", "sources", "quotes"],
            },
        }
    },
    "required": ["answers"],
}

Progress = Callable[[int, int, str], None]
_JOBS: dict[str, dict[str, Any]] = {}
_JOBS_LOCK = threading.Lock()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _read_json(path: Path, default: dict[str, Any]) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return dict(default)
    return value if isinstance(value, dict) else dict(default)


def _write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    _write_text(path, json.dumps(payload, ensure_ascii=False, indent=2) + "\n")


def load_config(repo_root: Path, candidate=None) -> dict[str, Any]:
    config = dict(candidate) if candidate is not None else _read_json(repo_root / CONFIG_REL, {})
    required = ("questions", "answers")
    if any(not isinstance(config.get(key), dict) for key in required):
        return {"error": f"configuración inválida o ausente: {CONFIG_REL}"}
    try:
        minimum = int(config.get("minimum_questions_per_topic", 10))
    except (TypeError, ValueError):
        minimum = 10
    config["minimum_questions_per_topic"] = max(10, min(minimum, 16))
    try:
        max_sources = int(config.get("max_sources_per_topic", 9))
    except (TypeError, ValueError):
        max_sources = 9
    config["max_sources_per_topic"] = max(3, min(max_sources, 14))
    try:
        excerpt_chars = int(config.get("excerpt_chars_per_source", 14_000))
    except (TypeError, ValueError):
        excerpt_chars = 14_000
    config["excerpt_chars_per_source"] = max(4_000, min(excerpt_chars, 24_000))
    defaults=json.loads((Path(__file__).resolve().parents[1]/'templates/TEMPLATE_SUPER_GUIA.json').read_text())['premises']
    premises=config.get('premises',defaults)
    if not isinstance(premises,dict) or any(not isinstance(premises.get(k),str) or not premises[k].strip() for k in defaults):return {'error':'Control de premisas inválido'}
    config['premises']=dict(premises)
    return config


def _flatten(text: str) -> str:
    text = re.sub(r"-\s*\n\s*(?=\w)", "", text)
    return re.sub(r"\s+", " ", text).strip()


def _content_section(program_text: str) -> str:
    start = re.search(r"(?im)^\s*c\.\s+Contenidos\s*:\s*$", program_text)
    if not start:
        raise RuntimeError("No se encontró la sección de contenidos del programa.")
    tail = program_text[start.end() :]
    end = re.search(r"(?im)^\s*d\.\s+(?:Fuentes|Bibliograf[ií]a)", tail)
    return tail[: end.start()] if end else tail


def parse_program_topics(program_text: str) -> list[dict[str, str]]:
    section = _content_section(program_text)
    units = list(re.finditer(r"(?im)^\s*Unidad\s+(\d+)\s*:\s*([^\n]+)", section))
    topics: list[dict[str, str]] = []
    for index, match in enumerate(units):
        unit = match.group(1)
        unit_title = _flatten(match.group(2))
        end = units[index + 1].start() if index + 1 < len(units) else len(section)
        body = section[match.end() : end]
        numeric = list(re.finditer(r"(?m)^\s*(\d+\.\d+)\.?\s+", body))
        alpha = list(re.finditer(r"(?m)^\s*([a-z])\)\s+", body))
        parts = numeric or alpha
        if not parts:
            description = _flatten(body)
            if description:
                topics.append(
                    {
                        "id": f"u{unit}",
                        "unit": unit,
                        "unit_title": unit_title,
                        "code": unit,
                        "title": description.split(". ", 1)[0].rstrip("."),
                        "description": description,
                    }
                )
            continue
        for part_index, part in enumerate(parts):
            part_end = parts[part_index + 1].start() if part_index + 1 < len(parts) else len(body)
            description = _flatten(body[part.end() : part_end])
            code = part.group(1)
            title = description.split(". ", 1)[0].rstrip(".")
            topics.append(
                {
                    "id": f"u{unit}-{code.replace('.', '-')}",
                    "unit": unit,
                    "unit_title": unit_title,
                    "code": code,
                    "title": title,
                    "description": description,
                }
            )
    if not topics:
        raise RuntimeError("El programa no produjo núcleos temáticos.")
    return topics


def _norm(text: str) -> str:
    folded = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", " ", folded.lower()).strip()


STOPWORDS = {
    "como", "para", "entre", "sobre", "desde", "hasta", "esta", "este", "estas", "estos",
    "problema", "filosofia", "conocimiento", "opinion", "unidad", "caracter", "cuestion",
    "relacion", "analisis", "estudio", "rasgos", "propios", "contexto", "posible", "propias",
}


def _keywords(topic: dict[str, str]) -> list[str]:
    words = _norm(f"{topic['title']} {topic['description']}").split()
    seen: set[str] = set()
    out: list[str] = []
    for word in words:
        if len(word) < 4 or word in STOPWORDS or word in seen:
            continue
        seen.add(word)
        out.append(word)
    return out[:36]


def _source_files(repo_root: Path) -> list[Path]:
    files: list[Path] = []
    for dirname in SOURCE_ROOTS:
        root = repo_root / dirname
        if not root.is_dir():
            continue
        for path in root.rglob("*"):
            if not path.is_file() or path.suffix.lower() not in SOURCE_EXTS:
                continue
            rel = path.relative_to(repo_root)
            if any(part.startswith(".") for part in rel.parts) or path.name.lower() == "readme.md":
                continue
            files.append(path)
    return files


def _rank_sources(repo_root: Path, topic: dict[str, str], config: dict[str, Any]) -> list[Path]:
    import learning
    excerpts = learning.retrieve(repo_root, topic["title"] + " " + topic["description"], limit=config["max_sources_per_topic"] * 2)
    paths = list(dict.fromkeys(e["path"] for e in excerpts))
    return [repo_root / p for p in paths[:config["max_sources_per_topic"]]]


def _source_excerpt(path: Path, topic: dict[str, str], limit: int) -> str:
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""
    if len(text) <= limit:
        return text
    import learning
    keys = learning.words(topic["title"] + " " + topic["description"])
    _, chunks = learning._chunks(path)
    ranked = sorted(chunks, key=lambda c: (-len(keys & c[1]), c[2]))
    return "\n\n[… fragmento …]\n\n".join(c[0] for c in ranked[:max(1, limit // 2500)])[:limit]


def _source_context(repo_root: Path, topic: dict[str, str], config: dict[str, Any]) -> tuple[list[str], str, dict[str, str]]:
    paths = _rank_sources(repo_root, topic, config)
    rels: list[str] = []
    texts: dict[str, str] = {}
    blocks: list[str] = []
    for path in paths:
        rel = path.relative_to(repo_root).as_posix()
        excerpt = _source_excerpt(path, topic, config["excerpt_chars_per_source"])
        if not excerpt.strip():
            continue
        rels.append(rel)
        texts[rel] = excerpt
        blocks.append(f"\n--- FUENTE LOCAL: {rel} ---\n{excerpt}")
    return rels, "".join(blocks), texts


def _prompt_block(config: dict[str, Any], key: str) -> tuple[str, str]:
    block = config.get(key) or {}
    system = str(block.get("system") or "").strip()
    prompt = str(block.get("prompt") or "").strip()
    if not system or not prompt:
        raise RuntimeError(f"Prompt incompleto: {CONFIG_REL} → {key}")
    return system, prompt


def _question_list(raw: dict[str, Any], minimum: int) -> list[dict[str, Any]]:
    questions = [item for item in raw.get("questions", []) if isinstance(item, dict)]
    questions = [item for item in questions if str(item.get("question") or "").strip()]
    if len({re.sub(r"\s+"," ",q["question"].strip().casefold()) for q in questions})!=len(questions):raise RuntimeError("El proveedor repitió preguntas; el tema no se guardó")
    if len(questions) < minimum:
        raise RuntimeError(f"OpenAI devolvió {len(questions)} preguntas; se requieren al menos {minimum}.")
    return questions


def _answer_list(raw: dict[str, Any], expected: int) -> list[dict[str, Any]]:
    answers = [item for item in raw.get("answers", []) if isinstance(item, dict)]
    by_number = {int(item.get("number")): item for item in answers if str(item.get("number", "")).isdigit()}
    if any(number not in by_number for number in range(1, expected + 1)):
        raise RuntimeError("OpenAI no respondió todas las preguntas del núcleo.")
    return [by_number[number] for number in range(1, expected + 1)]


def _format(template: str, values: dict[str, Any], label: str) -> str:
    try:
        return template.format(**values)
    except (KeyError, ValueError) as exc:
        raise RuntimeError(f"Placeholder inválido en {label}: {exc}") from exc


def _generate_topic(
    repo_root: Path,
    course_label: str,
    topic: dict[str, str],
    config: dict[str, Any],
    exam_paths: list[str],
    exam_text: str,
) -> dict[str, Any]:
    minimum = config["minimum_questions_per_topic"]
    q_system, q_template = _prompt_block(config, "questions")
    q_user = _format(
        q_template,
        {
            "course": course_label,
            "unit": topic["unit"],
            "unit_title": topic["unit_title"],
            "topic_code": topic["code"],
            "topic_title": topic["title"],
            "topic_description": topic["description"],
            "minimum_questions": minimum,
            "example_exam_paths": "\n".join(f"- {path}" for path in exam_paths) or "(ninguno)",
            "example_exams": exam_text[:MAX_EXAM_CONTEXT] or "(sin exámenes de ejemplo)",
        },
        "questions.prompt",
    )
    questions_raw = call_openai_json(
        q_system,
        q_user,
        schema_name="super_guia_questions",
        schema=QUESTION_SCHEMA,
        timeout=240,
        max_output_tokens=6_000,
        reasoning_effort="low",
    )
    questions = _question_list(questions_raw, minimum)

    source_paths, source_text, source_map = _source_context(repo_root, topic, config)
    if not source_paths:
        raise RuntimeError(f"No se encontraron fuentes locales para {topic['code']}.")
    # A separate premise check precedes answer generation. Literal evidence is
    # necessary but does not certify semantic correctness.
    premise_schema = {"type":"object","additionalProperties":False,"properties":{"items":{"type":"array","items":{"type":"object","additionalProperties":False,"properties":{"number":{"type":"integer"},"status":{"type":"string","enum":["supported","contradicted","uncertain"]},"reason":{"type":"string"},"path":{"type":"string"},"quote":{"type":"string"}},"required":["number","status","reason","path","quote"]}}},"required":["items"]}
    premise_config=config.get('premises') or json.loads((Path(__file__).resolve().parents[1]/'templates/TEMPLATE_SUPER_GUIA.json').read_text())['premises']
    premise = call_openai_json(premise_config['system'], premise_config['prompt']+'\n'+json.dumps({"questions":questions,"sources":source_text},ensure_ascii=False),schema_name="guide_premises",schema=premise_schema,timeout=240,max_output_tokens=6000,reasoning_effort="low")
    checks = {}
    for row in premise.get("items",[]):
        path,quote=row.get("path"),row.get("quote","")
        if path in source_map and quote and re.sub(r"\s+"," ",quote) in re.sub(r"\s+"," ",source_map[path]):checks[row.get("number")]=row
    for n,q in enumerate(questions,1):q["id"]=str(uuid.uuid4())
    a_system, a_template = _prompt_block(config, "answers")
    numbered_questions = "\n".join(
        f"{index}. {item['question']}" for index, item in enumerate(questions, 1)
    )
    a_system += '\n'+premise_config['answer_instruction']+' Control: '+json.dumps(checks,ensure_ascii=False)
    a_user = _format(
        a_template,
        {
            "course": course_label,
            "unit": topic["unit"],
            "unit_title": topic["unit_title"],
            "topic_code": topic["code"],
            "topic_title": topic["title"],
            "topic_description": topic["description"],
            "questions": numbered_questions,
            "source_paths": "\n".join(f"- {path}" for path in source_paths),
            "sources": source_text,
        },
        "answers.prompt",
    )
    answers_raw = call_openai_json(
        a_system,
        a_user,
        schema_name="super_guia_answers",
        schema=ANSWER_SCHEMA,
        timeout=360,
        max_output_tokens=16_000,
        reasoning_effort="low",
    )
    answers = _answer_list(answers_raw, len(questions))
    allowed = set(source_paths)
    for index, answer in enumerate(answers, 1):
        if not str(answer.get("answer") or "").strip():
            raise RuntimeError(f"La respuesta {index} de {topic['code']} quedó vacía.")
        answer["sources"] = [path for path in answer.get("sources", []) if path in allowed]
        if not answer["sources"]:
            raise RuntimeError(
                f"La respuesta {index} de {topic['code']} no citó una fuente local válida."
            )
        valid_quotes: list[dict[str, str]] = []
        for quote in answer.get("quotes", []):
            path = str(quote.get("path") or "")
            text = re.sub(r"\s+", " ", str(quote.get("quote") or "")).strip()[:500]
            haystack = re.sub(r"\s+", " ", source_map.get(path, ""))
            if path in allowed and text and text in haystack:
                valid_quotes.append({"path": path, "quote": text})
        answer["quotes"] = valid_quotes
        audit=checks.get(index,{})
        answer["editorial_status"]="unreviewed" if audit.get("status")=="supported" else "needs_review"
        answer["premise_reason"]=audit.get("reason") or "Premisa sin evidencia suficiente; requiere revisión editorial"

    return {
        **topic,
        "questions": questions,
        "answers": answers,
        "source_paths": source_paths,
        "source_hashes": {path:hashlib.sha256((repo_root/path).read_bytes()).hexdigest() for path in source_paths},
        "generated_at": _now(),
    }


def _md_link(path: str) -> str:
    label = path.replace("_", " ")
    return f"[{label}](../{path.replace(' ', '%20')})"


def render_markdown(
    *,
    course_label: str,
    program_path: str,
    config: dict[str, Any],
    topics: list[dict[str, Any]],
    generated_at: str,
) -> str:
    lines = [
        f"# Super Guía — {course_label}",
        "",
        "> Guía exhaustiva de preparación de exámenes construida desde el programa vigente, "
        "los exámenes de ejemplo y las fuentes locales de la materia. Las respuestas no sustituyen "
        "la lectura de los textos: cada una enlaza el material del que fue derivada.",
        "",
        f"- **Programa:** [{program_path}](../{program_path})",
        f"- **Generada:** {generated_at}",
        f"- **Versión del prompt:** {config.get('version', 1)}",
        f"- **Piso por núcleo:** {config['minimum_questions_per_topic']} preguntas",
        "",
        "## Índice temático",
        "",
    ]
    for topic in topics:
        anchor = re.sub(r"[^a-z0-9-]+", "-", _norm(f"{topic['code']} {topic['title']}")).strip("-")
        lines.append(f"- [{topic['code']} — {topic['title']}](#{anchor})")
    current_unit = None
    for topic in topics:
        if topic["unit"] != current_unit:
            current_unit = topic["unit"]
            lines.extend(["", f"## Unidad {current_unit} — {topic['unit_title']}", ""])
        lines.extend(
            [
                f"### {topic['code']} — {topic['title']}",
                "",
                f"**Alcance del programa.** {topic['description']}",
                "",
                "**Fuentes locales seleccionadas**",
                "",
            ]
        )
        for path in topic.get("source_paths", []):
            lines.append(f"- {_md_link(path)}")
        questions = topic.get("questions", [])
        answers = topic.get("answers", [])
        for index, question in enumerate(questions, 1):
            answer = answers[index - 1] if index - 1 < len(answers) else {}
            lines.extend(["", f"#### {index}. {question.get('question', '').strip()}", ""])
            scope = str(question.get("scope") or "").strip()
            if scope:
                lines.append(f"**Cobertura:** {scope}")
                lines.append("")
            operations = [str(item).strip() for item in question.get("operations", []) if str(item).strip()]
            if operations:
                lines.append(f"**Qué exige:** {'; '.join(operations)}.")
                lines.append("")
            lines.extend(["<details>", "<summary>Respuesta fundamentada</summary>", ""])
            lines.append(str(answer.get("answer") or "").strip())
            sources = [str(path) for path in answer.get("sources", [])]
            if sources:
                lines.extend(["", "**Fuentes utilizadas:** " + " · ".join(_md_link(path) for path in sources)])
            for quote in answer.get("quotes", []):
                lines.extend(
                    [
                        "",
                        f"> “{quote['quote']}”  ",
                        f"> — {_md_link(quote['path'])}",
                    ]
                )
            lines.extend(["", "</details>", ""])
        lines.extend(["---", ""])
    return "\n".join(lines).rstrip() + "\n"


def generate_super_guide(
    repo_root: Path,
    *,
    repo_id: str,
    course_label: str,
    replace: bool = False,
    workers: int = 2,
    progress: Progress | None = None,
) -> dict[str, Any]:
    repo_root = repo_root.resolve()
    config = load_config(repo_root)
    if "error" in config:
        return config
    program = _latest_program(repo_root)
    if not program:
        return {"error": "No se encontró el programa oficial."}
    program_text = _pdf_text(program)
    if not program_text.strip():
        return {"error": "No se pudo extraer el texto del programa oficial."}
    try:
        topics = parse_program_topics(program_text)
    except RuntimeError as exc:
        return {"error": str(exc)}
    exam_paths, exam_text = _example_exam_context(repo_root)
    import guide_editor
    from storage import atomic_bytes
    state_path = repo_root / STATE_REL
    try:
        state = guide_editor.read(state_path, {"version": 1, "topics": {}})
        if state.get("version", 1) != 1 or not isinstance(state.get("topics", {}), dict):
            raise ValueError("Checkpoint incompatible")
        guide_editor.rows(repo_root)
    except (ValueError, OSError) as exc:
        return {"error": "Checkpoint inválido; se conserva la guía: " + str(exc)}
    original_revision=guide_editor.revision(repo_root)
    for rel in (STATE_REL,OUTPUT_REL):
        if (repo_root/rel).exists():atomic_bytes(repo_root/'.meta/.backups/guide-generation'/original_revision/rel.name,(repo_root/rel).read_bytes())
    config_hash = hashlib.sha256(
        json.dumps(config, ensure_ascii=False, sort_keys=True).encode("utf-8")
    ).hexdigest()
    import learning
    input_signature = learning.input_signature(repo_root)
    if replace or state.get("config_hash") != config_hash or state.get("input_signature") != input_signature:
        state = {"version": 1, "topics": {}}
    state.update(
        {
            "repo": repo_id,
            "course": course_label,
            "program_path": program.relative_to(repo_root).as_posix(),
            "config_hash": config_hash,
            "input_signature": input_signature,
            "prompt_version": config.get("version", 1),
            "example_exam_paths": exam_paths,
        }
    )
    completed = state.get("topics") if isinstance(state.get("topics"), dict) else {}
    state["topics"] = completed
    total = len(topics)
    pending = [topic for topic in topics if topic["id"] not in completed]
    workers = max(1, min(int(workers), 4, len(pending) or 1))
    if progress and completed:
        progress(len(completed), total, f"Reutilizando {len(completed)} núcleos")
    executor = ThreadPoolExecutor(max_workers=workers, thread_name_prefix=f"super-guide-{repo_id}")
    futures = {
        executor.submit(
            _generate_topic, repo_root, course_label, topic, config, exam_paths, exam_text
        ): topic
        for topic in pending
    }
    if progress and pending:
        progress(len(completed), total, f"Generando hasta {workers} núcleos en paralelo")
    try:
        for future in as_completed(futures):
            topic = futures[future]
            try:
                completed[topic["id"]] = future.result()
            except Exception as exc:  # keep an unexpected provider/parsing failure resumable
                state["error"] = str(exc)
                state["updated_at"] = _now()
                _write_json(state_path, state)
                for pending_future in futures:
                    pending_future.cancel()
                executor.shutdown(wait=False, cancel_futures=True)
                return {"error": str(exc), "completed": len(completed), "total": total}
            state.pop("error", None)
            state["updated_at"] = _now()
            _write_json(state_path, state)
            if progress:
                progress(len(completed), total, f"Completado {topic['code']}")
    finally:
        executor.shutdown(wait=True, cancel_futures=False)
    ordered = [completed[topic["id"]] for topic in topics]
    generated_at = _now()
    markdown = render_markdown(
        course_label=course_label,
        program_path=state["program_path"],
        config=config,
        topics=ordered,
        generated_at=generated_at,
    )
    _write_text(repo_root / OUTPUT_REL, markdown)
    state.update({"generated_at": generated_at, "updated_at": generated_at, "complete": True})
    _write_json(state_path, state)
    return {
        "ok": True,
        "path": OUTPUT_REL.as_posix(),
        "topics": total,
        "questions": sum(len(topic.get("questions", [])) for topic in ordered),
        "generated_at": generated_at,
    }


def public_status(repo_root: Path) -> dict[str, Any]:
    repo_root = repo_root.resolve()
    config = load_config(repo_root)
    output = repo_root / OUTPUT_REL
    state = _read_json(repo_root / STATE_REL, {})
    key = str(repo_root)
    with _JOBS_LOCK:
        job = dict(_JOBS.get(key) or {})
    import learning
    freshness = "unknown" if not state.get("input_signature") else "current" if state["input_signature"] == learning.input_signature(repo_root) else "stale"
    config_hash = hashlib.sha256(json.dumps(config, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()
    if state.get("config_hash") and state["config_hash"] != config_hash:
        freshness = "stale"
    return {
        "enabled": "error" not in config,
        "config_error": config.get("error"),
        "path": OUTPUT_REL.as_posix(),
        "exists": output.is_file(),
        "generated_at": state.get("generated_at"),
        "prompt_version": config.get("version") if "error" not in config else None,
        "minimum_questions_per_topic": config.get("minimum_questions_per_topic") if "error" not in config else None,
        "job": job,
        "freshness": freshness,
    }


def start_generation(repo_root: Path, *, repo_id: str, course_label: str, replace: bool, selection=None) -> dict[str, Any]:
    key = str(repo_root.resolve())
    with _JOBS_LOCK:
        current = _JOBS.get(key) or {}
        if current.get("status") == "running":
            return {"ok": True, "job": dict(current), "already_running": True}
        _JOBS[key] = {"status": "running", "completed": 0, "total": 0, "message": "Preparando…"}

    def update(completed: int, total: int, message: str) -> None:
        with _JOBS_LOCK:
            _JOBS[key].update({"completed": completed, "total": total, "message": message})

    def run() -> None:
        try:
            if selection:
                import guide_editor
                result=guide_editor.regenerate(repo_root,selection,course_label)
            else:
                result = generate_super_guide(
                repo_root,
                repo_id=repo_id,
                course_label=course_label,
                replace=replace,
                workers=2,
                progress=update,
            )
        except Exception as exc:  # never leave the UI in an eternal running state
            result = {"error": f"No se pudo generar la Super Guía: {exc}"}
        with _JOBS_LOCK:
            if "error" in result:
                _JOBS[key].update({"status": "error", "error": result["error"], "message": result["error"]})
            else:
                _JOBS[key].update({"status": "complete", "result": result, "message": "Super Guía lista"})

    threading.Thread(target=run, name=f"super-guide-{repo_id}", daemon=True).start()
    return {"ok": True, "job": dict(_JOBS[key])}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo-root", type=Path, required=True)
    parser.add_argument("--repo-id", required=True)
    parser.add_argument("--course", required=True)
    parser.add_argument("--replace", action="store_true")
    parser.add_argument("--workers", type=int, default=2, help="Núcleos en paralelo (1-4).")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    config = load_config(args.repo_root)
    program = _latest_program(args.repo_root)
    if "error" in config or not program:
        print(config.get("error") or "No se encontró programa.")
        return 1
    topics = parse_program_topics(_pdf_text(program))
    print(f"{args.course}: {len(topics)} núcleos; mínimo {config['minimum_questions_per_topic']} preguntas por núcleo")
    for topic in topics:
        print(f"- {topic['code']}: {topic['title']}")
    if args.dry_run:
        return 0

    def report(completed: int, total: int, message: str) -> None:
        print(f"[{completed}/{total}] {message}", flush=True)

    result = generate_super_guide(
        args.repo_root,
        repo_id=args.repo_id,
        course_label=args.course,
        replace=args.replace,
        workers=args.workers,
        progress=report,
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if "error" not in result else 1


if __name__ == "__main__":
    raise SystemExit(main())
