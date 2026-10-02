import json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import library,coursework,reading_list
class UXRepairTests(unittest.TestCase):
 def test_covers_have_exact_paths_and_attribution(self):
  rows=json.loads(Path(library.__file__).with_name('book_covers.json').read_text())['items']
  self.assertGreaterEqual(len(rows),20)
  for key,row in rows.items():
   self.assertIn('/bibliografia/',key)
   self.assertTrue(row['cover_url'].startswith('https://covers.openlibrary.org/b/id/'))
   self.assertTrue(row['cover_source'].startswith('https://openlibrary.org/works/'))
   self.assertTrue(row['title'] and row['author'])
 def test_legacy_tag_list_has_real_distribution_without_inventing_scope(self):
  with tempfile.TemporaryDirectory() as folder:
   with patch.object(reading_list,'load_store',return_value={'assignments':[{'tag_id':'segundo_parcial','path':'book.md'},{'tag_id':'segundo_parcial','path':'book.md'}]}):
    data=reading_list.catalog(Path(folder),'segundo_parcial')
    self.assertIsNone(data['manifest']);self.assertIsNone(data['coverage']['percent'])
    self.assertEqual(data['coverage']['distribution'],{'Por leer':1})
 def test_thumbnail_cannot_escape_bibliography(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);(root/'other.pdf').write_bytes(b'pdf')
   for path in ('other.pdf','../other.pdf','.meta/secret.pdf'):
    with self.assertRaises(ValueError):library.thumbnail(root,path)
 def test_class_title_prefers_topic_over_course_heading(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);(root/'cursada/teorico/2026-10-01').mkdir(parents=True)
   (root/'cursada/teorico/2026-10-01/apunte.md').write_text('# Historia Antigua de la Filosofía\n\n| Unidad | Platón: teoría de las Ideas |\n')
   (root/'cursada/README.md').write_text('| Fecha | Tipo | Contenido |\n| --- | --- | --- |\n| 2026-10-01 | teorico | [Apunte](teorico/2026-10-01/apunte.md) |\n')
   self.assertEqual(coursework.sessions(root)['items'][0]['title'],'Platón: teoría de las Ideas')
if __name__=='__main__':unittest.main()
