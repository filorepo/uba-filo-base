#!/usr/bin/env python3
"""Read-only repository health inventory. Never calls AI or modifies study files."""
from __future__ import annotations

import argparse
import json
import os
import re
from collections import Counter
from pathlib import Path
from urllib.parse import unquote, urlsplit

SKIP = {".git", ".venv", "node_modules", "__pycache__", ".pytest_cache", ".playwright-cli", "__data", "output"}
LINK = re.compile(r"!?\[[^\]\n]*\]\(\s*(<[^>]+>|(?:[^\s()]|\([^()]*\))+)(?:\s+[\"'][^\n]*?[\"'])?\s*\)")


def local_targets(text: str):
    """Inline Markdown links/images only; leave external URLs and anchors alone."""
    fence = None
    for number, line in enumerate(text.splitlines(), 1):
        marker = re.match(r"\s*(`{3,}|~{3,})", line)
        if marker:
            token = marker[1]
            if fence is None:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence):
                fence = None
            continue
        if fence:
            continue
        line = re.sub(r"(`+).*?\1", "", line)
        for match in LINK.finditer(line):
            target = re.sub(r"\\([_() *\[\]])", r"\1", match[1].strip("<>"))
            # Logical notation such as [x/d](x) is not a document link.
            if "$" in target or "\\" in target or not ("/" in target or Path(target.split("#")[0]).suffix):
                continue
            try:
                url = urlsplit(target)
            except ValueError:
                continue
            if url.scheme or url.netloc or not url.path or url.path.startswith("/"):
                continue
            yield number, unquote(url.path)


def audit(root: Path):
    counts = Counter()
    broken, invalid_json, orphan_annotations, exam_pairs, large_markdown = [], [], [], [], []
    links = 0
    for directory, folders, files in os.walk(root):
        folders[:] = sorted(name for name in folders if name not in SKIP and name != "read_aloud")
        for name in sorted(files):
            if name.startswith(".env") or name == ".DS_Store":
                continue
            path = Path(directory) / name
            relative = path.relative_to(root)
            counts[path.suffix.lower() or "(no extension)"] += 1
            if path.suffix == ".md" and ".meta" not in relative.parts:
                if path.stat().st_size > 400_000:
                    large_markdown.append(str(relative))
                text = path.read_text(encoding="utf-8", errors="replace")
                for line, target in ([] if "templates" in relative.parts else local_targets(text)):
                    links += 1
                    if not (path.parent / target).exists():
                        broken.append({"file":str(relative), "line":line, "target":target})
                if relative.parts[0] == "examenes" and len(relative.parts) > 2 and name not in {"README.md","fechas.md"} and not name.startswith("TEMPLATE_"):
                    if not path.with_suffix(".pdf").is_file():
                        exam_pairs.append(str(relative))
            if path.suffix == ".json" and (".meta" in relative.parts or "prompts" in relative.parts):
                try:
                    json.loads(path.read_text(encoding="utf-8"))
                except (ValueError, OSError) as error:
                    invalid_json.append({"file":str(relative), "error":str(error)})
                if relative.parts[0] == ".meta" and name.endswith(".md.json"):
                    source = Path(*relative.parts[1:]).with_suffix("")
                    if not (root / source).is_file():
                        orphan_annotations.append(str(relative))
    return {"repo":root.name, "files":dict(sorted(counts.items())), "local_links_checked":links,
            "broken_links":broken, "invalid_json":invalid_json, "orphan_annotations":orphan_annotations,
            "example_exams_without_pdf":exam_pairs, "markdown_over_400kb":large_markdown}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", nargs="*", type=Path)
    parser.add_argument("--json", action="store_true", help="Print every finding, including source line numbers")
    args = parser.parse_args()
    roots = args.roots or sorted(Path(__file__).resolve().parents[2].glob("uba-*"))
    results = [audit(root.resolve()) for root in roots if root.is_dir()]
    if args.json:
        print(json.dumps(results, ensure_ascii=False, indent=2))
    else:
        for result in results:
            print(f"{result['repo']}: {sum(result['files'].values())} files, {result['files'].get('.md',0)} MD, {result['local_links_checked']} local links")
            for key in ("broken_links", "invalid_json", "orphan_annotations", "example_exams_without_pdf", "markdown_over_400kb"):
                print(f"  {key}: {len(result[key])}")
            for item in result["broken_links"][:5]:
                print(f"    {item['file']}:{item['line']} -> {item['target']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
