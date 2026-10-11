"""Evidence retrieval and conservative learning projections. No paid calls or writes.

Academic text stays in the subject repositories; projections never migrate old attempts.
"""
from __future__ import annotations

import hashlib
import json
import re
import threading
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

DEFAULT_CONFIG = Path(__file__).resolve().parents[1] / "prompts/learning.json"
_cache = {}
_lock = threading.Lock()
STOP = set("de la el los las un una que en por para del con como al se su y o es no sus desde sobre entre cual cuales explicar explique relacion tema unidad".split())


def digest(value):
    raw = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(raw.encode()).hexdigest()


def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFD", text.lower()) if unicodedata.category(c) != "Mn")


def words(text):
    return set(re.findall(r"[a-z0-9]{3,}", normalized(text))) - STOP


def config(root, *, overrides=None, global_config=None):
    value = dict(global_config) if global_config is not None else json.loads(DEFAULT_CONFIG.read_text(encoding="utf-8"))
    override = root / "prompts/learning.json"
    if overrides is not None or override.is_file():
        custom = overrides if overrides is not None else json.loads(override.read_text(encoding="utf-8"))
        if not isinstance(custom, dict):
            raise ValueError("prompts/learning.json debe contener un objeto JSON")
        value.update(custom)
    for name in ("generation", "evaluation", "oral_evaluation", "hint", "retry"):
        if not isinstance(value.get(name), str) or not value[name].strip():
            raise ValueError(f"Falta el prompt {name} en prompts/learning.json")
    for name in ("skills", "profiles"):
        items = value.get(name)
        if not isinstance(items, list) or not items or any(not isinstance(p, dict) or any(not isinstance(p.get(k), str) or not p[k] for k in ("id", "label", "instruction")) for p in items):
            raise ValueError(f"{name} debe definir id, label e instruction en prompts/learning.json")
        if len({p["id"] for p in items}) != len(items):
            raise ValueError(f"Identificadores duplicados en {name}")
    if any(type(p.get("minutes")) is not int or not 1 <= p["minutes"] <= 180 for p in value["profiles"]):
        raise ValueError("Cada perfil debe definir minutes entre 1 y 180")
    if type(value.get("success_score")) is not int or not 1 <= value["success_score"] <= 10:
        raise ValueError("success_score debe estar entre 1 y 10")
    if not isinstance(value.get("courses"), dict):
        raise ValueError("courses debe ser un objeto en prompts/learning.json")
    profiles = {p["id"] for p in value["profiles"]}
    for course in value["courses"].values():
        if not isinstance(course, dict) or not isinstance(course.get("profiles"), list) or not course["profiles"] or any(not isinstance(p, str) or p not in profiles for p in course["profiles"]) or course.get("default_profile") not in course["profiles"]:
            raise ValueError("Cada materia debe declarar perfiles válidos y un default_profile incluido")
    return value


def public_config(root, repo_id):
    cfg = config(root)
    course = cfg.get("courses", {}).get(repo_id, {})
    profiles = [p for p in cfg["profiles"] if p["id"] in course.get("profiles", [p["id"] for p in cfg["profiles"]])]
    return {"version": cfg["version"], "skills": cfg["skills"], "profiles": profiles,
            "default_profile": course.get("default_profile", "written"), "note": course.get("note", "")}


def topics(program_text):
    try:
        return parse_program_topics(program_text)
    except RuntimeError:
        start = re.search(r"Contenidos organizados en unidades temáticas\s*:", program_text, re.I)
        if not start:
            return []
        section = re.split(r"(?im)^.*Bibliograf[ií]a, filmograf[ií]a", program_text[start.end():], maxsplit=1)[0]
        section = re.sub(r"(?m)^(\s*)([a-z])\.\s+", r"\1\2) ", section)
        try:
            return parse_program_topics("c. Contenidos:\n" + section + "\nd. Bibliografía\n")
        except RuntimeError:
            return []


def _flatten_topic_text(text):
    text = re.sub(r"-\s*\n\s*(?=\w)", "", text)
    return re.sub(r"\s+", " ", text).strip()


def parse_program_topics(program_text):
    start = re.search(r"(?im)^\s*c\.\s+Contenidos\s*:\s*$", program_text)
    if not start:
        raise RuntimeError("No se encontró la sección de contenidos del programa.")
    tail = program_text[start.end():]
    end = re.search(r"(?im)^\s*d\.\s+(?:Fuentes|Bibliograf[ií]a)", tail)
    section = tail[:end.start()] if end else tail
    units = list(re.finditer(r"(?im)^\s*Unidad\s+(\d+)\s*:\s*([^\n]+)", section))
    result = []
    for index, match in enumerate(units):
        unit, unit_title = match.group(1), _flatten_topic_text(match.group(2))
        stop = units[index + 1].start() if index + 1 < len(units) else len(section)
        body = section[match.end():stop]
        parts = list(re.finditer(r"(?m)^\s*(\d+\.\d+)\.?\s+", body)) or list(re.finditer(r"(?m)^\s*([a-z])\)\s+", body))
        if not parts:
            parts = [None]
        for part_index, part in enumerate(parts):
            part_end = parts[part_index + 1].start() if part_index + 1 < len(parts) else len(body)
            description = _flatten_topic_text(body[part.end() if part else 0:part_end])
            if not description:
                continue
            code = part.group(1) if part else unit
            result.append({"id": f"u{unit}-{code.replace('.', '-')}" if part else f"u{unit}", "unit": unit,
                "unit_title": unit_title, "code": code, "title": description.split(". ", 1)[0].rstrip("."), "description": description})
    if not result:
        raise RuntimeError("El programa no produjo núcleos temáticos.")
    return result


