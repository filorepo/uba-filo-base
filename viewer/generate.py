"""Selection → course prompt → OpenAI → markdown (viewer generate button)."""

from __future__ import annotations

import json
import hashlib
from concept_maps import validate_map, MAP_SCHEMA
from media import source_references, resolve_output
import os
import re
import ssl
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

PROMPTS_REL = "prompts/viewer_generate.json"
SELECTION_PLACEHOLDER = "{{selection}}"
SOURCE_PLACEHOLDER = "{{source}}"
MAX_ITEMS = 12
MAX_SELECTION = 24_000
MAX_SOURCE_BYTES = 2_500_000
OPENAI_URL = "https://api.openai.com/v1/responses"
DEFAULT_MODEL = os.environ.get("SK_LLM_MODEL") or os.environ.get(
    "VIEWER_LLM_MODEL", "gpt-5-mini"
)

SYSTEM = (
    "Sos tutor de una materia de Filosofía (FI UBA). Respondé en Markdown claro y fiel "
    "al pasaje, aprovechando párrafos, subtítulos, listas o tablas cuando mejoren la lectura. "
    "Las fórmulas usan KaTeX ($...$ o $$...$$); nunca dejes comandos TeX sueltos. "
    "No agregues un encabezado que repita el nombre de la acción ni fences alrededor de toda la respuesta. "
    "Si el mensaje trae 'Documento abierto', usá autor, obra y sección de ahí; "
    "no inventes edición, páginas ni referencias. "
    "En traducciones conservá la estructura Markdown del original. "
    "No inventes URLs de imágenes externas."
)

ATX_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
BOLD_ONLY_RE = re.compile(r"^\*\*(.+?)\*\*\s*$")
RESUMEN_TITLE_RE = re.compile(r"^##\s+Resumen\s+[—–\-]\s+(.+)$", re.M)
CHROME_HEADINGS = {
    "el pasaje",
    "pasaje",
    "nota",
    "comentario",
    "respuesta",
    "análisis",
    "analisis",
    "observación",
    "observacion",
    "observación sobre el pasaje",
    "observacion sobre el pasaje",
    "explicar el pasaje",
    "explicación",
    "explicacion",
}


def _slug(value: str) -> str:
    out = []
    for ch in value.strip().lower():
        if ch.isalnum() or ch in "-_":
            out.append(ch)
        elif ch in " \t":
            out.append("-")
    slug = "".join(out).strip("-")
    while "--" in slug:
        slug = slug.replace("--", "-")
    return slug


def generation_policy(repo_root, *, overrides=None, global_config=None):
    base = Path(__file__).resolve().parents[1] / "prompts/comment_generation.json"
    policy = dict(global_config) if global_config is not None else json.loads(base.read_text(encoding="utf-8"))
    if not isinstance(policy,dict): raise ValueError("Política de generación inválida")
    override = repo_root / "prompts/comment_generation.json"
    if overrides is not None or (override.resolve() != base.resolve() and override.is_file()):
        custom=overrides if overrides is not None else json.loads(override.read_text(encoding="utf-8"))
        if not isinstance(custom,dict): raise ValueError("Política de generación inválida")
        policy.update(custom)  # Keys replace; items replace only additional actions.
    if not isinstance(policy,dict) or policy.get('version')!=1 or any(not isinstance(policy.get(key),str) or not policy[key].strip() for key in ('system','concepts')):
        raise ValueError('Política de generación inválida o versión no compatible')
    if not isinstance(policy.get('items'),list): raise ValueError('Acciones adicionales inválidas')
    seen=set()
    for item in policy['items']:
        if not isinstance(item,dict) or any(not isinstance(item.get(key),str) or not item[key].strip() for key in ('id','title','prompt')) or item['id'] in seen or _slug(item['id'])!=item['id'] or item.get('group') not in ('Entender','Relacionar','Organizar','Practicar'):
            raise ValueError('Acción adicional inválida o duplicada')
        seen.add(item['id'])
    return policy


def action_group(ident):
    return "Relacionar" if ident in {"contrapunto","comparar","reconstruir_argumento"} else "Organizar" if ident in {"mapa_conceptual","resumen_seccion"} else "Practicar" if ident=="comprobar_comprension" else "Entender"


