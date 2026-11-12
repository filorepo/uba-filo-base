import sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import coursework

class CourseworkViewTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name)
  self.rows={'items':[{'stable_id':i,'id':i,'status':'Pendiente'} for i in ('a','b','c')],'note':'source'}
  self.mock=patch.object(coursework,'_derived_tps',side_effect=lambda root:dict(self.rows,items=[dict(i) for i in self.rows['items']]))
  self.mock.start();self.addCleanup(self.mock.stop)
  for path in ('tps/README.md','tps/entrega.md','tps/enunciado.pdf','CALIFICACIONES.md'):
   file=self.root/path;file.parent.mkdir(exist_ok=True);file.write_bytes(b'original')
 def save(self,action,**kwargs):
  return coursework.update_view(self.root,dict(action=action,base_revision=coursework.tps(self.root)['revision'],**kwargs))
 def test_order_hide_restore_preserves_sources(self):
  before={p:p.read_bytes() for p in self.root.rglob('*') if p.is_file()}
  self.assertEqual([r['stable_id'] for r in self.save('reorder',ids=['c','a','b'])['items']],['c','a','b'])
  hidden=self.save('hide',id='a',confirm=True);self.assertEqual([r['stable_id'] for r in hidden['hidden_items']],['a'])
  self.assertEqual([r['stable_id'] for r in self.save('restore',id='a')['items']],['c','a','b'])
  for p,content in before.items():self.assertEqual(p.read_bytes(),content)
  self.assertTrue(list((self.root/'.meta/.backups/coursework_view').glob('*.json')))
 def test_invalid_and_conflicting_requests_write_nothing(self):
  revision=coursework.tps(self.root)['revision']
  for kwargs in [dict(action='reorder',ids=['a','a','b']),dict(action='hide',id='a'),dict(action='restore',id='a')]:
   with self.assertRaises(ValueError):coursework.update_view(self.root,dict(base_revision=revision,**kwargs))
  self.assertFalse((self.root/coursework.VIEW).exists())
  self.rows['items'][0]['status']='Nuevo estado'
  with self.assertRaises(RuntimeError):coursework.update_view(self.root,dict(base_revision=revision,action='hide',id='a',confirm=True))
 def test_concurrent_update_only_one_wins(self):
  body=dict(action='hide',id='a',confirm=True,base_revision=coursework.tps(self.root)['revision'])
  def save(_):
   try:coursework.update_view(self.root,body);return 'saved'
   except RuntimeError:return 'conflict'
  with ThreadPoolExecutor(2) as pool:self.assertCountEqual(list(pool.map(save,range(2))),['saved','conflict'])
 def test_corrupt_preferences_preserved(self):
  p=self.root/coursework.VIEW;p.parent.mkdir();p.write_text('{broken')
  with self.assertRaises(ValueError):coursework.tps(self.root)
  self.assertEqual(p.read_text(),'{broken')
if __name__=='__main__':unittest.main()
