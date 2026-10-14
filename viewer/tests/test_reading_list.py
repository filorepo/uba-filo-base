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
        self.assertEqual(item, {'state':'Omitido', 'priority':'★★★'})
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

    def test_advancement_weights_read_states_and_omits_omitted(self):
        for name in ('read.md', 'started.md', 'later.md', 'omitted.md'):
            (self.root / name).write_text('palabra ' * 200, encoding='utf-8')
        manifest = {'items': [{'path': name} for name in ('read.md', 'started.md', 'later.md', 'omitted.md')]}
        progress = {
            'read.md': {'state': 'Incorporado'},
            'started.md': {'state': 'Iniciado'},
            'later.md': {'state': 'Por leer'},
            'omitted.md': {'state': 'Omitido'},
        }
        result = reading.advancement(self.root, manifest, progress)
        self.assertEqual(result['active_minutes'], 3)
        self.assertEqual(result['completed_minutes'], 1)
        self.assertEqual(result['started_minutes'], 1)
        self.assertEqual(result['percentage'], 33)
        self.assertEqual(result['started_percentage'], 33)
        self.assertEqual(result['reading_minutes']['Omitido'], 0)

    def test_order_is_scoped_to_exam_and_persisted(self):
        exam = self.root / 'examenes' / 'segundo_parcial'
        exam.mkdir(parents=True)
        (self.root / 'other.md').write_text('Other')
        (exam / 'lecturas.json').write_text(json.dumps({'version': 1, 'items': [
            {'title': 'Book', 'path': 'book.md', 'group': 'A'},
            {'title': 'Other', 'path': 'other.md', 'group': 'A'},
        ]}))
        saved = reading.update_order(self.root, {
            'tag': 'segundo_parcial',
            'order': ['other.md', 'book.md'],
        })
        self.assertEqual(saved['order'], ['other.md', 'book.md'])
        self.assertEqual(reading.catalog(self.root, 'segundo_parcial')['order'], ['other.md', 'book.md'])
        self.assertEqual(reading.catalog(self.root, 'primer_parcial')['order'], [])

    def test_order_rejects_partial_unknown_and_duplicate_keys(self):
        exam = self.root / 'examenes' / 'final'
        exam.mkdir(parents=True)
        (exam / 'lecturas.json').write_text(json.dumps({'items': [{'path': 'book.md'}]}))
        for order in ([], ['unknown.md'], ['book.md', 'book.md']):
            with self.assertRaises(ValueError):
                reading.update_order(self.root, {'tag': 'final', 'order': order})
