"""All commits and pushes here are confined to temporary repositories/remotes."""
import hashlib
from pathlib import Path
import subprocess
import tempfile
import unittest

import markdown_git


class MarkdownGitTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve() / 'work'
        self.remote = Path(self.tmp.name) / 'remote.git'
        self.root.mkdir()
        subprocess.run(['git', 'init', '--bare', str(self.remote)], capture_output=True, check=True)
        self.git('init', '-b', 'main')
        self.git('config', 'user.name', 'Viewer test')
        self.git('config', 'user.email', 'test@example.invalid')
        self.source = self.root / 'book.md'
        self.source.write_text('# Libro\n\nOriginal.\n')
        (self.root / 'other.md').write_text('Otro.\n')
        self.git('add', '.')
        self.git('commit', '-m', 'Initial')
        self.git('remote', 'add', 'origin', str(self.remote))
        self.git('push', '-u', 'origin', 'main')

    def git(self, *args):
        return subprocess.run(['git', '-C', str(self.root), *args], capture_output=True, check=True).stdout

    def publish(self):
        return markdown_git.publish(self.root, self.source, hashlib.sha256(self.source.read_bytes()).hexdigest())

    def test_checkpoint_is_head_not_index_or_worktree(self):
        self.source.write_text('Preparado.\n')
        self.git('add', 'book.md')
        self.source.write_text('En disco.\n')
        self.assertEqual(markdown_git.checkpoint(self.root, self.source)['content'], '# Libro\n\nOriginal.\n')
        self.assertEqual(self.git('show', ':book.md'), b'Preparado.\n')

    def test_publish_only_file_preserves_other_staging(self):
        other = self.root / 'other.md'
        other.write_text('Preparado otro.\n')
        self.git('add', 'other.md')
        other.write_text('Otro sin guardar en index.\n')
        before = self.git('ls-files', '--stage', '--', 'other.md')
        self.source.write_text('# Cambio\n\nFilosofía — edición.\n')
        result = self.publish()
        self.assertTrue(result['pushed'])
        self.assertTrue(result['created'])
        self.assertEqual(self.git('diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'), b'book.md\n')
        self.assertEqual(self.git('ls-files', '--stage', '--', 'other.md'), before)
        self.assertEqual(other.read_text(), 'Otro sin guardar en index.\n')
        self.assertEqual(self.git('rev-parse', 'HEAD'), self.git('rev-parse', '@{upstream}'))
        self.assertFalse(self.publish()['pushed'])

    def test_untracked_file_and_literal_path(self):
        self.source = self.root / '[draft].md'
        self.source.write_text('Nuevo.\n')
        (self.root / 'd.md').write_text('No incluir.\n')
        self.assertFalse(markdown_git.checkpoint(self.root, self.source)['tracked'])
        self.assertTrue(self.publish()['pushed'])
        self.assertEqual(self.git('diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'), b'[draft].md\n')

    def test_unrelated_pending_commit_rejected(self):
        (self.root / 'other.md').write_text('Otro cambio.\n')
        self.git('add', 'other.md')
        self.git('commit', '-m', 'Unrelated')
        self.source.write_text('Pendiente.\n')
        head, index = self.git('rev-parse', 'HEAD'), self.git('ls-files', '--stage')
        with self.assertRaisesRegex(ValueError, 'otros archivos'):
            self.publish()
        self.assertEqual(self.git('rev-parse', 'HEAD'), head)
        self.assertEqual(self.git('ls-files', '--stage'), index)

    def test_failed_push_can_retry_without_duplicate_commit(self):
        hook = self.remote / 'hooks/pre-receive'
        hook.write_text('#!/bin/sh\nexit 1\n')
        hook.chmod(0o755)
        self.source.write_text('Nuevo.\n')
        failed = self.publish()
        self.assertFalse(failed['ok'])
        self.assertTrue(failed['created'])
        self.assertIn('quedó local', failed['error'])
        hook.unlink()
        result = self.publish()
        self.assertTrue(result['pushed'])
        self.assertFalse(result['created'])
        self.assertEqual(result['commit'], failed['commit'])

    def test_failed_commit_restores_original_target_and_other_index(self):
        hook = self.root / '.git/hooks/pre-commit'
        hook.write_text('#!/bin/sh\nexit 1\n')
        hook.chmod(0o755)
        self.source.write_text('Versión index.\n')
        self.git('add', 'book.md')
        self.source.write_text('Versión trabajo.\n')
        (self.root / 'other.md').write_text('Otro preparado.\n')
        self.git('add', 'other.md')
        index = self.git('ls-files', '--stage')
        with self.assertRaisesRegex(ValueError, 'crear el commit'):
            self.publish()
        self.assertEqual(self.git('ls-files', '--stage'), index)
        self.assertEqual(self.source.read_text(), 'Versión trabajo.\n')

    def test_http_checkpoint_publish_and_origin_guard(self):
        import http.client
        import json
        import threading
        from unittest.mock import patch
        import serve
        class QuietHandler(serve.ViewerHandler):
            def log_message(self, *_args):
                pass
        with patch.object(serve, 'repo_map', return_value={'test': {'id': 'test', 'exists': True, 'root': self.root}}):
            server = serve.ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            conn = http.client.HTTPConnection(*server.server_address, timeout=15)
            try:
                conn.request('GET', '/api/markdown-base?repo=test&path=book.md')
                response = conn.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(json.loads(response.read())['content'], self.source.read_text())
                self.source.write_text('Cambio HTTP.\n')
                body = json.dumps({'repo': 'test', 'path': 'book.md', 'base_revision': hashlib.sha256(self.source.read_bytes()).hexdigest()})
                conn.request('POST', '/api/markdown-publish', body=body, headers={'Origin': 'https://untrusted.invalid'})
                response = conn.getresponse()
                self.assertEqual(response.status, 403)
                response.read()
                conn.request('POST', '/api/markdown-publish', body=body, headers={'Content-Type': 'application/json'})
                response = conn.getresponse()
                self.assertEqual(response.status, 200)
                self.assertTrue(json.loads(response.read())['pushed'])
            finally:
                conn.close()
                server.shutdown()
                server.server_close()

    def test_stale_file_and_no_upstream_rejected(self):
        with self.assertRaisesRegex(ValueError, 'cambió en disco'):
            markdown_git.publish(self.root, self.source, 'stale')
        self.git('branch', '--unset-upstream')
        with self.assertRaisesRegex(ValueError, 'upstream'):
            self.publish()


if __name__ == '__main__':
    unittest.main()
