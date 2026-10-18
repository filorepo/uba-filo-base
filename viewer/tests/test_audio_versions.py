import json
import os
import sys
import tempfile
import threading
import unittest
import uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import audio_settings as settings
import audio_generations as versions
import read_aloud as reader
import speech_document

class ExtractionTests(unittest.TestCase):
    def test_printed_page_break_continues_sentence_without_spoken_metadata(self):
        md='La razón no se limita a\n\n---\n\n<p class="ocr-page"><strong>6</strong></p>\n\nuna página del libro.\n\nOtra idea independiente.'
        out=speech_document.extract(md)
        self.assertEqual(out['paragraphs'],['La razón no se limita a una página del libro.','Otra idea independiente.'])
        self.assertNotIn('6',out['text']);self.assertNotIn('---',out['text'])
        for block,mapping in zip(out['blocks'],out['source_map']):self.assertEqual(out['text'][mapping['start']:mapping['end']],block['text'])
        self.assertIn('pagination',[b['type'] for b in out['skipped_blocks']])

    def test_page_break_preserves_finished_paragraphs_headings_and_academic_numbers(self):
        page='\n\n<p class="ocr-page"><strong>6</strong></p>\n\n'
        self.assertEqual(speech_document.extract('Una tesis.'+page+'Otra tesis, DK 22B6.')['paragraphs'],['Una tesis.','Otra tesis, DK 22B6.'])
        self.assertEqual(speech_document.extract('Un título'+page+'## Nueva sección')['paragraphs'],['Un título','Nueva sección'])
        self.assertIn('6',speech_document.extract('La tesis 6 conserva su número.')['text'])
        self.assertEqual(speech_document.extract('Primera tesis.\n\n---\n\nSegunda tesis.')['paragraphs'],['Primera tesis.','Segunda tesis.'])

    def test_ocr_note_page_tails_and_continuations(self):
        page='<p class="ocr-page">1</p>\n\n'
        md=page+'El argumento sigue\n\n---\n\n¹ Nota inicial.\n\nSegundo párrafo de nota.\n\n'+page+'en otra página.\n\n---\n\nContinuación sin número.\n\n<sup>2</sup> Otra nota.\n\n'+page+'Texto principal final.'
        out=speech_document.extract(md)
        self.assertEqual(out['paragraphs'],['El argumento sigue en otra página.','Texto principal final.'])
        self.assertIn('Segundo párrafo',speech_document.extract(md,{'footnotes':False})['text'])
        self.assertTrue(any(b['type']=='footnote' for b in out['skipped_blocks']))

    def test_unpaged_note_does_not_swallow_main_text_or_powers(self):
        md='Tesis x<sup>2</sup> y x².\n\n¹ Nota marcada.\n\nOtra tesis.\n\n<sup>12</sup> Otra nota.\n\n## Sección\n\nFinal.'
        out=speech_document.extract(md)['text']
        self.assertNotIn('Nota marcada',out)
        self.assertNotIn('Otra nota',out)
        self.assertIn('Otra tesis',out)
        self.assertIn('x²',out)
        self.assertIn('Final',out)

    def test_explicit_note_boundaries_and_unmatched_markers(self):
        md='Antes.\n\n<!-- FOOTNOTE START id="p1-n1" -->\nNota.\n\nOtro párrafo.\n<!-- FOOTNOTE END id="p1-n1" -->\n\nDespués.'
        out=speech_document.extract(md)
        self.assertEqual(out['paragraphs'],['Antes.','Después.'])
        self.assertEqual(out['skipped_blocks'][0]['ref'],'p1-n1')
        self.assertIn('Otro párrafo',speech_document.extract(md,{'footnotes':False})['text'])
        broken=md.replace('END id="p1-n1"','END id="otra"')
        self.assertIn('Después',speech_document.extract(broken)['text'])
        self.assertIn('Otro párrafo',speech_document.extract(broken)['text'])

    def test_all_inline_superscripts_are_silent(self):
        md='Palabra<sup>123</sup>, otra<sup class="ref"><a href="#n">abc</a></sup> palabra.\n\n## Título<sup>*</sup>\n\nAntes<sup><sup>99</sup></sup>después.'
        for policy in [None,{'footnotes':False}]:
            out=speech_document.extract(md,policy)
            self.assertEqual(out['paragraphs'],['Palabra, otra palabra.','Título','Antesdespués.'])
            self.assertTrue(any(b['type']=='superscript' for b in out['skipped_blocks']))
            for block,mapping in zip(out['blocks'],out['source_map']):
                self.assertEqual(out['text'][mapping['start']:mapping['end']],block['text'])

    def test_explicit_notes_override_legacy_superscript_heuristic(self):
        md='<p class="ocr-page">1</p>\n\n<sup>5</sup> conocimiento previo del principio.\n\nTexto principal.\n\n<!-- FOOTNOTE START id="p1-n1" -->\nNota explícita.\n<!-- FOOTNOTE END id="p1-n1" -->'
        out=speech_document.extract(md)['text']
        self.assertIn('conocimiento previo del principio.',out)
        self.assertIn('Texto principal.',out)
        self.assertNotIn('Nota explícita',out)

    def test_structural_tables_without_blank_lines_and_escaped_pipes(self):
        md='Una tesis negada: no es.\n| Tesis | Razón |\n| --- | --- |\n| A \\| B | C |\n\n70a–100b, DK 22B12 y 1.2.'
        out=speech_document.extract(md);self.assertIn('no es',out['text']);self.assertIn('70a–100b',out['text']);self.assertNotIn('Razón',out['text']);self.assertEqual([b['type'] for b in out['skipped_blocks']],['table'])
        spoken=speech_document.extract(md,{'tables':False});self.assertIn('A | B',spoken['text'])
    def test_multiline_footnotes_and_inline_sup_omitted(self):
        md='Una tesis[^1] y x<sup>2</sup>, además de [70a](https://example.org).\n\n[^1]: Nota que se omite.\n\n    Otra línea de esa nota.\n\n## Notas\n\nNota narrativa que se conserva.'
        out=speech_document.extract(md);self.assertNotIn('Otra línea',out['text']);self.assertNotIn('Nota que se omite',out['text']);self.assertIn('narrativa',out['text']);self.assertNotIn('2',out['text']);self.assertIn('70a',out['text'])
        all_text=speech_document.extract(md,{'footnotes':False})['text'];self.assertIn('Otra línea',all_text)
    def test_explicit_html_notes_images_metadata_formulas_and_lists(self):
        md='<p class="ocr-page">70</p>\n\n1. Negación $\\neg P \\to Q$.\n2. DK 22B12.\n\nTesis<sup><a href="#fn-1">1</a></sup>.\n\n<p id="fn-1">NOTA IDENTIFICADA</p>\n\n![Imagen](x.png)'
        out=speech_document.extract(md);self.assertNotIn('NOTA IDENTIFICADA',out['text']);self.assertNotIn('70',out['text']);self.assertIn('no P implica Q',out['text']);self.assertIn('DK 22B12',out['text']);self.assertNotIn('Imagen',out['text']);self.assertIn('Imagen',speech_document.extract(md,{'image_descriptions':True})['text'])
    def test_manual_ranges_and_source_map(self):
        md='Una tesis.\n\nNota OCR ambigua.\n\nOtra razón.';a=md.index('Nota');b=a+len('Nota OCR ambigua.')
        out=speech_document.extract(md,manual_ranges=[{'start':a,'end':b}]);self.assertNotIn('ambigua',out['text']);self.assertIn('ambigua',speech_document.extract(md)['text'])
        for mapping,block in zip(out['source_map'],out['blocks']):self.assertEqual(out['text'][mapping['start']:mapping['end']],block['text'])
        for ranges in [[{'start':-1,'end':4}],[{'start':0,'end':500}],[{'start':0,'end':5},{'start':3,'end':8}],[{'start':'x','end':4}]]:
            with self.assertRaises(ValueError):speech_document.extract(md,manual_ranges=ranges)
    def test_mixed_raw_html_keeps_all_prose_in_order(self):
        out=speech_document.extract('<div>Antes.<p>Tesis reconocida.</p>Después.</div>')
        self.assertEqual(out['paragraphs'],['Antes.','Tesis reconocida.','Después.'])
        out=speech_document.extract('<p>Tesis<a role="doc-noteref" href="#note">1</a>.</p>\n\n<p id="note">Nota identificada.</p>\n\n<!-- No narrar metadatos -->')
        self.assertNotIn('identificada',out['text']);self.assertNotIn('metadatos',out['text'])
    def test_empty_and_fenced_tables(self):
        out=speech_document.extract('| A | B |\n| --- | --- |\n| C | D |');self.assertEqual(out['text'],'')
        self.assertIn('A',speech_document.extract('```\n| A | B |\n| --- | --- |\n```')['text'])

class GenerationTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name).resolve();self.source=self.root/'book.md';self.source.write_text('Primera tesis.\n\n| Tabla | Valor |\n| --- | --- |\n| EXCLUIDO | 70 |\n\nUna segunda relación.')
        self.legacy=reader.prepare_manifest(self.root,'test','book.md',self.source);self.folder=reader._cache_dir(self.root,'test','book.md');(self.folder/'part-0001.mp3').write_bytes(b'old-MP3');(self.folder/'part-0001.words.json').write_text('{"words": [{"word":"Primera","start":0,"end":1}]}');self.old={p.name:p.read_bytes() for p in self.folder.glob('*') if p.is_file()}
        self.calls=[]
        owner=self
        class Response:
            def __init__(self,voice):self.voice=voice
            def __enter__(self):return self
            def __exit__(self,*args):return False
            def stream_to_file(self,path):Path(path).write_bytes(('new-'+self.voice).encode())
        def create(**kw):owner.calls.append(kw);return Response(kw['voice'])
        self.sdk=SimpleNamespace(audio=SimpleNamespace(speech=SimpleNamespace(with_streaming_response=SimpleNamespace(create=create))))
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'fake-test-key'});self.env.start();self.addCleanup(self.env.stop)
        self.mock=patch.object(reader,'OpenAI',return_value=self.sdk);self.mock.start();self.addCleanup(self.mock.stop)
    def request(self):return {'request_id':str(uuid.uuid4()),'base_generation_id':versions.load_index(self.root,'test','book.md')['active_generation_id'],'config_revision':settings.read(self.root)['revision']}
    def test_reset_retires_only_selected_document_and_rejects_stale_base(self):
        other=reader._cache_dir(self.root,'test','other.md');other.mkdir(parents=True);(other/'keep').write_text('Keep')
        with self.assertRaises(RuntimeError):versions.reset(self.root,'test','book.md','stale')
        self.assertTrue(self.folder.exists())
        versions.reset(self.root,'test','book.md','legacy')
        self.assertFalse(self.folder.exists());self.assertEqual((other/'keep').read_text(),'Keep')
        self.assertEqual(versions.inventory(self.root,'test','book.md',self.source)['items'],[])
        retired=list((self.folder.parent/'retired').iterdir());self.assertEqual(len(retired),1)
        for name,raw in self.old.items():self.assertEqual((retired[0]/name).read_bytes(),raw)
        self.assertEqual(self.calls,[])

    def test_settings_inventory_and_play_existing_do_not_synthesize(self):
        data=settings.read(self.root);settings.save(self.root,{'voice':'marin','profile':'narrative'},data['revision']);inventory=versions.inventory(self.root,'test','book.md',self.source);self.assertEqual(inventory['items'][0]['voice'],'cedar');reader.generate_part(self.root,'test','book.md',self.source,0,generation_id='legacy');self.assertEqual(self.calls,[])
        self.assertFalse((self.folder/'index.json').exists());self.assertEqual({p.name:p.read_bytes() for p in self.folder.glob('*') if p.is_file()},self.old)
    def test_new_generation_isolated_idempotent_and_config_fixed(self):
        data=settings.read(self.root);settings.save(self.root,{'voice':'marin'},data['revision']);body=self.request();new=versions.create(self.root,'test','book.md',self.source,body);self.assertNotIn('EXCLUIDO',' '.join(new['chunks']));self.assertEqual(new['voice'],'marin');self.assertEqual(len(self.calls),1)
        self.assertEqual(versions.create(self.root,'test','book.md',self.source,body)['generation_id'],new['generation_id']);self.assertEqual(len(self.calls),1)
        for name,raw in self.old.items():self.assertEqual((self.folder/name).read_bytes(),raw)
        self.assertEqual(versions.load_index(self.root,'test','book.md')['active_generation_id'],new['generation_id'])
        settings.save(self.root,{'voice':'cedar'},settings.read(self.root)['revision']);self.source.write_text('FUENTE NUEVA')
        self.assertEqual(versions.read_manifest(self.root,'test','book.md',new['generation_id'])['voice'],'marin')
        self.assertEqual(reader.public_manifest(new,self.root)['generation_id'],new['generation_id'])
    def test_failed_first_part_keeps_previous_active_and_retry_uses_same_generation(self):
        body=self.request()
        with patch.object(reader,'generate_part',return_value={'error':'Proveedor caído'}):failed=versions.create(self.root,'test','book.md',self.source,body)
        self.assertEqual(versions.load_index(self.root,'test','book.md')['active_generation_id'],'legacy');self.assertIn('generation_id',failed)
        with self.assertRaises(ValueError):versions.activate(self.root,'test','book.md',failed['generation_id'],'legacy')
        result=versions.create(self.root,'test','book.md',self.source,body);self.assertEqual(result['generation_id'],failed['generation_id'])
    def test_corruption_bad_ids_conflicts_and_empty_do_not_call_provider(self):
        with self.assertRaises(ValueError):versions.read_manifest(self.root,'test','book.md','../../outside')
        bad=self.request();bad['config_revision']='old'
        with self.assertRaises(RuntimeError):versions.create(self.root,'test','book.md',self.source,bad)
        self.source.write_text('| A | B |\n| --- | --- |\n| C | D |')
        with self.assertRaises(ValueError):versions.create(self.root,'test','book.md',self.source,self.request())
        (self.folder/'manifest.json').write_text('{bad');raw=(self.folder/'manifest.json').read_bytes()
        with self.assertRaises(ValueError):versions.inventory(self.root,'test','book.md',self.source)
        self.assertEqual((self.folder/'manifest.json').read_bytes(),raw);self.assertEqual(self.calls,[])
    def test_partial_legacy_uses_original_voice_after_settings_change(self):
        self.legacy['chunks'].append('Otra parte.');(self.folder/'manifest.json').write_text(json.dumps(self.legacy));settings.save(self.root,{'voice':'marin'},settings.read(self.root)['revision'])
        result=reader.generate_part(self.root,'test','book.md',self.source,1,generation_id='legacy');self.assertIn('bytes',result);self.assertEqual(self.calls[-1]['voice'],'cedar');self.assertEqual((self.folder/'part-0001.mp3').read_bytes(),b'old-MP3')
    def test_concurrent_parts_are_isolated_and_coalesced(self):
        body=self.request();new=versions.create(self.root,'test','book.md',self.source,body);ident=new['generation_id'];count=len(self.calls)
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(4) as pool:
            results=list(pool.map(lambda _:reader.generate_part(self.root,'test','book.md',self.source,0,generation_id=ident),range(4)))
        self.assertEqual(len(self.calls),count);self.assertTrue(all(r['bytes']==b'new-cedar' for r in results))
    def test_two_generations_complete_parts_with_their_frozen_voices(self):
        first=versions.create(self.root,'test','book.md',self.source,self.request())
        settings.save(self.root,{'voice':'marin'},settings.read(self.root)['revision'])
        second=versions.create(self.root,'test','book.md',self.source,self.request())
        for payload in (first,second):
            payload['chunks'].append('Parte faltante.')
            folder=versions.generation_dir(self.root,'test','book.md',payload['generation_id'])
            (folder/'manifest.json').write_text(json.dumps(payload))
        from concurrent.futures import ThreadPoolExecutor
        ids=[first['generation_id'],second['generation_id']]*2
        with ThreadPoolExecutor(4) as pool:
            results=list(pool.map(lambda ident:reader.generate_part(self.root,'test','book.md',self.source,1,generation_id=ident),ids))
        self.assertEqual([r['bytes'] for r in results],[b'new-cedar',b'new-marin']*2)
        self.assertEqual(len(self.calls),4)
        for name,raw in self.old.items():self.assertEqual((self.folder/name).read_bytes(),raw)
    def test_alignment_is_generation_specific_and_corrupt_cache_is_preserved(self):
        new=versions.create(self.root,'test','book.md',self.source,self.request());ident=new['generation_id']
        mocked=SimpleNamespace(transcribe=lambda *a,**kw:{'segments':[{'words':[{'word':'Primera','start':.7,'end':1.4}]}]})
        with patch.dict(sys.modules,{'mlx_whisper':mocked}):
            result=reader.generate_alignment(self.root,'test','book.md',self.source,0,generation_id=ident)
        self.assertEqual(result['generation_id'],ident);self.assertEqual(result['words'][0]['start'],.7)
        target=versions.generation_dir(self.root,'test','book.md',ident)/'part-0001.words.json';target.write_text('{bad')
        with patch.dict(sys.modules,{'mlx_whisper':SimpleNamespace(transcribe=lambda *a,**kw:self.fail('Must not rerun alignment'))}):
            self.assertIn('error',reader.generate_alignment(self.root,'test','book.md',self.source,0,generation_id=ident))
        self.assertEqual(target.read_text(),'{bad');self.assertEqual((self.folder/'part-0001.words.json').read_bytes(),self.old['part-0001.words.json'])

    def test_settings_conflict_and_environment_override_visible(self):
        initial=settings.read(self.root);saved=settings.save(self.root,{'voice':'marin'},initial['revision'])
        with self.assertRaises(RuntimeError):settings.save(self.root,{'voice':'cedar'},initial['revision'])
        with patch.dict(os.environ,{'VIEWER_TTS_VOICE':'cedar'}):
            data=settings.read(self.root);self.assertEqual(data['effective']['voice'],'cedar');self.assertEqual(data['saved']['voice'],'marin');self.assertIn('voice',data['overrides'])
            with self.assertRaises(ValueError):settings.save(self.root,{'voice':'marin'},saved['revision'])
    def test_http_settings_preview_sample_and_explicit_existing(self):
        import urllib.request
        import serve
        from http.server import ThreadingHTTPServer
        with patch.object(serve,'BASE_REPO',self.root),patch.object(serve,'repo_map',return_value={'test':{'root':self.root,'exists':True}}):
            server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler)
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            base=f'http://127.0.0.1:{server.server_port}'
            def call(path,body=None,method=None):
                request=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,method=method,headers={'Content-Type':'application/json'})
                with urllib.request.urlopen(request) as response:
                    raw=response.read()
                    return json.loads(raw) if 'json' in response.headers.get('Content-Type','') else raw
            try:
                cfg=call('/api/audio-settings')
                call('/api/audio-settings',{'base_revision':cfg['revision'],'settings':{'voice':'marin'}},'PUT')
                inventory=call('/api/read-aloud-generations?repo=test&path=book.md')
                self.assertEqual(inventory['active_generation_id'],'legacy')
                self.assertNotIn('EXCLUIDO',call('/api/read-aloud-preview?repo=test&path=book.md')['text'])
                manifest=call('/api/read-aloud',{'repo':'test','path':'book.md','generation_id':'legacy'})
                self.assertEqual(manifest['voice'],'cedar')
                self.assertEqual(call('/api/read-aloud-audio?repo=test&path=book.md&part=0&generation_id=legacy'),b'old-MP3')
                self.assertEqual(self.calls,[])
                cfg=call('/api/audio-settings');sample=call('/api/audio-sample',{'config_revision':cfg['revision']})
                self.assertEqual(len(self.calls),1)
                again=call('/api/audio-sample',{'config_revision':cfg['revision']})
                self.assertEqual(sample['generation_id'],again['generation_id']);self.assertEqual(len(self.calls),1)
                self.assertEqual(call('/api/audio-sample-audio?generation_id='+sample['generation_id']),b'new-marin')
                self.assertEqual(versions.load_index(self.root,'samples','voice-comparison-v1.md')['active_generation_id'],None)
                for name,raw in self.old.items():self.assertEqual((self.folder/name).read_bytes(),raw)
            finally:server.shutdown();server.server_close();thread.join()

    def test_invalid_settings_are_not_silently_clamped(self):
        initial=settings.read(self.root)
        for bad in [{'voice':'not-a-voice'},{'speed':5},{'speed':float('nan')},{'profile':{}},{'omissions':{'tables':'yes'}}]:
            with self.assertRaises(ValueError):settings.save(self.root,bad,initial['revision'])

if __name__=='__main__':unittest.main()
