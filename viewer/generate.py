"""Selection → course prompt → OpenAI → markdown (viewer generate button)."""

from __future__ import annotations

import json
import os
import ssl
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

PROMPTS_REL = "prompts/viewer_generate.json"
SELECTION_PLACEHOLDER = "{{selection}}"
MAX_ITEMS = 5
MAX_SELECTION = 24_000
OPENAI_URL = "https://api.openai.com/v1/responses"
DEFAULT_MODEL = os.environ.get("SK_LLM_MODEL") or os.environ.get(
    "VIEWER_LLM_MODEL", "gpt-5-mini"
)

SYSTEM = (
    "Sos tutor de una materia de Filosofía (FI UBA). "
    "Respondé SIEMPRE en Markdown rico, listo para leer en pantalla: "
    "títulos `##` / `###`, **negrita** en términos clave, listas, y tablas cuando hay una distinción. "
    "Fórmulas en KaTeX ($...$ / $$...$$). "
    "Sin preámbulo ('acá va el resumen'), sin fences ``` alrededor de todo el texto, sin mermaid."
)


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
    return items


def public_prompt_items(repo_root: Path) -> list[dict[str, str]]:
    return [{"id": it["id"], "title": it["title"]} for it in load_prompt_items(repo_root)]


def compose_user_prompt(template: str, selection: str) -> str:
    selection = selection.strip()
    if SELECTION_PLACEHOLDER in template:
        return template.replace(SELECTION_PLACEHOLDER, selection)
    return (
        f"{template.rstrip()}\n\n"
        "---\n"
        "Texto seleccionado:\n\n"
        f"{selection}"
    )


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


def generate_markdown(repo_root: Path, item_id: str, selection: str) -> dict[str, Any]:
    selection = (selection or "").strip()
    if not selection:
        return {"error": "no hay texto seleccionado"}
    if len(selection) > MAX_SELECTION:
        return {
            "error": f"la selección supera {MAX_SELECTION} caracteres",
        }
    items = load_prompt_items(repo_root)
    chosen = next((it for it in items if it["id"] == item_id), None)
    if chosen is None:
        return {"error": "prompt no encontrado"}
    user = compose_user_prompt(chosen["prompt"], selection)
    try:
        markdown = _call_openai(SYSTEM, user)
    except RuntimeError as exc:
        return {"error": str(exc)}
    return {
        "id": chosen["id"],
        "title": chosen["title"],
        "markdown": markdown,
    }