def choose_topic(catalog, topic_id="", query=""):
    if topic_id:
        found = next((t for t in catalog if t["id"] == topic_id), None)
        if not found:
            raise ValueError("El tema ya no pertenece al programa vigente. Actualizá la configuración.")
        return found
    keys = words(query)
    ranked = sorted(catalog, key=lambda t: len(keys & words(t["title"] + " " + t["description"])), reverse=True)
    if ranked and keys & words(ranked[0]["title"] + " " + ranked[0]["description"]):
        return ranked[0]
    return None


def source_files(root):
    for folder in ("bibliografia", "cursada", "resumenes"):
        for p in sorted((root / folder).rglob("*.md")):
            rel = p.relative_to(root)
            if p.name.lower() == "readme.md" or any(s.startswith(".") for s in rel.parts):
                continue
            if p.resolve().is_relative_to(root.resolve()):
                yield p


def _chunks(path):
    stat = path.stat()
    key = (str(path.resolve()), stat.st_mtime_ns, stat.st_size)
    with _lock:
        cached = _cache.get(key)
    if cached is not None:
        return cached
    text = path.read_text(encoding="utf-8", errors="replace")
    chunks = []
    # Overlapping bounded windows across the WHOLE book, not just its opening.
    line = 1
    for start in range(0, len(text), 2000):
        excerpt = text[start:start + 2600]
        chunks.append((excerpt, words(excerpt), line))
        line += text[start:start + 2000].count("\n")
    result = (digest(text), chunks)
    with _lock:
        for old in [k for k in _cache if k[0] == key[0] and k != key]:
            del _cache[old]
        if len(_cache) > 400:
            _cache.clear()
        _cache[key] = result
    return result


def retrieve(root, query, preferred=(), limit=6):
    """Return local excerpts with provenance; lexical retrieval is not a coverage proof."""
    keys = words(query)
    preferred = set(preferred)
    candidates = []
    for path in source_files(root):
        rel = path.relative_to(root).as_posix()
        try:
            fingerprint, chunks = _chunks(path)
        except OSError:
            continue
        title_keys = words(rel.replace("_", " "))
        role = "bibliografia" if rel.startswith("bibliografia/") else "cursada" if rel.startswith("cursada/") else "resumen"
        bonus = 3 if role != "resumen" else 0
        for excerpt, tokens, line in chunks:
            matches = len(keys & tokens)
            if not matches and rel not in preferred:
                continue
            score = matches * 3 + len(keys & title_keys) * 4 + bonus + (12 if rel in preferred else 0)
            candidates.append((score, rel, line, excerpt, fingerprint, role))
    candidates.sort(key=lambda c: (-c[0], c[1], c[2]))
    chosen, counts, seen = [], {}, set()
    for _, rel, line, excerpt, fingerprint, role in candidates:
        if counts.get(rel, 0) >= 2 or digest(excerpt) in seen:
            continue
        counts[rel] = counts.get(rel, 0) + 1
        seen.add(digest(excerpt))
        chosen.append({"id": f"S{len(chosen) + 1}", "path": rel, "line": line,
                       "excerpt": excerpt, "sha256": fingerprint, "role": role})
        if len(chosen) == limit:
            break
    return chosen


def evidence_text(evidence):
    return "\n\n".join(f"[{e['id']}] {e['path']} · línea {e['line']} · {e['role']}\n{e['excerpt']}" for e in evidence)


def input_signature(root):
    paths = list(source_files(root))
    for folder, pattern in (("administracion/programa", "*.pdf"), ("examenes", "*.md")):
        paths.extend(p for p in (root / folder).rglob(pattern) if p.resolve().is_relative_to(root.resolve()))
    return digest([(p.relative_to(root).as_posix(), p.stat().st_size, p.stat().st_mtime_ns)
                   for p in sorted(paths) if p.is_file()])


def moment(value):
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt
    except (ValueError, TypeError):
        return None


def skill_from_operations(operations):
    text = normalized(" ".join(operations))
    for word, key in (("reconstru", "reconstruct"), ("compar", "compare"), ("objeci", "object"),
                      ("pasaje", "interpret"), ("aplic", "apply"), ("explic", "explain")):
        if word in text:
            return key
    return ""


