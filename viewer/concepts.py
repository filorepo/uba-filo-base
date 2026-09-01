#!/usr/bin/env python3
"""Generate viewer concept annotations for every paragraph in a Markdown document."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

try:
    import markdown
    from bs4 import BeautifulSoup, Tag
except ImportError as exc:  # pragma: no cover - actionable CLI error
    raise SystemExit(
        "Faltan dependencias: instalá `markdown` y `beautifulsoup4`."
    ) from exc

from generate import call_openai_json


DEFAULT_CONFIG_REL = "prompts/viewer_concepts.json"
TEMPLATE_CONFIG = Path(__file__).resolve().parents[1] / "templates/TEMPLATE_VIEWER_CONCEPTS.json"
SPACE_RE = re.compile(r"\s+")
CONTEXT_CHARS = 40


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def safe_source(repo_root: Path, rel_path: str) -> tuple[Path, str]:
    root = repo_root.expanduser().resolve()
    source = (root / rel_path).resolve()
    try:
        rel = source.relative_to(root).as_posix()
    except ValueError as exc:
        raise ValueError("El documento debe estar dentro del repo.") from exc
    if not source.is_file() or source.suffix.lower() != ".md":
        raise ValueError("La fuente debe ser un archivo Markdown existente.")
    return source, rel


def load_config(repo_root: Path, override: str = "") -> tuple[dict[str, Any], Path]:
    path = Path(override).expanduser() if override else repo_root / DEFAULT_CONFIG_REL
    if not path.is_file():
        path = TEMPLATE_CONFIG
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Config de conceptos inválida: {path}: {exc}") from exc
    if not isinstance(payload, dict) or not isinstance(payload.get("generation"), dict):
        raise ValueError(f"Config de conceptos inválida: {path}")
    generation = payload["generation"]
    if not str(generation.get("system") or "").strip() or not str(generation.get("prompt") or "").strip():
        raise ValueError("generation.system y generation.prompt son obligatorios.")
    return payload, path.resolve()


def clean_text(value: str) -> str:
    return SPACE_RE.sub(" ", value or "").strip()


def paragraph_id(quote: str, occurrence: int) -> str:
    raw = f"{occurrence}\0{quote}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:16]


def extract_paragraphs(text: str, min_chars: int = 2) -> list[dict[str, str]]:
    html = markdown.markdown(text, extensions=["extra", "sane_lists"])
    soup = BeautifulSoup(html, "html.parser")
    full_text = "".join(soup.strings)
    heading = "(sin sección)"
    seen_quotes: dict[str, int] = {}
    paragraphs: list[dict[str, str]] = []
    for node in soup.find_all(["h1", "h2", "h3", "h4", "h5", "h6", "p"]):
        if node.name and node.name.startswith("h"):
            heading = clean_text(node.get_text("", strip=False)) or heading
            continue
        if not isinstance(node, Tag) or "ocr-page" in (node.get("class") or []):
            continue
        # Keep internal whitespace and list-like prefixes exactly as they appear in
        # the rendered text map: annotation reanchoring is literal, not visual.
        quote = node.get_text("", strip=False).strip()
        if len(quote) < min_chars or quote.isdigit():
            continue
        seen_quotes[quote] = seen_quotes.get(quote, 0) + 1
        occurrence = seen_quotes[quote]
        offset = full_text.find(quote)
        prefix = full_text[max(0, offset - CONTEXT_CHARS):offset] if offset >= 0 else ""
        suffix = full_text[offset + len(quote):offset + len(quote) + CONTEXT_CHARS] if offset >= 0 else ""
        paragraphs.append(
            {
                "id": paragraph_id(quote, occurrence),
                "section": heading,
                "quote": quote,
                "prefix": prefix,
                "suffix": suffix,
            }
        )
    return paragraphs


def chunks(items: list[dict[str, str]], size: int) -> Iterable[list[dict[str, str]]]:
    for index in range(0, len(items), size):
        yield items[index:index + size]


def render_prompt(template: str, *, items: list[dict[str, str]], path: str, instruction: str) -> str:
    public_items = [
        {"id": item["id"], "section": item["section"], "paragraph": item["quote"]}
        for item in items
    ]
    return (
        template.replace("{{items_json}}", json.dumps(public_items, ensure_ascii=False, indent=2))
        .replace("{{document_path}}", path)
        .replace("{{instruction}}", instruction or "(sin instrucción adicional)")
    )


def schema_for(ids: list[str]) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {
            "concepts": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "string", "enum": ids},
                        "concept": {"type": "string"},
                    },
                    "required": ["id", "concept"],
                    "additionalProperties": False,
                },
            }
        },
        "required": ["concepts"],
        "additionalProperties": False,
    }


def annotation_path(repo_root: Path, rel_path: str) -> Path:
    return repo_root / ".meta" / f"{rel_path}.json"


def load_sidecar(path: Path, rel_path: str) -> dict[str, Any]:
    if not path.is_file():
        return {"version": 1, "source": rel_path, "annotations": []}
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("annotations"), list):
        raise ValueError(f"Sidecar inválido: {path}")
    return payload


def atomic_write(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(f"{path.name}.tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def checkpoint_path(repo_root: Path, rel_path: str, source_text: str, config: dict[str, Any], instruction: str) -> Path:
    fingerprint = hashlib.sha256(
        (rel_path + "\0" + source_text + "\0" + json.dumps(config, sort_keys=True) + "\0" + instruction)
        .encode("utf-8")
    ).hexdigest()[:20]
    return repo_root / ".meta" / ".concept-generation" / f"{fingerprint}.json"


def generate_concepts(
    repo_root: Path,
    rel_path: str,
    config: dict[str, Any],
    *,
    instruction: str = "",
    replace: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    source, rel = safe_source(repo_root, rel_path)
    source_text = source.read_text(encoding="utf-8")
    paragraphs = extract_paragraphs(
        source_text,
        int(config.get("min_paragraph_chars") or 2),
    )
    sidecar_path = annotation_path(repo_root, rel)
    sidecar = load_sidecar(sidecar_path, rel)
    existing = [item for item in sidecar["annotations"] if isinstance(item, dict)]
    existing_quotes = {
        str(item.get("source_quote") or item.get("quote") or "")
        for item in existing
        if item.get("type") == "concept"
    }
    pending = paragraphs if replace else [item for item in paragraphs if item["quote"] not in existing_quotes]
    summary: dict[str, Any] = {
        "document": rel,
        "paragraphs": len(paragraphs),
        "existing_concepts": len(existing_quotes),
        "pending": len(pending),
        "sidecar": str(sidecar_path),
    }
    if dry_run or not pending:
        summary["written"] = 0
        return summary

    batch_size = max(1, min(30, int(config.get("batch_size") or 10)))
    generation = config["generation"]
    checkpoint = checkpoint_path(repo_root, rel, source_text, config, instruction)
    concepts_by_id: dict[str, str] = {}
    if checkpoint.is_file():
        cached = json.loads(checkpoint.read_text(encoding="utf-8"))
        if isinstance(cached, dict) and isinstance(cached.get("concepts"), dict):
            concepts_by_id = {
                str(key): str(value)
                for key, value in cached["concepts"].items()
                if isinstance(value, str) and value.strip()
            }
    remaining = [item for item in pending if item["id"] not in concepts_by_id]
    for batch_number, batch in enumerate(chunks(remaining, batch_size), start=1):
        ids = [item["id"] for item in batch]
        user = render_prompt(
            str(generation["prompt"]),
            items=batch,
            path=rel,
            instruction=instruction,
        )
        result = call_openai_json(
            str(generation["system"]),
            user,
            schema_name="viewer_paragraph_concepts",
            schema=schema_for(ids),
            timeout=int(config.get("timeout_seconds") or 240),
            max_output_tokens=int(config.get("max_output_tokens") or 5000),
            reasoning_effort=str(config.get("reasoning_effort") or "low"),
        )
        rows = result.get("concepts")
        if not isinstance(rows, list):
            raise RuntimeError(f"El lote {batch_number} no devolvió concepts.")
        batch_result = {
            str(row.get("id")): clean_text(str(row.get("concept") or ""))
            for row in rows
            if isinstance(row, dict) and str(row.get("id")) in ids
        }
        missing = [ident for ident in ids if not batch_result.get(ident)]
        if missing:
            raise RuntimeError(f"El lote {batch_number} omitió {len(missing)} conceptos.")
        concepts_by_id.update(batch_result)
        atomic_write(checkpoint, {"version": 1, "source": rel, "concepts": concepts_by_id})
        print(f"Lote {batch_number}: {len(batch)} conceptos generados", file=sys.stderr)

    timestamp = now_iso()
    target_quotes = {item["quote"] for item in pending}
    preserved = [
        item for item in existing
        if not (replace and item.get("type") == "concept" and item.get("quote") in target_quotes)
    ]
    generated = []
    for item in pending:
        generated.append(
            {
                "id": str(uuid.uuid4()),
                "type": "concept",
                "quote": item["quote"],
                "source_quote": item["quote"],
                "prefix": item["prefix"],
                "suffix": item["suffix"],
                "created": timestamp,
                "updated": timestamp,
                "concept": concepts_by_id[item["id"]],
            }
        )
    payload = {"version": 1, "source": rel, "annotations": preserved + generated}
    atomic_write(sidecar_path, payload)
    if checkpoint.is_file():
        checkpoint.unlink()
        try:
            checkpoint.parent.rmdir()
        except OSError:
            pass
    summary["written"] = len(generated)
    summary["total_annotations"] = len(payload["annotations"])
    return summary


def parser() -> argparse.ArgumentParser:
    cli = argparse.ArgumentParser(
        description="Genera conceptos para cada párrafo Markdown y los persiste como anotaciones del viewer."
    )
    cli.add_argument("path", help="Ruta relativa del Markdown dentro del repo")
    cli.add_argument("--repo-root", default=".", help="Raíz del repo de la materia")
    cli.add_argument("--config", default="", help="JSON alternativo; default prompts/viewer_concepts.json")
    cli.add_argument("--instruction", default="", help="Criterio adicional para esta ejecución")
    cli.add_argument("--replace", action="store_true", help="Regenera conceptos existentes para los párrafos")
    cli.add_argument("--dry-run", action="store_true", help="Cuenta párrafos sin llamar a OpenAI ni escribir")
    return cli


def main() -> int:
    args = parser().parse_args()
    repo_root = Path(args.repo_root).expanduser().resolve()
    try:
        config, config_path = load_config(repo_root, args.config)
        result = generate_concepts(
            repo_root,
            args.path,
            config,
            instruction=args.instruction,
            replace=args.replace,
            dry_run=args.dry_run,
        )
    except (OSError, ValueError, RuntimeError, json.JSONDecodeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    result["config"] = str(config_path)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
