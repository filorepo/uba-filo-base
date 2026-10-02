import json
import tempfile
import unittest
from pathlib import Path
import annotation_store as store


class AnnotationStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / '.meta/folder/book.md.json'
        self.source = 'folder/book.md'
        self.comment = {'id':'a','type':'comment','quote':'Texto','comment':'','created':'original','extension':{'keep':True}}

    def test_read_is_lazy_migration_and_backup_is_exact(self):
        self.path.parent.mkdir(parents=True)
        raw = json.dumps({'version':1,'annotations':[self.comment]}, indent=1).replace('\n','\r\n').encode()
        self.path.write_bytes(raw)
        first = store.read(self.path,self.source,'repo')
        self.assertEqual(raw,self.path.read_bytes())
        self.assertEqual(first['annotations'][0]['group_id'],store.read(self.path,self.source,'repo')['annotations'][0]['group_id'])
        saved=store.write(self.path,self.source,first['annotations'],first['revision'],'repo')
        self.assertEqual(saved['version'],2)
        self.assertEqual(saved['annotations'][0]['created'],'original')
        self.assertEqual(saved['annotations'][0]['extension'],{'keep':True})
        backups=list((Path(self.temp.name)/'.meta/.backups').rglob('*.json'))
        self.assertEqual(len(backups),1)
        self.assertEqual(backups[0].read_bytes(),raw)

    def test_conflict_preserves_newer_save(self):
        first=store.read(self.path,self.source)
        store.write(self.path,self.source,[self.comment],first['revision'])
        raw=self.path.read_bytes()
        with self.assertRaisesRegex(RuntimeError,'annotation_conflict'):
            store.write(self.path,self.source,[],first['revision'])
        self.assertEqual(self.path.read_bytes(),raw)

    def test_invalid_or_future_data_never_becomes_empty(self):
        for raw in (b'{',b'{"version":9,"annotations":[]}',b'{"annotations":null}'):
            self.path.parent.mkdir(parents=True,exist_ok=True)
            self.path.write_bytes(raw)
            with self.assertRaises(ValueError):
                store.write(self.path,self.source,[],store.revision(self.path))
            self.assertEqual(self.path.read_bytes(),raw)

    def test_group_tags_order_pin_and_invalid_ids(self):
        a={**self.comment,'group_id':'group','tags':[' Resumen ','RESUMEN','Clase   uno'],'pinned':True}
        result=store.validate({'annotations':[a]})
        self.assertEqual(result[0]['tags'],['Resumen','Clase uno'])
        for b in ({**a,'id':'b','quote':'Otra'},{**a,'id':'b'},{**a,'order':-1},{**a,'tags':['x'*33]}):
            with self.assertRaises(ValueError):
                store.validate({'annotations':[a,b]})

    def test_large_document_and_explicit_empty_save(self):
        initial=store.read(self.path,self.source)
        rows=[{**self.comment,'id':str(i),'quote':f'Pasaje {i}'} for i in range(300)]
        saved=store.write(self.path,self.source,rows,initial['revision'])
        self.assertEqual(len(saved['annotations']),300)
        empty=store.write(self.path,self.source,[],saved['revision'])
        self.assertEqual(empty['annotations'],[])
        self.assertTrue(self.path.exists())