def condition_data(raw, previous=None):
    raw = raw if isinstance(raw, dict) else {}
    old = previous or {}
    assistance = raw.get("assistance", "unknown")
    if assistance not in {"none", "sources", "hint", "answer", "unknown"}:
        raise ValueError("Condición de ayuda inválida.")
    # Client cannot erase a hint/reveal already recorded by the server.
    if old.get("hint_used"):
        assistance = "hint"
    if old.get("answer_seen"):
        assistance = "answer"
    elapsed = raw.get("elapsed_seconds")
    if elapsed is not None and (isinstance(elapsed, bool) or not isinstance(elapsed, (int, float)) or not 0 <= elapsed <= 86400):
        raise ValueError("Duración inválida.")
    confidence = raw.get("confidence")
    if confidence is not None and confidence not in (1, 2, 3, 4, 5):
        raise ValueError("Confianza inválida.")
    return {**old, "assistance": assistance, "elapsed_seconds": elapsed, "confidence": confidence}


def projection(root, catalog, attempts, profile_id="written", now=None, program_hash=""):
    cfg = config(root)
    now = now or datetime.now(timezone.utc)
    threshold = cfg["success_score"]
    cells, recommendations = [], []
    for topic in catalog:
        for skill in cfg["skills"]:
            records = [a for a in attempts if a.get("topic_id") == topic["id"] and a.get("skill_id") == skill["id"]
                       and a.get("profile_id") == profile_id and a.get("status") == "evaluated"
                       and (not program_hash or a.get("program_hash") == program_hash)]
            records.sort(key=lambda a: a.get("answered_at", ""))
            usable = [a for a in records if a.get("evidence_status") == "sufficient" and isinstance(a.get("score"), (int, float))]
            independent = [a for a in usable if a.get("conditions", {}).get("assistance") == "none"
                           and a.get("retry_kind") != "repair"]
            last_failure = max((i for i, a in enumerate(independent) if a["score"] < threshold), default=-1)
            successes = [a for a in independent[last_failure + 1:] if a["score"] >= threshold]
            label = "No comprobado"
            if usable:
                label = ("Con ayuda" if usable[-1].get("conditions", {}).get("assistance") in {"hint", "sources", "answer"}
                         else "Condiciones no registradas") if usable[-1] not in independent else "Sin ayuda" if successes else "En reparación"
            if usable and usable[-1]["score"] < threshold:
                label = "En reparación"
            distinct_days = []
            for success in successes:
                date = moment(success.get("answered_at"))
                if date and (not distinct_days or date - distinct_days[-1] >= timedelta(days=1)):
                    distinct_days.append(date)
            if label == "Sin ayuda" and len(distinct_days) >= 2:
                label = "Repetido en el tiempo"
                if any(a.get("retry_kind") == "variant" for a in successes):
                    label = "Variante resuelta"
            last = usable[-1] if usable else None
            when = moment(last.get("answered_at")) if last else None
            days = 1 if label in {"En reparación", "Con ayuda"} else max(1, len(distinct_days))
            due = when + timedelta(days=days) if when else now
            cell = {"topic_id": topic["id"], "topic": topic["title"], "skill_id": skill["id"], "skill": skill["label"],
                    "profile_id": profile_id, "state": label, "attempts": len(records), "due_at": due.isoformat(),
                    "last_score": last.get("score") if last else None}
            cells.append(cell)
            priority = (80 if label == "En reparación" else 65 if label in {"Con ayuda", "Condiciones no registradas"} else 50 if not last else 30) + min(20, max(0, (now - due).days))
            if due <= now:
                recommendations.append({**cell, "priority": priority, "parent_id": last["id"] if last else "",
                                        "reason": "Revisar una dificultad observada" if label == "En reparación" else "Comprobar sin ayuda" if label in {"Con ayuda", "Condiciones no registradas"} else "Tema/habilidad aún no comprobado" if not last else "Volver a recuperar después de un intervalo"})
    topic_order = {t["id"]: i for i, t in enumerate(catalog)}
    skill_order = {s["id"]: i for i, s in enumerate(cfg["skills"])}
    recommendations.sort(key=lambda r: (-r["priority"], topic_order[r["topic_id"]], skill_order[r["skill_id"]]))
    # Diversity: first suggestion per topic, then other skills. Never all six on one topic.
    seen, diverse, rest = set(), [], []
    for r in recommendations:
        if r["topic_id"] in seen:
            rest.append(r)
        else:
            diverse.append(r)
            seen.add(r["topic_id"])
    return {"cells": cells, "recommendations": (diverse + rest)[:12],
            "legacy_count": sum(not a.get("topic_id") or not a.get("skill_id") or not a.get("profile_id")
                                or a.get("conditions", {}).get("assistance", "unknown") == "unknown"
                                or bool(program_hash and a.get("program_hash") != program_hash) for a in attempts),
            "notice": "Evidencia orientativa de práctica, no dominio certificado ni probabilidad de aprobar. Sin ayuda es una declaración del estudiante. Las notas de versiones distintas pueden no ser comparables."}
