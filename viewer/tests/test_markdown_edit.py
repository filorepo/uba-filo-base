import tempfile
import unittest
import http.client
import json
import threading
from pathlib import Path
from unittest.mock import patch

import serve


class MarkdownEditTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        self.path = self.root / "book.md"
        self.path.write_text("# Libro\n\nTexto original.\n", encoding="utf-8")
        self.repo = {"test": {"id": "test", "exists": True, "root": self.root}}

    def tearDown(self):
        self.tmp.cleanup()

    def test_save_creates_backup_and_detects_conflict(self):
        with patch.object(serve, "repo_map", return_value=self.repo):
            current = serve.read_text_file("test", "book.md")
            result = serve.save_markdown_file("test", "book.md", {
                "content": "# Libro\n\nTexto editado.\n",
                "base_revision": current["base_revision"],
            })
            self.assertTrue(result["changed"])
            self.assertEqual(self.path.read_text(encoding="utf-8"), result["content"])
            backups = list((self.root / ".meta/.backups/markdown-files").rglob("*.md"))
            self.assertEqual(len(backups), 1)
            self.assertEqual(backups[0].read_text(encoding="utf-8"), current["content"])
            with self.assertRaises(RuntimeError):
                serve.save_markdown_file("test", "book.md", {
                    "content": "# Libro\n\nBorrador obsoleto.\n",
                    "base_revision": current["base_revision"],
                })

    def test_rejects_non_markdown_and_oversized_content(self):
        (self.root / "note.txt").write_text("texto", encoding="utf-8")
        with patch.object(serve, "repo_map", return_value=self.repo):
            with self.assertRaises(ValueError):
                serve.save_markdown_file("test", "note.txt", {"content": "x", "base_revision": "x"})
            current = serve.read_text_file("test", "book.md")
            with self.assertRaises(ValueError):
                serve.save_markdown_file("test", "book.md", {
                    "content": "x" * 8_000_001,
                    "base_revision": current["base_revision"],
                })

    def start_http_server(self):
        class QuietHandler(serve.ViewerHandler):
            def log_message(self, *_args):
                pass
        self.patch_repo = patch.object(serve, "repo_map", return_value=self.repo)
        self.patch_repo.start()
        self.addCleanup(self.patch_repo.stop)
        server = serve.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        connection = http.client.HTTPConnection(*server.server_address, timeout=5)
        self.addCleanup(connection.close)
        return connection

    def test_http_save_unicode_conflict_and_next_request(self):
        conn = self.start_http_server()
        route = "/api/file?repo=test&path=book.md"
        conn.request("GET", route)
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        revision = json.loads(response.read())["base_revision"]
        body = {"repo": "test", "path": "book.md", "content": "# Ensayo\n\nEdición — filosofía.\n", "base_revision": revision}
        encoded = json.dumps(body, ensure_ascii=False).encode("utf-8")
        conn.request("PUT", "/api/file", body=encoded, headers={"Content-Type": "application/json"})
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        saved = json.loads(response.read())
        self.assertEqual(self.path.read_text(), body["content"])
        self.assertNotEqual(saved["base_revision"], revision)
        conn.request("PUT", "/api/file", body=encoded, headers={"Content-Type": "application/json"})
        response = conn.getresponse()
        self.assertEqual(response.status, 409)
        response.read()
        conn.request("GET", route)
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        self.assertEqual(json.loads(response.read())["content"], body["content"])

    def test_unknown_put_closes_connection_without_parsing_body_as_request(self):
        conn = self.start_http_server()
        conn.request("PUT", "/api/missing-route", body=b'{"content":"not an HTTP request"}')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        self.assertEqual(response.getheader("Connection"), "close")
        self.assertEqual(json.loads(response.read())["error"], "not found")
        conn.request("GET", "/api/file?repo=test&path=book.md")
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        response.read()

    def test_oversized_body_closes_connection_and_file_limit_exceeds_annotation_limit(self):
        conn = self.start_http_server()
        conn.request("PUT", "/api/annotations?repo=test&path=book.md", body=b'{}', headers={"Content-Length": str(serve.ANN_MAX_BODY + 1)})
        response = conn.getresponse()
        self.assertEqual(response.status, 400)
        self.assertEqual(response.getheader("Connection"), "close")
        self.assertEqual(json.loads(response.read())["error"], "body too large")
        current = serve.read_text_file("test", "book.md")
        content = "# Libro\n\n" + "a" * (serve.ANN_MAX_BODY + 1)
        body = {"repo": "test", "path": "book.md", "content": content, "base_revision": current["base_revision"]}
        conn.request("PUT", "/api/file", body=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        self.assertEqual(json.loads(response.read())["content"], content)
