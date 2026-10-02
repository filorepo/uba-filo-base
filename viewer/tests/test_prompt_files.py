import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import prompt_files

class PromptFileTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.base=Path(self.tmp.name)/'base';self.root=Path(self.tmp.name)/'subject'
  for p in (self.base,self.root):(p/'prompts').mkdir(parents=True)
  (self.root/'prompts/LECTURE_PROMPT.md').write_text('# Clase\n\nTexto original.\n')
  (self.root/'prompts/custom.json').write_text('{"description":"Descripción propia","prompt":"Original"}')
  (self.base/'prompts/global.md').write_text('# Prompt compartido\n')
 def tearDown(self):self.tmp.cleanup()
 def body(self,path,content):return {**prompt_files.read(self.base,self.root,'subject',path),'content':content}
 def test_table_includes_md_json_and_shared_descriptions(self):
  rows=prompt_files.inventory(self.base,self.root)['items'];self.assertEqual(len(rows),3)
  self.assertEqual({r['format'] for r in rows},{'JSON','MD'});self.assertTrue(all(r['description'] for r in rows))
  self.assertEqual(next(r['description'] for r in rows if r['name']=='custom.json'),'Descripción propia')
 def test_md_save_exact_backup_noop_and_conflict(self):
  path='prompts/LECTURE_PROMPT.md';old=prompt_files.read(self.base,self.root,'subject',path);body={**old,'content':'# Clase\n\nNueva instrucción.\n'}
  result=prompt_files.save(self.base,self.root,body);self.assertTrue(result['changed']);self.assertEqual(result['content'],body['content'])
  backups=list((self.root/'.meta/.backups/prompt-files').rglob('*.md'));self.assertEqual(len(backups),1);self.assertEqual(backups[0].read_text(),old['content'])
  with self.assertRaises(RuntimeError):prompt_files.save(self.base,self.root,body)
  self.assertFalse(prompt_files.save(self.base,self.root,result)['changed'])
 def test_invalid_json_and_credentials_preserve_file(self):
  target=self.root/'prompts/custom.json';before=target.read_bytes()
  for text in ('{bad','{"value":NaN}','{"api_key":"secret"}'):
   with self.assertRaises(ValueError):prompt_files.save(self.base,self.root,self.body('prompts/custom.json',text))
   self.assertEqual(target.read_bytes(),before)
 def test_known_json_uses_schema_validator_without_provider(self):
  import audio_settings
  p=self.base/'prompts/read_aloud.json';p.write_text(json.dumps(audio_settings.DEFAULT));data=prompt_files.read(self.base,self.root,'global','prompts/read_aloud.json')
  with patch('read_aloud.OpenAI') as provider:
   value={**audio_settings.DEFAULT,'speed':2};result=prompt_files.save(self.base,self.root,{**data,'content':json.dumps(value)})
   self.assertEqual(json.loads(result['content'])['config_version'],1);provider.assert_not_called()
   with self.assertRaises(ValueError):prompt_files.save(self.base,self.root,{**result,'content':json.dumps({**value,'speed':99})})
 def test_paths_and_symlinks_fail_closed(self):
  for rel in ('../global.md','prompts/../private.json','/prompts/global.md','prompts/.env','prompts/custom.txt'):
   with self.assertRaises(ValueError):prompt_files.read(self.base,self.root,'subject',rel)
  (self.root/'prompts/link.md').symlink_to(self.base/'prompts/global.md')
  with self.assertRaises(ValueError):prompt_files.read(self.base,self.root,'subject','prompts/link.md')
  self.assertNotIn('link.md',[r['name'] for r in prompt_files.inventory(self.base,self.root)['items']])
 def test_http_list_read_save_and_conflict(self):
  import serve,threading,urllib.request,urllib.error
  from http.server import ThreadingHTTPServer
  with patch.object(serve,'BASE_REPO',self.base),patch.object(serve,'repo_map',return_value={'test':{'exists':True,'root':self.root}}):
   server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler);worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
   def call(path,body=None):
    req=urllib.request.Request(f'http://127.0.0.1:{server.server_port}'+path,data=json.dumps(body).encode() if body else None,method='PUT' if body else 'GET',headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req) as response:return json.load(response)
   try:
    self.assertEqual(len(call('/api/prompt-files?repo=test')['items']),3)
    source=call('/api/prompt-file?repo=test&scope=subject&path=prompts/LECTURE_PROMPT.md')
    body={**source,'repo':'test','content':'Texto editado desde la pantalla.'}
    self.assertTrue(call('/api/prompt-file',body)['changed'])
    with self.assertRaises(urllib.error.HTTPError) as stale:call('/api/prompt-file',body)
    self.assertEqual(stale.exception.code,409);stale.exception.close()
    with self.assertRaises(urllib.error.HTTPError) as invalid:call('/api/prompt-file?repo=test&scope=subject&path=README.md')
    self.assertEqual(invalid.exception.code,400);invalid.exception.close()
   finally:server.shutdown();server.server_close();worker.join()
