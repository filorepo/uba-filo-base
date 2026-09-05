import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from read_aloud import (
    generate_alignment,
    markdown_to_speech_text,
    prepare_manifest,
    public_manifest,
    split_speech_text,
)


class ReadAloudTest(unittest.TestCase):
    def test_markdown_is_prepared_as_spoken_text(self):
        source = """---
title: Ignorar
---
# Heráclito

<p class="ocr-page"><strong>27</strong></p>

Leé **lógos** en [la fuente](https://example.test).

![Mapa](mapa.png)

| Tesis | Consecuencia |
| --- | --- |
| Todo fluye | Hay cambio |
"""
        spoken = markdown_to_speech_text(source)
        self.assertNotIn("title:", spoken)
        self.assertNotIn("https://", spoken)
        self.assertNotIn("27", spoken)
        self.assertIn("Heráclito", spoken)
        self.assertIn("Leé lógos en la fuente.", spoken)
        self.assertIn("Tesis", spoken)
        self.assertIn("Todo fluye", spoken)

    def test_chunks_never_exceed_limit(self):
        text = "\n\n".join(["Una oración bastante breve. " * 12 for _ in range(8)])
        chunks = split_speech_text(text, limit=180)
        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(0 < len(chunk) <= 180 for chunk in chunks))

    def test_manifest_is_permanent_for_repo_and_path(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "base"
            repo = Path(tmp) / "subject"
            source = repo / "texto.md"
            source.parent.mkdir(parents=True)
            source.write_text("# Versión uno\n\nContenido original.", encoding="utf-8")

            first = prepare_manifest(base, "12001", "texto.md", source)
            source.write_text("# Versión dos\n\nContenido cambiado.", encoding="utf-8")
            second = prepare_manifest(base, "12001", "texto.md", source)

            self.assertEqual(first["created_at"], second["created_at"])
            self.assertEqual(first["chunks"], second["chunks"])
            self.assertIn("Versión uno", " ".join(second["chunks"]))
            manifests = list((base / ".meta/read_aloud").rglob("manifest.json"))
            self.assertEqual(len(manifests), 1)
            self.assertEqual(json.loads(manifests[0].read_text())["path"], "texto.md")
            self.assertEqual(public_manifest(second)["parts_text"], second["chunks"])

    def test_word_alignment_is_generated_locally_and_cached(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "base"
            repo = Path(tmp) / "subject"
            source = repo / "texto.md"
            source.parent.mkdir(parents=True)
            source.write_text("# Prueba\n\nEl ser es.", encoding="utf-8")
            prepare_manifest(base, "12001", "texto.md", source)
            cache_dir = next((base / ".meta/read_aloud" / "12001").iterdir())
            (cache_dir / "part-0001.mp3").write_bytes(b"fake-mp3")

            calls = []

            def transcribe(*args, **kwargs):
                calls.append((args, kwargs))
                return {
                    "segments": [
                        {
                            "words": [
                                {"word": "Prueba", "start": 0.1, "end": 0.5},
                                {"word": "El", "start": 0.6, "end": 0.8},
                                {"word": "ser", "start": 0.8, "end": 1.1},
                            ]
                        }
                    ]
                }

            fake_module = SimpleNamespace(transcribe=transcribe)
            with patch.dict(sys.modules, {"mlx_whisper": fake_module}):
                first = generate_alignment(base, "12001", "texto.md", source, 0)
                second = generate_alignment(base, "12001", "texto.md", source, 0)

            self.assertEqual(first["method"], "mlx-whisper-small-word-timestamps")
            self.assertEqual(first["words"], second["words"])
            self.assertEqual(len(calls), 1)
            self.assertTrue((cache_dir / "part-0001.words.json").is_file())

    def test_corrupt_manifest_is_preserved_without_regeneration(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "source.md"
            source.write_text("Texto original")
            prepare_manifest(root, "test", "source.md", source)
            manifest = next((root / ".meta/read_aloud").rglob("manifest.json"))
            manifest.write_text("invalid json")
            result = prepare_manifest(root, "test", "source.md", source)
            self.assertIn("error", result)
            self.assertEqual(manifest.read_text(), "invalid json")


if __name__ == "__main__":
    unittest.main()
