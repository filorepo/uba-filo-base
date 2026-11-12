"""Read-only Carrera status assembled from each subject's CALIFICACIONES.md."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any


_SEPARATOR = re.compile(r"^:?-{3,}:?$")


def _cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def parse_grades(markdown: str) -> list[dict[str, str | bool]]:
    lines = markdown.splitlines()
    for index, line in enumerate(lines[:-1]):
        headers = [cell.casefold() for cell in _cells(line)]
        if "instancia" not in headers or "nota" not in headers:
            continue
        separators = _cells(lines[index + 1])
        if len(separators) != len(headers) or not all(_SEPARATOR.match(cell) for cell in separators):
            continue
        rows: list[dict[str, str | bool]] = []
        for raw in lines[index + 2 :]:
            if not raw.strip().startswith("|"):
                break
            values = _cells(raw)
            values += [""] * (len(headers) - len(values))
            row = dict(zip(headers, values))
            grade = row.get("nota", "")
            rows.append(
                {
                    "instance": row.get("instancia", ""),
                    "type": row.get("tipo", ""),
                    "date": row.get("fecha", ""),
                    "grade": grade,
                    "observations": row.get("observaciones", ""),
                    "graded": grade.casefold() not in {"", "tbd", "—", "-"},
                }
            )
        return rows
    return []


def catalog(repositories: dict[str, dict[str, Any]]) -> dict[str, Any]:
    subjects = []
    graded_count = 0
    for repo_id, info in repositories.items():
        if repo_id in {"base", "extras"} or not info.get("exists"):
            continue
        source = Path(info["root"]) / "CALIFICACIONES.md"
        if not source.is_file():
            continue
        evaluations = parse_grades(source.read_text(encoding="utf-8"))
        graded_count += sum(bool(item["graded"]) for item in evaluations)
        subjects.append(
            {
                "repo": repo_id,
                "label": info["label"],
                "path": "CALIFICACIONES.md",
                "evaluations": evaluations,
            }
        )
    result = {"subjects": subjects, "graded_count": graded_count}
    base = repositories.get("base", {})
    plan_path = Path(base.get("root", Path(__file__).resolve().parents[1])) / "carrera" / "plan.json"
    if plan_path.is_file():
        plan = json.loads(plan_path.read_text(encoding="utf-8"))
        by_repo = {subject["repo"]: subject for subject in subjects}
        for group in plan["groups"]:
            for item in group["items"]:
                item.setdefault("status", "pending")
                if item["status"] not in {"approved", "in_progress", "pending"}:
                    raise ValueError("Estado curricular inválido")
                repo = item.get("repo")
                item["available"] = bool(repo and repositories.get(repo, {}).get("exists"))
                item["evaluations"] = by_repo.get(repo, {}).get("evaluations", [])
            group["approved"] = sum(item["status"] == "approved" for item in group["items"])
            group["in_progress"] = sum(item["status"] == "in_progress" for item in group["items"])
        result["curriculum"] = plan
    return result
