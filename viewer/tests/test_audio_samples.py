import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
import audio_samples as samples
import audio_generations
import audio_settings

class SampleTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
    def tearDown(self):self.tmp.cleanup()
    def provider(self,root,repo,path,source,part,generation_id=None):
        manifest=audio_generations.read_manifest(root,repo,path,generation_id)
        self.assertEqual(manifest['speed'],1)
        target=audio_generations.generation_dir(root,repo,path,generation_id)/'part-0001.mp3'
        if not target.exists():target.write_bytes(b'cached sample')
        return {'bytes':target.read_bytes()}
    def test_matrix_distinct_stable_and_read_only(self):
        first=samples.catalog(self.root);self.assertEqual(first['total'],39);self.assertEqual(first['ready'],0)
        self.assertEqual(len({i['generation_id'] for i in first['items']}),39)
        self.assertEqual(first,samples.catalog(self.root));self.assertFalse((self.root/'.meta').exists())
    def test_generate_matrix_without_changing_preferences_or_documents(self):
        before=audio_settings.read(self.root)
        with patch('read_aloud.generate_part',side_effect=self.provider):
            self.assertEqual(samples.prepare_all(self.root),{'ready':39,'total':39,'errors':[]})
        self.assertEqual(samples.catalog(self.root)['ready'],39);self.assertEqual(before,audio_settings.read(self.root))
        sample=samples.describe(self.root,'cedar','low');self.assertEqual(samples.audio(self.root,sample['generation_id']),b'cached sample')
    def test_retry_preserves_manifest_and_audio(self):
        with patch('read_aloud.generate_part',side_effect=self.provider):
            sample=samples.prepare(self.root,'marin','academic')
            folder=audio_generations.generation_dir(self.root,samples.REPO,samples.PATH,sample['generation_id'])
            before=(folder/'manifest.json').read_bytes()
            with ThreadPoolExecutor(3) as pool:list(pool.map(lambda _:samples.prepare(self.root,'marin','academic'),range(3)))
            self.assertEqual(before,(folder/'manifest.json').read_bytes());self.assertEqual(samples.audio(self.root,sample['generation_id']),b'cached sample')
    def test_invalid_and_missing_fail_closed(self):
        for voice,profile in [('unknown','low'),('cedar','unknown'),('cedar',[])]:
            with self.assertRaises(ValueError):samples.prepare(self.root,voice,profile)
        with self.assertRaises(ValueError):samples.audio(self.root,'../../etc/passwd')
        with patch('read_aloud.generate_part',return_value={'error':'provider unavailable'}):
            result=samples.prepare(self.root,'cedar','low');self.assertIn('error',result);self.assertFalse(result['ready'])
        self.assertEqual(samples.catalog(self.root)['ready'],0)

    def test_provider_called_once_and_empty_cache_not_overwritten(self):
        from types import SimpleNamespace
        import os
        calls=[]
        class Response:
            def __enter__(self):return self
            def __exit__(self,*args):pass
            def stream_to_file(self,target):Path(target).write_bytes(b'mp3')
        def create(**kwargs):calls.append(kwargs);return Response()
        client=SimpleNamespace(audio=SimpleNamespace(speech=SimpleNamespace(with_streaming_response=SimpleNamespace(create=create))))
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test'}),patch('read_aloud.OpenAI',return_value=client):
            one=samples.prepare(self.root,'cedar','low');two=samples.prepare(self.root,'cedar','low')
            self.assertEqual(len(calls),1);self.assertEqual(one,two)
            target=audio_generations.generation_dir(self.root,samples.REPO,samples.PATH,one['generation_id'])/'part-0001.mp3'
            target.write_bytes(b'')
            self.assertIn('error',samples.prepare(self.root,'cedar','low'));self.assertEqual(len(calls),1)
