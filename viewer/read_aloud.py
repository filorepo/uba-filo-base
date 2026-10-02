"""Persistent, path-keyed OpenAI TTS cache for Markdown read-aloud."""

from __future__ import annotations

import hashlib
import html
import json
import math
import os
import re
import subprocess
import threading
from functools import lru_cache
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from storage import atomic_json, file_lock

try:
    from openai import OpenAI
except ImportError:  # The rest of the viewer remains usable without the optional TTS SDK.
    OpenAI = None  # type: ignore[assignment,misc]


CACHE_ROOT_REL = Path(".meta/read_aloud")
CONFIG_REL = Path("prompts/read_aloud.json")
MAX_CHUNK_CHARS = 3_700
DEFAULT_MODEL = "gpt-4o-mini-tts-2025-12-15"
DEFAULT_VOICE = "cedar"
DEFAULT_INSTRUCTIONS = (
    "Read the supplied text faithfully in its original language. Use a clear, natural, "
    "unhurried academic narration. Do not add, summarize, or omit content. Pronounce names, "
    "Greek terms, and technical vocabulary carefully."
)

_PART_LOCKS: dict[str, threading.Lock] = {}
_PART_LOCKS_GUARD = threading.Lock()
_ALIGNMENT_LOCK = threading.Lock()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _config(base_root: Path) -> dict[str, Any]:
    from audio_settings import read
    return read(base_root)['effective']


def _cache_dir(base_root: Path, repo_id: str, rel_path: str) -> Path:
    key = hashlib.sha256(f"{repo_id}\0{rel_path}".encode("utf-8")).hexdigest()[:24]
    return base_root / CACHE_ROOT_REL / repo_id / key


def _strip_frontmatter(text: str) -> str:
    if not text.startswith("---"):
        return text
    match = re.match(r"\A---\s*\n.*?\n---\s*(?:\n|\Z)", text, flags=re.S)
    return text[match.end() :] if match else text


def markdown_to_speech_text(markdown: str) -> str:
    """Remove Markdown presentation syntax while retaining the document's spoken content."""
    text = _strip_frontmatter((markdown or "").replace("\r\n", "\n"))
    # OCR page anchors are viewer navigation metadata, not document content.
    text = re.sub(
        r"<p\b[^>]*class=[\"'][^\"']*\bocr-page\b[^\"']*[\"'][^>]*>.*?</p>",
        "",
        text,
        flags=re.I | re.S,
    )
    text = re.sub(r"```[^\n]*\n(.*?)```", r"\1", text, flags=re.S)
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\[[^\]]*\]", r"\1", text)
    text = re.sub(r"^\s*\[[^\]]+\]:\s+\S+.*$", "", text, flags=re.M)
    text = re.sub(r"^\s{0,3}#{1,6}\s+", "", text, flags=re.M)
    text = re.sub(r"^\s{0,3}>\s?", "", text, flags=re.M)
    text = re.sub(r"^\s*[-*+]\s+", "", text, flags=re.M)
    text = re.sub(r"^\s*\d+[.)]\s+", "", text, flags=re.M)
    text = re.sub(r"^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$", "", text, flags=re.M)
    text = text.replace("|", ". ")
    text = re.sub(r"[*_~`]", "", text)
    text = re.sub(r"\\(?:text|mathrm)\{([^{}]*)\}", r"\1", text)
    replacements = {
        r"\therefore": " por lo tanto ",
        r"\rightarrow": " implica ",
        r"\Rightarrow": " implica ",
        r"\leftarrow": " se sigue de ",
        r"\leftrightarrow": " si y solo si ",
        r"\neg": " no ",
        r"\land": " y ",
        r"\lor": " o ",
    }
    for source, spoken in replacements.items():
        text = text.replace(source, spoken)
    text = re.sub(r"\\[A-Za-z]+", " ", text)
    text = text.replace("$", "")
    text = html.unescape(text)

    paragraphs: list[str] = []
    for raw in re.split(r"\n\s*\n", text):
        paragraph = re.sub(r"\s*\n\s*", " ", raw)
        paragraph = re.sub(r"\s+", " ", paragraph).strip(" -\t")
        if not paragraph or re.fullmatch(r"\d{1,4}", paragraph):
            continue
        paragraphs.append(paragraph)
    return "\n\n".join(paragraphs).strip()


