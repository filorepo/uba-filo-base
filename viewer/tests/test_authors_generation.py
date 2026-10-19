import json
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import authors
import generate
import media
from concept_maps import validate_map

class AuthorTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name)
        self.body={'version':1,'id':'platon','name':'Platón','aliases':['Platon'],'body_md':'Una ficha revisada.','review_status':'reviewed','sources':[{'kind':'url','label':'Fuente','ref':'https://example.org/plato'}]}
    def save(self): return authors.save(self.root,'platon',self.body,authors.ABSENT)
    def test_edit_conflict_and_exact_backup(self):
        card=self.save();path=authors.path_for(self.root,'platon');raw=path.read_bytes()
        newer=authors.save(self.root,'platon',{**self.body,'body_md':'Nueva lectura.'},card['revision'])
        self.assertNotEqual(newer['revision'],card['revision'])
        self.assertEqual((self.root/'.meta/.backups/authors/platon'/f"{card['revision']}.json").read_bytes(),raw)
        with self.assertRaisesRegex(RuntimeError,'conflict'): authors.save(self.root,'platon',self.body,card['revision'])
        self.assertEqual(authors.get(self.root,'platon')['body_md'],'Nueva lectura.')
    def test_catalog_read_only_and_alias_collision(self):
        self.save();before=authors.path_for(self.root,'platon').read_bytes();index=authors.catalog(self.root)
        self.assertEqual(index['items'][0]['name'],'Platón');self.assertEqual(before,authors.path_for(self.root,'platon').read_bytes())
        with self.assertRaisesRegex(ValueError,'ambiguo'): authors.save(self.root,'otro',{**self.body,'id':'otro','name':'PLATÓN'},authors.ABSENT)
    def test_corrupt_future_and_traversal_fail_closed(self):
        card=self.save();path=authors.path_for(self.root,'platon');path.write_text('{broken')
        with self.assertRaises(ValueError): authors.catalog(self.root)
        path.write_text(json.dumps({**self.body,'version':2}))
        with self.assertRaises(ValueError): authors.get(self.root,'platon')
        for ident in ['../x','a/b','PLATON','']:
            with self.assertRaises(ValueError): authors.path_for(self.root,ident)
        nested=self.root/'nested';(nested/'carrera').mkdir(parents=True);(nested/'carrera/autores').symlink_to(self.root/'carrera/autores',target_is_directory=True)
        with self.assertRaisesRegex(ValueError,'fuera'):authors.path_for(nested,'platon')
    def test_occurrences_pagination_excludes_symlinks_and_private_files(self):
        self.save();repo=self.root/'materia';repo.mkdir()
        for i in range(3): (repo/f'{i}.md').write_text('PLATÓN y platon. Neoplatonismo.')
        (repo/'.meta').mkdir();(repo/'.meta/private.md').write_text('Platón')
        outside=self.root/'outside.md';outside.write_text('Platón');(repo/'outside.md').symlink_to(outside)
        result=authors.occurrences(self.root,'platon',{'x':{'root':repo}},1,1)
        self.assertEqual(result['total'],3);self.assertEqual(result['items'][0]['count'],2);self.assertEqual(result['items'][0]['path'],'1.md')
    def test_http_endpoints_revision_conflict_and_invalid_policy(self):
        import threading
        from http.server import ThreadingHTTPServer
        from urllib.request import Request,urlopen
        from urllib.error import HTTPError
        import serve
        server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler)
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        with patch.object(serve,'BASE_REPO',self.root),patch.object(serve,'repo_map',return_value={'test':{'root':self.root,'exists':True}}):
            thread.start();base=f'http://127.0.0.1:{server.server_port}'
            def put(revision):
                req=Request(base+'/api/author',data=json.dumps({'id':'platon','body':self.body,'base_revision':revision}).encode(),method='PUT',headers={'Content-Type':'application/json'})
                with urlopen(req) as response:return json.load(response)
            try:
                card=put(authors.ABSENT)
                with urlopen(base+'/api/authors') as response:self.assertEqual(json.load(response)['items'][0]['id'],'platon')
                with urlopen(base+'/api/author?id=platon') as response:self.assertEqual(json.load(response)['revision'],card['revision'])
                with self.assertRaises(HTTPError) as conflict:put(authors.ABSENT)
                self.assertEqual(conflict.exception.code,409);self.assertEqual(json.loads(conflict.exception.read())['code'],'author_conflict');conflict.exception.close()
                (self.root/'prompts').mkdir();(self.root/'prompts/viewer_generate.json').write_text('{"items":[]}');(self.root/'prompts/comment_generation.json').write_text('{"version":2}')
                with self.assertRaises(HTTPError) as bad:urlopen(base+'/api/generate-prompts?repo=test')
                self.assertEqual(bad.exception.code,400);bad.exception.close()
            finally:server.shutdown();server.server_close();thread.join()
    def test_unreviewed_is_explicit_and_sources_required(self):
        self.body['review_status']='draft';self.assertEqual(self.save()['review_status'],'draft')
        with self.assertRaises(ValueError): authors.validate({**self.body,'sources':[]},'platon')
    def test_wikidata_suggestion_creates_standardized_draft(self):
        index=self.root/'carrera/author_names.json';index.parent.mkdir(parents=True)
        index.write_text(json.dumps({'version':1,'items':[{'qid':'Q4418','name':'Empédocles','aliases':['Empedocles'],'sep_url':'https://plato.stanford.edu/entries/empedocles/'}]},ensure_ascii=False))
        entity={'entities':{'Q4418':{'labels':{'es':{'value':'Empédocles'},'en':{'value':'Empedocles'}},'aliases':{'es':[],'en':[]},'descriptions':{'es':{'value':'filósofo griego'}},'sitelinks':{'eswiki':{'title':'Empédocles'}}}}}
        payloads=iter([entity])
        opener=lambda request,timeout=0:io.BytesIO(json.dumps(next(payloads)).encode())
        result=authors.search_candidates(self.root,'Emp',opener)
        self.assertEqual(result['items'][0]['qid'],'Q4418')
        card=authors.create_from_wikidata(self.root,'Q4418','12001','texto.md',opener)
        self.assertTrue(card['created']);self.assertEqual(card['review_status'],'draft')
        self.assertEqual(card['wikidata']['qid'],'Q4418');self.assertIn('### Perfil histórico',card['body_md'])
        self.assertEqual(card['content_schema_version'],1);self.assertEqual(card['sep']['mode'],'sintesis-original-es')
        self.assertEqual(card['sources'][0]['ref'],'https://plato.stanford.edu/entries/empedocles/')
        self.assertIn('Empedocles',card['aliases']);self.assertEqual(card['sources'][-1]['kind'],'local')
        with self.assertRaisesRegex(ValueError,'instrucciones de la plantilla'):
            authors.validate({**card,'review_status':'reviewed'},card['id'])
    def test_matching_aliases_expands_honorific_variants(self):
        aliases=authors.matching_aliases(['Santo Tomás de Aquino'])
        self.assertIn('tomas de aquino',aliases);self.assertIn('st. tomas de aquino',aliases)
    def test_local_name_search_prioritizes_canonical_surname(self):
        index=self.root/'carrera/author_names.json';index.parent.mkdir(parents=True)
        index.write_text(json.dumps({'version':1,'items':[
            {'qid':'Q1','name':'Figura secundaria','aliases':['Pseudo-Kant']},
            {'qid':'Q9312','name':'Immanuel Kant','aliases':['Kant, Immanuel']},
            {'qid':'Q9364','name':'Jean-Paul Sartre','aliases':['Sartre, Jean-Paul']},
        ]}))
        self.assertEqual(authors.search_candidates(self.root,'kant')['items'][0]['name'],'Immanuel Kant')
        self.assertEqual(authors.search_candidates(self.root,'sartre')['items'][0]['name'],'Jean-Paul Sartre')

class GenerationTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name)
        (self.root/'prompts').mkdir();(self.root/'prompts/viewer_generate.json').write_text(json.dumps({'items':[{'id':i,'title':i,'prompt':'Explicá {{selection}}. {{source}}'} for i in ['explicar','ejemplo','contrapunto','analogia','pregunta','traducir']]}))
    def test_six_ids_and_five_grouped_actions(self):
        items=generate.public_prompt_items(self.root);self.assertEqual(len(items),11);self.assertEqual([i['id'] for i in items[:6]],['explicar','ejemplo','contrapunto','analogia','pregunta','traducir']);self.assertEqual({i['group'] for i in items},{'Entender','Relacionar','Organizar','Practicar'})
    def test_override_and_invalid_policy_without_api(self):
        path=self.root/'prompts/comment_generation.json';path.write_text(json.dumps({'system':'Política específica.'}));self.assertEqual(generate.generation_policy(self.root)['system'],'Política específica.')
        path.write_text(json.dumps({'version':2}))
        with patch.object(generate,'_call_openai') as call:
            self.assertIn('error',generate.generate_markdown(self.root,'explicar','Pasaje'));call.assert_not_called()
    def test_grounding_hashes_and_no_unknown_urls(self):
        with patch.object(generate,'_call_openai',return_value='Una interpretación del texto.') as call:
            out=generate.generate_markdown(self.root,'explicar','Una tesis.');self.assertEqual(len(out['source_hash']),64);self.assertEqual(len(out['config_hash']),64);self.assertIn('Conservá negaciones',call.call_args.args[0]);self.assertIn('Una tesis.',call.call_args.args[1])
        with patch.object(generate,'_call_openai',return_value='[Inventada](https://not-supplied.invalid/a)'):
            self.assertIn('error',generate.generate_markdown(self.root,'explicar','Una tesis.'))
    def test_map_data_and_rejection_of_invalid_edges(self):
        graph={'nodes':[{'id':'a','label':'Tesis'},{'id':'b','label':'Razón'}],'edges':[{'from':'b','to':'a','label':'fundamenta'}]}
        with patch.object(generate,'call_openai_json',return_value={'markdown':'La razón fundamenta la tesis.','concept_map':graph}) as call:
            out=generate.generate_markdown(self.root,'mapa_conceptual','La razón fundamenta la tesis.');self.assertEqual(out['concept_map'],graph);self.assertEqual(call.call_args.kwargs['schema_name'],'selection_concept_map')
        graph['edges'][0]['from']={}
        with self.assertRaises(ValueError): validate_map(graph)
    def test_twelve_editorial_passages_reach_provider_with_grounding(self):
        fixture=json.loads((Path(__file__).parent/'fixtures/generation_editorial.json').read_text())['fixtures']
        self.assertEqual(len(fixture),12)
        for item in fixture:
            with self.subTest(item=item['id']),patch.object(generate,'_call_openai',return_value='Salida simulada para validar integración.') as call:
                out=generate.generate_markdown(self.root,'comparar',item['selection'],item['path'])
                self.assertEqual(out['source_hash'],item['source_hash']);self.assertIn(item['selection'],call.call_args.args[1]);self.assertIn('premisa contradice',call.call_args.args[0])
                self.assertEqual(item['human_evaluation'],'pending')
    def test_bounds_and_translation_preservation(self):
        with patch.object(generate,'_call_openai',return_value='# Título\n\nNegación.') as call:
            self.assertEqual(generate.generate_markdown(self.root,'traducir','# Title\n\nNegation.')['markdown'],'# Título\n\nNegación.')
            self.assertIn('error',generate.generate_markdown(self.root,'explicar','x'*24001));self.assertEqual(call.call_count,1)

    def test_simplify_does_not_append_selected_text(self):
        selection = 'La selección original del pasaje.'
        prompt_path = self.root / 'prompts/viewer_generate.json'
        prompt_data = json.loads(prompt_path.read_text())
        prompt_data['items'].append({'id': 'simplificar', 'title': 'Simplificar', 'prompt': '{{selection}}'})
        prompt_path.write_text(json.dumps(prompt_data))
        generated = (
            '### Texto simplificado\n\n'
            'El pasaje explicado con palabras más sencillas.\n\n'
            'Texto seleccionado:\n'
            f'{selection}\n\n'
            'Contexto del documento abierto:\n'
            'Documento de prueba.'
        )
        with patch.object(generate, '_call_openai', return_value=generated):
            result = generate.generate_markdown(self.root, 'simplificar', selection)
        self.assertEqual(
            result['markdown'],
            '### Texto simplificado\n\nEl pasaje explicado con palabras más sencillas.',
        )
        self.assertNotIn(selection, result['markdown'])

