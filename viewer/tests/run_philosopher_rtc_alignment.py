"""Run real WebRTC/local-ASR QA against an isolated server; paid API is forbidden.

Usage: python3 viewer/tests/run_philosopher_rtc_alignment.py <playwright-cli-wrapper> [existing.mp3]
Requires an open isolated CLI browser and the locally cached Whisper model.
"""
import base64
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import subprocess
import sys
import threading
import time

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'viewer'))
os.environ.pop('OPENAI_API_KEY', None)
import numpy as np
from mlx_whisper.audio import load_audio
import philosopher
import serve


def main():
    source = Path(sys.argv[2]) if len(sys.argv) > 2 else next((BASE / '.meta/read_aloud').rglob('part-0001.mp3'))
    audio = np.array(load_audio(str(source)))[:16000 * 8]
    pcm = (audio * 32767).astype('<i2').tobytes()
    words = [word['word'] for word in philosopher._align_pcm(pcm, 16000)]
    if len(words) < 5:
        raise ValueError('Choose an existing recording with speech in its first eight seconds')
    ident = '00000000-0000-4000-8000-000000000001'
    philosopher._calls[ident] = {'closed': False, 'call': None, 'expires': time.monotonic() + 600}
    def forbidden(*args, **kwargs):
        raise AssertionError('Paid API forbidden in RTC QA')
    philosopher._request = forbidden
    class QA(serve.ViewerHandler):
        def do_GET(self):
            if self.path == '/_qa/audio':
                return self._send_json({'sample_rate': 16000, 'pcm_base64': base64.b64encode(pcm).decode(), 'session_id': ident, 'words': words})
            return super().do_GET()
        def do_POST(self):
            if self.path != '/api/philosopher/align':
                self.close_connection = True
                return self._send_json({'error': 'QA is read-only except for in-memory local alignment'}, 403)
            return super().do_POST()
    server = ThreadingHTTPServer(('127.0.0.1', 0), QA)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = {**os.environ, 'UBA_TEST_ORIGIN': f'http://127.0.0.1:{server.server_port}'}
        result = subprocess.run(['node', str(BASE / 'viewer/tests/run_browser_smoke.cjs'), sys.argv[1], 'browser_philosopher_rtc_alignment.js'], cwd=BASE, env=env)
        return result.returncode
    finally:
        server.shutdown()
        server.server_close()
        thread.join()

if __name__ == '__main__':
    raise SystemExit(main())
