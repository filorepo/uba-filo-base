from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


VIEWER_DIR = Path(__file__).resolve().parents[1]
if str(VIEWER_DIR) not in sys.path:
    sys.path.insert(0, str(VIEWER_DIR))

import concepts


CONFIG = {
    "batch_size": 2,
    "generation": {
        "system": "Tutor",
        "prompt": "Documento {{document_path}}. {{instruction}}\n{{items_json}}",
    },
}


class ConceptGenerationTests(unittest.TestCase):
    def test_extracts_paragraphs_and_ignores_ocr_page_markers(self) -> None:
        source = """
<p class="ocr-page"><strong>1</strong></p>

## Sección

Primer **concepto** con  doble espacio.

1) Segundo párrafo literal.
"""
        rows = concepts.extract_paragraphs(source)

        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["section"], "Sección")
        self.assertEqual(rows[0]["quote"], "Primer concepto con  doble espacio.")
        self.assertEqual(rows[1]["quote"], "1) Segundo párrafo literal.")

    def test_dry_run_does_not_write_or_call_openai(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "texto.md").write_text("Un párrafo.", encoding="utf-8")
            with patch.object(concepts, "call_openai_json") as api:
                result = concepts.generate_concepts(
                    root, "texto.md", CONFIG, dry_run=True
                )

            self.assertEqual(result["pending"], 1)
            self.assertFalse((root / ".meta/texto.md.json").exists())
            api.assert_not_called()

    def test_generation_preserves_other_annotations_and_skips_existing_quote(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "texto.md").write_text(
                "## Tema\n\nPárrafo uno.\n\nPárrafo dos.", encoding="utf-8"
            )
            sidecar = root / ".meta/texto.md.json"
            sidecar.parent.mkdir()
            sidecar.write_text(
                json.dumps(
                    {
                        "version": 1,
                        "source": "texto.md",
                        "annotations": [
                            {"id": "h1", "type": "highlight", "quote": "Párrafo uno."},
                            {
                                "id": "c1",
                                "type": "concept",
                                "quote": "Párrafo reanclado parcialmente",
                                "source_quote": "Párrafo uno.",
                                "concept": "Ya existe.",
                            },
                        ],
                    }
                ),
                encoding="utf-8",
            )

            def fake_call(_system: str, _user: str, **kwargs: object) -> dict[str, object]:
                schema = kwargs["schema"]
                ids = schema["properties"]["concepts"]["required"]
                return {
                    "concepts": {ident: "Concepto generado." for ident in ids}
                }

            with patch.object(concepts, "call_openai_json", side_effect=fake_call):
                result = concepts.generate_concepts(root, "texto.md", CONFIG)

            saved = json.loads(sidecar.read_text(encoding="utf-8"))
            self.assertEqual(result["written"], 1)
            self.assertEqual(len(saved["annotations"]), 3)
            self.assertEqual(saved["annotations"][0]["type"], "highlight")
            self.assertEqual(saved["annotations"][1]["concept"], "Ya existe.")
            self.assertEqual(saved["annotations"][2]["quote"], "Párrafo dos.")
            self.assertEqual(saved["annotations"][2]["source_quote"], "Párrafo dos.")
            self.assertFalse((root / ".meta/.concept-generation").exists())

    def test_replace_uses_source_quote_for_reanchored_concepts(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "texto.md").write_text("Párrafo completo.", encoding="utf-8")
            sidecar = root / ".meta/texto.md.json"
            sidecar.parent.mkdir()
            sidecar.write_text(
                json.dumps(
                    {
                        "version": 1,
                        "source": "texto.md",
                        "annotations": [
                            {
                                "id": "old",
                                "type": "concept",
                                "quote": "Párrafo",
                                "source_quote": "Párrafo completo.",
                                "concept": "Concepto anterior.",
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )

            def fake_call(_system: str, _user: str, **kwargs: object) -> dict[str, object]:
                ids = kwargs["schema"]["properties"]["concepts"]["required"]
                return {"concepts": {ident: "Concepto nuevo." for ident in ids}}

            with patch.object(concepts, "call_openai_json", side_effect=fake_call):
                concepts.generate_concepts(root, "texto.md", CONFIG, replace=True)

            saved = json.loads(sidecar.read_text(encoding="utf-8"))
            generated = [item for item in saved["annotations"] if item["type"] == "concept"]
            self.assertEqual(len(generated), 1)
            self.assertEqual(generated[0]["concept"], "Concepto nuevo.")


if __name__ == "__main__":
    unittest.main()
