from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

VIEWER_DIR = Path(__file__).resolve().parents[1]
if str(VIEWER_DIR) not in sys.path:
    sys.path.insert(0, str(VIEWER_DIR))

from home import load_example_exams


class ExampleExamTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)

    def tearDown(self) -> None:
        self.temp.cleanup()

    def test_groups_markdown_and_pdf_and_ignores_metadata(self) -> None:
        folder = self.root / "examenes" / "primer_parcial"
        folder.mkdir(parents=True)
        (folder / "parcial_ejemplo.md").write_text(
            "# Parcial de ejemplo - Tema 1\n\nConsigna.", encoding="utf-8"
        )
        (folder / "parcial_ejemplo.pdf").write_bytes(b"%PDF-example")
        (self.root / "examenes" / "fechas.md").write_text("# Fechas", encoding="utf-8")
        (folder / "TEMPLATE_PARCIAL.md").write_text("# Plantilla", encoding="utf-8")

        exams = load_example_exams(self.root)

        self.assertEqual(len(exams), 1)
        self.assertEqual(exams[0]["title"], "Parcial de ejemplo - Tema 1")
        self.assertEqual(exams[0]["category"], "primer_parcial")
        self.assertEqual(
            [file["ext"] for file in exams[0]["files"]], [".md", ".pdf"]
        )

    def test_missing_exam_directory_is_empty(self) -> None:
        self.assertEqual(load_example_exams(self.root), [])


if __name__ == "__main__":
    unittest.main()