def split_speech_text(text: str, limit: int = MAX_CHUNK_CHARS) -> list[str]:
    """Split at paragraphs/sentences without exceeding the Audio API character limit."""
    if limit < 100:
        raise ValueError("chunk limit too small")
    chunks: list[str] = []
    current = ""

    def push(piece: str) -> None:
        nonlocal current
        piece = piece.strip()
        if not piece:
            return
        candidate = f"{current}\n\n{piece}".strip() if current else piece
        if len(candidate) <= limit:
            current = candidate
            return
        if current:
            chunks.append(current)
            current = ""
        if len(piece) <= limit:
            current = piece
            return
        sentences = re.split(r"(?<=[.!?;:])\s+", piece)
        for sentence in sentences:
            sentence = sentence.strip()
            if not sentence:
                continue
            if len(sentence) <= limit:
                push(sentence)
                continue
            words = sentence.split()
            segment = ""
            for word in words:
                candidate_word = f"{segment} {word}".strip()
                if len(candidate_word) <= limit:
                    segment = candidate_word
                else:
                    if segment:
                        chunks.append(segment)
                    segment = word
            if segment:
                if len(segment) <= limit:
                    current = segment
                else:
                    chunks.extend(segment[i : i + limit] for i in range(0, len(segment), limit))

    for paragraph in re.split(r"\n\s*\n", text):
        push(paragraph)
    if current:
        chunks.append(current)
    return chunks


def prepare_manifest(
    base_root: Path,
    repo_id: str,
    rel_path: str,
    source: Path,
) -> dict[str, Any]:
    """Create a manifest once per repo/path; later source edits intentionally do not invalidate it."""
    with file_lock(_cache_dir(base_root, repo_id, rel_path) / "manifest.json"):
        return _prepare_manifest(base_root, repo_id, rel_path, source)


def _prepare_manifest(base_root: Path, repo_id: str, rel_path: str, source: Path) -> dict[str, Any]:
    cache_dir = _cache_dir(base_root, repo_id, rel_path)
    manifest_path = cache_dir / "manifest.json"
    if manifest_path.is_file():
        try:
            payload = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(payload, dict) and payload.get("version",1)==1 and isinstance(payload.get("chunks"), list) and payload["chunks"] and all(isinstance(c,str) and c.strip() for c in payload["chunks"]):
                return payload
        except (OSError, json.JSONDecodeError):
            pass
        return {"error": "No se pudo leer el caché de esta lectura. Se conservó sin regenerarlo; revisá su manifest.json."}

    spoken = markdown_to_speech_text(source.read_text(encoding="utf-8"))
    chunks = split_speech_text(spoken)
    if not chunks:
        return {"error": "El Markdown no contiene texto legible."}
    try:config = _config(base_root)
    except (OSError,ValueError) as exc:return {"error":str(exc)}
    payload = {
        "version": 1,
        "repo": repo_id,
        "path": rel_path,
        "created_at": _now(),
        "model": config["model"],
        "voice": config["voice"],
        "instructions": config["instructions"],
        "speed": config["speed"],
        "source_chars": len(spoken),
        "chunks": chunks,
        "paragraphs": spoken.split("\n\n"),
    }
    atomic_json(manifest_path, payload)
    return payload