class RichDataTests(unittest.TestCase):
    def test_media_reference_validation_and_ids(self):
        item={'kind':'video','title':'Una explicación','url':'https://example.org/video','source_url':'https://example.org/source'}
        row=media.validate_media([item])[0];self.assertTrue(row['id'].startswith('media-'));self.assertEqual(row['provenance'],'user_reference')
        for url in ['javascript:alert(1)','data:text/html,x','https://user:pass@example.org/x','//example.org/x']:
            with self.assertRaises(ValueError): media.validate_media([{**item,'url':url}])
    def test_known_source_only_resolution(self):
        refs=media.source_references('![Figura](fig.png) [Fuente](https://example.org/source)')
        self.assertEqual(media.resolve_output(f"![Figura](media:{refs[0]['id']})",refs),'![Figura](fig.png)')
        for text in ['![Otra](x.png)','[X](media:unknown)','[X](javascript:alert(1))']:
            with self.assertRaises(ValueError): media.resolve_output(text,refs)
    def test_map_bounds_and_safe_strings(self):
        graph={'nodes':[{'id':'a','label':'<script>dato</script>'}],'edges':[]};self.assertEqual(validate_map(graph),graph)
        for graph in [{'nodes':[],'edges':[]},{'nodes':[{'id':'a','label':'x'}]*8,'edges':[]},{'nodes':[{'id':'a','label':'x'}],'edges':[{'from':'a','to':'missing','label':'implica'}]}]:
            with self.assertRaises(ValueError):validate_map(graph)

if __name__=='__main__':unittest.main()