def load_prompt_items(repo_root: Path) -> list[dict[str, str]]:
    path = repo_root / PROMPTS_REL
    if not path.is_file():
        return []
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    if not isinstance(payload, dict):
        return []
    raw = payload.get("items")
    if not isinstance(raw, list):
        return []

    items: list[dict[str, str]] = []
    seen: set[str] = set()
    for entry in raw:
        if not isinstance(entry, dict):
            continue
        title = str(entry.get("title") or "").strip()
        prompt = str(entry.get("prompt") or "").strip()
        ident = _slug(str(entry.get("id") or title))
        if not title or not prompt or not ident or ident in seen:
            continue
        seen.add(ident)
        items.append({"id": ident, "title": title, "prompt": prompt})
        if len(items) >= MAX_ITEMS:
            break
    policy=generation_policy(repo_root)
    for entry in policy.get("items", []):
        if len(items)>=MAX_ITEMS: break
        if entry.get("id") in seen: continue
        if not entry.get("id") or not entry.get("title") or not entry.get("prompt"): raise ValueError("Acción adicional inválida")
        items.append(dict(entry)); seen.add(entry["id"])
    for item in items: item["group"]=item.get("group") or action_group(item["id"])
    return items


def public_prompt_items(repo_root: Path) -> list[dict[str, str]]:
    return [{"id": it["id"], "title": it["title"], "group":it["group"]} for it in load_prompt_items(repo_root)]


def _humanize_slug(slug: str) -> str:
    return re.sub(r"[_-]+", " ", slug or "").strip().title()


def _is_chrome_heading(text: str, menu_title: str = "") -> bool:
    t = re.sub(r"\s+", " ", (text or "").strip().rstrip(".:")).lower()
    if not t:
        return True
    if menu_title and t == menu_title.strip().rstrip(".:").lower():
        return True
    if t in CHROME_HEADINGS:
        return True
    if t.startswith("observaci") and "pasaje" in t:
        return True
    return False


def demote_headings(text: str, menu_title: str = "") -> str:
    """Drop redundant action titles while preserving useful Markdown headings."""
    lines = (text or "").splitlines()
    out: list[str] = []
    leading = True
    for line in lines:
        stripped = line.strip()
        atx = ATX_RE.match(stripped)
        bold = BOLD_ONLY_RE.match(stripped)
        title = atx.group(2).strip() if atx else (bold.group(1).strip() if bold else None)
        if leading:
            if not stripped:
                continue
            if title and _is_chrome_heading(title, menu_title):
                continue
            leading = False
        if atx:
            heading = atx.group(2).strip()
            if _is_chrome_heading(heading, menu_title):
                continue
            out.append(line)
            continue
        out.append(line)
    return "\n".join(out).strip()


def remove_simplify_selection_echo(text: str, selection: str, item_id: str) -> str:
    """Keep the rewrite, but remove prompt scaffolding echoed by Simplificar."""
    if item_id != "simplificar":
        return text
    marker = re.compile(r"(?im)^\s*(?:#{1,6}\s*)?Texto seleccionado\s*:?\s*$")
    match = marker.search(text or "")
    if not match:
        return text
    tail = (text[match.end():] or "").strip()
    selected = (selection or "").strip()
    if selected and selected not in tail and not re.search(
        r"(?im)^\s*(?:#{1,6}\s*)?Contexto del documento abierto\s*:", tail
    ):
        return text
    return text[: match.start()].rstrip()


def compose_user_prompt(
    template: str, selection: str, source_block: str = ""
) -> str:
    selection = selection.strip()
    if SELECTION_PLACEHOLDER in template:
        user = template.replace(SELECTION_PLACEHOLDER, selection)
    else:
        user = (
            f"{template.rstrip()}\n\n"
            "---\n"
            "Texto seleccionado:\n\n"
            f"{selection}"
        )
    block = (source_block or "").strip()
    if SOURCE_PLACEHOLDER in user:
        user = user.replace(SOURCE_PLACEHOLDER, block or "(sin datos de documento)")
    elif block:
        user = f"{user.rstrip()}\n\n---\n{block}"
    return user


def _safe_repo_file(repo_root: Path, rel: str) -> Path | None:
    rel = (rel or "").replace("\\", "/").lstrip("/")
    if not rel or rel.startswith("~") or Path(rel).is_absolute():
        return None
    parts: list[str] = []
    for part in Path(rel).parts:
        if part in ("", "."):
            continue
        if part == "..":
            return None
        parts.append(part)
    if not parts:
        return None
    root = repo_root.resolve()
    candidate = (root.joinpath(*parts)).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    if not candidate.is_file():
        return None
    return candidate