@lru_cache(maxsize=512)
def _audio_duration(path: str, size: int, mtime_ns: int) -> float | None:
    """Measure existing audio only; never trigger synthesis to draw a timeline."""
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
            capture_output=True, text=True, timeout=10, check=True,
        )
        value = float(result.stdout.strip())
        return value if math.isfinite(value) and value > 0 else None
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def listening_paragraphs(payload, source=None):
    """Exact boundaries only. Legacy caches can be recovered if source text still matches.

    TTS chunk boundaries are NOT paragraph boundaries (long paragraphs span chunks).
    Never guess when the cached book differs from its current Markdown.
    """
    flatten = lambda text: " ".join(text.split())
    text = " ".join(flatten(chunk) for chunk in payload["chunks"])
    paragraphs = payload.get("paragraphs")
    if not paragraphs and source is not None:
        paragraphs = markdown_to_speech_text(source.read_text(encoding="utf-8")).split("\n\n")
    if not isinstance(paragraphs, list) or not all(isinstance(p, str) for p in paragraphs):
        return []
    paragraphs = [flatten(p) for p in paragraphs if flatten(p)]
    if " ".join(paragraphs) != text:
        # OCR edits such as 'oft en' → 'often' change spacing, not the cached
        # character sequence. Recover only those exact boundaries, without
        # ever replacing the text used as question evidence.
        if "".join("".join(p.split()) for p in paragraphs) != "".join(text.split()):
            return []
        positions, units = [], 0
        for char in text:
            width = 2 if ord(char) > 0xffff else 1
            if not char.isspace():
                positions.append((units, units + width))
            units += width
        result, used = [], 0
        for paragraph in paragraphs:
            length = len("".join(paragraph.split()))
            result.append({"start": positions[used][0], "end": positions[used + length - 1][1]})
            used += length
        return result
    # JS uses UTF-16 offsets. Keep source slicing in Python in the round endpoint.
    result, offset = [], 0
    for paragraph in paragraphs:
        length = len(paragraph.encode("utf-16-le")) // 2
        result.append({"start": offset, "end": offset + length})
        offset += length + 1
    return result


def public_manifest(payload: dict[str, Any], base_root: Path | None = None, source: Path | None = None) -> dict[str, Any]:
    if "error" in payload:
        return payload
    durations = []
    if base_root is not None:
        from audio_generations import generation_dir
        cache_dir = generation_dir(base_root, str(payload["repo"]), str(payload["path"]),payload.get("generation_id"))
        for index in range(len(payload.get("chunks") or [])):
            audio = cache_dir / f"part-{index + 1:04d}.mp3"
            if audio.is_file():
                stat = audio.stat()
                durations.append(_audio_duration(str(audio), stat.st_size, stat.st_mtime_ns))
            else:
                durations.append(None)
    return {
        "generation_id":payload.get("generation_id","legacy"),
        "config_hash":payload.get("config_hash"),
        "speech_hash":payload.get("speech_hash"),
        "source_hash":payload.get("source_hash"),
        "skipped_blocks":payload.get("skipped_blocks",[]),
        "comment_ids":payload.get("comment_ids",[]),
        "projection_hash":payload.get("projection_hash"),
        "version": payload.get("version", 1),
        "repo": payload.get("repo"),
        "path": payload.get("path"),
        "created_at": payload.get("created_at"),
        "model": payload.get("model"),
        "voice": payload.get("voice"),
        "parts": len(payload.get("chunks") or []),
        "parts_text": [str(chunk) for chunk in (payload.get("chunks") or [])],
        "source_chars": payload.get("source_chars", 0),
        "ai_generated_voice": True,
        "durations": durations,
        "paragraphs": listening_paragraphs(payload, source),
    }


def _part_lock(path: Path) -> threading.Lock:
    key = str(path)
    with _PART_LOCKS_GUARD:
        return _PART_LOCKS.setdefault(key, threading.Lock())


