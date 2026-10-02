import copy,hashlib,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import guide_editor as ge,context_review as cr,super_guide as sg,study,authors

class Increment67Tests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);(self.root/'bibliografia').mkdir();(self.root/'bibliografia/fuentes.md').write_text('A son testimonios; B son fragmentos. Una premisa y conclusión.')
  (self.root/'.meta').mkdir();(self.root/'super_guia').mkdir();(self.root/'super_guia/README.md').write_text('# Fuente original\n## Tema\n')
  self.topic={'id':'u1','unit':'1','unit_title':'Unidad','code':'1','title':'Tema','description':'Alcance','questions':[{'question':'¿Qué sostiene?','scope':'Tesis','operations':['explicar']}],'answers':[{'answer':'Una respuesta.','sources':['bibliografia/fuentes.md'],'quotes':[]}],'source_paths':['bibliografia/fuentes.md']}
  self.state={'topics':{'u1':self.topic,'u2':{**copy.deepcopy(self.topic),'id':'u2','code':'2','title':'Otro tema'}}};(self.root/ge.STATE).write_text(json.dumps(self.state))
  (self.root/ge.OUTPUT).write_text(sg.render_markdown(course_label='Materia',program_path='programa.pdf',config={'version':1,'minimum_questions_per_topic':10},topics=list(self.state['topics'].values()),generated_at='2026-10-02'))
  (self.root/'.meta/bibliografia').mkdir();(self.root/'.meta/bibliografia/fuentes.md.json').write_text(json.dumps({'version':2,'annotations':[{'type':'comment','id':'c1','quote':'Una premisa','comment':'Comentario largo para repasar.','tags':['Duda']}]}))
 def tearDown(self):self.tmp.cleanup()
 def body(self,**kw):return {'question_id':ge.rows(self.root)[0]['id'],'base_revision':ge.revision(self.root),'status':'invalid','reason':'Premisa contradictoria',**kw}
 def test_readonly_projection_and_stable_slot_id(self):
  original=(self.root/ge.STATE).read_bytes();first=ge.catalog(self.root);self.state['topics']['u1']['questions'][0]['question']='Título corregido';(self.root/ge.STATE).write_text(json.dumps(self.state));second=ge.catalog(self.root);self.assertEqual(first['items'][0]['id'],second['items'][0]['id']);self.assertFalse((self.root/ge.EDIT).exists());self.assertNotEqual(first['revision'],second['revision'])
 def test_editorial_preview_no_writes_conflict_and_backup(self):
  body=self.body(answer='Nueva respuesta',question='Pregunta corregida');result=ge.preview(self.root,body);self.assertIn('Pregunta corregida',result['diff']);self.assertFalse((self.root/ge.EDIT).exists());ge.save(self.root,body)
  with self.assertRaises(RuntimeError):ge.save(self.root,body)
  old=(self.root/ge.EDIT).read_bytes();ge.save(self.root,self.body(status='needs_review'));self.assertEqual(next((self.root/'.meta/.backups/guide-editorial').glob('*.json')).read_bytes(),old)
 def test_invalid_key_blocks_creation_and_existing_attempt_without_provider(self):
  row=ge.save(self.root,self.body())['items'][0]
  with patch.object(study,'call_openai_json') as provider:
   result=study.create_guide_question(self.root,repo_id='12001',course_label='Materia',question_text='¿Qué sostiene?',question_id=row['id']);self.assertIn('error',result);provider.assert_not_called()
 def test_previous_pending_and_graded_attempts_are_not_recalculated(self):
  row=ge.rows(self.root)[0];ge.save(self.root,self.body())
  record={'id':'old','repo':'12001','origin':'super_guia','question':row['question'],'guide_question_id':row['id'],'guide_basis_hash':row['key_hash'],'status':'pending'}
  with patch.object(study,'load_config',return_value={}),patch.object(study,'load_progress',return_value={'version':1,'attempts':[record]}),patch.object(study,'call_openai_json') as provider:
   result=study.evaluate_answer(self.root,attempt_id='old',answer='Una respuesta')
   self.assertIn('error',result);provider.assert_not_called()
   graded={**record,'status':'evaluated','score':8}
   with patch.object(study,'load_progress',return_value={'version':1,'attempts':[graded]}):public=study.public_progress(self.root)['attempts'][0]
   self.assertEqual(public['score'],8);self.assertIn('guide_warning',public)

 def test_editorial_http_revision_and_logic_allowlist(self):
  import serve,threading,urllib.request,urllib.error
  from http.server import ThreadingHTTPServer
  repos={key:{'id':key,'root':self.root,'label':'Fixture','exists':True} for key in ('12001','12005')}
  server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler);thread=threading.Thread(target=server.serve_forever,daemon=True)
  def request(path,body=None):
   req=urllib.request.Request('http://127.0.0.1:'+str(server.server_port)+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json'})
   try:
    with urllib.request.urlopen(req) as response:return response.status,json.load(response)
   except urllib.error.HTTPError as exc:return exc.code,json.load(exc)
  with patch.object(serve,'repo_map',return_value=repos),patch.object(study,'call_openai_json') as provider:
   thread.start()
   try:
    status,data=request('/api/guide-editor?repo=12001');self.assertEqual(status,200)
    self.assertEqual(request('/api/guide-editor?repo=12005')[0],400)
    body={**self.body(),'repo':'12001'}
    self.assertEqual(request('/api/guide-preview',body)[0],200)
    self.assertFalse((self.root/ge.EDIT).exists())
    self.assertEqual(request('/api/guide-review',{**body,'confirm':True})[0],200)
    self.assertEqual(request('/api/guide-review',{**body,'confirm':True})[0],409)
    self.assertEqual(request('/api/study-guide-question',{'repo':'12005','guide_question':'Q'})[0],404)
    self.assertEqual(request('/api/guide-regenerate',{**body,'topic_id':'u1'})[0],400)
    provider.assert_not_called()
   finally:server.shutdown();server.server_close();thread.join()

 def test_ambiguous_legacy_text_rejected_id_succeeds(self):
  with self.assertRaises(ValueError):ge.check(self.root,text='¿Qué sostiene?')
  self.assertEqual(ge.check(self.root,ge.rows(self.root)[0]['id'])['topic_id'],'u1')
 def test_missing_and_changed_source_require_review(self):
  self.state['topics']['u1']['source_hashes']={'bibliografia/fuentes.md':'old'};(self.root/ge.STATE).write_text(json.dumps(self.state));self.assertEqual(ge.rows(self.root)[0]['status'],'needs_review');(self.root/'bibliografia/fuentes.md').unlink();self.assertFalse(ge.rows(self.root)[0]['sources'][0]['available'])
 def test_review_basis_and_key_hash_change(self):
  before=ge.rows(self.root)[0];ge.save(self.root,self.body(status='verified',answer='Otra clave'));after=ge.rows(self.root)[0];self.assertNotEqual(before['key_hash'],after['key_hash']);self.topic['answers'][0]['answer']='Nueva fuente';(self.root/ge.STATE).write_text(json.dumps(self.state));self.assertEqual(ge.rows(self.root)[0]['status'],'needs_review')
 def test_regenerate_preserves_other_topic_and_backups(self):
  old=(self.root/ge.OUTPUT).read_bytes();new=copy.deepcopy(self.topic);new['questions'][0]['id']='temporary';new['answers'][0]['answer']='Respuesta corregida';cfg={'version':1,'minimum_questions_per_topic':10};body={'topic_id':'u1','base_revision':ge.revision(self.root)}
  with patch.object(sg,'load_config',return_value=cfg),patch.object(sg,'_example_exam_context',return_value=([],'')),patch.object(sg,'_generate_topic',return_value=new):result=ge.regenerate(self.root,body,'Materia')
  now=json.loads((self.root/ge.STATE).read_text());self.assertEqual(now['topics']['u2'],self.state['topics']['u2']);self.assertEqual(now['topics']['u1']['questions'][0]['id'],ge.qid('u1',0,self.topic['questions'][0]));self.assertTrue(result['diff']);self.assertEqual((self.root/ge.OUTPUT).read_text().split('### 2 — Otro tema')[1],old.decode().split('### 2 — Otro tema')[1]);self.assertEqual(next((self.root/'.meta/.backups/guide-generation').rglob('README.md')).read_bytes(),old)
 def test_regeneration_provider_failure_preserves_bytes(self):
  before=(self.root/ge.STATE).read_bytes()
  with patch.object(sg,'load_config',return_value={}),patch.object(sg,'_example_exam_context',return_value=([],'')),patch.object(sg,'_generate_topic',side_effect=RuntimeError('Proveedor')):
   with self.assertRaises(RuntimeError):ge.regenerate(self.root,{'topic_id':'u1','base_revision':ge.revision(self.root)},'Materia')
  self.assertEqual((self.root/ge.STATE).read_bytes(),before)
 def test_partial_regeneration_rejects_missing_marker_before_provider(self):
  (self.root/ge.OUTPUT).write_text('Sección sin el encabezado esperado.')
  with patch.object(sg,'_generate_topic') as provider:
   with self.assertRaises(ValueError):ge.regenerate(self.root,{'topic_id':'u1','base_revision':ge.revision(self.root)},'Materia')
   provider.assert_not_called()
 def test_full_generation_preserves_corrupt_checkpoint_without_provider(self):
  (self.root/ge.STATE).write_text('{broken');before=(self.root/ge.OUTPUT).read_bytes()
  with patch.object(sg,'load_config',return_value={}),patch.object(sg,'_latest_program',return_value=self.root/'programa.pdf'),patch.object(sg,'_pdf_text',return_value='Programa'),patch.object(sg,'parse_program_topics',return_value=[self.topic]),patch.object(sg,'_example_exam_context',return_value=([],'')),patch.object(sg,'call_openai_json') as provider:
   result=sg.generate_super_guide(self.root,repo_id='12001',course_label='Materia',replace=True)
   self.assertIn('error',result);provider.assert_not_called()
  self.assertEqual((self.root/ge.STATE).read_text(),'{broken');self.assertEqual((self.root/ge.OUTPUT).read_bytes(),before)
 def test_prompt_editor_exposes_inherited_premises_without_writing(self):
  import prompt_config
  base=Path(__file__).resolve().parents[2];cfg=json.loads((base/'templates/TEMPLATE_SUPER_GUIA.json').read_text());defaults=cfg.pop('premises');result=prompt_config.validate(base,self.root,'super_guia','subject',cfg)
  self.assertEqual(result['premises'],defaults);self.assertNotIn('premises',cfg);self.assertFalse((self.root/'prompts/super_guia.json').exists())
 def test_duplicate_questions_rejected(self):
  with self.assertRaises(RuntimeError):sg._question_list({'questions':[{'question':'Duplicada'}]*10},10)
 def test_generic_premise_check_precedes_answers_dk_fixture(self):
  qs=[{'question':f'Distinga fragmentos A y testimonios B, caso {n}','scope':'Fuentes','operations':['comparar']} for n in range(10)]
  premise={'items':[{'number':n+1,'status':'contradicted','reason':'A/B invertidos','path':'bibliografia/fuentes.md','quote':'A son testimonios; B son fragmentos.'} for n in range(10)]}
  answers={'answers':[{'number':n+1,'answer':'La premisa está invertida.','sources':['bibliografia/fuentes.md'],'quotes':[]} for n in range(10)]};cfg={'minimum_questions_per_topic':10,'questions':{'system':'Preguntas','prompt':'{topic_title}'},'answers':{'system':'Respuestas','prompt':'{sources}'}}
  with patch.object(sg,'_source_context',return_value=(['bibliografia/fuentes.md'],'A son testimonios; B son fragmentos.',{'bibliografia/fuentes.md':'A son testimonios; B son fragmentos.'})),patch.object(sg,'call_openai_json',side_effect=[{'questions':qs},premise,answers]) as provider:
   result=sg._generate_topic(self.root,'Materia',self.topic,cfg,[],'')
  self.assertEqual([c.kwargs['schema_name'] for c in provider.call_args_list],['super_guia_questions','guide_premises','super_guia_answers']);self.assertTrue(all(a['editorial_status']=='needs_review' for a in result['answers']));self.assertEqual(len({q['id'] for q in result['questions']}),10)
 def test_comment_self_assessment_reveal_required_and_append_only(self):
  b={'path':'bibliografia/fuentes.md','comment_id':'c1','choice':'hard','revealed':False}
  with self.assertRaises(ValueError):cr.save(self.root,b)
  with patch.object(cr.learning,'config',return_value={'review_days':[1,3,7,14]}):
   cr.save(self.root,{**b,'revealed':True});cr.save(self.root,{**b,'revealed':True,'choice':'easy'})
  self.assertEqual(len(cr.load(self.root)['events']),2);self.assertEqual(len(cr.catalog(self.root)['items']),1);self.assertFalse((self.root/'.meta/study_progress.json').exists())
 def test_changed_comment_and_lost_source_are_explicit(self):
  with patch.object(cr.learning,'config',return_value={'review_days':[1,3]}):cr.save(self.root,{'path':'bibliografia/fuentes.md','comment_id':'c1','choice':'later','revealed':True})
  path=self.root/'.meta/bibliografia/fuentes.md.json';v=json.loads(path.read_text());v['annotations'][0]['comment']='Editado';path.write_text(json.dumps(v));self.assertTrue(cr.catalog(self.root)['items'][0]['changed']);(self.root/'bibliografia/fuentes.md').unlink();self.assertFalse(cr.catalog(self.root)['items'][0]['available'])
 def test_private_comment_path_rejected(self):
  with self.assertRaises(ValueError):cr.comment(self.root,'../other.md','c1')
 def test_error_notebook_requires_literal_evidence_null_not_invented(self):
  a={'id':'a','score':None,'question':'Q','findings':[{'message':'Hallazgo','evidence_id':'e','evidence_quote':'Texto'}],'evidence':[{'id':'e','excerpt':'Texto exacto','path':'bibliografia/fuentes.md'}]}
  with patch.object(study,'load_progress',return_value={'attempts':[a,{**a,'id':'b','findings':[{'evidence_id':'e','evidence_quote':'Ausente'}]}]}):items=cr.errors(self.root)['items']
  self.assertEqual(len(items),1);self.assertIsNone(items[0]['score'])
 def test_author_cross_subject_paths_and_mtime_invalidation(self):
  (self.root/'carrera/autores').mkdir(parents=True);card={'version':1,'id':'heraclito','name':'Heráclito','aliases':['Heraclito'],'body_md':'Una ficha','review_status':'reviewed','sources':[{'kind':'url','label':'Fuente','ref':'https://example.org/source'}]};(self.root/'carrera/autores/heraclito.json').write_text(json.dumps(card));p=self.root/'bibliografia/fuentes.md';p.write_text('Heráclito aparece aquí.');repos={'a':{'root':self.root},'b':{'root':self.root}};rows=authors.occurrences(self.root,'heraclito',repos)['items'];self.assertEqual({r['repo'] for r in rows},{'a','b'});p.write_text('Nadie.');self.assertEqual(authors.occurrences(self.root,'heraclito',repos)['total'],0);p.rename(p.with_name('renombrado.md'));self.assertEqual(authors.occurrences(self.root,'heraclito',repos)['total'],0)
if __name__=='__main__':unittest.main()
