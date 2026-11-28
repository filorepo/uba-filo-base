#!/usr/bin/env python3
"""Build a public catalog from committed, explicitly allowed fields. No source files or history copied."""
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

COURSES = {
    "uba-12001-historia-filo-antigua": ("12001", "Historia Antigua", "12001.jpg", {"1º parcial", "2º parcial", "Recuperatorios", "Final"}),
    "uba-12005-logica": ("12005", "Lógica", "logic-typus-logice.jpg", {"1º parcial de prácticos", "Parcial de teóricos", "2º parcial de prácticos", "Recuperatorios (los tres)", "Final"}),
    "uba-12012-fundamentos-filo": ("12012", "Fundamentos", "fundamentos-death-of-socrates.jpg", {"1º parcial (práctica, lunes)", "2º parcial (ventana teóricos/práctica)", "2º parcial (práctica, lunes)", "Final"}),
}
BASE = "uba-filo-base"
INST = "Universidad de Buenos Aires"

def read(repo, name):
    return json.loads(subprocess.check_output(["git", "-C", str(repo), "show", f"HEAD:{name}"]))

def save(root, name, obj):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def date_rows(data, titles):
    out = []
    for entry in data.get("dates", ()):
        title, kind = entry.get("title"), entry.get("kind")
        if title not in titles or kind not in {"parcial", "recuperatorio", "final"}:
            continue
        when = entry.get("date")
        if when is not None:
            if not isinstance(when, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", when):
                raise ValueError("Fecha de evaluación inválida")
            dt.date.fromisoformat(when)
        out.append({"id": f"evaluacion-{len(out)+1}", "title": title, "instance": title,
                    "date": when, "kind": kind, "status": "pendiente"})
    return out

def run(repo, name, root):
    if name not in COURSES and name != BASE:
        raise ValueError("Repositorio no autorizado")
    if root.exists() and any(root.iterdir()):
        raise ValueError("La carpeta de salida debe estar vacía")
    root.mkdir(parents=True, exist_ok=True)
    source = read(repo, "subject.json")
    if name == BASE:
        ident, label = "base", "Carrera Filosofía"
        sections = ["home", "readme"]
        data = {"schema_version": 1, "course": {"name": label, "institution": INST}}
        summary = "Paquete base de Carrera Filosofía para FILOstudio."
    else:
        ident, label, image, titles = COURSES[name]
        sections = ["home", "readme", "schedule"]
        data = {"schema_version": 1, "course": {"name": label, "institution": INST, "career": "Filosofía"},
                "dates": date_rows(source, titles)}
        save(root, ".meta/.gestor/catalog.json", {
            "schema_version": 1, "id": ident, "name": label,
            "institution": {"name": INST, "emblem_url": "/uba-logo.svg"},
            "image": {"source": "app", "path": f"/home_banners/{image}"},
            "files": {"manifest": "filo.subject.json", "data": "subject.json", "readme": "README.md"},
            "dependency": {"id": "base", "version": "1.0.0",
                           "repository_url": f"https://github.com/filorepo/{BASE}"},
        })
        summary = "Catálogo de la materia y fechas de evaluación publicadas. No incluye una biblioteca de textos ni apuntes personales."
    save(root, "filo.subject.json", {"schema_version": 1, "id": ident, "name": label,
         "institution": INST, "sections": sections, "data": "subject.json", "readme": "README.md",
         "content_format": "json-v2"})
    save(root, "subject.json", data)
    (root / "README.md").write_text(f"# {label}\n\n{summary}\n", encoding="utf-8")

if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("Uso: export-public.py CHECKOUT NOMBRE_REPO DESTINO_VACÍO")
    run(Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]))