def path_meta(rel: str) -> dict[str, str]:
    rel_norm = (rel or "").replace("\\", "/").strip("/")
    meta: dict[str, str] = {"path": rel_norm}
    stem = Path(rel_norm).stem
    if stem:
        meta["work"] = _humanize_slug(stem)
    parts = [p for p in rel_norm.split("/") if p]
    if "externos" in parts:
        i = parts.index("externos")
        if i + 1 < len(parts):
            meta["author"] = _humanize_slug(parts[i + 1])
    if parts[:1] == ["resumenes"] and len(parts) >= 2:
        meta["kind"] = "resumen"
        meta["work"] = _humanize_slug(parts[1])
    elif parts[:1] == ["cursada"] and len(parts) >= 3:
        meta["kind"] = "apunte"
        meta["class_kind"] = parts[1].replace("-", " ")
        meta["date"] = parts[2]
    for part in parts:
        m = re.match(r"^unidad_(\d+)$", part)
        if m:
            meta["unit"] = f"Unidad {m.group(1)}"
    return meta


def _plain(line: str) -> str:
    s = re.sub(r"<[^>]+>", "", line)
    s = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", s)
    s = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", s)
    s = re.sub(r"\[([^\]]+)\]\[[^\]]*\]", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def _title_from_text(text: str) -> tuple[str | None, str | None]:
    head = text[:12_000]
    resumen = RESUMEN_TITLE_RE.search(head)
    title = resumen.group(1).strip() if resumen else None
    fuente = None
    for raw in head.splitlines()[:50]:
        line = _plain(raw)
        if line.lower().startswith("fuente:"):
            fuente = line
            break
    if not title:
        for raw in head.splitlines()[:90]:
            m = ATX_RE.match(raw.strip())
            if not m:
                continue
            cand = _plain(m.group(2))
            if len(cand) > 3 and not cand.isdigit():
                title = cand
                break
    return title, fuente


SKIP_NEAR_HEADINGS = {
    "autotest",
    "comentario / dudas",
    "contenido",
    "frase-síntesis (examen)",
    "frase-sintesis (examen)",
    "índice",
    "indice",
    "índice general",
    "indice general",
    "objetivo",
    "prioridad para aprobar",
    "recorrido",
    "sumario",
    "una página para el examen",
}


def _norm_heading(text: str) -> str:
    t = re.sub(r"[\u2010-\u2015\u2212]", "-", (text or ""))
    return re.sub(r"\s+", " ", t).strip().rstrip(".:").lower()


def _is_skip_heading(text: str) -> bool:
    t = _norm_heading(text)
    if t in SKIP_NEAR_HEADINGS:
        return True
    if t.startswith("indice") or t.startswith("índice"):
        return True
    return False


def _find_selection_idx(text: str, selection: str) -> int:
    snippet = re.sub(r"\s+", " ", selection).strip()
    if len(snippet) < 12:
        return -1
    n_chars = len(text)
    for n in (96, 64, 40, 24):
        needle = snippet[:n].rstrip()
        if len(needle) < 12:
            continue
        hits: list[int] = []
        start = 0
        while True:
            i = text.find(needle, start)
            if i < 0:
                break
            hits.append(i)
            start = i + max(1, len(needle) // 2)
        if not hits:
            i = text.find(selection[:n])
            if i >= 0:
                hits = [i]
        if not hits:
            continue
        if len(hits) == 1:
            return hits[0]
        body = [i for i in hits if 0.08 * n_chars <= i <= 0.92 * n_chars]
        return (body or hits)[0]
    return -1


def _heading_before(text: str, selection: str) -> str | None:
    idx = _find_selection_idx(text, selection)
    if idx < 0:
        return None
    last = None
    for raw in text[:idx].splitlines():
        m = ATX_RE.match(raw.strip())
        if not m:
            continue
        cand = _plain(m.group(2))
        if len(cand) <= 2 or cand.isdigit() or _is_skip_heading(cand):
            continue
        last = cand
    return last


def build_source(
    repo_root: Path,
    rel_path: str,
    selection: str,
    course_label: str = "",
) -> dict[str, str]:
    rel = (rel_path or "").replace("\\", "/").strip("/")
    meta = path_meta(rel) if rel else {}
    title = None
    fuente = None
    section = None
    path = _safe_repo_file(repo_root, rel) if rel else None
    if path and path.suffix.lower() == ".md":
        try:
            size = path.stat().st_size
            if 0 < size <= MAX_SOURCE_BYTES:
                text = path.read_text(encoding="utf-8", errors="replace")
                title, fuente = _title_from_text(text)
                section = _heading_before(text, selection)
                if section and title:
                    sec_n = _norm_heading(section)
                    tit_n = _norm_heading(title)
                    if sec_n == tit_n or tit_n in sec_n:
                        section = None
        except OSError:
            pass

    lines = ["Documento abierto (datos del archivo; no inventes edición ni páginas si no figuran acá ni en el pasaje):"]
    if course_label:
        lines.append(f"- Materia: {course_label}")
    if rel:
        lines.append(f"- Ruta: {rel}")
    if meta.get("kind") == "apunte":
        kind = meta.get("class_kind") or ""
        date = meta.get("date") or ""
        bits = " · ".join(p for p in (kind, date) if p)
        if bits:
            lines.append(f"- Clase: {bits}")
    if meta.get("unit"):
        lines.append(f"- {meta['unit']}")
    if meta.get("author"):
        lines.append(f"- Autor: {meta['author']}")
    if title:
        lines.append(f"- Título: {title}")
    elif meta.get("work"):
        lines.append(f"- Obra (archivo): {meta['work']}")
    if fuente:
        lines.append(f"- {fuente}")
    if section:
        lines.append(f"- Sección cercana al pasaje: {section}")

    label_parts = [
        p
        for p in (
            meta.get("author"),
            title or meta.get("work"),
            section,
        )
        if p
    ]
    label = " · ".join(label_parts)
    block = "\n".join(lines) if rel or course_label else ""
    return {"block": block, "label": label}


def _strip_fences(text: str) -> str:
    raw = (text or "").strip()
    if not raw.startswith("```"):
        return raw
    lines = raw.splitlines()
    if lines and lines[0].startswith("```"):
        lines = lines[1:]
    if lines and lines[-1].strip() == "```":
        lines = lines[:-1]
    return "\n".join(lines).strip()


def _output_text(data: dict[str, Any]) -> str:
    text = data.get("output_text")
    if isinstance(text, str) and text.strip():
        return text
    parts: list[str] = []
    for item in data.get("output", []) or []:
        if not isinstance(item, dict):
            continue
        for part in item.get("content", []) or []:
            if isinstance(part, dict) and part.get("type") == "output_text":
                parts.append(str(part.get("text") or ""))
    return "".join(parts)


def _call_openai(system: str, user: str, timeout: int = 180) -> str:
    key = (os.environ.get("OPENAI_API_KEY") or "").strip()
    if not key:
        raise RuntimeError(
            "Falta OPENAI_API_KEY en el entorno del viewer (no la pegues en el chat)."
        )
    payload = {
        "model": DEFAULT_MODEL,
        "input": [
            {"role": "system", "content": [{"type": "input_text", "text": system}]},
            {"role": "user", "content": [{"type": "input_text", "text": user}]},
        ],
    }
    body = json.dumps(payload).encode("utf-8")
    req = Request(
        OPENAI_URL,
        data=body,
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        ctx = ssl.create_default_context()
        with urlopen(req, timeout=timeout, context=ctx) as resp:
            data = json.load(resp)
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", "ignore")[:800]
        raise RuntimeError(f"OpenAI API error {exc.code}: {detail}") from exc
    except URLError as exc:
        raise RuntimeError(f"No se pudo llamar a OpenAI: {exc}") from exc
    except TimeoutError as exc:
        raise RuntimeError("OpenAI tardó demasiado.") from exc

    if not isinstance(data, dict):
        raise RuntimeError("OpenAI devolvió un payload inesperado.")
    text = _strip_fences(_output_text(data))
    if not text:
        raise RuntimeError("OpenAI no devolvió texto.")
    return text


def call_openai_json(
    system: str,
    user: str,
    *,
    schema_name: str,
    schema: dict[str, Any],
    timeout: int = 180,
    max_output_tokens: int | None = None,
    reasoning_effort: str | None = None,
    images: list[str] | None = None,
    model: str | None = None,
) -> dict[str, Any]:
    """Call Responses API with strict Structured Outputs and return the JSON object."""
    key = (os.environ.get("OPENAI_API_KEY") or "").strip()
    if not key:
        raise RuntimeError(
            "Falta OPENAI_API_KEY en el entorno del viewer (no la pegues en el chat)."
        )
    payload = {
        "model": DEFAULT_MODEL,
        "input": [
            {"role": "system", "content": [{"type": "input_text", "text": system}]},
            {"role": "user", "content": [{"type": "input_text", "text": user}]},
        ],
        "text": {
            "format": {
                "type": "json_schema",
                "name": _slug(schema_name) or "viewer_output",
                "strict": True,
                "schema": schema,
            }
        },
    }
    if max_output_tokens is not None:
        payload["max_output_tokens"] = max_output_tokens
    if images:
        payload["input"][1]["content"].extend({"type": "input_image", "image_url": image, "detail": "high"} for image in images)
        payload["store"] = False
    if model:
        payload["model"] = model
    if reasoning_effort:
        payload["reasoning"] = {"effort": reasoning_effort}
    body = json.dumps(payload).encode("utf-8")
    req = Request(
        OPENAI_URL,
        data=body,
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        ctx = ssl.create_default_context()
        with urlopen(req, timeout=timeout, context=ctx) as resp:
            data = json.load(resp)
    except HTTPError as exc:
        if images:
            raise RuntimeError(f"OpenAI no pudo transcribir la imagen (HTTP {exc.code}). Revisá formato, modelo y credencial en el servidor.") from exc
        detail = exc.read().decode("utf-8", "ignore")[:800]
        raise RuntimeError(f"OpenAI API error {exc.code}: {detail}") from exc
    except URLError as exc:
        raise RuntimeError(f"No se pudo llamar a OpenAI: {exc}") from exc
    except TimeoutError as exc:
        raise RuntimeError("OpenAI tardó demasiado.") from exc

    if not isinstance(data, dict):
        raise RuntimeError("OpenAI devolvió un payload inesperado.")
    raw = _strip_fences(_output_text(data))
    if not raw:
        raise RuntimeError("OpenAI no devolvió JSON.")
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise RuntimeError("OpenAI devolvió JSON inválido.") from exc
    if not isinstance(parsed, dict):
        raise RuntimeError("OpenAI devolvió una estructura inesperada.")
    return parsed


def generate_markdown(
    repo_root: Path,
    item_id: str,
    selection: str,
    rel_path: str = "",
    course_label: str = "",
) -> dict[str, Any]:
    selection = (selection or "").strip()
    if not selection:
        return {"error": "no hay texto seleccionado"}
    if len(selection) > MAX_SELECTION:
        return {
            "error": f"la selección supera {MAX_SELECTION} caracteres",
        }
    try:
        items = load_prompt_items(repo_root)
        chosen = next((it for it in items if it["id"] == item_id), None)
        if chosen is None:
            return {"error": "prompt no encontrado"}
        source = build_source(repo_root, rel_path, selection, course_label)
        user = compose_user_prompt(chosen["prompt"], selection, source.get("block") or "")
        policy=generation_policy(repo_root)
        source_file=_safe_repo_file(repo_root,rel_path) if rel_path else None
        references=source_references(selection)
        if source_file and source_file.suffix.lower()==".md" and source_file.stat().st_size<=MAX_SOURCE_BYTES:
            references=source_references(selection+"\n"+source_file.read_text(encoding="utf-8"))
        user += "\n\nReferencias suministradas (procedencia del documento; no certifican licencia):\n"+json.dumps(references,ensure_ascii=False)
        user=user.replace("{{verified_media}}",json.dumps(references,ensure_ascii=False))
        system=SYSTEM+"\n"+str(policy["system"])
    except (OSError,ValueError) as exc:
        return {"error":str(exc)}
    concept_map=None
    try:
        if chosen["id"]=="mapa_conceptual":
            generated=call_openai_json(system,user,schema_name="selection_concept_map",schema=MAP_SCHEMA)
            raw=generated["markdown"]; concept_map=validate_map(generated["concept_map"])
        else: raw = _call_openai(system, user)
        markdown = raw.strip() if chosen["id"] == "traducir" else demote_headings(raw, chosen["title"])
        markdown = remove_simplify_selection_echo(markdown, selection, chosen["id"])
        markdown=resolve_output(markdown,references)
    except (RuntimeError, ValueError, KeyError) as exc:
        return {"error": str(exc)}
    out: dict[str, Any] = {
        "id": chosen["id"],
        "title": chosen["title"],
        "markdown": markdown,
        "prompt_version": policy.get("version",1),
        "source_hash":hashlib.sha256(selection.encode()).hexdigest(),
        "config_hash":hashlib.sha256(json.dumps([policy,chosen],ensure_ascii=False,sort_keys=True).encode()).hexdigest(),
        "concept_map":concept_map,
    }
    if source.get("label"):
        out["source_label"] = source["label"]
    return out
