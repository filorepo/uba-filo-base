import base64,json,sys,tempfile,unittest,uuid
from pathlib import Path
from datetime import datetime,timezone
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import resources,exams,task_context,study_activity as activity,reading_list
from progress_scope import coverage

class OrganizationTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name).resolve();(self.root/'resumenes/mapa').mkdir(parents=True);(self.root/'resumenes/README.md').write_text('[Mapa](mapa/mapa.html)');(self.root/'resumenes/mapa/mapa.md').write_text('# Mapa\n\nTesis.');(self.root/'resumenes/mapa/mapa.html').write_text('<html><body><p>Mapa</p><a href="mapa.md">Fuente</a><script>window.parent.document.body.textContent="unsafe";fetch("/api/todo");</script><img src="https://example.org/x.png"></body></html>');(self.root/'book.md').write_text('Una tesis.');(self.root/'TODO.md').write_text('# TODO\n\n- [ ] Tarea\n  - Descripción anidada\n- [x] Otra\n')
 def test_resources_discover_register_conflict_and_no_overwrite(self):
  data=resources.catalog(self.root);self.assertEqual(len(data['items']),2);self.assertFalse((self.root/resources.REL).exists())
  html=next(i for i in data['items'] if i['path'].endswith('.html'));self.assertEqual(html['fallback_path'],'resumenes/mapa/mapa.md')
  body={'base_revision':data['revision'],'item':{**html,'title':'Mapa propio'}};saved=resources.save(self.root,body)
  with self.assertRaises(RuntimeError):resources.save(self.root,body)
  with self.assertRaises(ValueError):resources.save(self.root,{'base_revision':saved['revision'],'mode':'markdown','item':{'title':'Nuevo','path':html['path']}})
  fresh=resources.save(self.root,{'base_revision':saved['revision'],'mode':'markdown','item':{'title':'Nuevo','path':'resumenes/nuevo.md'}});self.assertEqual((self.root/'resumenes/nuevo.md').read_text(),'# Nuevo\n\n');self.assertEqual(len(fresh['items']),3)
 def test_paths_assets_and_html_csp(self):
  for path in ['../out.md','resumenes/../../out.md','%2emeta/secret.md','.meta/secret.md','https://example.org/a.md']:
   with self.assertRaises(ValueError):resources.resolve(self.root,path,exists=False)
  raw,csp,sources=resources.html_view(self.root,'test','resumenes/mapa/mapa.html');self.assertIn("connect-src 'none'",csp);self.assertIn('sandbox allow-scripts allow-modals',csp);self.assertNotIn('allow-same-origin',csp);self.assertNotIn('https://example.org',raw.decode());self.assertEqual(sources,['resumenes/mapa/mapa.md']);self.assertIn('nonce=',raw.decode())
  with self.assertRaises(ValueError):resources.asset(self.root,'resumenes/mapa/mapa.html','book.md')
 def test_import_file_without_ai(self):
  data=resources.save(self.root,{'base_revision':resources.revision(self.root),'mode':'import','content_base64':base64.b64encode(b'<p>Propio</p>').decode(),'item':{'title':'Propio','path':'resumenes/importado.html','type':'interactive'}})
  self.assertTrue(any(i['path']=='resumenes/importado.html' for i in data['items']))
 def test_coverage_required_missing_omitted_unknown_and_optional(self):
  items=[{'item_id':str(i),'path':f'{i}.md' if i!=9 else None,'requirement':'required','scope_confirmed':True,'provenance':'Docente'} for i in range(10)];items+=[items[0],{'path':'opt.md','requirement':'optional'},{'path':'unknown.md'}]
  progress={f'{i}.md':{'state':'Leído' if i<4 else 'Omitido' if i<6 else 'Por leer'} for i in range(9)}
  result=coverage({'items':items},progress);self.assertEqual((result['percent'],result['required'],result['missing'],result['omitted'],result['unknown']),(40,10,1,2,1));self.assertIsNone(coverage({'items':[{'path':'x'}]}, {})['percent'])
 def test_scope_does_not_inherit_whole_document_and_update_keeps_legacy(self):
  folder=self.root/'examenes/primer_parcial';folder.mkdir(parents=True);item={'item_id':'uno','path':'book.md','scope_ref':'70a–80b','requirement':'required','scope_confirmed':True,'provenance':'Docente'};(folder/'lecturas.json').write_text(json.dumps({'version':1,'items':[item]}));reading_list.update(self.root,{'path':'book.md','state':'Incorporado'});data=reading_list.catalog(self.root,'primer_parcial');self.assertIsNone(data['coverage']['percent']);reading_list.update(self.root,{'path':'book.md','item_id':'uno','tag':'primer_parcial','state':'Leído'});data=reading_list.catalog(self.root,'primer_parcial');self.assertEqual(data['coverage']['percent'],100);self.assertEqual(data['progress']['book.md']['state'],'Incorporado');self.assertEqual(exams.catalog(self.root)['items'][0]['id'],'primer_parcial')
 def test_active_exam_uses_next_date_not_catalog_order(self):
  from unittest.mock import patch
  tags={'tags':[{'id':'primer_parcial','label':'Primer parcial','examen':'Primer parcial'},{'id':'segundo_parcial','label':'Segundo parcial','examen':'Segundo parcial'}]}
  dates=[{'instance':'Primer parcial','date':'2020-09-19'},{'instance':'Segundo parcial','date':'2099-10-31'}]
  with patch.object(exams,'load_store',return_value=tags),patch.object(exams,'load_exams',return_value=dates),patch.object(exams.reading_list,'catalog',return_value={}):
   self.assertEqual(exams.catalog(self.root)['default_exam_id'],'segundo_parcial')
 def test_todo_conflict_now_nested_preserved_and_complete_keeps_description(self):
  data=task_context.catalog(self.root);body={'action':'now','base_revision':data['revision'],'items':[data['items'][0]['key']]};selected=task_context.mutate(self.root,body);self.assertTrue(selected['items'][0]['now'])
  with self.assertRaises(RuntimeError):task_context.mutate(self.root,{'action':'status','line':2,'status':'completo','base_revision':data['revision']})
  result=task_context.mutate(self.root,{'action':'status','line':2,'status':'completo','base_revision':selected['revision']});self.assertIn('- Descripción anidada',(self.root/'TODO.md').read_text());self.assertFalse(result['now'])
 def test_now_preserves_identity_with_duplicate_titles_and_line_shifts(self):
  (self.root/'TODO.md').write_text('# TODO\n\n- [ ] Igual\n- [ ] Igual\n- [ ] Final\n')
  data=task_context.catalog(self.root);second=data['items'][1];selected=task_context.mutate(self.root,{'action':'now','items':[second['key']],'base_revision':data['revision']})
  after=task_context.mutate(self.root,{'action':'delete','line':data['items'][0]['line'],'base_revision':selected['revision']})
  self.assertTrue(after['items'][0]['now']);self.assertFalse(after['items'][1]['now'])
  edited=task_context.mutate(self.root,{'action':'update','line':after['items'][0]['line'],'title':'Editada','description':'Dos\nlíneas','base_revision':after['revision']})
  self.assertTrue(edited['items'][0]['now']);self.assertEqual(edited['items'][0]['title'],'Editada')
 def test_capture_duda_preserves_note_and_stable_source_link(self):
  import annotation_store
  sidecar=self.root/'.meta/book.md.json';sidecar.parent.mkdir(exist_ok=True)
  note={'id':'duda/1%','type':'comment','quote':'Una tesis.','comment':'¿Por qué?','tags':['Duda']}
  annotation_store.write(sidecar,'book.md',[note],annotation_store.revision(sidecar),'test')
  original=sidecar.read_bytes();data=task_context.catalog(self.root)
  saved=task_context.mutate(self.root,{'action':'capture','path':'book.md','repo':'test','comment_id':'duda/1%','title':'Revisar tesis','description':'Mi borrador','base_revision':data['revision']})
  text=(self.root/'TODO.md').read_text();self.assertIn('#/test/__comment__/duda%252F1%2525/book.md',text);self.assertIn('Mi borrador',text);self.assertEqual(sidecar.read_bytes(),original)
  with self.assertRaises(ValueError):task_context.mutate(self.root,{'action':'capture','path':'book.md','repo':'test','comment_id':'eliminada','title':'No guardar','base_revision':saved['revision']})
  self.assertEqual((self.root/'TODO.md').read_text(),text)
 def test_corrupt_now_is_preserved(self):
  (self.root/task_context.NOW).parent.mkdir(exist_ok=True);(self.root/task_context.NOW).write_text('[]')
  with self.assertRaises(ValueError):task_context.catalog(self.root)
  self.assertEqual((self.root/task_context.NOW).read_text(),'[]')
 def test_http_routes_conflicts_large_import_and_opaque_origin_guard(self):
  import threading,urllib.request,urllib.error,serve
  from unittest.mock import patch
  from http.server import ThreadingHTTPServer
  with patch.object(serve,'BASE_REPO',self.root),patch.object(serve,'repo_map',return_value={'test':{'root':self.root,'exists':True}}):
   server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();base=f'http://127.0.0.1:{server.server_port}'
   def call(path,body=None,origin=None,dest=None,site=None):
    headers={'Content-Type':'application/json'}
    if origin:headers['Origin']=origin
    if dest:headers['Sec-Fetch-Dest']=dest
    if site:headers['Sec-Fetch-Site']=site
    request=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=headers)
    with urllib.request.urlopen(request) as response:
     raw=response.read();return json.loads(raw) if 'json' in response.headers.get('Content-Type','') else (raw,response.headers)
   try:
    with patch.object(serve.library,'thumbnail',return_value=b'cover'):
     self.assertEqual(call('/api/library-cover?repo=test&path=bibliografia/test.pdf',dest='image',site='same-origin')[0],b'cover')
     with self.assertRaises(urllib.error.HTTPError) as blocked:call('/api/library-cover?repo=test&path=bibliografia/test.pdf',origin='null',dest='image',site='same-origin')
     self.assertEqual(blocked.exception.code,403);blocked.exception.close()
    self.assertEqual(call('/api/exams?repo=test')['items'],[]);self.assertEqual(len(call('/api/task-context?repo=test')['items']),2)
    catalog=call('/api/resources?repo=test');self.assertFalse((self.root/resources.REL).exists());html,headers=call('/api/resource-html?repo=test&path=resumenes/mapa/mapa.html');self.assertIn("connect-src 'none'",headers['Content-Security-Policy']);self.assertEqual(call('/api/resource-sources?repo=test&path=resumenes/mapa/mapa.html')['paths'],['resumenes/mapa/mapa.md'])
    body={'repo':'test','base_revision':catalog['revision'],'mode':'import','content_base64':base64.b64encode(b'x'*2_100_000).decode(),'item':{'path':'resumenes/grande.txt','title':'Importado'}}
    saved=call('/api/resources',body);self.assertEqual((self.root/'resumenes/grande.txt').stat().st_size,2_100_000)
    with self.assertRaises(urllib.error.HTTPError) as conflict:call('/api/resources',body)
    self.assertEqual(conflict.exception.code,409);conflict.exception.close()
    with self.assertRaises(urllib.error.HTTPError) as forbidden:call('/api/task-context',{'repo':'test','action':'add','title':'No escribir'},'null')
    self.assertEqual(forbidden.exception.code,403);forbidden.exception.close();self.assertNotIn('No escribir',(self.root/'TODO.md').read_text());self.assertFalse(call('/api/activity?repo=test')['settings']['enabled']);self.assertEqual(call('/api/activity-export?repo=test')['events'],[])
    for headers in ({'origin':'null'},{'dest':'iframe'},{'dest':'image'}):
     with self.assertRaises(urllib.error.HTTPError) as blocked:call('/api/task-context?repo=test',**headers)
     self.assertEqual(blocked.exception.code,403);blocked.exception.close()
   finally:server.shutdown();server.server_close();thread.join()
 def event(self,kind='open',payload=None):
  return {'event_id':str(uuid.uuid4()),'session_id':str(uuid.uuid4()),'repo':'test','path':'book.md','mode':'text','kind':kind,'generation_id':'legacy','client_timestamp':datetime.now(timezone.utc).isoformat(),'payload':payload or {}}
 def test_activity_off_idempotency_and_overlapping_tabs(self):
  e=self.event();self.assertEqual(activity.append(self.root,'test',[e],False)['accepted'],0);self.assertFalse((self.root/'.meta/activity').exists());self.assertEqual(activity.append(self.root,'test',[e,e],True)['accepted'],1);self.assertEqual(activity.append(self.root,'test',[e],True)['accepted'],0)
  now=datetime.now(timezone.utc).timestamp();a=self.event('active_read',{'start':now-20,'end':now});b=self.event('active_read',{'start':now-10,'end':now});activity.append(self.root,'test',[a,b],True);summary=activity.summary(self.root);self.assertEqual(summary['opens'],1);self.assertEqual(summary['active_seconds'],20);self.assertFalse((self.root/'.meta/reading_progress.json').exists())
 def test_audio_seek_rejected_union_distinguishes_clock_and_content(self):
  now=datetime.now(timezone.utc).timestamp();payload={'start':now-10,'end':now,'content_start':10,'content_end':30,'part':0,'duration':100};a=self.event('audio_interval',payload);b=self.event('audio_interval',{**payload,'content_start':20,'content_end':40});activity.append(self.root,'test',[a,b],True);data=activity.summary(self.root);self.assertEqual(data['audio_clock_seconds'],10);self.assertEqual(data['listening'][0]['covered_seconds'],30);self.assertEqual(data['listening'][0]['played_seconds'],40)
  with self.assertRaises(ValueError):activity.append(self.root,'test',[self.event('audio_interval',{**payload,'content_end':100})],True)
  with self.assertRaises(ValueError):activity.append(self.root,'test',[self.event(payload={'answer':'No almacenar'})],True)
 def test_activity_settings_conflict_and_clear_only_activity(self):
  cfg=activity.settings(self.root);new=activity.configure(self.root,{'base_revision':cfg['revision'],'enabled':True});self.assertTrue(new['enabled'])
  with self.assertRaises(RuntimeError):activity.configure(self.root,{'base_revision':cfg['revision'],'enabled':False})
  activity.append(self.root,'test',[self.event()],True);activity.clear(self.root);self.assertEqual(activity.events(self.root),[]);self.assertTrue((self.root/'TODO.md').exists())
if __name__=='__main__':unittest.main()
