"""Hermetic Socrates regression: local sources, mocked paid provider."""
import json
import base64
import time
from pathlib import Path
import sys
import tempfile
import threading
import unittest
import urllib.request
import urllib.error
from uuid import uuid4
from unittest.mock import patch
from http.server import ThreadingHTTPServer

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import philosopher as p
import serve

class PhilosopherTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        (self.root / 'prompts').mkdir()
        prompt = Path(__file__).resolve().parents[2] / 'prompts/philosopher.json'
        (self.root / 'prompts/philosopher.json').write_bytes(prompt.read_bytes())
        self.source = self.root / 'book.md'
        self.source.write_text('---\ntitle: Secret metadata\n---\n\n# República\n\n## Libro VI\n\n<p class="ocr-page"><strong>500</strong></p>\n\nLa idea del **bien** ilumina el conocimiento.\n\n## Libro VII\n\n<p class="ocr-page"><strong>501</strong></p>\n\nLa caverna y la educación.\n\n<script>injected()</script>\n\n<p data-reader-ui="test">Controles prohibidos</p>', encoding='utf-8')
        self.body = {'position': {'anchor':'La idea del bien', 'page':500, 'section':'Libro VI', 'selection':'bien'}}
        self.ident = str(uuid4())
        self.connect_body = {**self.body,'session_id':self.ident,'sdp':'v=0\r\na=fixture\r\n'}
        self.key = patch.dict('os.environ', {'OPENAI_API_KEY':'fixture-key'})
        self.key.start(); self.addCleanup(self.key.stop)
        with p._lock: p._calls.clear()
        p._index.cache_clear()

    def test_context_is_source_grounded_bounded_and_selection_verified(self):
        located = p.context(self.source, self.body, self.root)
        value = located['context']
        self.assertEqual(value['book'], 'República')
        self.assertEqual(value['page'], 500)
        self.assertEqual(value['section'], 'República › Libro VI')
        self.assertTrue(value['exact'])
        self.assertIn('La idea del bien', value['passage'])
        self.assertNotIn('Secret metadata', value['passage'])
        self.assertNotIn('injected()', value['passage'])
        self.assertNotIn('Controles prohibidos', value['passage'])
        spanning = 'La idea del bien ilumina el conocimiento. Libro VII'
        selected = p.context(self.source, {'position':{**self.body['position'],'selection':spanning}}, self.root)
        self.assertEqual(selected['context']['selection'], spanning)
        body = {'position':{**self.body['position'],'anchor':'Invento del cliente', 'selection':'cita falsa'}}
        fallback = p.context(self.source, body, self.root)['context']
        self.assertFalse(fallback['exact']); self.assertEqual(fallback['selection'],'')
        self.assertNotIn('Invento del cliente', fallback['passage'])
        with self.assertRaises(ValueError):
            p.context(self.source, {'position':{'anchor':'cita imposible'}}, self.root)

    def test_duplicate_anchor_uses_page_and_long_prior_paragraph_does_not_hide_focus(self):
        self.source.write_text('# Obra\n\n'+'Texto previo. '*5000+'\n\n<p class="ocr-page">90</p>\n\nRepetido aquí.\n\n<p class="ocr-page">91</p>\n\nRepetido aquí.\n\nPasaje final único.')
        value=p.context(self.source,{'position':{'anchor':'Repetido aquí.', 'page':91}},self.root)['context']
        self.assertTrue(value['exact']);self.assertEqual(value['page'],91)
        self.assertIn('Repetido aquí.',value['passage']);self.assertLessEqual(len(value['passage']),p.MAX_CONTEXT)
        value=p.context(self.source,{'position':{'anchor':'Pasaje final único.'}},self.root)['context']
        self.assertIn('Pasaje final único.',value['passage'])
        self.source.write_text('# Larga\n\n'+'Inicio. '*6000+'Ancla en el final. '+'Fin. '*3000)
        value=p.context(self.source,{'position':{'anchor':'Ancla en el final.'}},self.root)['context']
        self.assertIn('Ancla en el final.',value['passage']);self.assertLessEqual(len(value['passage']),p.MAX_CONTEXT)

    def test_search_covers_whole_book_and_cache_invalidates_without_writes(self):
        before=self.source.read_bytes()
        result=p.search(self.source,'educacion')
        self.assertEqual(result['hits'][0]['page'],501)
        self.assertIn('caverna',result['hits'][0]['passage'])
        self.assertFalse(p.search(self.source,'término inexistente')['hits'])
        self.assertEqual(self.source.read_bytes(),before)
        self.source.write_text(self.source.read_text()+'\n\nOtro concepto singular.')
        self.assertTrue(p.search(self.source,'singular')['hits'])
        self.assertFalse((self.root/'.meta').exists())
        for bad in [None, '', 'x'*301]:
            with self.assertRaises(ValueError): p.search(self.source,bad)

    def test_connect_hides_key_and_call_id_and_stop_is_idempotent(self):
        def provider(url,data,content_type='application/json'):
            if url==p.API:
                self.assertIn(b'name="sdp"',data)
                self.assertIn(b'name="session"',data)
                self.assertIn(b'buscar_en_libro',data)
                self.assertNotIn(b'fixture-key',data)
                return 'v=0\r\na=answer',p.API+'/rtc_test'
            return '', ''
        with patch.object(p,'_request',side_effect=provider) as mock:
            result=p.connect(self.source,self.connect_body,self.root)
            self.assertNotIn('rtc_test',json.dumps(result))
            self.assertNotIn('fixture-key',json.dumps(result))
            p.stop(self.ident);p.stop(self.ident)
            self.assertEqual(mock.call_count,2)
            self.assertEqual(mock.call_args.args[0],p.API+'/rtc_test/hangup')
        settings=p.session_config(self.root,'instructions')
        self.assertFalse(settings['audio']['input']['turn_detection']['create_response'])
        self.assertFalse(settings['audio']['input']['turn_detection']['interrupt_response'])
        self.assertEqual(settings['audio']['output']['speed'],1.0)
        self.assertIn('walkie-talkie',p.context(self.source,self.body,self.root)['instructions'])
        self.assertEqual(settings['audio']['output']['voice'],'cedar')

    def test_fluent_mode_uses_interruptible_prompt_without_changing_subtitle_modes(self):
        fluent=p.context(self.source,{**self.body,'conversation_mode':'none'},self.root)['instructions']
        self.assertIn('puede interrumpirte',fluent)
        self.assertNotIn('como un walkie-talkie',fluent)
        for mode in ['word','subtitles']:
            self.assertIn('walkie-talkie',p.context(self.source,{**self.body,'conversation_mode':mode},self.root)['instructions'])
        with self.assertRaises(ValueError):p.context(self.source,{**self.body,'conversation_mode':'unknown'},self.root)

    def test_personal_voice_settings_are_validated_applied_and_do_not_change_the_prompt(self):
        before=(self.root/'prompts/philosopher.json').read_bytes()
        overrides={'voice':'ash','speed':1.1,'style':'Voz cálida y pausas breves.'}
        located=p.context(self.source,{**self.body,'voice_settings':overrides},self.root)
        self.assertIn(overrides['style'],located['instructions'])
        settings=p.session_config(self.root,located['instructions'],overrides)
        self.assertEqual(settings['audio']['output'],{'voice':'ash','speed':1.1})
        self.assertEqual((self.root/'prompts/philosopher.json').read_bytes(),before)
        for invalid in [[],{'voice':'unknown'},{'voice':[]},{'speed':True},{'speed':float('nan')},{'speed':1.3},{'style':'x'*1001},{'model':'other'}]:
            with self.assertRaises(ValueError):p.context(self.source,{**self.body,'voice_settings':invalid},self.root)

    def test_conversation_prompt_and_speed_are_configurable_and_validated(self):
        path=self.root/'prompts/philosopher.json'
        value=json.loads(path.read_text())
        value['conversation_instructions']='Completá cada explicación antes de esperar.'
        value['speed']=.8
        path.write_text(json.dumps(value))
        self.assertIn(value['conversation_instructions'],p.context(self.source,self.body,self.root)['instructions'])
        self.assertEqual(p.session_config(self.root,'prompt')['audio']['output']['speed'],.8)
        for speed in [True,0,.49,1.21,'0.9',float('nan')]:
            path.write_text(json.dumps({**value,'speed':speed}))
            with self.assertRaises(ValueError):p.config(self.root)

    def test_cancel_before_and_during_provider_connection(self):
        p.stop(self.ident)
        with patch.object(p,'_request') as mock:
            with self.assertRaises(ValueError):p.connect(self.source,self.connect_body,self.root)
            mock.assert_not_called()
        self.connect_body['session_id']=str(uuid4())
        def provider(url,*args):
            if url==p.API:
                p.stop(self.connect_body['session_id'])
                return 'v=0\r\nanswer',p.API+'/rtc_cancelled'
            return '', ''
        with patch.object(p,'_request',side_effect=provider) as mock:
            with self.assertRaisesRegex(ValueError,'cancelada'):p.connect(self.source,self.connect_body,self.root)
            self.assertEqual(mock.call_args.args[0],p.API+'/rtc_cancelled/hangup')

    def test_invalid_response_releases_provider_call(self):
        with patch.object(p,'_request',side_effect=[('invalid',p.API+'/rtc_invalid'),('','')]) as mock:
            with self.assertRaises(RuntimeError):p.connect(self.source,self.connect_body,self.root)
            self.assertEqual(mock.call_args.args[0],p.API+'/rtc_invalid/hangup')
        for ident in ['../escape','',None]:
            with self.assertRaises(ValueError):p.stop(ident)

    def test_missing_key_and_provider_error_never_echo_provider_body(self):
        with patch.dict('os.environ',{'OPENAI_API_KEY':''}):
            with self.assertRaisesRegex(RuntimeError,'OPENAI_API_KEY'):p.connect(self.source,self.connect_body,self.root)
        error=urllib.error.HTTPError(p.API,401,'secret fixture-key',{},None)
        with patch.object(urllib.request,'urlopen',side_effect=error):
            with self.assertRaises(RuntimeError) as result:p._request(p.API,b'{}')
            self.assertNotIn('fixture-key',str(result.exception))
            self.assertIn('clave personal',str(result.exception))

    def test_local_alignment_validates_session_samples_and_word_timestamps(self):
        body={'session_id':self.ident,'sample_rate':24000,'pcm_base64':base64.b64encode(b'\x01\x00'*48000).decode()}
        with patch.object(p,'_align_pcm') as engine:
            with self.assertRaises(ValueError):p.align(body)
            engine.assert_not_called()
        p._calls[self.ident]={'closed':False,'call':'rtc_test','expires':time.monotonic()+100}
        measured=[{'word':'Caverna,','start':.1,'end':.4},{'word':'Platón.','start':1.1,'end':1.9},
                  {'word':'inventada','start':float('nan'),'end':1}, {'word':'fuera','start':3,'end':4}]
        with patch.object(p,'_align_pcm',return_value=measured) as engine, patch.object(p,'_request') as paid:
            result=p.align(body)
            self.assertEqual([w['word'] for w in result['words']],['Caverna,','Platón.'])
            self.assertEqual(result['duration'],2)
            engine.assert_called_once();paid.assert_not_called()
            for bad in [{'sample_rate':None},{'sample_rate':1},{'pcm_base64':'!'},
                        {'pcm_base64':base64.b64encode(b'x').decode()},
                        {'pcm_base64':base64.b64encode(b'xx'*24000*13).decode()}]:
                with self.assertRaises(ValueError):p.align({**body,**bad})
        def cancelled(*args):
            p._calls[self.ident]['closed']=True
            return measured
        with patch.object(p,'_align_pcm',side_effect=cancelled):
            with self.assertRaises(ValueError):p.align(body)

    def test_http_origin_traversal_and_validation_without_paid_calls(self):
        with patch.object(serve,'BASE_REPO',self.root),patch.object(serve,'repo_map',return_value={'test':{'root':self.root,'exists':True}}),patch.object(p,'_request') as provider:
            server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler)
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            base=f'http://127.0.0.1:{server.server_port}'
            def call(route,body,origin=None):
                headers={'Content-Type':'application/json'}
                if origin:headers['Origin']=origin
                request=urllib.request.Request(base+'/api/philosopher/'+route,json.dumps(body).encode(),headers)
                try:
                    with urllib.request.urlopen(request) as response:return response.status,json.load(response)
                except urllib.error.HTTPError as response:
                    with response:return response.code,json.load(response)
            try:
                body={**self.body,'repo':'test','path':'book.md'}
                status,result=call('context',body,base)
                self.assertEqual(status,200);self.assertEqual(result['context']['page'],500)
                self.assertEqual(call('context',body,'https://hostile.example')[0],403)
                self.assertEqual(call('context',{**body,'path':'../outside.md'})[0],400)
                self.assertEqual(call('search',{**body,'query':'caverna'})[1]['hits'][0]['page'],501)
                self.assertEqual(call('stop',{'session_id':self.ident})[0],200)
                self.assertEqual(call('context',[])[0],400)
                self.assertEqual(call('connect',{**body,'sdp':'bad','session_id':self.ident})[0],400)
                self.assertEqual(call('align',{'session_id':self.ident,'sample_rate':24000,'pcm_base64':'bad'},'https://hostile.example')[0],403)
                self.assertEqual(call('align',{'session_id':self.ident,'sample_rate':24000,'pcm_base64':'bad'})[0],400)
                provider.assert_not_called()
            finally:server.shutdown();server.server_close();thread.join()

if __name__=='__main__':unittest.main()
