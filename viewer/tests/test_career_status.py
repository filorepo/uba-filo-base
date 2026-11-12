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

    def test_curriculum_preserves_declared_status_and_reads_live_grades(self):
        import json
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "carrera").mkdir()
            (root / "carrera/plan.json").write_text(json.dumps({"groups": [{"items": [
                {"id": "logic", "status": "in_progress", "repo": "12005"},
                {"id": "choice"}, {"id": "cbc", "status": "approved"}
            ]}]}))
            grades = root / "CALIFICACIONES.md"
            grades.write_text("| Instancia | Nota |\n| --- | --- |\n| Parcial | 10/10 |\n")
            repos = {"base": {"root": root}, "12005": {"exists": True, "root": root, "label": "Lógica"}}
            group = career_status.catalog(repos)["curriculum"]["groups"][0]
            self.assertEqual((group["approved"], group["in_progress"]), (1, 1))
            self.assertTrue(group["items"][0]["available"])
            self.assertFalse(group["items"][1]["available"])
            self.assertEqual(group["items"][0]["status"], "in_progress")
            self.assertEqual(group["items"][0]["evaluations"][0]["grade"], "10/10")
            grades.write_text("| Instancia | Nota |\n| --- | --- |\n| Parcial | 8/10 |\n")
            self.assertEqual(career_status.catalog(repos)["curriculum"]["groups"][0]["items"][0]["evaluations"][0]["grade"], "8/10")

    def test_versioned_plan_structure_and_personal_declarations(self):
        data = career_status.catalog({})["curriculum"]
        self.assertEqual([g["required"] for g in data["groups"]], [6, 11, 3, 4, 6, 6, 1])
        self.assertEqual(data["groups"][0]["approved"], 7)
        active = [(g["id"], i["repo"]) for g in data["groups"] for i in g["items"] if i["status"] == "in_progress"]
        self.assertEqual(active, [("cfg-basic", "12001"), ("cfg-basic", "12005"), ("cfg-elective", "12012")])


if __name__ == "__main__":
    unittest.main()
