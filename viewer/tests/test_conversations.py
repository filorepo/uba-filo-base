"""Local conversation persistence, without paid API calls or real user files."""
import tempfile
import unittest
import io
import json
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import conversations


class ConversationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.source = self.root / 'book.md'
        self.source.write_text('# Libro\n\nUn pasaje del libro.', encoding='utf-8')

    def test_chat_history_survives_reload_and_failed_answer_leaves_draft_unchanged(self):
        first = conversations.new_chat(self.source, self.root)
        second = conversations.new_chat(self.source, self.root)
        with patch.object(conversations.philosopher, 'context', return_value={'context': {'passage': 'Un pasaje del libro.'}}), patch.object(conversations, '_answer', return_value='Una respuesta') as answer:
            updated = conversations.send_message(self.source, self.root, {'chat_id': first['id'], 'message': '¿Qué dice?', 'position': {'anchor': 'Un pasaje'}})
        self.assertEqual(updated['messages'], [{'role': 'user', 'text': '¿Qué dice?'}, {'role': 'assistant', 'text': 'Una respuesta'}])
        self.assertEqual(updated['title'], '¿Qué dice?')
        answer.assert_called_once_with([], '¿Qué dice?', 'Un pasaje del libro.')
        self.assertEqual(conversations.listing(self.source, self.root)['chats'][1], updated)
        self.assertEqual(conversations.listing(self.source, self.root)['chats'][0]['id'], second['id'])
        with patch.object(conversations.philosopher, 'context', return_value={'context': {'passage': 'Un pasaje del libro.'}}), patch.object(conversations, '_answer', side_effect=RuntimeError('Provider failed')):
            with self.assertRaises(RuntimeError):
                conversations.send_message(self.source, self.root, {'chat_id': first['id'], 'message': 'Otra', 'position': {'anchor': 'Un pasaje'}})
        self.assertEqual(conversations.listing(self.source, self.root)['chats'][1], updated)

    def test_chat_uses_viewer_prompt_config_with_a_separate_document_root(self):
        chat = conversations.new_chat(self.source, self.root)
        viewer_root = Path(__file__).resolve().parents[2]
        self.assertFalse((self.root / 'prompts/philosopher.json').exists())
        with patch.object(conversations, '_answer', return_value='Respuesta') as answer:
            conversations.send_message(self.source, self.root, {'chat_id': chat['id'], 'message': '¿Qué dice?', 'position': {'anchor': 'Un pasaje del libro.'}}, viewer_root)
        self.assertIn('Un pasaje del libro.', answer.call_args.args[2])

    def test_chat_recovers_from_a_stale_visible_anchor_with_the_exact_selection(self):
        chat = conversations.new_chat(self.source, self.root)
        viewer_root = Path(__file__).resolve().parents[2]
        with patch.object(conversations, '_answer', return_value='Respuesta') as answer:
            conversations.send_message(self.source, self.root, {
                'chat_id': chat['id'],
                'message': 'Un pasaje del libro.\n\n¿Qué significa?',
                'position': {
                    'anchor': 'Texto visible que ya no corresponde al bloque seleccionado.',
                    'selection': 'Un pasaje del libro.',
                },
            }, viewer_root)
        self.assertIn('Un pasaje del libro.', answer.call_args.args[2])

    def test_delete_chat_persists_and_preserves_other_chats(self):
        first = conversations.new_chat(self.source, self.root)
        second = conversations.new_chat(self.source, self.root)
        self.assertEqual(conversations.delete_chat(self.source, self.root, first['id']), {'deleted': first['id']})
        self.assertEqual([chat['id'] for chat in conversations.listing(self.source, self.root)['chats']], [second['id']])
        with self.assertRaises(ValueError):
            conversations.delete_chat(self.source, self.root, first['id'])
        with self.assertRaises(ValueError):
            conversations.delete_chat(self.source, self.root, '../escape')

    def test_discuss_chat_persists_its_selection_for_commenting_after_reload(self):
        selection = {'quote': 'Un pasaje del libro.', 'prefix': 'Libro ', 'suffix': '', 'parent_id': 'parent'}
        chat = conversations.new_chat(self.source, self.root, selection)
        self.assertEqual(chat['selection'], selection)
        self.assertEqual(conversations.listing(self.source, self.root)['chats'][0]['selection'], selection)
        with self.assertRaises(ValueError):
            conversations.new_chat(self.source, self.root, {'quote': '', 'unexpected': True})

    def test_recording_chunks_are_ordered_and_scoped_to_document(self):
        ident = str(uuid4())
        row = conversations.start_recording(self.source, self.root, {'id': ident, 'anchor': 'Un pasaje del libro.', 'mime': 'audio/webm', 'created_at': '2026-10-11T00:00:00Z'})
        self.assertFalse(row['complete'])
        conversations.append_recording(self.source, self.root, ident, 0, b'first')
        with self.assertRaises(ValueError):
            conversations.append_recording(self.source, self.root, ident, 2, b'skipped')
        conversations.append_recording(self.source, self.root, ident, 1, b'second')
        with self.assertRaises(FileNotFoundError):
            conversations.recording_file(self.source, self.root, ident)
        conversations.finish_recording(self.source, self.root, ident)
        self.assertTrue(conversations.listing(self.source, self.root)['recordings'][0]['complete'])
        self.assertEqual(conversations.recording_file(self.source, self.root, ident)[0].read_bytes(), b'firstsecond')
        with self.assertRaises(ValueError):
            conversations.append_recording(self.source, self.root, ident, 2, b'late')
        other = self.root / 'other.md'
        other.write_text('Otra obra.', encoding='utf-8')
        self.assertEqual(conversations.listing(other, self.root)['recordings'], [])
        with self.assertRaises(FileNotFoundError):
            conversations.recording_file(other, self.root, ident)

    def test_invalid_ids_and_audio_are_rejected(self):
        with self.assertRaises(ValueError):
            conversations.start_recording(self.source, self.root, {'id': '../escape', 'anchor': 'test', 'mime': 'audio/webm'})
        with self.assertRaises(ValueError):
            conversations.start_recording(self.source, self.root, {'id': str(uuid4()), 'anchor': '', 'mime': 'audio/webm'})
        with self.assertRaises(ValueError):
            conversations.send_message(self.source, self.root, {'chat_id': str(uuid4()), 'message': '', 'position': {}})

    def test_delete_recording_removes_only_its_file_and_index_entry(self):
        first, second = str(uuid4()), str(uuid4())
        for ident in (first, second):
            conversations.start_recording(self.source, self.root, {'id': ident, 'anchor': 'Un pasaje del libro.', 'mime': 'audio/webm'})
            conversations.append_recording(self.source, self.root, ident, 0, ident.encode())
            conversations.finish_recording(self.source, self.root, ident)
        first_path = conversations.recording_file(self.source, self.root, first)[0]
        second_path = conversations.recording_file(self.source, self.root, second)[0]
        self.assertEqual(conversations.delete_recording(self.source, self.root, first), {'deleted': first})
        self.assertFalse(first_path.exists())
        self.assertTrue(second_path.exists())
        self.assertEqual([row['id'] for row in conversations.listing(self.source, self.root)['recordings']], [second])
        with self.assertRaises(ValueError):
            conversations.delete_recording(self.source, self.root, first)
        with self.assertRaises(ValueError):
            conversations.delete_recording(self.source, self.root, '../escape')

    def test_provider_request_keeps_key_server_side_and_replays_text_history(self):
        reply = {'status': 'completed', 'output': [{'type': 'message', 'content': [{'type': 'output_text', 'text': 'Respuesta'}]}]}
        with patch.dict(conversations.os.environ, {'OPENAI_API_KEY': 'fixture-key'}), patch.object(conversations.urllib.request, 'urlopen', return_value=io.BytesIO(json.dumps(reply).encode())) as provider:
            answer = conversations._answer([{'role': 'user', 'text': 'Antes'}, {'role': 'assistant', 'text': 'Claro'}], 'Ahora', 'Pasaje real')
        request = provider.call_args.args[0]
        body = json.loads(request.data)
        self.assertEqual(answer, 'Respuesta')
        self.assertEqual(request.get_header('Authorization'), 'Bearer fixture-key')
        self.assertFalse(body['store'])
        self.assertEqual([row['role'] for row in body['input']], ['user', 'assistant', 'user'])
        self.assertIn('Pasaje real', body['instructions'])
        self.assertIn('forma autocontenida', body['instructions'])
        self.assertIn('comentario independiente', body['instructions'])
        self.assertIn('No uses saludos, elogios, confirmaciones ni muletillas', body['instructions'])
        self.assertIn('No termines ofreciendo continuar', body['instructions'])
        self.assertIn('Temas relacionados', body['instructions'])
        self.assertNotIn('fixture-key', request.data.decode())


if __name__ == '__main__':
    unittest.main()
