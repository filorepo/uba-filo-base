import json
import tempfile
import unittest
from pathlib import Path
from comment_audio import comment_audio_source
from read_aloud import prepare_manifest, _cache_dir, generate_part


class CommentAudioTests(unittest.TestCase):
    def test_order_and_permanent_separate_cache(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            source = root / 'book.md'
            source.write_text('# Libro\n\nPrimer pasaje.\n\nSegundo pasaje.', encoding='utf-8')
            annotations = [
                {'type': 'comment', 'quote': 'Segundo pasaje.', 'comment': 'Nota segunda.'},
                {'type': 'highlight', 'quote': 'Primer pasaje.'},
                {'type': 'comment', 'quote': 'Primer pasaje.', 'comment': 'Nota primera.'},
            ]
            comments = comment_audio_source(source, annotations)
            self.assertLess(comments.text.index('Nota primera'), comments.text.index('Nota segunda'))
            book = prepare_manifest(root, 'test', 'book.md', source)
            key = 'book.md\0comments'
            summary = prepare_manifest(root, 'test', key, comments)
            self.assertIn('Primer pasaje.', ''.join(book['chunks']))
            self.assertNotIn('Primer pasaje.', ''.join(summary['chunks']))
            self.assertIn('Nota primera.', ''.join(summary['chunks']))
            self.assertNotEqual(_cache_dir(root, 'test', key), _cache_dir(root, 'test', 'book.md'))
            for path, original in [('book.md', source), (key, comments)]:
                (_cache_dir(root, 'test', path) / 'part-0001.mp3').write_bytes(path.encode())
                self.assertEqual(generate_part(root, 'test', path, original, 0)['bytes'], path.encode())
            annotations[0]['comment'] = 'Nota cambiada'
            self.assertEqual(summary, prepare_manifest(root, 'test', key, comment_audio_source(source, annotations)))

    def test_comment_projection_orders_pin_then_source_then_group_order(self):
        with tempfile.TemporaryDirectory() as directory:
            source=Path(directory)/'book.md'
            source.write_text('Primer pasaje.\n\nSegundo pasaje.', encoding='utf-8')
            notes=[{'id':'a','type':'comment','quote':'Primer pasaje.','comment':'Uno','order':2},
                   {'id':'b','type':'comment','quote':'Primer pasaje.','comment':'Dos','order':1},
                   {'id':'pin','type':'comment','quote':'Segundo pasaje.','comment':'Abrir','title':'Mi apertura','pinned':True}]
            projection=comment_audio_source(source,notes)
            self.assertEqual(projection.comment_ids,('pin','b','a'))
            self.assertIn('Apertura · Mi apertura',projection.text)
            notes[0]['comment']='Cambio'
            self.assertNotEqual(projection.projection_hash,comment_audio_source(source,notes).projection_hash)

    def test_nested_comments_are_excluded_from_projection(self):
        with tempfile.TemporaryDirectory() as directory:
            source=Path(directory)/'book.md'
            source.write_text('Pasaje.', encoding='utf-8')
            notes=[{'id':'root','type':'comment','quote':'Pasaje.','comment':'Nota principal'},
                   {'id':'child','type':'comment','parent_id':'root','quote':'Nota principal','comment':'Respuesta'}]
            projection=comment_audio_source(source,notes)
            self.assertEqual(projection.comment_ids,('root',))
            self.assertNotIn('Respuesta',projection.text)
            orphan_projection=comment_audio_source(source,[notes[1]])
            self.assertEqual(orphan_projection.comment_ids,())
            self.assertEqual(orphan_projection.text,'')

    def test_empty_comments_do_not_generate_title_only_audio(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            source = root / 'book.md'
            source.write_text('Libro', encoding='utf-8')
            result = prepare_manifest(root, 'test', 'book.md\0comments', comment_audio_source(source, []))
            self.assertIn('error', result)

    def test_http_routes_use_the_same_separate_comments_cache(self):
        import threading
        import urllib.request
        from http.server import ThreadingHTTPServer
        from unittest.mock import patch
        import serve
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            source = root / 'book.md'
            source.write_text('Pasaje original.', encoding='utf-8')
            calls = []
            stale = False
            def manifest(base, repo, key, content):
                calls.append((key, content.read_text()))
                spoken = "Grabación anterior" if stale else serve.markdown_to_speech_text(content.read_text())
                return {'repo': repo, 'path': key, 'chunks': [spoken], 'paragraphs': spoken.split('\n\n')}
            def audio(base, repo, key, content, part):
                calls.append((key, content.read_text()))
                return {'bytes': b'test audio', 'filename': 'test.mp3'}
            def alignment(base, repo, key, content, part):
                calls.append((key, content.read_text()))
                return {'words': []}
            with patch.object(serve, 'repo_map', return_value={'test': {'root': root, 'exists': True}}), patch.object(serve, 'load_annotations', return_value={'annotations': [{'type':'comment','quote':'Pasaje original.','comment':'Nota propia.'}]}), patch.object(serve, 'prepare_read_aloud_manifest', side_effect=manifest), patch.object(serve, 'generate_read_aloud_part', side_effect=audio), patch.object(serve, 'generate_read_aloud_alignment', side_effect=alignment), patch.object(serve, 'BASE_REPO', root):
                server = ThreadingHTTPServer(('127.0.0.1', 0), serve.ViewerHandler)
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                base = f'http://127.0.0.1:{server.server_port}'
                try:
                    for mode in ['text', 'comments']:
                        request = urllib.request.Request(base + '/api/read-aloud', data=json.dumps({'repo':'test','path':'book.md','mode':mode}).encode(), headers={'Content-Type':'application/json'})
                        with urllib.request.urlopen(request) as response:
                            self.assertEqual(response.status, 200)
                        for endpoint in ['audio', 'alignment']:
                            with urllib.request.urlopen(base + f'/api/read-aloud-{endpoint}?repo=test&path=book.md&part=0&mode={mode}') as response:
                                self.assertEqual(response.status, 200)
                    self.assertTrue(all(key == 'book.md' and text == 'Pasaje original.' for key,text in calls[:3]))
                    self.assertTrue(all(key == 'book.md\0comments' and 'Nota propia.' in text and 'Pasaje original.' not in text for key,text in calls[3:]))
                    import urllib.error
                    request = urllib.request.Request(base + '/api/read-aloud', data=json.dumps({'repo':'test','path':'book.md','mode':'comments','comment_ids':['missing']}).encode(), headers={'Content-Type':'application/json'})
                    with self.assertRaises(urllib.error.HTTPError) as conflict:
                        urllib.request.urlopen(request)
                    self.assertEqual(conflict.exception.code,409)
                    self.assertEqual(json.loads(conflict.exception.read())['code'],'comment_projection_conflict')
                    conflict.exception.close()
                    stale = True
                    request = urllib.request.Request(base + '/api/read-aloud', data=json.dumps({'repo':'test','path':'book.md','mode':'comments'}).encode(), headers={'Content-Type':'application/json'})
                    with self.assertRaises(urllib.error.HTTPError) as outdated:
                        urllib.request.urlopen(request)
                    self.assertEqual(outdated.exception.code,409)
                    self.assertEqual(json.loads(outdated.exception.read())['code'],'comment_audio_previous_version')
                    outdated.exception.close()
                finally:
                    server.shutdown()
                    server.server_close()
                    thread.join()
