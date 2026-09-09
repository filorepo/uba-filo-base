import json
import tempfile
import unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import reading_list as reading


class ReadingListTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / 'book.md').write_text('Source')

    def test_defaults_and_progress(self):
        self.assertIsNone(reading.catalog(self.root, 'segundo_parcial')['manifest'])
        for state in reading.STATES:
            reading.update(self.root, {'path':'book.md', 'state':state})
        reading.update(self.root, {'path':'book.md', 'priority':'★★★'})
        item = reading.catalog(self.root, 'final')['progress']['book.md']
        self.assertEqual(item, {'state':'Incorporado', 'priority':'★★★'})
        self.assertEqual((self.root / 'book.md').read_text(), 'Source')

    def test_reject_invalid(self):
        for body in [{'path':'../other.md','state':'Leído'}, {'path':'book.md','state':'Aprobado'}, {'path':'.meta/x','priority':'★★★'}, {'path':'book.md','priority':'whatever'}]:
            with self.assertRaises(ValueError): reading.update(self.root, body)
        with self.assertRaises(ValueError): reading.catalog(self.root, '../x')

    def test_concurrent_fields(self):
        with ThreadPoolExecutor() as pool:
            list(pool.map(lambda body: reading.update(self.root,body), [{'path':'book.md','state':'Leído'},{'path':'book.md','priority':'★'}]))
        self.assertEqual(reading.catalog(self.root,'final')['progress']['book.md'],{'state':'Leído','priority':'★'})

    def test_corrupt_data_not_overwritten(self):
        (self.root / '.meta').mkdir()
        p=self.root / '.meta/reading_progress.json'
        p.write_text('broken')
        with self.assertRaises(ValueError): reading.update(self.root,{'path':'book.md','state':'Leído'})
        self.assertEqual(p.read_text(),'broken')
