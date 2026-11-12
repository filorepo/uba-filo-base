"""Canonical results must not turn ambiguous identities or old dates into grades."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import academic_grades
import home
import exams


class DisplayConsistencyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / 'tps').mkdir()
        (self.root / 'examenes').mkdir()
        self.grades = self.root / 'CALIFICACIONES.md'
        self.grades.write_text('# Calificaciones\n\n| Instancia | Tipo | Fecha | Nota | Observaciones |\n| --- | --- | --- | --- | --- |\n| TP Bloque I · consigna 1 | tp | Mié 26/08/26 | Aprobado | |\n| 2º parcial | parcial | Sáb 31/10/26 | 8/10 | |\n| Final | final | TBD | TBD | |\n')
        (self.root / 'tps/README.md').write_text('# Trabajos\n\n| Id | Enunciado | Entrega | Tema | Estado | Path |\n| --- | --- | --- | --- | --- | --- |\n| 01.1 | 2026-08-20 | 2026-08-26 | Bloque I · C1 Aporía | pendiente | consigna_01.md |\n| 01.2 | 2026-08-27 | 2026-09-02 | Bloque I · C2 Anámnesis | pendiente | consigna_02.md |\n')
        (self.root / 'examenes/fechas.md').write_text('# Fechas\n\n| Instancia | Fecha | Tipo | Estado |\n| --- | --- | --- | --- |\n| 2º parcial | 2026-10-31 | parcial | confirmada |\n| Final | TBD | final | pendiente |\n')

    def test_home_rereads_canonical_grade_without_changing_sources(self):
        before = {p: p.read_bytes() for p in self.root.rglob('*.md')}
        rows = home.load_tps(self.root)
        self.assertEqual(rows[0]['academic_result']['grade'], 'Aprobado')
        self.assertEqual(rows[0]['status'], 'pendiente')  # source stays separate
        self.assertNotIn('academic_result', rows[1])
        self.assertEqual(home.load_exams(self.root)[0]['academic_result']['grade'], '8/10')
        self.assertEqual(before, {p: p.read_bytes() for p in self.root.rglob('*.md')})
        self.grades.write_text(self.grades.read_text().replace('Aprobado', 'Desaprobado'))
        self.assertEqual(home.load_tps(self.root)[0]['academic_result']['grade'], 'Desaprobado')

    def test_unique_identity_required_never_date_only(self):
        row = {'instance': 'TP Bloque I · consigna 1', 'type': 'tp', 'grade': 'Aprobado', 'graded': True}
        self.assertIsNotNone(academic_grades.match_evaluation([row], [], 'tp', '01.1'))
        self.assertIsNone(academic_grades.match_evaluation([row, row], [], 'tp', '01.1'))
        self.assertIsNone(academic_grades.match_evaluation([row], [], 'tp', '02.1'))
        self.assertIsNone(academic_grades.match_evaluation([row], [row['instance']], 'parcial'))
        self.assertIsNone(academic_grades.match_evaluation([row], ['Misma fecha'], 'tp'))
        self.assertEqual(academic_grades.evaluation_key('2º parcial'), academic_grades.evaluation_key('Segundo parcial'))

    def test_ungraded_upcoming_default_then_undated_not_graded_exam(self):
        tags = {'tags': [{'id': 'segundo_parcial', 'label': '2º parcial', 'examen': '2º parcial'}, {'id': 'final', 'label': 'Final', 'examen': 'Final'}]}
        with patch.object(exams, 'load_store', return_value=tags), patch.object(exams.reading_list, 'catalog', return_value={}):
            catalog = exams.catalog(self.root)
        self.assertEqual(catalog['default_exam_id'], 'final')
        second = next(i for i in catalog['items'] if i['id'] == 'segundo_parcial')
        self.assertEqual(second['academic_result']['grade'], '8/10')
        self.assertFalse(next(i for i in catalog['items'] if i['id'] == 'final')['academic_result']['graded'])


if __name__ == '__main__':
    unittest.main()
