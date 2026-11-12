import tempfile
import unittest
from pathlib import Path
import resources

class ResourceDeleteTests(unittest.TestCase):
    def test_preview_revision_and_recoverable_deletion_of_both_formats(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'resumenes').mkdir()
            (root/'resumenes/README.md').write_text('# Recursos\n')
            md=root/'resumenes/cuadro.md';html=root/'resumenes/cuadro.html'
            md.write_text('# Cuadro\n\nContenido');html.write_text('<h1>Cuadro</h1>')
            data=resources.catalog(root);item=next(i for i in data['items'] if i['path'].endswith('.html'))
            body={'action':'remove','id':item['id'],'base_revision':data['revision'],'confirm':True,'files':item['deletion_files']}
            md.write_text('# Cuadro corregido')
            with self.assertRaises(RuntimeError):resources.remove(root,body)
            self.assertTrue(html.exists())
            item=next(i for i in resources.catalog(root)['items'] if i['path'].endswith('.html'))
            body['files']=item['deletion_files']
            result=resources.remove(root,body)
            self.assertFalse(md.exists());self.assertFalse(html.exists())
            self.assertEqual(result['items'],[])
            self.assertTrue((root/'resumenes/README.md').exists())
            self.assertEqual(len(list((root/'.meta/.backups/resources-deleted').rglob('cuadro.*'))),2)

    def test_protects_source_and_shared_fallback(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'bibliografia').mkdir();(root/'bibliografia/book.md').write_text('# Libro')
            data=resources.save(root,{'base_revision':resources.revision(root),'item':{'title':'Libro','path':'bibliografia/book.md'}})
            item=data['items'][0]
            self.assertIn('delete_error',item)
            with self.assertRaises(ValueError):resources.remove(root,{'id':item['id'],'base_revision':data['revision'],'files':[],'confirm':True})
            self.assertTrue((root/'bibliografia/book.md').exists())
