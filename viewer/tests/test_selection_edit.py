"""Selection editing regressions, using only temporary source files."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import serve


class SelectionEditTests(unittest.TestCase):
    def edit(self, text, **body):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'fixture.md'
            source.write_text(text)
            with patch.object(serve, 'annotations_paths', return_value=(source, None, None)):
                result = serve.edit_markdown_selection('fixture', 'fixture.md', body)
            return result, source.read_text()

    def test_repeated_text_with_formatted_context_and_empty_replacement(self):
        text = '# Prueba\n\nPrimera **explicación distinta**: caso.\n\nSegunda **explicación precisa**: caso.\n'
        result, updated = self.edit(text, quote='caso', prefix='Segunda explicación precisa: ', suffix='.', replacement='')
        self.assertTrue(result.get('ok'), result)
        self.assertIn('distinta**: caso.', updated)
        self.assertIn('precisa**: .', updated)

    def test_ambiguous_selection_is_not_written(self):
        text = 'Mismo contexto: caso.\n\nMismo contexto: caso.'
        result, updated = self.edit(text, quote='caso', prefix='Mismo contexto: ', suffix='.', replacement='otro')
        self.assertIn('error', result)
        self.assertEqual(updated, text)

    def test_empty_math_removes_delimiters(self):
        for opening, closing in [('$', '$'), ('$$', '$$'), (r'\(', r'\)'), (r'\[', r'\]')]:
            with self.subTest(opening=opening):
                result, updated = self.edit('Antes '+opening+'p'+closing+' después.', quote='p', replacement='', math=True)
                self.assertTrue(result.get('ok'), result)
                self.assertEqual(updated, 'Antes  después.')

    def test_collapsed_whitespace_uses_actual_match_length(self):
        text = 'Primera explicación: una  frase final.\nOtra explicación: una\nfrase diferente.'
        result, updated = self.edit(text, quote='una frase', prefix='Otra explicación: ', suffix=' diferente.', replacement='')
        self.assertTrue(result.get('ok'), result)
        self.assertIn('explicación:  diferente.', updated)
        self.assertIn('una  frase final.', updated)
