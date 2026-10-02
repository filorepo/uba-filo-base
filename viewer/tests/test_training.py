import base64
import copy
import json
import tempfile
import unittest
import uuid
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

import learning
import study
import training
from test_study import CONFIG
from test_learning import PROGRAM, QUESTION, EVALUATION


class TrainingTests(unittest.TestCase):
    def test_audio_frequency_override_preserves_prompts_and_checks_limits(self):
        target=self.root/'prompts/training.json'
        original=training.config(self.root)
        target.write_text(json.dumps({'version':3,'audio':{'paragraphs':4,'seconds':420}}))
        effective=training.config(self.root)
        self.assertEqual((effective['audio']['paragraphs'],effective['audio']['seconds']),(4,420))
        self.assertEqual(effective['audio']['round_instruction'],original['audio']['round_instruction'])
        for value in ({'paragraphs':0},{'paragraphs':True},{'seconds':30},{'seconds':1801}):
            target.write_text(json.dumps({'audio':value}))
            with self.assertRaises(ValueError): training.config(self.root)

    def test_audio_round_cached_scope_oral_atomic_and_idempotent(self):
        import read_aloud
        base = self.root / 'base'
        source = self.root / 'bibliografia/menon.md'
        source.write_text('Primera tesis.\n\nSegunda relación.\n\nTercera distinción.\n\nCONTENIDO FUTURO.')
        manifest = read_aloud.prepare_manifest(base, '12001', 'bibliografia/menon.md', source)
        body = {'round_id': str(uuid.uuid4()), 'path':'bibliografia/menon.md', 'start':0, 'end':2, 'excerpt':'INJECTED'}
        generated = {'questions':[{**QUESTION, 'question':f'Pregunta {i}'} for i in range(3)]}
        with patch.object(study, 'call_openai_json', return_value=generated) as provider:
            result = training.audio_round(self.root,base,'12001',body)
            self.assertNotIn('error',result)
            self.assertEqual(len(result['attempts']),3)
            self.assertTrue(all(a['answer_mode']=='oral' and 'ideal_answer' not in a and 'expected_points' not in a for a in result['attempts']))
            prompt=provider.call_args.args[1]
            self.assertIn('Primera tesis.',prompt)
            self.assertNotIn('CONTENIDO FUTURO',prompt)
            self.assertNotIn('INJECTED',prompt)
            again=training.audio_round(self.root,base,'12001',body)
            self.assertEqual([a['id'] for a in result['attempts']],[a['id'] for a in again['attempts']])
            self.assertEqual(provider.call_count,1)
        stored=study.load_progress(self.root)['attempts']
        self.assertEqual(len(stored),3)
        self.assertTrue(all(a['evidence'][0]['id']=='AUDIO' and len(a['evidence'])==1 for a in stored))
        with patch.object(study,'call_openai_json',return_value=EVALUATION) as provider:
            grade=study.evaluate_answer(self.root,attempt_id=stored[0]['id'],answer='Mi explicación oral, con una repetición.')
        self.assertEqual(grade['score'],7)
        self.assertIn('recuperación oral inmediata',provider.call_args.args[0])
        self.assertIn('transcripción',provider.call_args.args[1])
        self.assertNotIn('CONTENIDO FUTURO',provider.call_args.args[1])
        self.assertIn('error',training.audio_round(self.root,base,'12001',{**body,'end':3}))
        self.assertIn('error',training.audio_round(self.root,base,'12001',{**body,'start':-1}))

    def test_audio_round_uses_exact_generation_and_supports_old_history(self):
        import audio_generations
        import read_aloud
        from storage import atomic_json
        source=self.root/'bibliografia/menon.md';base=self.root/'base';path='bibliografia/menon.md'
        ident=str(uuid.uuid4())
        folder=audio_generations.generation_dir(base,'12001',path,ident)
        atomic_json(folder/'manifest.json',{'version':2,'repo':'12001','path':path,'generation_id':ident,'chunks':['Una tesis escuchada.'],'paragraphs':['Una tesis escuchada.']})
        source.write_text('Una fuente posterior. TABLA OMITIDA.')
        body={'round_id':str(uuid.uuid4()),'path':path,'start':0,'end':0,'generation_id':ident}
        generated={'questions':[{**QUESTION,'question':f'Pregunta {i}'} for i in range(3)]}
        with patch.object(study,'call_openai_json',return_value=generated) as provider:
            result=training.audio_round(self.root,base,'12001',body)
            self.assertNotIn('error',result)
            prompt=provider.call_args.args[1]
            self.assertIn('Una tesis escuchada.',prompt);self.assertNotIn('TABLA OMITIDA',prompt)
            self.assertTrue(all(a['audio_round']['generation_id']==ident for a in study.load_progress(self.root)['attempts']))
            other=str(uuid.uuid4());otherfolder=audio_generations.generation_dir(base,'12001',path,other)
            atomic_json(otherfolder/'manifest.json',{'version':2,'repo':'12001','path':path,'generation_id':other,'chunks':['Una tesis escuchada.'],'paragraphs':['Una tesis escuchada.']})
            self.assertIn('error',training.audio_round(self.root,base,'12001',{**body,'generation_id':other}))
        read_aloud.prepare_manifest(base,'12001',path,source)
        oldbody={'round_id':str(uuid.uuid4()),'path':path,'start':0,'end':0}
        with patch.object(study,'call_openai_json',return_value=generated) as provider:
            first=training.audio_round(self.root,base,'12001',oldbody)
            progress=study.load_progress(self.root)
            for attempt in progress['attempts']:
                if attempt.get('audio_round',{}).get('id')==oldbody['round_id']:attempt['audio_round'].pop('generation_id',None)
            # Use the history writer's canonical path.
            atomic_json(study._history_path(self.root),progress)
            again=training.audio_round(self.root,base,'12001',oldbody)
            self.assertEqual([a['id'] for a in first['attempts']],[a['id'] for a in again['attempts']]);self.assertEqual(provider.call_count,1)

    def test_audio_round_incomplete_generation_does_not_save_partial_history(self):
        import read_aloud
        base=self.root/'base';source=self.root/'bibliografia/menon.md'
        read_aloud.prepare_manifest(base,'12001','bibliografia/menon.md',source)
        with patch.object(study,'call_openai_json',return_value={'questions':[QUESTION]}):
            result=training.audio_round(self.root,base,'12001',{'round_id':str(uuid.uuid4()),'path':'bibliografia/menon.md','start':0,'end':0})
        self.assertIn('error',result)
        self.assertEqual(study.load_progress(self.root)['attempts'],[])
        with patch.object(study,'call_openai_json',return_value={'questions':[QUESTION]*3}):
            result=training.audio_round(self.root,base,'12001',{'round_id':str(uuid.uuid4()),'path':'bibliografia/menon.md','start':0,'end':0})
        self.assertIn('error',result)
        self.assertEqual(study.load_progress(self.root)['attempts'],[])

    def test_legacy_audio_paragraphs_require_matching_text_and_preserve_cache(self):
        import read_aloud
        source=self.root/'bibliografia/menon.md'
        source.write_text('Una idea larga.\n\nOtra idea.')
        legacy={'chunks':['Una idea', 'larga.\n\nOtra idea.']}
        bounds=read_aloud.listening_paragraphs(legacy,source)
        self.assertEqual(len(bounds),2)
        self.assertEqual(bounds[0]['end'],15)
        source.write_text('Una idea cambiada.\n\nOtra idea.')
        self.assertEqual(read_aloud.listening_paragraphs(legacy,source),[])
        self.assertNotIn('paragraphs',legacy)
        source.write_text('Una idea larga.\n\nOtra idea.')
        self.assertEqual(len(read_aloud.listening_paragraphs({'chunks':['Una i dea larga.\n\nOtra idea.']},source)),2)

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "prompts").mkdir()
        (self.root / "prompts/study_questions.json").write_text(json.dumps(CONFIG))
        (self.root / "bibliografia").mkdir()
        (self.root / "bibliografia/menon.md").write_text("La reminiscencia presupone una tesis. Método e hipótesis permiten reconstruir premisas.")
        self.program = patch.object(study, "_program_context", return_value=("programa.pdf", PROGRAM))
        self.program.start()
        self.counter = 0

    def tearDown(self):
        self.program.stop()
        self.temp.cleanup()

    def plan(self, **fields):
        return training.save_plan(self.root, "12001", {"name":"Primer parcial", "date":(date.today()+timedelta(days=4)).isoformat(),
            "profile_id":"written", "topic_ids":["u1-a","u1-b"], "provenance":"Docente en clase", "confirmed":True, **fields})

    def simulation(self):
        p = self.plan()
        return training.create_simulation(self.root,"12001",{"plan_id":p["id"],"count":2,"minutes":40,"confirm_cost":True})

    def question(self, *args, **kwargs):
        self.counter += 1
        return {**QUESTION, "question":f"Pregunta {self.counter}: ¿qué presupone la reminiscencia?"}

    def action(self, sim, action, **fields):
        return training.simulation_action(self.root,"12001",{"id":sim["id"],"revision":sim["revision"],"action":action,**fields})

    def ready(self):
        sim = self.simulation()
        with patch.object(study,"call_openai_json",side_effect=self.question):
            sim = self.action(sim,"step")
            sim = self.action(sim,"step")
        self.assertEqual(sim["status"],"ready",sim)
        return sim

    def test_plan_needs_explicit_scope_and_source(self):
        for bad in ({"confirmed":False},{"topic_ids":[]},{"topic_ids":["not-current"]},{"provenance":""},{"date":"TBD"}):
            self.assertIn("error",self.plan(**bad))
        self.assertFalse((self.root/training.PLANS).exists())

    def test_plan_revision_and_program_change(self):
        p = self.plan()
        self.assertIn("error",self.plan(id=p["id"],revision=0))
        p2 = self.plan(id=p["id"],revision=p["revision"],name="Parcial actualizado")
        self.assertEqual(p2["revision"],2)
        with patch.object(study,"_program_context",return_value=("programa.pdf",PROGRAM+"cambio")):
            self.assertFalse(training.agenda(self.root,"12001",p2)["valid"])
            self.assertIn("error",training.create_simulation(self.root,"12001",{"plan_id":p2["id"],"confirm_cost":True}))

    def test_agenda_uses_confirmed_scope_and_stops_at_exam(self):
        p = self.plan(topic_ids=["u1-a"])
        with patch.object(study,"call_openai_json") as call:
            agenda = training.agenda(self.root,"12001",p)
            call.assert_not_called()
        self.assertEqual(len(agenda["days"]),5)
        self.assertTrue(agenda["days"][-1]["exam_day"])
        self.assertEqual(len(agenda["days"][-1]["tasks"]),1)
        self.assertTrue(all(t["topic_id"] == "u1-a" for d in agenda["days"] for t in d["tasks"]))

    def test_plan_rejects_practice_outside_scope(self):
        p=self.plan(topic_ids=["u1-a"])
        with patch.object(study,"call_openai_json") as call:
            result=study.create_question(self.root,repo_id="12001",course_label="Antigua",complexity=3,topic_id="u1-b",plan_id=p["id"])
            self.assertIn("error",result); call.assert_not_called()

    def test_generation_checkpoint_and_no_early_keys_or_hints(self):
        sim=self.simulation()
        with patch.object(study,"call_openai_json",side_effect=self.question) as call:
            sim=self.action(sim,"step")
            self.assertEqual(call.call_count,1)
        self.assertEqual(len(sim["attempt_ids"]),1)
        self.assertEqual(sim["questions"],[])
        ident=sim["attempt_ids"][0]
        with patch.object(study,"call_openai_json") as call:
            self.assertIn("error",study.study_hint(self.root,ident))
            self.assertIn("error",study.evaluate_answer(self.root,attempt_id=ident,answer="No entregar aún"))
            call.assert_not_called()

    def test_failed_generation_can_resume_without_duplicates(self):
        sim=self.simulation()
        with patch.object(study,"call_openai_json",side_effect=self.question):
            sim=self.action(sim,"step")
        with patch.object(study,"call_openai_json",side_effect=RuntimeError("timeout")):
            self.assertIn("error",self.action(sim,"step"))
        self.assertEqual(len(training._sim(self.root,sim["id"])["attempt_ids"]),1)
        with patch.object(study,"call_openai_json",side_effect=self.question):
            sim=self.action(sim,"step")
        self.assertEqual(sim["status"],"ready")
        self.assertEqual(len(study.load_progress(self.root)["attempts"]),2)

    def test_drafts_survive_reload_and_revision_conflict(self):
        sim=self.action(self.ready(),"start")
        q=sim["attempt_ids"][0]
        saved=self.action(sim,"draft",answers={q:"Borrador persistido"})
        self.assertEqual(self.action(saved,"get")["answers"][q],"Borrador persistido")
        self.assertIn("error",self.action(sim,"draft",answers={q:"Otra pestaña"}))

    def test_delivery_is_frozen_then_all_evaluated(self):
        sim=self.action(self.ready(),"start")
        sim=self.action(sim,"submit",answers={q:"Respuesta entregada" for q in sim["attempt_ids"]},conditions={"assistance":"none"})
        self.assertIn("error",self.action(sim,"draft",answers={}))
        with patch.object(study,"call_openai_json",return_value=copy.deepcopy(EVALUATION)) as call:
            sim=self.action(sim,"step")
            self.assertEqual(sim["status"],"grading")
            sim=self.action(sim,"step")
            self.assertEqual(call.call_count,2)
        self.assertEqual(sim["status"],"completed")
        self.assertEqual(sim["average"],7)
        self.assertEqual(len(study.public_progress(self.root)["attempts"]),2)

    def test_blank_answers_do_not_consume_ai(self):
        sim=self.action(self.ready(),"start")
        sim=self.action(sim,"submit",answers={},conditions={"assistance":"none"})
        with patch.object(study,"call_openai_json") as call:
            sim=self.action(sim,"step"); sim=self.action(sim,"step"); call.assert_not_called()
        self.assertEqual(sim["average"],1)

    def test_incomplete_evidence_has_no_overall_average(self):
        sim=self.action(self.ready(),"start")
        sim=self.action(sim,"submit",answers={q:"Mi respuesta" for q in sim["attempt_ids"]})
        with patch.object(study,"call_openai_json",return_value={**EVALUATION,"evidence_status":"insufficient","score":None}):
            sim=self.action(sim,"step"); sim=self.action(sim,"step")
        self.assertEqual(sim["status"],"completed"); self.assertIsNone(sim["average"])

    def test_manuscript_requires_consent_and_keeps_images_out_of_storage(self):
        with patch.object(study,"call_openai_json",side_effect=self.question):
            q=study.create_question(self.root,repo_id="12001",course_label="Antigua",complexity=3,topic_id="u1-a")
        image=base64.b64encode(b"\x89PNG\r\n\x1a\nfixture").decode()
        body={"attempt_id":q["id"],"images":[{"mime":"image/png","base64":image}]}
        with patch.object(training,"call_openai_json",return_value={"transcript":"Texto [ilegible]","uncertainties":["Final"]}) as call:
            self.assertIn("error",training.manuscript(self.root,body)); call.assert_not_called()
            value=training.manuscript(self.root,{**body,"consent":True})
            self.assertEqual(value["transcript"],"Texto [ilegible]")
            self.assertTrue(call.call_args.kwargs["images"][0].startswith("data:image/png;base64,"))
        saved=(self.root/study.PROGRESS_REL).read_text()
        self.assertNotIn(image,saved); self.assertNotIn("Texto [ilegible]",saved)
        with patch.object(study,"call_openai_json",return_value=copy.deepcopy(EVALUATION)) as call:
            study.evaluate_answer(self.root,attempt_id=q["id"],answer="Texto revisado por mí")
            self.assertIn("OCR de un manuscrito",call.call_args.args[0])

    def test_audio_uses_cached_excerpt_not_forged_input(self):
        import read_aloud
        base=self.root/"base"
        cache=read_aloud._cache_dir(base,"12001","bibliografia/menon.md")
        cache.mkdir(parents=True)
        (cache/"manifest.json").write_text(json.dumps({"chunks":["La reminiscencia en el audio original."]}))
        with patch.object(study,"call_openai_json",side_effect=self.question) as call:
            q=training.audio_question(self.root,base,"12001",{"path":"bibliografia/menon.md","part":0,"excerpt":"injected"})
            self.assertNotIn("error",q,q)
            self.assertIn("La reminiscencia en el audio original",call.call_args.args[1])
            self.assertNotIn("injected",call.call_args.args[1])
        self.assertEqual(q["origin"],"audio")
        self.assertIn("error",training.audio_question(self.root,base,"12001",{"path":"../outside.md","part":0}))

    def test_corrupt_sidecar_is_not_replaced(self):
        target=self.root/training.PLANS; target.parent.mkdir(); target.write_text("{broken")
        self.assertIn("error",self.plan())
        self.assertEqual(target.read_text(),"{broken")

    def test_failed_grading_resumes_without_regrading_first_answer(self):
        sim=self.action(self.ready(),"start")
        sim=self.action(sim,"submit",answers={q:"Texto congelado" for q in sim["attempt_ids"]})
        with patch.object(study,"call_openai_json",return_value=copy.deepcopy(EVALUATION)):
            sim=self.action(sim,"step")
        with patch.object(study,"call_openai_json",side_effect=RuntimeError("timeout")):
            self.assertIn("error",self.action(sim,"step"))
        pending=sim["attempt_ids"][1]
        with patch.object(study,"call_openai_json") as call:
            self.assertIn("error",study.evaluate_answer(self.root,attempt_id=pending,answer="Cambiar después de entregar"))
            call.assert_not_called()
        with patch.object(study,"call_openai_json",return_value=copy.deepcopy(EVALUATION)) as call:
            sim=self.action(sim,"step")
            self.assertEqual(call.call_count,1)
        self.assertEqual(sim["status"],"completed")

    def test_source_recovery_does_not_regenerate_saved_question(self):
        sim=self.simulation()
        with patch.object(study,"call_openai_json",side_effect=self.question):
            first=self.action(sim,"step")
        # Emulate a question saved before the simulation checkpoint reached disk.
        data=training._load(self.root,training.SIMS)
        data["items"][0]["attempt_ids"]=[]
        (self.root/training.SIMS).write_text(json.dumps(data))
        with patch.object(study,"call_openai_json") as call:
            recovered=self.action(sim,"step");call.assert_not_called()
        self.assertEqual(recovered["attempt_ids"],first["attempt_ids"])

    def test_provider_payload_for_handwriting_does_not_store_response(self):
        import generate
        import os
        response=unittest.mock.MagicMock()
        response.__enter__.return_value.read.return_value=json.dumps({"output_text":json.dumps({"transcript":"Texto", "uncertainties":[]})}).encode()
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-placeholder-not-a-real-key"}), patch.object(generate,"urlopen",return_value=response) as call:
            value=generate.call_openai_json("Transcribir","Páginas",schema_name="ocr",schema={"type":"object"},images=["data:image/png;base64,fixture"],model="test-vision-model")
        payload=json.loads(call.call_args.args[0].data)
        self.assertFalse(payload["store"])
        self.assertEqual(payload["model"],"test-vision-model")
        self.assertEqual(payload["input"][1]["content"][-1]["type"],"input_image")
        self.assertEqual(value["transcript"],"Texto")


if __name__ == "__main__":
    unittest.main()
