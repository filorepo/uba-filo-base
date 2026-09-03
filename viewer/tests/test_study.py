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
    "default_complexity": 3,
    "exam_calibration": ["Dos operaciones articuladas"],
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
        "prompt": "{course}|{complexity}|{complexity_description}|{complexity_instruction}|{focus}|{program_path}|{program}|{source_path}|{source}|{example_exam_paths}|{example_exams}|{exam_calibration}|{recent_questions}",
    },
    "oral": {
        "transcription_model": "gpt-4o-transcribe",
        "transcription_prompt": "Preservá términos técnicos.",
        "evaluation_instruction": "No penalices errores plausibles de transcripción automática.",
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
        (self.root / "examenes/primer_parcial").mkdir(parents=True)
        (self.root / "examenes/primer_parcial/modelo.md").write_text(
            "# Parcial real\n\nComente el pasaje y establezca dos distinciones.", encoding="utf-8"
        )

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
        self.assertEqual(question["example_exam_paths"], ["examenes/primer_parcial/modelo.md"])
        self.assertNotIn("ideal_answer", question)
        generation_prompt = call.call_args_list[0].args[1]
        self.assertIn("Comente el pasaje", generation_prompt)
        self.assertIn("examenes/primer_parcial/modelo.md", generation_prompt)
        self.assertIn("Dos operaciones articuladas", generation_prompt)
        evaluated = study.evaluate_answer(
            self.root, attempt_id=question["id"], answer="Esta es mi respuesta."
        )
        self.assertEqual(evaluated["score"], 6)
        self.assertNotIn(
            "Criterio obligatorio para esta respuesta oral transcripta",
            call.call_args_list[1].args[1],
        )
        saved = study.public_progress(self.root)["attempts"][0]
        self.assertEqual(saved["answer"], "Esta es mi respuesta.")
        self.assertEqual(saved["status"], "evaluated")
        self.assertEqual(saved["omissions"], ["No explicó la razón"])

    def test_sources_prefer_markdown_over_matching_pdf(self) -> None:
        (self.root / "bibliografia/texto.pdf").write_bytes(b"fake")
        paths = [item["path"] for item in study.source_catalog(self.root)]
        self.assertIn("bibliografia/texto.md", paths)
        self.assertNotIn("bibliografia/texto.pdf", paths)

    def test_config_exposes_configured_default_complexity(self) -> None:
        self.assertEqual(study.public_config(self.root)["default_complexity"], 3)

    def test_example_exam_context_ignores_dates_and_templates(self) -> None:
        (self.root / "examenes/fechas.md").write_text("# Fechas", encoding="utf-8")
        (self.root / "examenes/primer_parcial/TEMPLATE_X.md").write_text(
            "# Plantilla", encoding="utf-8"
        )
        paths, text = study._example_exam_context(self.root)
        self.assertEqual(paths, ["examenes/primer_parcial/modelo.md"])
        self.assertIn("Comente el pasaje", text)
        self.assertNotIn("Plantilla", text)

    def test_bookmark_toggle_and_remove(self) -> None:
        added = study.toggle_bookmark(
            self.root, path="bibliografia/texto.md", title="Texto"
        )
        self.assertTrue(added["active"])
        self.assertEqual(study.load_bookmarks(self.root)["items"][0]["title"], "Texto")
        removed = study.remove_bookmark(self.root, path="bibliografia/texto.md")
        self.assertFalse(removed["active"])
        self.assertEqual(study.load_bookmarks(self.root)["items"], [])

    @patch.object(study, "transcribe_oral_answer", return_value="Respuesta oral transcripta.")
    @patch.object(study, "call_openai_json")
    def test_super_guide_oral_answer_uses_default_level_and_progress(self, call, transcribe) -> None:
        (self.root / ".meta").mkdir(exist_ok=True)
        (self.root / ".meta/super_guia.json").write_text(
            json.dumps(
                {
                    "program_path": "administracion/programa/programa_2026.pdf",
                    "example_exam_paths": ["examenes/primer_parcial/modelo.md"],
                    "topics": {
                        "u1-a": {
                            "code": "a",
                            "title": "Tema",
                            "questions": [
                                {
                                    "question": "¿Cómo se reconstruye la tesis?",
                                    "scope": "Tesis y argumento",
                                    "operations": ["reconstruir", "fundamentar"],
                                }
                            ],
                            "answers": [
                                {
                                    "answer": "Respuesta ideal de la guía.",
                                    "sources": ["bibliografia/texto.md"],
                                }
                            ],
                        }
                    },
                }
            ),
            encoding="utf-8",
        )
        call.return_value = {
            "score": 7,
            "verdict": "Buena.",
            "review": "Respuesta correcta pero breve.",
            "strengths": ["Reconstrucción"],
            "omissions": ["Mayor desarrollo"],
            "correction": "Respuesta modelo.",
        }
        result = study.evaluate_super_guide_oral(
            self.root,
            repo_id="12000",
            course_label="Materia",
            question_text="¿Cómo se reconstruye la tesis?",
            audio_base64="YXVkaW8=",
            mime_type="audio/webm;codecs=opus",
        )
        self.assertEqual(result["score"], 7)
        self.assertEqual(result["transcript"], "Respuesta oral transcripta.")
        transcribe.assert_called_once()
        evaluation_prompt = call.call_args.args[1]
        self.assertIn("Criterio obligatorio para esta respuesta oral transcripta", evaluation_prompt)
        self.assertIn("No penalices errores plausibles de transcripción automática", evaluation_prompt)
        saved = study.public_progress(self.root)["attempts"][0]
        self.assertEqual(saved["complexity"], 3)
        self.assertEqual(saved["complexity_label"], "Intermedia")
        self.assertEqual(saved["origin"], "super_guia")
        self.assertEqual(saved["answer_mode"], "oral")
        self.assertEqual(saved["source_path"], "super_guia/README.md")
        self.assertEqual(saved["answer"], "Respuesta oral transcripta.")


if __name__ == "__main__":
    unittest.main()
