import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import serve


class SearchTests(unittest.TestCase):
    def test_whole_large_books_and_chunk_boundaries(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "book.md"
            path.write_text("a" * (64 * 1024 - 4) + "Parménides " + "b" * 500_000 + " inmóvil.")
            stat = path.stat()
            match, snippet = serve._search_content(path, stat.st_mtime_ns, stat.st_size, ("parménides", "inmóvil"))
            self.assertTrue(match)
            self.assertIn("Parménides", snippet)
            path.write_text("Contenido editado")
            stat = path.stat()
            self.assertFalse(serve._search_content(path, stat.st_mtime_ns, stat.st_size, ("parménides",))[0])

    def test_exact_name_not_lost_after_many_content_hits(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for i in range(185):
                (root / f"{i:03}.md").write_text("Parménides y el ser")
            (root / "parmenides.md").write_text("Parménides")
            (root / ".meta").mkdir()
            (root / ".meta/private.md").write_text("Parménides")
            with patch.object(serve, "repo_map", return_value={"test":{"id":"test","label":"Test","root":root,"exists":True}}):
                # Accent-free filename ranks first, while content hits fill the cap.
                for path in root.glob("[0-9]*.md"):
                    path.write_text("parmenides")
                result = serve.search_docs("parmenides")
            self.assertEqual(result["results"][0]["path"], "parmenides.md")
            self.assertEqual(len(result["results"]), serve.MAX_SEARCH_HITS)
            self.assertFalse(any(".meta" in hit["path"] for hit in result["results"]))

    def test_readings_before_audits_with_legible_titles_and_exact_paths(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for folder in ('administracion/auditorias', 'bibliografia', 'resumenes/platon'):
                (root / folder).mkdir(parents=True)
            (root / 'administracion/auditorias/000_platon.md').write_text('# Auditoría de Platón')
            reading = root / 'bibliografia/platon_menon.md'
            reading.write_text('# Platón: **Menón**\n\nTexto.')
            (root / 'bibliografia/platon_menon.pdf').write_bytes(b'pdf')
            (root / 'resumenes/platon/resumen.md').write_text('Sin encabezado')
            info = {'test': {'id': 'test', 'label': 'Test', 'root': root, 'exists': True}}
            with patch.object(serve, 'repo_map', return_value=info):
                rows = serve.search_docs('platon')['results']
                self.assertEqual(rows[0]['path'], 'bibliografia/platon_menon.md')
                self.assertEqual(rows[0]['title'], 'Platón: Menón')
                self.assertEqual(rows[-1]['path'], 'administracion/auditorias/000_platon.md')
                self.assertTrue(any(r['ext'] == '.pdf' for r in rows))
                self.assertEqual(next(r['title'] for r in rows if r['name'] == 'resumen.md'), 'Resumen · platon')
                reading.write_text('# Nuevo título de Platón\n')
                self.assertEqual(serve.search_docs('platon')['results'][0]['title'], 'Nuevo título de Platón')