def generate_part(
    base_root: Path,
    repo_id: str,
    rel_path: str,
    source: Path,
    part: int,
    generation_id: str | None = None,
) -> dict[str, Any]:
    if generation_id is None:
        manifest = prepare_manifest(base_root, repo_id, rel_path, source)
    else:
        from audio_generations import read_manifest
        try:manifest=read_manifest(base_root,repo_id,rel_path,generation_id)
        except (OSError,ValueError) as exc:return {'error':str(exc)}
    if "error" in manifest:
        return manifest
    chunks = manifest.get("chunks") or []
    if part < 0 or part >= len(chunks):
        return {"error": "Fragmento de audio inválido."}
    from audio_generations import generation_dir
    cache_dir = generation_dir(base_root, repo_id, rel_path,generation_id)
    target = cache_dir / f"part-{part + 1:04d}.mp3"
    lock = _part_lock(target)
    with lock:
        if not (cache_dir / "manifest.json").is_file():return {"error":"Este audio fue eliminado; iniciá una nueva lectura."}
        if target.is_file() and target.stat().st_size==0:return {"error":"El audio almacenado está vacío; se conservó sin regenerar."}
        if not target.is_file():
            key = (os.environ.get("OPENAI_API_KEY") or "").strip()
            if not key:
                return {
                    "error": "Falta OPENAI_API_KEY en el entorno del viewer (no la pegues en el chat)."
                }
            if OpenAI is None:
                return {"error": "Falta instalar el paquete Python openai para generar la lectura."}
            import tempfile
            descriptor,name=tempfile.mkstemp(prefix='.'+target.name,suffix='.tmp',dir=target.parent)
            os.close(descriptor);tmp=Path(name)
            try:
                client = OpenAI(api_key=key, timeout=90.0, max_retries=2)
                with client.audio.speech.with_streaming_response.create(
                    model=str(manifest["model"]),
                    voice=str(manifest["voice"]),
                    input=str(chunks[part]),
                    instructions=str(manifest.get("instructions") or ""),
                    response_format="mp3",
                    speed=float(manifest.get("speed") or 1.0),
                ) as response:
                    response.stream_to_file(tmp)
                if not tmp.is_file() or tmp.stat().st_size == 0:
                    raise RuntimeError("OpenAI devolvió audio vacío.")
                with tmp.open('rb') as stream:os.fsync(stream.fileno())
                tmp.replace(target)
            except Exception as exc:  # SDK exceptions vary by transport/status.
                tmp.unlink(missing_ok=True)
                return {"error": f"No se pudo generar el audio con OpenAI: {exc}"}
    return {
        "bytes": target.read_bytes(),
        "content_type": "audio/mpeg",
        "filename": target.name,
        "cached": True,
    }


def generate_alignment(
    base_root: Path,
    repo_id: str,
    rel_path: str,
    source: Path,
    part: int,
    generation_id: str | None = None,
) -> dict[str, Any]:
    """Create and persist real word timestamps locally with MLX Whisper."""
    audio = generate_part(base_root, repo_id, rel_path, source, part, generation_id=generation_id)
    if "error" in audio:
        return audio
    from audio_generations import generation_dir
    cache_dir = generation_dir(base_root, repo_id, rel_path,generation_id)
    target = cache_dir / f"part-{part + 1:04d}.words.json"

    def read_cached() -> dict[str, Any] | None:
        if not target.is_file():
            return None
        try:
            payload = json.loads(target.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        return payload if isinstance(payload, dict) and isinstance(payload.get("words"), list) else None

    cached = read_cached()
    if cached is not None:
        return cached
    if target.exists():return {"error":"Alineación almacenada inválida; se conservó sin regenerar."}

    # MLX inference is fast on Apple Silicon but should run one fragment at a time.
    with _ALIGNMENT_LOCK:
        cached = read_cached()
        if cached is not None:
            return cached
        try:
            import mlx_whisper
        except ImportError:
            return {"error": "Falta mlx-whisper para sincronizar el texto localmente."}
        audio_path = cache_dir / f"part-{part + 1:04d}.mp3"
        try:
            result = mlx_whisper.transcribe(
                str(audio_path),
                path_or_hf_repo="mlx-community/whisper-small-mlx",
                word_timestamps=True,
                verbose=None,
            )
        except Exception as exc:
            return {"error": f"No se pudo sincronizar el audio localmente: {exc}"}
        words: list[dict[str, Any]] = []
        for segment in result.get("segments") or []:
            if not isinstance(segment, dict):
                continue
            for word in segment.get("words") or []:
                if not isinstance(word, dict):
                    continue
                text = str(word.get("word") or "").strip()
                if not text:
                    continue
                try:
                    start = float(word.get("start"))
                    end = float(word.get("end"))
                except (TypeError, ValueError):
                    continue
                words.append({"word": text, "start": start, "end": end})
        if not words:
            return {"error": "Whisper no devolvió timestamps para este fragmento."}
        payload = {
            "generation_id":generation_id or "legacy",
            "version": 1,
            "repo": repo_id,
            "path": rel_path,
            "part": part,
            "method": "mlx-whisper-small-word-timestamps",
            "created_at": _now(),
            "duration": max(word["end"] for word in words),
            "words": words,
        }
        atomic_json(target, payload)
        return payload
