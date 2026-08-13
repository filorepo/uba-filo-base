#!/usr/bin/env python3
"""Local dynamic viewer for uba-filo-base + sibling subject repos."""

from __future__ import annotations

import argparse
import json
import mimetypes
import re
import shutil
import subprocess
import sys
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

VIEWER_DIR = Path(__file__).resolve().parent
if str(VIEWER_DIR) not in sys.path:
    sys.path.insert(0, str(VIEWER_DIR))
from home import aggregate_home, exam_soon, load_exams, load_todos, next_exam, repo_home

STATIC_DIR = VIEWER_DIR / "static"
BASE_REPO = VIEWER_DIR.parent
EDU_ROOT = BASE_REPO.parent

REPO_CATALOG: list[dict[str, str]] = [
    {"id": "base", "label": "Carrera (filo-base)", "dirname": "uba-filo-base"},
    {
        "id": "12001",
        "label": "Historia Antigua",
        "dirname": "uba-12001-historia-filo-antigua",
    },
    {"id": "12005", "label": "Lógica", "dirname": "uba-12005-logica"},
    {
        "id": "12012",
        "label": "Fundamentos",
        "dirname": "uba-12012-fundamentos-filo",
    },
]

IGNORE_NAMES = {
    ".git",
    ".gitkeep",
    "__pycache__",
    ".DS_Store",
    "node_modules",
    ".venv",
    "venv",
    "books",
    ".cursor",
    ".idea",
    "__data",
    "viewer",
}

SEARCHABLE_EXTS = {
    ".md",
    ".txt",
    ".pdf",
    ".mp4",
    ".mp3",
    ".m4a",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".json",
    ".csv",
    ".epub",
}

CONTENT_SEARCH_EXTS = {".md", ".txt"}
MAX_SEARCH_HITS = 60
MAX_CONTENT_BYTES = 400_000

TEXT_EXTENSIONS = {
    ".md",
    ".txt",
    ".json",
    ".csv",
    ".py",
    ".html",
    ".css",
    ".js",
    ".ts",
    ".yml",
    ".yaml",
    ".toml",
    ".sh",
    ".gitignore",
}


def repo_map() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for entry in REPO_CATALOG:
        root = (EDU_ROOT / entry["dirname"]).resolve()
        out[entry["id"]] = {
            "id": entry["id"],
            "label": entry["label"],
            "dirname": entry["dirname"],
            "root": root,
            "exists": root.is_dir(),
        }
    return out


def json_bytes(payload: Any, status: int = 200) -> tuple[int, bytes, str]:
    body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
    return status, body, "application/json; charset=utf-8"


def safe_resolve(repo_id: str, rel: str) -> Path | None:
    repos = repo_map()
    info = repos.get(repo_id)
    if not info or not info["exists"]:
        return None
    root: Path = info["root"]
    rel = urllib.parse.unquote(rel or "").lstrip("/")
    if rel.startswith("~") or Path(rel).is_absolute():
        return None
    candidate = (root / rel).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    return candidate


def is_tree_empty(path: Path) -> bool:
    """True if the directory has no visible files (only .gitkeep / hidden / empty dirs)."""
    try:
        entries = list(path.iterdir())
    except OSError:
        return True
    for entry in entries:
        if entry.name in IGNORE_NAMES or entry.name.startswith("."):
            continue
        if entry.is_file():
            return False
        if entry.is_dir() and not is_tree_empty(entry):
            return False
    return True


