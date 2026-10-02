from __future__ import annotations

import io
import sys
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


VIEWER_DIR = Path(__file__).resolve().parents[1]
if str(VIEWER_DIR) not in sys.path:
    sys.path.insert(0, str(VIEWER_DIR))

import serve
import home


class AnnotationTests(unittest.TestCase):
    def test_annotation_request_accepts_concept_rich_payload(self) -> None:
        body = json.dumps({"annotations": [{"concept": "x" * 700_000}]}).encode()
        handler = SimpleNamespace(
            headers={"Content-Length": str(len(body))},
            rfile=io.BytesIO(body),
        )

        payload, error = serve.ViewerHandler._read_json_body(handler)

        self.assertIsNone(error)
        self.assertEqual(len(payload["annotations"][0]["concept"]), 700_000)

    def test_concept_annotation_is_preserved(self) -> None:
        cleaned = serve._clean_annotation(
            {
                "id": "concept-1",
                "type": "concept",
                "quote": "La sustancia es sujeto.",
                "source_quote": "La **sustancia** es sujeto.",
                "prefix": "Aristóteles: ",
                "suffix": " Por eso...",
                "concept": "**Sustancia**: aquello que no se predica de otra cosa.",
                "created": "2026-08-30T12:00:00Z",
                "updated": "2026-08-30T12:00:00Z",
            }
        )

        self.assertIsNotNone(cleaned)
        self.assertEqual(cleaned["type"], "concept")
        self.assertEqual(cleaned["source_quote"], "La **sustancia** es sujeto.")
        self.assertEqual(
            cleaned["concept"],
            "**Sustancia**: aquello que no se predica de otra cosa.",
        )

    def test_empty_concept_is_rejected(self) -> None:
        cleaned = serve._clean_annotation(
            {
                "id": "concept-empty",
                "type": "concept",
                "quote": "Texto seleccionado",
                "concept": "   ",
            }
        )

        self.assertIsNone(cleaned)

    def test_existing_annotation_types_remain_compatible(self) -> None:
        highlight = serve._clean_annotation(
            {"id": "highlight-1", "type": "highlight", "quote": "Texto"}
        )
        comment = serve._clean_annotation(
            {
                "id": "comment-1",
                "type": "comment",
                "quote": "Texto",
                "comment": "Nota",
            }
        )

        self.assertEqual(highlight["type"], "highlight")
        self.assertEqual(comment["comment"], "Nota")

    def test_concept_only_document_appears_in_home_annotations(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir).resolve()
            (root / "texto.md").write_text("Una tesis", encoding="utf-8")
            sidecar = root / ".meta/texto.md.json"
            sidecar.parent.mkdir()
            sidecar.write_text(
                json.dumps(
                    {
                        "annotations": [
                            {
                                "id": "concept-1",
                                "type": "concept",
                                "quote": "Una tesis",
                                "concept": "Una explicación",
                            }
                        ]
                    }
                ),
                encoding="utf-8",
            )

            books = home.load_annotated_books(
                root,
                {"id": "test", "label": "Materia de prueba"},
            )

        self.assertEqual(len(books), 1)
        self.assertEqual(books[0]["concepts"], 1)
        self.assertEqual(books[0]["comments"], 0)

    def test_save_annotations_persists_concept_sidecar(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir).resolve()
            (root / "nota.md").write_text("Texto seleccionado", encoding="utf-8")
            repos = {
                "test": {
                    "id": "test",
                    "label": "Materia de prueba",
                    "root": root,
                    "exists": True,
                }
            }
            with patch.object(serve, "repo_map", return_value=repos):
                saved = serve.save_annotations(
                    "test",
                    "nota.md",
                    {
                        "base_revision": serve.load_annotations("test", "nota.md")["revision"],
                        "annotations": [
                            {
                                "id": "concept-1",
                                "type": "concept",
                                "quote": "Texto seleccionado",
                                "concept": "**Definición** conceptual",
                            }
                        ]
                    },
                )

            payload = json.loads(
                (root / ".meta/nota.md.json").read_text(encoding="utf-8")
            )

        self.assertNotIn("error", saved)
        self.assertEqual(saved["annotations"][0]["concept"], "**Definición** conceptual")
        self.assertEqual(payload["annotations"][0]["type"], "concept")


if __name__ == "__main__":
    unittest.main()
