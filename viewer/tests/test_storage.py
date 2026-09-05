import json
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from storage import atomic_json
from study import _store_attempt, load_progress, toggle_bookmark, load_bookmarks


class StorageTests(unittest.TestCase):
    def test_concurrent_attempts_are_all_retained(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with ThreadPoolExecutor(max_workers=8) as pool:
                list(pool.map(lambda i: _store_attempt(root, {"id": str(i), "status": "pending"}), range(30)))
            self.assertEqual(len(load_progress(root)["attempts"]), 30)
            _store_attempt(root, {"id": "4", "status": "evaluated", "score": 8})
            attempts = load_progress(root)["attempts"]
            self.assertEqual(len(attempts), 30)
            self.assertEqual(next(a for a in attempts if a["id"] == "4")["score"], 8)

    def test_failed_replace_preserves_original_and_cleans_temporary_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "progress.json"
            atomic_json(path, {"original": True})
            with patch.object(Path, "replace", side_effect=OSError("disk unavailable")):
                with self.assertRaises(OSError):
                    atomic_json(path, {"original": False})
            self.assertTrue(json.loads(path.read_text())["original"])
            self.assertEqual(list(Path(tmp).iterdir()), [path])

    def test_concurrent_bookmarks_do_not_overwrite_each_other(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for i in range(16):
                (root / f"{i}.md").write_text("test")
            with ThreadPoolExecutor(max_workers=8) as pool:
                list(pool.map(lambda i: toggle_bookmark(root, path=f"{i}.md"), range(16)))
            self.assertEqual(len(load_bookmarks(root)["items"]), 16)
