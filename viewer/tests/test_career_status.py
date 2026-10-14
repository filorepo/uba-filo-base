import tempfile
import unittest
from pathlib import Path

import career_status


class CareerStatusTests(unittest.TestCase):
    def test_parses_known_and_pending_grades(self):
        rows = career_status.parse_grades(
            "| Instancia | Tipo | Fecha | Nota | Observaciones |\n"
            "| --- | --- | --- | --- | --- |\n"
            "| Primer parcial | parcial | Lun 28/09/26 | 9/10 | Informada |\n"
            "| Segundo parcial | parcial | TBD | TBD | Pendiente |\n"
        )
        self.assertEqual(rows[0]["grade"], "9/10")
        self.assertTrue(rows[0]["graded"])
        self.assertFalse(rows[1]["graded"])

    def test_catalog_ignores_base_and_uses_subject_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "CALIFICACIONES.md").write_text(
                "| Instancia | Nota |\n| --- | --- |\n| Primer parcial | 9/10 |\n",
                encoding="utf-8",
            )
            data = career_status.catalog(
                {
                    "base": {"exists": True, "root": root, "label": "Carrera"},
                    "12012": {"exists": True, "root": root, "label": "Fundamentos"},
                }
            )
        self.assertEqual(data["graded_count"], 1)
        self.assertEqual(data["subjects"][0]["repo"], "12012")


if __name__ == "__main__":
    unittest.main()
