"""Confirmed exam plans, resumable simulations, handwriting and listening practice.

No provider calls on GET. Academic dates/grades and original materials are never edited.
"""
from __future__ import annotations

import base64
import copy
import json
import threading
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import learning
import study
from generate import call_openai_json
from storage import atomic_json, file_lock

CONFIG = Path(__file__).resolve().parents[1] / "prompts/training.json"
PLANS = Path(".meta/study_plans.json")
SIMS = Path(".meta/study_simulations.json")
_jobs_guard = threading.Lock()
_jobs = set()


def config(root, *, overrides=None, global_config=None):
    cfg = dict(global_config) if global_config is not None else json.loads(CONFIG.read_text())
    override = root / "prompts/training.json"
    if overrides is not None or override.is_file():
        custom = overrides if overrides is not None else json.loads(override.read_text())
        if not isinstance(custom, dict):
            raise ValueError("training.json debe ser un objeto")
        for key, value in custom.items():
            cfg[key] = {**cfg[key], **value} if isinstance(value, dict) and isinstance(cfg.get(key), dict) else value
    for section, key in (("simulation", "instruction"), ("handwriting", "prompt"), ("handwriting", "evaluation_instruction"), ("audio", "instruction"), ("audio", "round_instruction"), ("audio", "evaluation_instruction")):
        if not isinstance(cfg.get(section), dict) or not isinstance(cfg[section].get(key), str) or not cfg[section][key].strip():
            raise ValueError(f"Prompt incompleto: {section}.{key}")
    for section, key, low, high in (("simulation", "max_questions", 1, 10), ("simulation", "default_questions", 1, 10), ("simulation", "default_minutes", 5, 240), ("planning", "horizon_days", 1, 90), ("planning", "default_daily_minutes", 10, 240), ("audio", "default_every_parts", 1, 5)):
        value = cfg.get(section, {}).get(key)
        if type(value) is not int or not low <= value <= high:
            raise ValueError(f"Configuración inválida: {section}.{key}")
    for key, low, high in (("paragraphs", 1, 10), ("seconds", 60, 1800)):
        if type(cfg["audio"].get(key)) is not int or not low <= cfg["audio"][key] <= high:
            raise ValueError(f"Configuración inválida: audio.{key}")
    return cfg


def _load(root, rel):
    path = root / rel
    if not path.exists():
        return {"version": 1, "items": []}
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict) or not isinstance(value.get("items"), list) or any(not isinstance(x, dict) for x in value["items"]):
        raise ValueError(f"Formato inválido en {rel}; se conserva sin modificar")
    return value


def _catalog(root, repo):
    catalog = study.learning_catalog(root, repo)
    if "error" in catalog:
        raise ValueError(catalog["error"])
    return catalog


def _program_hash(root):
    return learning.digest(study._program_context(root)[1])


def _plan(root, ident, require_current=True):
    plan = next((p for p in _load(root, PLANS)["items"] if p["id"] == ident), None)
    if not plan:
        raise ValueError("Plan no encontrado")
    if require_current and plan["program_hash"] != _program_hash(root):
        raise ValueError("Cambió el programa: revisá y confirmá nuevamente los temas del plan")
    return plan


@study.public_operation
def save_plan(root, repo, body):
    if body.get("confirmed") is not True:
        raise ValueError("Confirmá explícitamente fecha, modalidad y temas")
    catalog = _catalog(root, repo)
    name = str(body.get("name") or "").strip()
    provenance = str(body.get("provenance") or "").strip()
    exam_date = date.fromisoformat(str(body.get("date") or ""))
    if not name or len(name) > 150 or not provenance or len(provenance) > 1000:
        raise ValueError("Ingresá nombre y procedencia de la confirmación (docente, campus, etc.)")
    topics = body.get("topic_ids")
    valid = {t["id"] for t in catalog["topics"]}
    if not isinstance(topics, list) or not topics or any(not isinstance(t, str) or t not in valid for t in topics):
        raise ValueError("Elegí al menos un tema válido del programa actual")
    profile = body.get("profile_id")
    if profile not in {p["id"] for p in catalog["profiles"]}:
        raise ValueError("Modalidad inválida")
    minutes = body.get("daily_minutes", 40)
    if type(minutes) is not int or not 10 <= minutes <= 240:
        raise ValueError("El tiempo diario debe estar entre 10 y 240 minutos")
    with file_lock(root / PLANS):
        data = _load(root, PLANS)
        old = next((p for p in data["items"] if p["id"] == body.get("id")), None)
        if body.get("id") and not old:
            raise ValueError("Plan no encontrado")
        if old and old["revision"] != body.get("revision"):
            raise ValueError("El plan cambió en otra pestaña; recargá antes de guardar")
        plan = {"id": old["id"] if old else str(uuid.uuid4()), "name": name, "date": exam_date.isoformat(),
                "topic_ids": list(dict.fromkeys(topics)), "profile_id": profile, "daily_minutes": minutes,
                "provenance": provenance, "confirmed_at": study._now(), "program_hash": _program_hash(root),
                "revision": old["revision"] + 1 if old else 1}
        if old:
            data["items"][data["items"].index(old)] = plan
        else:
            data["items"].append(plan)
        atomic_json(root / PLANS, data)
    return plan


