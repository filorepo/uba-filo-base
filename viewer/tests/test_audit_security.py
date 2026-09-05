import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import serve
from audit import audit, local_targets


class AuditSecurityTests(unittest.TestCase):
    def test_private_paths_and_symlinks_not_exposed(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            (root / ".env").touch()
            (root / "visible.md").symlink_to(root / ".env")
            with patch.object(serve, "repo_map", return_value={"test":{"exists":True,"root":root}}):
                for name in [".env", ".env.local", "x/../.env", "%2eenv", ".git/config", "visible.md", "../escape.md"]:
                    self.assertIsNone(serve.safe_resolve("test", name), name)
                self.assertEqual(serve.safe_resolve("test", ".assets/book/image.png"), root / ".assets/book/image.png")

    def test_audit_links_ignore_examples_urls_and_anchors(self):
        text = '[A](<book (1).md>)\n![B](.assets/map.png)\n[W](https://example.org) [H](#section)\n`[Example](no.md)`\n```md\n[Example](no.md)\n```'
        self.assertEqual(list(local_targets(text)), [(1,"book (1).md"),(2,".assets/map.png")])

    def test_audit_reports_broken_links_without_mutations(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "index.md"
            content = "[Missing](missing.md)\n"
            source.write_text(content)
            report = audit(root)
            self.assertEqual(report["local_links_checked"], 1)
            self.assertEqual(report["broken_links"][0]["line"], 1)
            self.assertEqual(source.read_text(), content)