def list_tree(repo_id: str, rel: str) -> dict[str, Any]:
    path = safe_resolve(repo_id, rel)
    if path is None:
        return {"error": "repo or path not found", "repo": repo_id, "path": rel}
    if not path.exists():
        return {"error": "path does not exist", "repo": repo_id, "path": rel}
    if not path.is_dir():
        return {"error": "not a directory", "repo": repo_id, "path": rel}

    children: list[dict[str, Any]] = []
    try:
        entries = sorted(path.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except OSError as exc:
        return {"error": str(exc), "repo": repo_id, "path": rel}

    for entry in entries:
        name = entry.name
        if name in IGNORE_NAMES or name.startswith("."):
            continue
        if name == "books":
            continue
        if entry.is_dir() and is_tree_empty(entry):
            continue
        kind = "dir" if entry.is_dir() else "file"
        item: dict[str, Any] = {
            "name": name,
            "type": kind,
            "path": str(Path(rel) / name).replace("\\", "/") if rel else name,
        }
        if kind == "file":
            item["ext"] = entry.suffix.lower()
            try:
                item["size"] = entry.stat().st_size
            except OSError:
                item["size"] = None
        children.append(item)

    return {
        "repo": repo_id,
        "path": rel or "",
        "children": children,
    }


def read_text_file(repo_id: str, rel: str) -> dict[str, Any]:
    path = safe_resolve(repo_id, rel)
    if path is None or not path.is_file():
        return {"error": "file not found", "repo": repo_id, "path": rel}
    ext = path.suffix.lower()
    if ext not in TEXT_EXTENSIONS and path.name not in {
        "Makefile",
        "Dockerfile",
        "LICENSE",
        "AGENTS.md",
    }:
        if ext and ext not in TEXT_EXTENSIONS:
            return {
                "error": "not a text file; use /raw/",
                "repo": repo_id,
                "path": rel,
                "ext": ext,
            }
    try:
        text = path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        try:
            text = path.read_text(encoding="latin-1")
        except OSError as exc:
            return {"error": str(exc), "repo": repo_id, "path": rel}
    except OSError as exc:
        return {"error": str(exc), "repo": repo_id, "path": rel}

    return {
        "repo": repo_id,
        "path": rel,
        "name": path.name,
        "ext": ext,
        "size": path.stat().st_size,
        "content": text,
    }


def open_in_editor(repo_id: str, rel: str) -> dict[str, Any]:
    path = safe_resolve(repo_id, rel)
    if path is None or not path.is_file():
        return {"error": "file not found", "repo": repo_id, "path": rel}
    if path.suffix.lower() != ".md":
        return {"error": "only markdown files", "repo": repo_id, "path": rel}

    abs_path = str(path)
    attempts: list[list[str]] = [
        ["open", "-a", "Cursor", abs_path],
        ["open", "-b", "com.todesktop.230313mzl4w4u92", abs_path],
    ]
    cursor_bin = shutil.which("cursor")
    if cursor_bin:
        attempts.append([cursor_bin, "-g", abs_path])
    code_bin = shutil.which("code")
    if code_bin:
        attempts.append([code_bin, "-g", abs_path])
    attempts.append(["open", "-a", "Visual Studio Code", abs_path])

    last_err = ""
    for cmd in attempts:
        try:
            subprocess.run(cmd, check=True, capture_output=True, timeout=8)
            return {"ok": True, "editor": cmd[0], "abs": abs_path}
        except (FileNotFoundError, subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as exc:
            last_err = str(exc)
            continue
    return {
        "error": "no se pudo abrir el editor",
        "detail": last_err,
        "abs": abs_path,
        "repo": repo_id,
        "path": rel,
    }


def _snippet(text: str, query: str, radius: int = 70) -> str | None:
    lower = text.lower()
    idx = lower.find(query)
    if idx < 0:
        return None
    start = max(0, idx - radius)
    end = min(len(text), idx + len(query) + radius)
    chunk = text[start:end].replace("\n", " ").strip()
    if start > 0:
        chunk = "…" + chunk
    if end < len(text):
        chunk = chunk + "…"
    return chunk


def search_docs(query: str, repo_filter: str | None = None) -> dict[str, Any]:
    q = (query or "").strip().lower()
    if len(q) < 2:
        return {"error": "query too short", "q": query, "results": []}

    tokens = [t for t in re.split(r"\s+", q) if t]
    hits: list[dict[str, Any]] = []

    for info in repo_map().values():
        if not info["exists"]:
            continue
        if repo_filter and info["id"] != repo_filter:
            continue
        root: Path = info["root"]
        for path in root.rglob("*"):
            if not path.is_file():
                continue
            parts = set(path.parts)
            if parts & IGNORE_NAMES:
                continue
            if any(p.startswith(".") for p in path.relative_to(root).parts):
                continue
            ext = path.suffix.lower()
            if ext and ext not in SEARCHABLE_EXTS:
                continue

            rel = str(path.relative_to(root)).replace("\\", "/")
            name_l = path.name.lower()
            rel_l = rel.lower()
            score = 0
            match = "name"
            snippet = None

            if q in name_l:
                score += 100
            elif all(t in name_l for t in tokens):
                score += 80
            elif q in rel_l or all(t in rel_l for t in tokens):
                score += 50
            elif ext in CONTENT_SEARCH_EXTS:
                try:
                    if path.stat().st_size > MAX_CONTENT_BYTES:
                        continue
                    text = path.read_text(encoding="utf-8", errors="ignore")
                except OSError:
                    continue
                text_l = text.lower()
                if q in text_l or all(t in text_l for t in tokens):
                    score += 25
                    match = "content"
                    snippet = _snippet(text, tokens[0] if tokens else q)
                else:
                    continue
            else:
                continue

            hits.append(
                {
                    "repo": info["id"],
                    "repo_label": info["label"],
                    "path": rel,
                    "name": path.name,
                    "ext": ext,
                    "score": score,
                    "match": match,
                    "snippet": snippet,
                }
            )
            if len(hits) >= MAX_SEARCH_HITS * 3:
                break
        if len(hits) >= MAX_SEARCH_HITS * 3:
            break

    hits.sort(key=lambda h: (-h["score"], h["repo"], h["path"]))
    return {"q": query, "results": hits[:MAX_SEARCH_HITS]}


def parse_range(header: str | None, size: int) -> tuple[int, int] | None:
    if not header or not header.startswith("bytes="):
        return None
    spec = header[len("bytes=") :].strip()
    if "," in spec:
        spec = spec.split(",", 1)[0].strip()
    if "-" not in spec:
        return None
    start_s, end_s = spec.split("-", 1)
    try:
        if start_s == "":
            # suffix bytes: bytes=-N
            length = int(end_s)
            if length <= 0:
                return None
            start = max(0, size - length)
            end = size - 1
        else:
            start = int(start_s)
            end = int(end_s) if end_s else size - 1
    except ValueError:
        return None
    if start < 0 or end < start or start >= size:
        return None
    end = min(end, size - 1)
    return start, end


class ViewerHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def _send(
        self,
        status: int,
        body: bytes,
        content_type: str,
        extra: dict[str, str] | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _send_json(self, payload: Any, status: int = 200) -> None:
        status, body, ctype = json_bytes(payload, status)
        self._send(status, body, ctype)

    def do_HEAD(self) -> None:  # noqa: N802
        self.do_GET(head_only=True)

    def do_GET(self, head_only: bool = False) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/repos":
            repos = []
            for r in repo_map().values():
                todos = load_todos(r["root"]) if r["exists"] else []
                exams = load_exams(r["root"]) if r["exists"] else []
                nxt = next_exam(exams) if exams else None
                repos.append(
                    {
                        "id": r["id"],
                        "label": r["label"],
                        "dirname": r["dirname"],
                        "exists": r["exists"],
                        "todo_open": len(todos),
                        "exam_soon": exam_soon(exams) if exams else False,
                        "next_exam": nxt,
                    }
                )
            self._send_json({"repos": repos})
            return

        if path == "/api/home":
            repo = (qs.get("repo") or [""])[0]
            repos = repo_map()
            if repo == "base":
                payload = aggregate_home(list(repos.values()))
                self._send_json(payload)
                return
            info = repos.get(repo)
            if not info or not info["exists"]:
                self._send_json({"error": "repo not found"}, 404)
                return
            self._send_json(repo_home(info))
            return

        if path == "/api/tree":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            payload = list_tree(repo, rel)
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/file":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            payload = read_text_file(repo, rel)
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/open":
            repo = (qs.get("repo") or [""])[0]
            rel = (qs.get("path") or [""])[0]
            payload = open_in_editor(repo, rel)
            status = 200 if "error" not in payload else 404
            self._send_json(payload, status)
            return

        if path == "/api/search":
            q = (qs.get("q") or [""])[0]
            repo = (qs.get("repo") or [""])[0] or None
            payload = search_docs(q, repo)
            status = 200 if "error" not in payload else 400
            self._send_json(payload, status)
            return

        if path.startswith("/raw/"):
            self._serve_raw(path[len("/raw/") :], head_only=head_only)
            return

        self._serve_static(path)

    def _serve_raw(self, rest: str, head_only: bool = False) -> None:
        rest = urllib.parse.unquote(rest)
        parts = rest.split("/", 1)
        if len(parts) != 2 or not parts[0] or not parts[1]:
            self._send_json({"error": "usage: /raw/<repo>/<path>"}, 400)
            return
        repo_id, rel = parts[0], parts[1]
        path = safe_resolve(repo_id, rel)
        if path is None or not path.is_file():
            self._send_json({"error": "file not found"}, 404)
            return
        ctype, _ = mimetypes.guess_type(str(path))
        if not ctype:
            ctype = "application/octet-stream"
        try:
            size = path.stat().st_size
        except OSError as exc:
            self._send_json({"error": str(exc)}, 500)
            return

        disposition = (
            "inline"
            if ctype.startswith(("application/pdf", "image/", "text/", "audio/", "video/"))
            else "attachment"
        )
        range_hdr = self.headers.get("Range")
        byte_range = parse_range(range_hdr, size)

        if byte_range is not None:
            start, end = byte_range
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(length))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header(
                "Content-Disposition", f'{disposition}; filename="{path.name}"'
            )
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if head_only or self.command == "HEAD":
                return
            with path.open("rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(64 * 1024, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
            return

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(size))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Disposition", f'{disposition}; filename="{path.name}"')
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if head_only or self.command == "HEAD":
            return
        with path.open("rb") as fh:
            while True:
                chunk = fh.read(64 * 1024)
                if not chunk:
                    break
                self.wfile.write(chunk)

    def _serve_static(self, url_path: str) -> None:
        if url_path in ("", "/"):
            url_path = "/index.html"
        rel = url_path.lstrip("/")
        candidate = (STATIC_DIR / rel).resolve()
        try:
            candidate.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self._send_json({"error": "forbidden"}, 403)
            return
        if not candidate.is_file():
            index = STATIC_DIR / "index.html"
            if index.is_file():
                data = index.read_bytes()
                self._send(200, data, "text/html; charset=utf-8")
                return
            self._send_json({"error": "not found"}, 404)
            return
        ctype, _ = mimetypes.guess_type(str(candidate))
        if not ctype:
            ctype = "application/octet-stream"
        if candidate.suffix.lower() in {".html", ".css", ".js", ".md", ".txt", ".svg", ".ico"}:
            ctype = {
                ".html": "text/html; charset=utf-8",
                ".css": "text/css; charset=utf-8",
                ".js": "text/javascript; charset=utf-8",
                ".md": "text/markdown; charset=utf-8",
                ".txt": "text/plain; charset=utf-8",
                ".svg": "image/svg+xml",
                ".ico": "image/x-icon",
            }.get(candidate.suffix.lower(), ctype)
        self._send(200, candidate.read_bytes(), ctype)


def main() -> int:
    parser = argparse.ArgumentParser(description="UBA Filo local viewer")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--no-open", action="store_true", help="Do not open the browser")
    args = parser.parse_args()

    if not STATIC_DIR.is_dir():
        print(f"Missing static dir: {STATIC_DIR}", file=sys.stderr)
        return 1

    present = [r for r in repo_map().values() if r["exists"]]
    print(f"Education root: {EDU_ROOT}")
    print(f"Repos found: {len(present)}")
    for r in present:
        print(f"  - {r['id']}: {r['label']} → {r['root']}")

    class ReusableServer(ThreadingHTTPServer):
        allow_reuse_address = True

    server = ReusableServer((args.host, args.port), ViewerHandler)
    url = f"http://{args.host}:{args.port}/"
    print(f"Serving {url}")
    print("Ctrl+C to stop.")
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
