import copy,json,shutil,sys,tempfile,threading,unittest,urllib.request,urllib.error
from pathlib import Path
from unittest.mock import patch
from http.server import ThreadingHTTPServer
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import library,coursework,home,prompt_config,config_store,audio_settings,serve
SOURCE=Path(__file__).resolve().parents[2]
class IncrementFiveTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.base=Path(self.temp.name)/'base';self.root=Path(self.temp.name)/'subject';self.root.mkdir();self.base.mkdir()
  shutil.copytree(SOURCE/'prompts',self.base/'prompts');shutil.copytree(SOURCE/'templates',self.base/'templates');(self.root/'prompts').mkdir()
  for key in ('viewer_generate','viewer_concepts','study_questions','super_guia'):
   filename=prompt_config.SPECS[key][2];shutil.copy(self.base/'templates'/filename,self.root/'prompts'/(key+'.json'))
 def put(self,path,text):
  p=self.root/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(text);return p
 def config(self,key='learning',scope='subject'):return prompt_config.read(self.base,self.root,key,scope)
 def body(self,data,value=None):return {'key':data['key'],'scope':data['scope'],'base_revision':data['base_revision'],'content':json.dumps(data['content'] if value is None else value)}
 def test_library_groups_only_same_edition_and_reads_metadata_without_writes(self):
  self.put('bibliografia/a/book.md','# Texto');self.put('bibliografia/a/book.pdf','PDF');self.put('bibliografia/b/book.pdf','Otra edición');self.put('.meta/library.json',json.dumps({'version':1,'items':{'bibliografia/a/book':{'title':'Título largo revisado','author':'Autora','kinds':['ficha'],'requirements':['required'],'cover':'assets/no.png'}}}))
  before={str(p):p.read_bytes() for p in self.root.rglob('*') if p.is_file()};data=library.catalog(self.root);self.assertEqual(len(data['items']),2);first=next(i for i in data['items'] if len(i['files'])==2);self.assertEqual(first['title'],'Título largo revisado');self.assertIn('ficha',first['kinds']);self.assertIn('required',first['requirements']);self.assertTrue(first['warnings']);self.assertEqual(before,{str(p):p.read_bytes() for p in self.root.rglob('*') if p.is_file()})
 def test_library_hidden_and_escaped_paths_not_exposed(self):
  self.put('.meta/secret.md','Secreto');(self.root/'bibliografia').mkdir();(self.root/'bibliografia/leak.md').symlink_to(self.root/'.meta/secret.md');self.assertEqual(library.catalog(self.root)['items'],[])
 def test_sessions_same_day_types_and_legacy_multipart_are_single_session(self):
  for p in ['cursada/teorico/2026-09-01/apunte.md','cursada/teorico/2026-09-01/notas.md','cursada/teorico/2026-09-01/a1.m4a','cursada/teorico/2026-09-01/a2.m4a','cursada/practico/2026-09-01/apunte.md']:self.put(p,'Material')
  row='| 2026-09-01 | teorico | [apunte](teorico/2026-09-01/apunte.md) · audio [p1](teorico/2026-09-01/a1.m4a) · [p2](teorico/2026-09-01/a2.m4a) | [notas](teorico/2026-09-01/notas.md) |'
  self.put('cursada/README.md','| Fecha | Tipo | Contenido | Notas |\n| --- | --- | --- | --- |\n'+row+'\n'+row+'\n| 2026-09-01 | practico | [apunte](practico/2026-09-01/apunte.md) | |')
  rows=coursework.sessions(self.root)['items'];self.assertEqual(len(rows),2);theory=next(i for i in rows if i['tipo']=='teorico');self.assertEqual(len(theory['audio']),2);self.assertTrue(theory['notes']);self.assertEqual(len(theory['resources']),1)
 def test_tp_link_destination_not_label_legacy_code_and_escaped_spaces(self):
  text='| Id | Enunciado | Entrega | Tema | Estado | Path |\n| --- | --- | --- | --- | --- | --- |\n| 1 | TBD | TBD | Uno | pendiente | [Consigna 1](01/consigna%20uno.md) |\n| 2 | TBD | TBD | Dos | pendiente | `tps/02/` |\n| 3 | TBD | TBD | Tres | pendiente | tps/03/entrega.md |'
  self.put('tps/README.md',text);self.put('tps/01/consigna uno.md','# Consigna');self.put('tps/02/README.md','# TP');self.put('tps/03/entrega.md','# Borrador')
  rows=home.load_tps(self.root);self.assertEqual([i['path'] for i in rows],['tps/01/consigna uno.md','tps/02/README.md','tps/03/entrega.md']);self.assertEqual((self.root/'tps/README.md').read_text(),text)
 def test_optional_tp_deadline_and_draft_do_not_imply_delivery(self):
  self.put('tps/01/consigna.md','# Mi borrador');self.put('tps/01/README.md','| Modalidad | Optativa |');self.put('tps/README.md','| Id | Enunciado | Entrega | Tema | Estado | Path |\n| --- | --- | --- | --- | --- | --- |\n| 1 | TBD | 2026-01-01 | Práctica | pendiente | [Consigna 1](01/consigna.md) |')
  item=coursework.tps(self.root)['items'][0];self.assertEqual(item['requirement'],'optional');self.assertEqual(item['status'],'pendiente');self.assertIn('no confirmada',item['writing_state'])
 def test_tp_malicious_path_and_missing_file(self):
  for path in ['../../secret.md','%2e%2e/%2e%2e/secret.md','javascript:alert(1)', '/absolute.md','.meta/key.json']:
   self.assertIsNone(coursework.index_link(self.root,'tps/README.md',path))
  self.assertTrue(coursework.index_link(self.root,'tps/README.md','01/missing.md')['missing'])
 def test_override_merge_matches_real_loaders_and_global_preserves_subject(self):
  self.put('prompts/learning.json',json.dumps({'courses':{'12001':{'profiles':['oral'],'default_profile':'oral'}}}));self.put('prompts/training.json',json.dumps({'audio':{'seconds':420}}));learn=self.config();train=self.config('training');self.assertEqual(list(learn['effective']['courses']),['12001']);self.assertEqual(train['effective']['audio']['seconds'],420);self.assertIn('instruction',train['effective']['audio'])
  current=self.config('learning','global');value=copy.deepcopy(current['content']);value['generation']='Una instrucción global revisada';before=(self.root/'prompts/learning.json').read_bytes();saved=prompt_config.save(self.base,self.root,self.body(current,value));self.assertEqual(before,(self.root/'prompts/learning.json').read_bytes());self.assertEqual(saved['effective']['generation'],value['generation'])
 def test_preview_placeholders_revisions_and_no_writes(self):
  data=self.config('viewer_generate');value=copy.deepcopy(data['content']);value['items'][0]['prompt']='Explicá {{selection}}';body=self.body(data,value);body['fragment']='Negación y contraste';before=(self.root/'prompts/viewer_generate.json').read_bytes();preview=prompt_config.preview(self.base,self.root,body);self.assertIn('Negación y contraste',preview['resolved']['items.0.prompt']);self.assertTrue(preview['diff']);self.assertEqual(before,(self.root/'prompts/viewer_generate.json').read_bytes())
  value['items'][0]['prompt']='{{unknown}}'
  with self.assertRaises(ValueError):prompt_config.save(self.base,self.root,self.body(data,value))
  self.assertEqual(before,(self.root/'prompts/viewer_generate.json').read_bytes())
 def test_edit_preserves_ids_and_rejects_sensitive_unknown_and_future(self):
  data=self.config('viewer_generate')
  for edit in ({'version':99},{'api_key':'not allowed'},{'items':[{'id':'different','title':'Cambio','prompt':'Hola'}]}):
   value={**data['content'],**edit}
   with self.assertRaises(ValueError):prompt_config.save(self.base,self.root,self.body(data,value))
  for key in ('../../secret','unknown','study_questions.json'):
   with self.assertRaises(ValueError):prompt_config.read(self.base,self.root,key,'subject')
 def test_single_format_placeholder_and_concept_required_placeholder(self):
  data=self.config('study_questions');value=copy.deepcopy(data['content']);value['generation']['prompt']='{source.secret}'
  with self.assertRaises(ValueError):prompt_config.save(self.base,self.root,self.body(data,value))
  data=self.config('viewer_concepts');value=copy.deepcopy(data['content']);value['generation']['prompt']='Sin datos'
  with self.assertRaises(ValueError):prompt_config.save(self.base,self.root,self.body(data,value))
 def test_conflict_restore_increments_config_revision_and_noop_does_not_write(self):
  data=self.config('viewer_generate');value=copy.deepcopy(data['content']);value['items'][0]['prompt']='Cambio {{selection}}';saved=prompt_config.save(self.base,self.root,self.body(data,value));self.assertEqual(saved['content']['config_version'],1)
  with self.assertRaises(RuntimeError):prompt_config.save(self.base,self.root,self.body(data,value))
  with self.assertRaises(RuntimeError):prompt_config.preview(self.base,self.root,self.body(data,value))
  restored=prompt_config.save(self.base,self.root,{**self.body(saved),'restore_revision':data['base_revision']});self.assertEqual(restored['content']['items'],data['content']['items']);self.assertEqual(restored['content']['config_version'],2);before=(self.root/'prompts/viewer_generate.json').read_bytes();self.assertFalse(prompt_config.save(self.base,self.root,self.body(restored))['changed']);self.assertEqual(before,(self.root/'prompts/viewer_generate.json').read_bytes())
 def test_audio_settings_share_revision_and_backups_with_editor(self):
  cfg=audio_settings.read(self.base);saved=audio_settings.save(self.base,{'profile':'academic' if cfg['saved']['profile']=='low' else 'low'},cfg['revision']);editor=prompt_config.read(self.base,self.root,'read_aloud','global');self.assertEqual(editor['base_revision'],saved['revision']);self.assertTrue(editor['history'])
  with patch.dict('os.environ',{'VIEWER_TTS_VOICE':'cedar'}):
   current=prompt_config.read(self.base,self.root,'read_aloud','global');value={**current['content'],'voice':'marin'}
   with self.assertRaises(ValueError):prompt_config.save(self.base,self.root,self.body(current,value))
 def test_http_inventory_preview_save_and_sample_gate(self):
  with patch.object(serve,'BASE_REPO',self.base),patch.object(serve,'repo_map',return_value={'test':{'root':self.root,'exists':True,'label':'Prueba'}}),patch.object(serve,'generate_markdown',return_value={'markdown':'Muestra'}) as provider:
   server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();url=f'http://127.0.0.1:{server.server_port}'
   def call(path,body=None,method=None):
    req=urllib.request.Request(url+path,data=json.dumps(body).encode() if body else None,method=method,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req) as r:return json.load(r)
   try:
    for path in ('library','cursada','tps','prompt-configs'):self.assertIn('items',call('/api/'+path+'?repo=test'))
    data=call('/api/prompt-config?repo=test&key=viewer_generate&scope=subject');value=copy.deepcopy(data['content']);value['items'][0]['prompt']='Nuevo {{selection}}';body={**self.body(data,value),'repo':'test','fragment':'Mi texto'};call('/api/prompt-preview',body);self.assertFalse(provider.called);saved=call('/api/prompt-config',body,'PUT');self.assertFalse(provider.called)
    sample={'repo':'test','key':'viewer_generate','scope':'subject','base_revision':saved['base_revision'],'effective_hash':saved['effective_hash'],'fragment':'Mi texto','action_id':'traducir'}
    with self.assertRaises(urllib.error.HTTPError) as blocked:call('/api/prompt-sample',sample)
    self.assertEqual(blocked.exception.code,400);blocked.exception.close();self.assertFalse(provider.called);call('/api/prompt-sample',{**sample,'confirm_api':True});self.assertEqual(provider.call_count,1)
    backup=call('/api/prompt-config?repo=test&key=viewer_generate&scope=subject&restore_revision='+data['base_revision']);self.assertEqual(backup['content']['items'],data['content']['items'])
   finally:server.shutdown();server.server_close();thread.join()
if __name__=='__main__':unittest.main()
