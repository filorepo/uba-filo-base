"""Atomic local persistence and per-file transactions for the threaded viewer."""
from __future__ import annotations

import json
import os
import tempfile
import threading
from functools import wraps
from pathlib import Path

_locks: dict[str, threading.RLock] = {}
_guard = threading.Lock()


def file_lock(path: Path):
    with _guard:
        return _locks.setdefault(str(path.resolve()), threading.RLock())


def locked_repo_file(relative: Path):
    def decorate(function):
        @wraps(function)
        def call(repo_root, *args, **kwargs):
            with file_lock(repo_root / relative):
                return function(repo_root, *args, **kwargs)
        return call
    return decorate


def atomic_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    temporary = Path(name)
    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        if path.exists():
            temporary.chmod(path.stat().st_mode & 0o777)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def atomic_text(path: Path, text: str) -> None:
    atomic_bytes(path, text.encode("utf-8"))


def atomic_json(path: Path, payload) -> None:
    atomic_text(path, json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
