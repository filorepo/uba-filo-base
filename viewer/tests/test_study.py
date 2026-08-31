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

import study


CONFIG = {
    "version": 1,
    "complexity_levels": [
        {
            "value": 3,
            "label": "Intermedia",
            "description": "Reconstrucción",
            "instruction": "Reconstruir el argumento.",
        }
    ],
    "generation": {
        "system": "Generá una pregunta.",
        "prompt": "{course}|{complexity}|{complexity_description}|{complexity_instruction}|{focus}|{program_path}|{program}|{source_path}|{source}|{recent_questions}",
    },
    "evaluation": {
        "system": "Corregí estrictamente.",
        "rubric": ["4 mínimo", "10 excepcional"],
        "prompt": "{course}|{complexity}|{question}|{expected_points}|{ideal_answer}|{answer}|{rubric}",
    },
}


class StudyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "prompts").mkdir()
        (self.root / "prompts/study_questions.json").write_text(
            json.dumps(CONFIG), encoding="utf-8"
        )
        (self.root / "administracion/programa").mkdir(parents=True)
        (self.root / "administracion/programa/programa_2026.pdf").write_bytes(b"fake")
        (self.root / "bibliografia").mkdir()
        (self.root / "bibliografia/texto.md").write_text("Texto fuente", encoding="utf-8")

    def tearDown(self) -> None:
        self.temp.cleanup()

    @patch.object(study, "_pdf_text", return_value="Programa vigente y contenidos")
    @patch.object(study, "call_openai_json")
    def test_question_and_strict_evaluation_are_persisted(self, call, _pdf) -> None:
        call.side_effect = [
            {
                "question": "¿Cuál es la tesis?",
                "topic": "Unidad 1",
                "source_basis": "Programa",
                "expected_points": ["Tesis", "Razón"],
                "ideal_answer": "La tesis y su razón.",
            },
            {
                "score": 6,
                "verdict": "Aceptable, pero incompleta.",
                "review": "Faltó justificar.",
                "strengths": ["Identificó la tesis"],
                "omissions": ["No explicó la razón"],
                "correction": "La tesis se sostiene porque…",
            },
        ]
        question = study.create_question(
            self.root,
            repo_id="12000",
            course_label="Materia",
            complexity=3,
            source_path="bibliografia/texto.md",
            focus="solo Unidad 1",
        )
        self.assertEqual(question["focus"], "solo Unidad 1")
        self.assertNotIn("ideal_answer", question)
        evaluated = study.evaluate_answer(
            self.root, attempt_id=question["id"], answer="Esta es mi respuesta."
        )
        self.assertEqual(evaluated["score"], 6)
        saved = study.public_progress(self.root)["attempts"][0]
        self.assertEqual(saved["answer"], "Esta es mi respuesta.")
        self.assertEqual(saved["status"], "evaluated")
        self.assertEqual(saved["omissions"], ["No explicó la razón"])

    def test_sources_prefer_markdown_over_matching_pdf(self) -> None:
        (self.root / "bibliografia/texto.pdf").write_bytes(b"fake")
        paths = [item["path"] for item in study.source_catalog(self.root)]
        self.assertIn("bibliografia/texto.md", paths)
        self.assertNotIn("bibliografia/texto.pdf", paths)

    def test_bookmark_toggle_and_remove(self) -> None:
        added = study.toggle_bookmark(
            self.root, path="bibliografia/texto.md", title="Texto"
        )
        self.assertTrue(added["active"])
        self.assertEqual(study.load_bookmarks(self.root)["items"][0]["title"], "Texto")
        removed = study.remove_bookmark(self.root, path="bibliografia/texto.md")
        self.assertFalse(removed["active"])
        self.assertEqual(study.load_bookmarks(self.root)["items"], [])


if __name__ == "__main__":
    unittest.main()
