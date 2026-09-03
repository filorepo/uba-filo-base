import sys
import unittest
from pathlib import Path


VIEWER = Path(__file__).resolve().parents[1]
if str(VIEWER) not in sys.path:
    sys.path.insert(0, str(VIEWER))

from super_guide import parse_program_topics, render_markdown  # noqa: E402


class SuperGuideTopicTests(unittest.TestCase):
    def test_parses_lettered_and_unsubdivided_units(self):
        text = """
c. Contenidos:
Unidad 1: Presocráticos
Nacimiento de la filosofía. Fuentes y problemas historiográficos.
Unidad 2: Platón
a) Menón. Reminiscencia e inmortalidad del alma.
b) Banquete. Belleza e Ideas.
d. Fuentes:
"""
        topics = parse_program_topics(text)
        self.assertEqual([topic["code"] for topic in topics], ["1", "a", "b"])
        self.assertIn("Fuentes", topics[0]["description"])
        self.assertEqual(topics[2]["unit_title"], "Platón")

    def test_parses_numbered_subtopics(self):
        text = """
c. Contenidos:
Unidad 1: Argumentación
1.1 La pregunta filosófica. Concepto y problema.
1.2 Argumentos deductivos. Validez y solidez.
d. Bibliografía obligatoria:
"""
        topics = parse_program_topics(text)
        self.assertEqual([topic["code"] for topic in topics], ["1.1", "1.2"])
        self.assertTrue(topics[1]["title"].startswith("Argumentos deductivos"))

    def test_markdown_keeps_source_links_and_verified_quote_shape(self):
        config = {"version": 3, "minimum_questions_per_topic": 10}
        topic = {
            "unit": "1",
            "unit_title": "Unidad",
            "code": "1.1",
            "title": "Tema",
            "description": "Alcance.",
            "source_paths": ["bibliografia/texto fuente.md"],
            "questions": [{"question": "¿Qué sostiene?", "scope": "Tesis central", "operations": ["explicar"]}],
            "answers": [{
                "answer": "Respuesta.",
                "sources": ["bibliografia/texto fuente.md"],
                "quotes": [{"path": "bibliografia/texto fuente.md", "quote": "Fragmento exacto"}],
            }],
        }
        rendered = render_markdown(
            course_label="Materia",
            program_path="administracion/programa/programa_2026.pdf",
            config=config,
            topics=[topic],
            generated_at="2026-09-02T00:00:00Z",
        )
        self.assertIn("# Super Guía — Materia", rendered)
        self.assertIn("../bibliografia/texto%20fuente.md", rendered)
        self.assertIn("**Cobertura:** Tesis central", rendered)
        self.assertIn("<details>", rendered)
        self.assertIn("> “Fragmento exacto”", rendered)


if __name__ == "__main__":
    unittest.main()