def agenda(root, repo, plan, today=None):
    today = today or date.today()
    if plan["program_hash"] != _program_hash(root):
        return {"valid": False, "days": [], "notice": "El programa cambió: reconfirmá el alcance."}
    catalog = study.learning_catalog(root, repo, plan["profile_id"])
    if "error" in catalog:
        raise ValueError(catalog["error"])
    cells = [c for c in catalog["cells"] if c["topic_id"] in plan["topic_ids"]]
    priority = {"En reparación": 0, "Con ayuda": 1, "Condiciones no registradas": 1, "No comprobado": 2}
    cells.sort(key=lambda c: (priority.get(c["state"], 3), c["due_at"], c["topic_id"], c["skill_id"]))
    end = date.fromisoformat(plan["date"])
    horizon = config(root)["planning"]["horizon_days"]
    count = min(horizon, max(0, (end - today).days + 1))
    minutes = next(p["minutes"] for p in catalog["profiles"] if p["id"] == plan["profile_id"])
    slots = max(1, min(6, plan["daily_minutes"] // minutes))
    days, cursor = [], 0
    # Round-robin topic diversity, then revisit other operations; deterministic and local.
    ordered, remaining = [], cells[:]
    while remaining:
        seen, rest = set(), []
        for c in remaining:
            if c["topic_id"] not in seen:
                ordered.append(c); seen.add(c["topic_id"])
            else:
                rest.append(c)
        remaining = rest
    history = study.load_progress(root)["attempts"]
    for offset in range(count):
        day = today + timedelta(days=offset)
        tasks = []
        for _ in range(slots if offset < count - 1 or day != end else 1):
            if not ordered:
                break
            cell = ordered[cursor % len(ordered)]; cursor += 1
            tasks.append({**cell, "minutes": min(minutes, plan["daily_minutes"])})
        completed = sum(a.get("status") == "evaluated" and a.get("plan_id") == plan["id"] and
                        (learning.moment(a.get("answered_at")) or datetime.min.replace(tzinfo=timezone.utc)).astimezone().date() == day for a in history)
        days.append({"date": day.isoformat(), "tasks": tasks, "completed": completed, "exam_day": day == end})
    return {"valid": True, "days": days, "notice": "Agenda orientativa recalculada con tu práctica. El día del examen se propone sólo un repaso. La fecha y el alcance son confirmaciones tuyas, no datos inferidos."}


def _public_sim(root, sim):
    result = copy.deepcopy(sim)
    attempts = {a["id"]: a for a in study.load_progress(root)["attempts"]}
    result["questions"] = [study._public_attempt(attempts[q], include_key=False) for q in sim["attempt_ids"] if q in attempts]
    if sim["status"] in {"generating", "ready"}:
        result["questions"] = []  # Timer starts before revealing the paper.
    result["graded"] = sum(a.get("status") == "evaluated" for a in result["questions"])
    scores = [a.get("score") for a in result["questions"]]
    result["average"] = round(sum(scores) / len(scores), 2) if sim["status"] == "completed" and scores and all(type(s) is int for s in scores) else None
    return result


@study.public_operation
def dashboard(root, repo):
    plans = _load(root, PLANS)["items"]
    return {"plans": [{**p, "agenda": agenda(root, repo, p)} for p in plans],
            "simulations": [{k: v for k, v in s.items() if k not in {"answers", "conditions"}} for s in _load(root, SIMS)["items"]],
            "config": {k: config(root)[k] for k in ("simulation", "planning", "audio")}}


@study.public_operation
def create_simulation(root, repo, body, course_label=""):
    plan = _plan(root, str(body.get("plan_id") or ""))
    cfg = config(root)
    count = body.get("count", cfg["simulation"]["default_questions"])
    minutes = body.get("minutes", cfg["simulation"]["default_minutes"])
    if type(count) is not int or not 1 <= count <= cfg["simulation"]["max_questions"] or type(minutes) is not int or not 5 <= minutes <= 240:
        raise ValueError("Cantidad de preguntas o duración inválida")
    if body.get("confirm_cost") is not True:
        raise ValueError("Confirmá la generación con IA del simulacro")
    catalog = _catalog(root, repo)
    coverage = {t: 0 for t in plan["topic_ids"]}
    for previous in _load(root, SIMS)["items"]:
        if previous.get("plan_id") == plan["id"]:
            for slot in previous.get("blueprint", [])[:len(previous["attempt_ids"])]:
                if slot["topic_id"] in coverage:
                    coverage[slot["topic_id"]] += 1
    blueprint = []
    for index in range(count):
        topic_id = min(coverage, key=lambda t: coverage[t])
        coverage[topic_id] += 1
        blueprint.append({"topic_id": topic_id, "skill_id": catalog["skills"][index % len(catalog["skills"])]["id"]})
    sim = {"id": str(uuid.uuid4()), "repo": repo, "course": course_label or repo, "plan_id": plan["id"], "plan_snapshot": plan,
           "status": "generating", "created_at": study._now(), "count": count, "minutes": minutes,
           "attempt_ids": [], "answers": {}, "blueprint": blueprint, "revision": 1, "config_version": cfg["version"], "config_hash": learning.digest(cfg)}
    with file_lock(root / SIMS):
        data = _load(root, SIMS); data["items"].append(sim); atomic_json(root / SIMS, data)
    return _public_sim(root, sim)


def _sim(root, ident):
    value = next((s for s in _load(root, SIMS)["items"] if s["id"] == ident), None)
    if not value:
        raise ValueError("Simulacro no encontrado")
    return value


def _save_sim(root, sim):
    data = _load(root, SIMS)
    index = next(i for i, s in enumerate(data["items"]) if s["id"] == sim["id"])
    sim["revision"] += 1
    data["items"][index] = sim
    atomic_json(root / SIMS, data)


@study.public_operation
def simulation_action(root, repo, body):
    ident, action = str(body.get("id") or ""), body.get("action", "get")
    if action == "get":
        return _public_sim(root, _sim(root, ident))
    if action == "step":
        key = (str(root.resolve()), ident)
        with _jobs_guard:
            if key in _jobs:
                return {"error": "Este simulacro ya se está procesando. Esperá y recargá."}
            _jobs.add(key)
        try:
            return _step(root, repo, ident)
        finally:
            with _jobs_guard:
                _jobs.discard(key)
    with file_lock(root / SIMS):
        sim = _sim(root, ident)
        if body.get("revision") != sim["revision"]:
            raise ValueError("El simulacro cambió en otra pestaña. Recargá antes de guardar.")
        if action == "start" and sim["status"] == "ready":
            if sim["plan_snapshot"]["program_hash"] != _program_hash(root):
                raise ValueError("Cambió el programa: creá un simulacro nuevo con el alcance reconfirmado")
            sim.update(status="running", started_at=study._now())
        elif action in {"draft", "submit"} and sim["status"] == "running":
            answers = body.get("answers")
            if not isinstance(answers, dict) or any(k not in sim["attempt_ids"] or not isinstance(v, str) or len(v) > study.MAX_ANSWER for k, v in answers.items()):
                raise ValueError("Borradores inválidos")
            sim["answers"] = {q: answers.get(q, "") for q in sim["attempt_ids"]}
            if action == "submit":
                sim.update(status="grading", submitted_at=study._now(), conditions=learning.condition_data(body.get("conditions")))
                sim["elapsed_seconds"] = max(0, int((learning.moment(sim["submitted_at"]) - learning.moment(sim["started_at"])).total_seconds()))
        else:
            raise ValueError("Acción no válida para el estado del simulacro")
        _save_sim(root, sim)
    return _public_sim(root, sim)


def _step(root, repo, ident):
    sim = _sim(root, ident)
    if sim["status"] == "generating":
        if sim["config_hash"] != learning.digest(config(root)):
            raise ValueError("Cambió training.json durante la preparación. Creá un simulacro nuevo para no mezclar instrucciones.")
        _plan(root, sim["plan_id"])
        if sim["plan_snapshot"]["program_hash"] != _program_hash(root):
            raise ValueError("Cambió el programa durante la preparación del simulacro")
        slot = len(sim["attempt_ids"])
        # Recover a saved question if a request was interrupted before checkpointing.
        existing = next((a for a in study.load_progress(root)["attempts"] if a.get("simulation_id") == ident and a.get("simulation_slot") == slot), None)
        if existing:
            q = existing
        else:
            plan = sim["plan_snapshot"]
            spec = sim["blueprint"][slot]
            q = study.create_question(root, repo_id=repo, course_label=sim.get("course") or repo,
                complexity=study.load_config(root)["default_complexity"], topic_id=spec["topic_id"],
                skill_id=spec["skill_id"], profile_id=plan["profile_id"],
                time_budget=max(1, sim["minutes"] // sim["count"]), plan_id=plan["id"], simulation_id=ident, simulation_slot=slot,
                extra_instruction=config(root)["simulation"]["instruction"])
        if "error" in q:
            return q
        sim["attempt_ids"].append(q["id"])
        if len(sim["attempt_ids"]) >= sim["count"]:
            sim["status"] = "ready"
    elif sim["status"] == "grading":
        for ident_q in sim["attempt_ids"]:
            record = next(a for a in study.load_progress(root)["attempts"] if a["id"] == ident_q)
            if record.get("status") == "evaluated":
                continue
            answer = sim["answers"].get(ident_q, "").strip()
            with file_lock(root / study.PROGRESS_REL):
                history = study.load_progress(root)
                pending = next(a for a in history["attempts"] if a["id"] == ident_q)
                pending["simulation_submitted"] = True
                study._save_progress(root, history)
            if answer:
                value = study.evaluate_answer(root, attempt_id=ident_q, answer=answer,
                    conditions={**sim["conditions"], "elapsed_seconds": min(86400, sim["elapsed_seconds"])})
                if "error" in value:
                    return value
            else:
                record.update(status="evaluated", score=1, evidence_status="sufficient", answer="", answered_at=study._now(),
                    verdict="Sin responder", review="Consigna entregada en blanco. No hubo corrección IA.",
                    next_step="Intentá desarrollar el núcleo de la consigna.", conditions=sim["conditions"], simulation_submitted=True)
                study._store_attempt(root, record)
            break
        records = {a["id"]: a for a in study.load_progress(root)["attempts"]}
        if all(records[q].get("status") == "evaluated" for q in sim["attempt_ids"]):
            sim.update(status="completed", completed_at=study._now())
    else:
        raise ValueError("No hay generación o evaluación pendiente")
    with file_lock(root / SIMS):
        _save_sim(root, sim)
    return _public_sim(root, sim)


@study.public_operation
def manuscript(root, body):
    ident = str(body.get("attempt_id") or "")
    record = next((a for a in study.load_progress(root)["attempts"] if a["id"] == ident and a.get("status") == "pending"), None)
    if not record:
        raise ValueError("Seleccioná una pregunta pendiente")
    if record.get("simulation_id") and _sim(root, record["simulation_id"])["status"] != "running":
        raise ValueError("El simulacro no está abierto para responder")
    if body.get("consent") is not True:
        raise ValueError("Confirmá el envío de las imágenes a OpenAI")
    images = body.get("images")
    if not isinstance(images, list) or not 1 <= len(images) <= 4:
        raise ValueError("Adjuntá de una a cuatro fotos PNG, JPEG o WebP, en orden")
    urls, hashes, total = [], [], 0
    for image in images:
        if not isinstance(image, dict) or not isinstance(image.get("base64"), str):
            raise ValueError("Imagen inválida")
        raw = base64.b64decode(image["base64"], validate=True)
        mime = image.get("mime")
        valid = (mime == "image/png" and raw.startswith(b"\x89PNG\r\n\x1a\n")) or (mime == "image/jpeg" and raw.startswith(b"\xff\xd8\xff")) or (mime == "image/webp" and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")
        total += len(raw)
        if not valid or total > 12 * 1024 * 1024:
            raise ValueError("Formato inválido o imágenes mayores a 12 MiB en total")
        urls.append(f"data:{mime};base64,{image['base64']}")
        import hashlib
        hashes.append(hashlib.sha256(raw).hexdigest())
    cfg = config(root)
    try:
        value = call_openai_json(cfg["handwriting"]["prompt"], "Transcribí las páginas; no respondas ni completes la consigna.",
            schema_name="handwriting", schema={"type": "object", "additionalProperties": False,
                "properties": {"transcript": {"type": "string"}, "uncertainties": {"type": "array", "items": {"type": "string"}}},
                "required": ["transcript", "uncertainties"]}, images=urls, model=cfg["handwriting"].get("model") or None,
            max_output_tokens=6000, reasoning_effort="low", timeout=180)
    except RuntimeError as exc:
        return {"error": str(exc)}
    if not isinstance(value.get("transcript"), str) or not value["transcript"].strip() or len(value["transcript"]) > study.MAX_ANSWER:
        raise ValueError("La imagen no produjo una transcripción utilizable")
    # Persist provenance, not images or unreviewed answer; no answer overwrite.
    with file_lock(root / study.PROGRESS_REL):
        history = study.load_progress(root)
        current = next(a for a in history["attempts"] if a["id"] == ident)
        if current.get("status") != "pending":
            raise ValueError("La respuesta ya fue entregada; no se modifica")
        current["handwriting"] = {"image_hashes": hashes, "prompt_hash": learning.digest(cfg["handwriting"]), "version": cfg["version"], "created_at": study._now()}
        study._save_progress(root, history)
    return value


@study.public_operation
def audio_question(root, base_root, repo, body, course_label=""):
    import read_aloud
    path = str(body.get("path") or "")
    source = study._safe_file(root, path)
    if not source or source.suffix != ".md":
        raise ValueError("Documento de audio inválido")
    path = source.relative_to(root.resolve()).as_posix()
    from audio_generations import read_manifest
    generation_id=body.get("generation_id") or "legacy"
    manifest=read_manifest(base_root,repo,path,generation_id)
    part = body.get("part")
    if type(part) is not int or not 0 <= part < len(manifest["chunks"]):
        raise ValueError("Fragmento de audio inválido")
    passage = manifest["chunks"][part]
    if not isinstance(passage, str):
        raise ValueError("Caché de audio inválido")
    return study.create_question(root, repo_id=repo, course_label=course_label or repo, complexity=study.load_config(root)["default_complexity"],
        source_path=path, focus="Recuperación del fragmento escuchado", skill_id="explain", time_budget=5,
        audio_passage=passage, audio_part=part, audio_generation_id=generation_id, extra_instruction=config(root)["audio"]["instruction"])


@study.public_operation
def audio_round(root, base_root, repo, body, course_label=""):
    """One idempotent round, with a server-resolved span of the actual cached voice."""
    import read_aloud
    ident = str(uuid.UUID(str(body.get("round_id") or "")))
    source = study._safe_file(root, str(body.get("path") or ""))
    if not source or source.suffix.lower() != ".md":
        raise ValueError("Documento de audio inválido")
    path = source.relative_to(root.resolve()).as_posix()
    from audio_generations import read_manifest
    generation_id=body.get("generation_id") or "legacy"
    manifest=read_manifest(base_root,repo,path,generation_id)
    paragraphs = read_aloud.listening_paragraphs(manifest, source)
    start, end = body.get("start"), body.get("end")
    if type(start) is not int or type(end) is not int or not 0 <= start <= end < len(paragraphs):
        raise ValueError("Rango de párrafos inválido o no verificable en el audio cacheado")
    text = " ".join(" ".join(chunk.split()) for chunk in manifest["chunks"])
    passage = text.encode("utf-16-le")[paragraphs[start]["start"] * 2:paragraphs[end]["end"] * 2].decode("utf-16-le")
    if not passage.strip() or len(passage) > 40000:
        raise ValueError("El tramo no tiene texto o es demasiado extenso (máximo 40.000 caracteres)")
    meta = {"id": ident, "start": start, "end": end, "path": path, "sha256": learning.digest(passage), "generation_id":generation_id}
    # Separate lock from the history lock: grading/other practices remain available.
    with file_lock(root / ".meta" / ("audio-round-" + ident)):
        old = [a for a in study.load_progress(root)["attempts"] if a.get("audio_round", {}).get("id") == ident]
        if old:
            if any(any(a["audio_round"].get(k, "legacy" if k == "generation_id" else None) != v for k, v in meta.items()) for a in old):
                raise ValueError("La ronda ya corresponde a otro tramo")
            return {"attempts": [study._public_attempt(a, include_key=a.get("status") == "evaluated") for a in sorted(old, key=lambda a: a["audio_slot"])]}
        cfg = config(root)
        meta.update({"version": cfg["version"], "prompt_hash": learning.digest(cfg["audio"]),
                     "evaluation_instruction": cfg["audio"]["evaluation_instruction"]})
        return study.create_question(root, repo_id=repo, course_label=course_label or repo,
            complexity=study.load_config(root)["default_complexity"], source_path=path,
            focus="Comprensión oral del tramo escuchado", profile_id="oral", skill_id="explain", time_budget=2,
            audio_passage=passage, audio_round=meta, extra_instruction=cfg["audio"]["round_instruction"])
