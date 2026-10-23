import tempfile
import unittest
from pathlib import Path

import editorial_marks


class EditorialMarksTest(unittest.TestCase):
    def test_round_trip_conflict_and_validation(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / '.meta' / 'editorial' / 'text.md.json'
            original = editorial_marks.read(target, 'text.md')
            self.assertEqual(original['marks'], [])
            mark = {'id': 'one', 'kind': 'needs_review', 'quote': 'una frase', 'prefix': 'antes ', 'suffix': ' después', 'comment': ''}
            saved = editorial_marks.write(target, 'text.md', [mark], original['revision'])
            self.assertEqual(saved['marks'], [mark])
            with self.assertRaises(RuntimeError):
                editorial_marks.write(target, 'text.md', [], original['revision'])
            with self.assertRaises(ValueError):
                editorial_marks.write(target, 'text.md', [dict(mark, kind='reader_highlight')], saved['revision'])


if __name__ == '__main__':
    unittest.main()
