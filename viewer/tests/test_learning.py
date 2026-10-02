from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import learning
import study
from test_study import CONFIG

PROGRAM = "c. Contenidos:\nUnidad 1: Filosofía\na) Reminiscencia. Tesis y demostración.\nb) Método. Hipótesis y verdad.\nd. Bibliografía\n"
QUESTION = {"question": "¿Qué presupone la reminiscencia?", "topic": "Reminiscencia", "source_basis": "Texto",
            "expected_points": ["Tesis", "Supuesto"], "ideal_answer": "La reminiscencia presupone una tesis."}
EVALUATION = {"score": 7, "evidence_status": "sufficient", "findings": [], "verdict": "Sólida", "review": "Correcta.",
              "strengths": ["Distinción"], "omissions": [], "correction": "Revisá la premisa.", "next_step": "Reconstruí el paso.",
              "essential": "Tesis", "solid": "Razón", "excellent": "Objeción"}


class LearningTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "prompts").mkdir()
        (self.root / "prompts/study_questions.json").write_text(json.dumps(CONFIG))
        (self.root / "bibliografia").mkdir()
        (self.root / "bibliografia/menon.md").write_text("La reminiscencia presupone una tesis. La demostración requiere distinguir lo supuesto.")

    def tearDown(self):
        self.temp.cleanup()

    def create(self, **kwargs):
        with patch.object(study, "_program_context", return_value=("programa.pdf", PROGRAM)), patch.object(study, "call_openai_json", return_value=dict(QUESTION)):
            return study.create_question(self.root, repo_id="12001", course_label="Antigua", complexity=3,
                topic_id="u1-a", skill_id="reconstruct", **kwargs)

    def evaluate(self, q, result=None, conditions=None):
        with patch.object(study, "call_openai_json", return_value=result or dict(EVALUATION)) as call:
            value = study.evaluate_answer(self.root, attempt_id=q["id"], answer="Distingo tesis y supuesto.", conditions=conditions)
            return value, call

    def test_comment_origin_assistance_and_source_are_preserved(self):
        p=self.root/'.meta/bibliografia/menon.md.json';p.parent.mkdir(parents=True)
        p.write_text(json.dumps({'annotations':[{'id':'c1','type':'comment','quote':'La reminiscencia presupone una tesis.','comment':'Una explicación larga'}]}))
        q=self.create(comment_origin={'path':'bibliografia/menon.md','comment_id':'c1','answer_seen':True})
        self.assertEqual(q['origin'],'comment_practice')
        self.assertEqual(q['comment_origin']['comment_id'],'c1')
        self.assertEqual(q['source_path'],'bibliografia/menon.md')
        result,_=self.evaluate(q,conditions={'assistance':'none'})
        self.assertEqual(result['conditions']['assistance'],'answer')

    def test_sources_and_keys_not_exposed_before_evaluation(self):
        q = self.create()
        self.assertNotIn("ideal_answer", q)
        self.assertNotIn("excerpt", q["evidence"][0])
        result, call = self.evaluate(q, conditions={"assistance": "none", "confidence": 3})
        self.assertIn("La reminiscencia presupone una tesis", call.call_args.args[1])
        self.assertEqual(result["conditions"]["assistance"], "none")
        self.assertTrue(result["evaluation_hash"])
        self.assertTrue(result["evidence"][0]["sha256"])

    def test_unverified_conceptual_penalty_suppresses_grade(self):
        q = self.create()
        result, _ = self.evaluate(q, {**EVALUATION, "findings": [{"kind": "conceptual", "message": "Error", "evidence_id": "S999", "evidence_quote": "inventada"}]})
        self.assertIsNone(result["score"])
        self.assertEqual(result["evidence_status"], "insufficient")
        self.assertEqual(result["findings"][0]["kind"], "uncertain")

    def test_verified_quote_and_insufficient_evidence(self):
        q = self.create()
        result, _ = self.evaluate(q, {**EVALUATION, "findings": [{"kind": "conceptual", "message": "Revisar", "evidence_id": "S1", "evidence_quote": "La reminiscencia presupone una tesis."}]})
        self.assertTrue(result["findings"][0]["citation_verified"])
        self.assertEqual(result["score"], 7)
        q2 = self.create()
        result, _ = self.evaluate(q2, {**EVALUATION, "evidence_status": "insufficient"})
        self.assertIsNone(result["score"])

    def test_repair_is_new_attempt_original_is_immutable(self):
        q = self.create()
        original, _ = self.evaluate(q)
        repair = self.create(parent_id=q["id"], retry_kind="repair")
        self.assertNotEqual(repair["id"], q["id"])
        self.assertTrue(repair["conditions"]["answer_seen"])
        self.assertNotIn("answer", repair)
        self.assertNotIn("score", repair)
        self.assertNotIn("ideal_answer", repair)
        self.assertEqual(study.public_progress(self.root)["attempts"][0], original)
        evaluated, _ = self.evaluate(repair, conditions={"assistance": "none"})
        self.assertEqual(evaluated["conditions"]["assistance"], "answer")

    def test_duplicate_variant_and_bad_parent_rejected(self):
        q = self.create()
        self.evaluate(q)
        self.assertIn("error", self.create(parent_id=q["id"], retry_kind="variant"))
        self.assertIn("error", self.create(parent_id="missing", retry_kind="repair"))

    def test_hint_cannot_be_erased_by_client(self):
        q = self.create()
        with patch.object(study, "call_openai_json", return_value={"hint": "Distinguí premisa y conclusión."}) as call:
            study.study_hint(self.root, q["id"])
            study.study_hint(self.root, q["id"])
            self.assertEqual(call.call_count, 1)
        evaluated, _ = self.evaluate(q, conditions={"assistance": "none"})
        self.assertEqual(evaluated["conditions"]["assistance"], "hint")

    def test_retrieval_scans_beyond_book_opening_and_excludes_escapes(self):
        source = self.root / "bibliografia/long.md"
        source.write_text("Contenido inicial. " * 2000 + "El término ZYXUNICO aparece sólo al final.")
        (self.root / "bibliografia/.hidden.md").write_text("ZYXUNICO")
        results = learning.retrieve(self.root, "ZYXUNICO")
        self.assertTrue(any("ZYXUNICO" in e["excerpt"] and e["line"] >= 1 for e in results))
        self.assertFalse(any(".hidden" in e["path"] for e in results))
        with tempfile.TemporaryDirectory() as external:
            path = Path(external) / "secret.md"
            path.write_text("ZYXUNICO")
            (self.root / "bibliografia/escape.md").symlink_to(path)
            self.assertFalse(any("escape" in e["path"] for e in learning.retrieve(self.root, "ZYXUNICO")))

    def test_projection_separates_assistance_modality_and_delayed_evidence(self):
        now = datetime(2026, 9, 5, 12, tzinfo=timezone.utc)
        base = {"id": "one", "topic_id": "u1-a", "skill_id": "reconstruct", "profile_id": "written", "status": "evaluated",
                "evidence_status": "sufficient", "score": 8, "conditions": {"assistance": "none"}, "answered_at": now.isoformat()}
        def cell(records, profile="written"):
            return next(c for c in learning.projection(self.root, learning.topics(PROGRAM), records, profile, now)["cells"] if c["topic_id"] == "u1-a" and c["skill_id"] == "reconstruct")
        self.assertEqual(cell([base])["state"], "Sin ayuda")
        self.assertEqual(cell([base], "oral")["state"], "No comprobado")
        self.assertEqual(cell([{**base, "conditions": {"assistance": "hint"}}])["state"], "Con ayuda")
        self.assertEqual(cell([{**base, "conditions": {"assistance": "unknown"}}])["state"], "Condiciones no registradas")
        self.assertEqual(cell([base, {**base, "id": "two", "answered_at": (now + timedelta(minutes=5)).isoformat()}])["state"], "Sin ayuda")
        older = {**base, "answered_at": (now - timedelta(days=3)).isoformat()}
        self.assertEqual(cell([older, {**base, "retry_kind": "variant"}])["state"], "Variante resuelta")
        self.assertEqual(cell([{**base, "evidence_status": "insufficient", "score": None}])["state"], "No comprobado")
        failure = {**base, "score": 4, "answered_at": (now - timedelta(days=1)).isoformat()}
        self.assertEqual(cell([older, failure, base])["state"], "Sin ayuda")
        assisted = {**base, "conditions": {"assistance": "hint"}}
        self.assertEqual(cell([older, failure, assisted])["state"], "Con ayuda")
        changed = learning.projection(self.root, learning.topics(PROGRAM), [{**base, "program_hash": "old"}], "written", now, program_hash="new")
        self.assertTrue(all(c["state"] == "No comprobado" for c in changed["cells"]))

    def test_logic_program_parser_no_bibliography_as_topics(self):
        text = "Contenidos organizados en unidades temáticas:\nUnidad 1: Lógica\na. Argumentos.\nb. Verdad.\na. Bibliografía, filmografía y fuentes:\nUnidad 2: Bibliografía\na. Libro"
        self.assertEqual(len(learning.topics(text)), 2)
        self.assertEqual(learning.topics("Un programa con estructura desconocida"), [])

    def test_human_reference_does_not_replace_ai_grade(self):
        q = self.create()
        self.evaluate(q)
        self.assertTrue(study.human_review(self.root, q["id"], 8, "Devolución del docente, ingresada por mí")["ok"])
        saved = study.public_progress(self.root)["attempts"][0]
        self.assertEqual(saved["score"], 7)
        self.assertEqual(saved["human_reviews"][0]["score"], 8)

    def test_missing_source_no_paid_generation(self):
        (self.root / "bibliografia/menon.md").unlink()
        with patch.object(study, "call_openai_json") as call, patch.object(study, "_program_context", return_value=("programa.pdf", PROGRAM)):
            result = study.create_question(self.root, repo_id="12001", course_label="Antigua", complexity=3, topic_id="u1-a")
        self.assertIn("error", result)
        call.assert_not_called()

    def test_signature_changes_when_source_changes(self):
        before = learning.input_signature(self.root)
        (self.root / "bibliografia/new.md").write_text("Nueva clase")
        self.assertNotEqual(before, learning.input_signature(self.root))

    def test_corrupt_history_is_preserved_without_paid_calls(self):
        target = self.root / ".meta/study_progress.json"
        target.parent.mkdir()
        for damaged in ('{"attempts":', '{"attempts": [null]}'):
            target.write_text(damaged)
            with patch.object(study, "call_openai_json") as call, patch.object(study, "_program_context", return_value=("programa.pdf", PROGRAM)):
                result = study.create_question(self.root, repo_id="12001", course_label="Antigua", complexity=3)
                self.assertIn("error", result)
                call.assert_not_called()
            self.assertEqual(target.read_text(), damaged)
            self.assertIn("error", study.public_progress(self.root))

    def test_guide_practice_reuses_question_and_records_seen_answer(self):
        found = {"state": {}, "topic_id": "u1-a", "topic": {"title": "Reminiscencia"},
                 "question": {"operations": ["Reconstruir"]}, "answer": {"answer": "Una tesis.", "sources": ["bibliografia/menon.md"]}}
        checkpoint=self.root / ".meta/super_guia.json"
        checkpoint.parent.mkdir(exist_ok=True)
        checkpoint.write_text(json.dumps({"topics":{"u1-a":{"title":"Reminiscencia","questions":[{"question":QUESTION["question"],"operations":["Reconstruir"]}],"answers":[found["answer"]]}}}))
        with patch.object(study, "call_openai_json") as call:
            q = study.create_guide_question(self.root, repo_id="12001", course_label="Antigua",
                question_text=QUESTION["question"], profile_id="oral", answer_seen=True)
            call.assert_not_called()
        self.assertEqual(q["skill_id"], "reconstruct")
        self.assertNotIn("ideal_answer", q)
        result, _ = self.evaluate(q, conditions={"assistance": "none"})
        self.assertEqual(result["conditions"]["assistance"], "answer")

    def test_invalid_configuration_reports_error(self):
        for override in ({"review_days": []}, {"profiles": []}, {"courses": {"12001": {"profiles": ["missing"]}}}):
            (self.root / "prompts/learning.json").write_text(json.dumps(override))
            self.assertIn("error", self.create())


if __name__ == "__main__":
    unittest.main()
