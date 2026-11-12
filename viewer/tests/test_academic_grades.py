import tempfile
import unittest
from pathlib import Path
import academic_grades as grades
import career_status

class GradesTests(unittest.TestCase):
    def test_canonical_table_preserves_context_and_shared_projection(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            source='# Calificaciones\n\nContexto que debe conservarse.\n\n| Instancia | Tipo | Fecha | Nota | Observaciones | Extra |\n| --- | --- | --- | --- | --- | --- |\n| Parcial | parcial | TBD | TBD | [Fuente](examen.md) | conservar |\n\n## Otras notas\n\nTexto posterior.\n'
            (root/'CALIFICACIONES.md').write_text(source)
            initial=grades.load(root)
            result=grades.save(root,{'base_revision':initial['revision'],'index':0,'item':{'instance':'Parcial','type':'parcial','date':'2026-11-04','grade':'8/10','observations':'[Fuente](examen.md)'}})
            text=(root/'CALIFICACIONES.md').read_text()
            self.assertIn('Mié 04/11/26',text)
            self.assertIn('| conservar |',text)
            self.assertIn('Texto posterior.',text)
            self.assertEqual(career_status.parse_grades(text)[0]['grade'],'8/10')
            with self.assertRaises(RuntimeError):grades.save(root,{'base_revision':initial['revision'],'action':'remove','index':0})
            self.assertEqual(grades.load(root),result)
            self.assertTrue(list((root/'.meta/.backups/grades').glob('*.md')))

    def test_add_configure_remove_and_invalid_grade(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);data=grades.load(root)
            data=grades.save(root,{'base_revision':data['revision'],'item':{'instance':'TP 1','type':'tp','grade':'Aprobado'}})
            self.assertEqual(data['items'][0]['grade'],'Aprobado')
            data=grades.save(root,{'action':'configure','base_revision':data['revision'],'pass_mark':6})
            self.assertEqual(data['pass_mark'],6)
            with self.assertRaises(ValueError):grades.save(root,{'base_revision':data['revision'],'item':{'instance':'Final','grade':'11'}})
            data=grades.save(root,{'action':'remove','base_revision':data['revision'],'index':0})
            self.assertEqual(data['items'],[])
