"""Loopback-only web and speech server. No external calls or saved recordings."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import io
import json
import re
import sys
import threading
import wave
import numpy as np
import sherpa_onnx as so

ROOT = Path(__file__).resolve().parent
MODELS = Path.home() / ".local/share/demo-constellation/models"
ASR = MODELS / "sherpa-onnx-paraformer-zh-small-2024-03-09"
TTS = MODELS / "vits-melo-tts-zh_en"
lock = threading.Lock()


def load():
    global recog, speaker
    recog = so.OfflineRecognizer.from_paraformer(
        paraformer=str(ASR / "model.int8.onnx"), tokens=str(ASR / "tokens.txt"),
        num_threads=3)
    voice = so.OfflineTtsVitsModelConfig(
        model=str(TTS / "model.onnx"), tokens=str(TTS / "tokens.txt"),
        lexicon=str(TTS / "lexicon.txt"), dict_dir=str(TTS / "dict"))
    config = so.OfflineTtsConfig(
        model=so.OfflineTtsModelConfig(vits=voice, num_threads=3),
        rule_fsts=",".join(str(TTS / f) for f in ("phone.fst", "date.fst", "number.fst")))
    if not config.validate():
        raise RuntimeError("Check models in " + str(MODELS))
    speaker = so.OfflineTts(config)


def listen(raw):
    audio = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    if len(audio) < 3200 or np.max(np.abs(audio)) < 0.006:
        return ""
    stream = recog.create_stream()
    stream.accept_waveform(16000, audio)
    recog.decode_stream(stream)
    return stream.result.text.strip()


def speak(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("text"), str):
        raise ValueError()
    text = re.sub(r"[^一-鿿a-zA-Z0-9，。！？、,.!? ]", " ", payload["text"]).strip()
    if not 0 < len(text) <= 220 or not re.search("[一-鿿a-zA-Z0-9]", text):
        raise ValueError()
    speed = float(payload.get("speed", 1))
    if not 0.8 <= speed <= 1.2:
        raise ValueError()
    result = speaker.generate(text, sid=0, speed=speed)
    samples = np.clip(np.asarray(result.samples), -1, 1)
    if not samples.size:
        raise ValueError()
    output = io.BytesIO()
    with wave.open(output, "wb") as out:
        out.setparams((1, 2, result.sample_rate, 0, "NONE", ""))
        out.writeframes((samples * 32767).astype("<i2").tobytes())
    return output.getvalue()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def allowed(self):
        port = self.server.server_port
        host = self.headers.get("Host")
        return host in (f"localhost:{port}", f"127.0.0.1:{port}") and self.headers.get(
            "Origin", "http://" + host) == "http://" + host

    def send(self, data, mime="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.allowed():
            return self.send_error(403)
        path = urlsplit(self.path).path
        if path == "/api/voice":
            return self.send(b'{"offline":true}')
        if path not in ("/", "/index.html", "/pet.html", "/hologram.html"):
            return self.send_error(404)
        self.send((ROOT / (path[1:] or "index.html")).read_bytes(), "text/html; charset=utf-8")

    def do_POST(self):
        if not self.allowed() or self.headers.get("X-Island") != "1":
            return self.send_error(403)
        if self.path not in ("/api/listen", "/api/speak"):
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
            asr = self.path == "/api/listen"
            if not 0 < size <= (384000 if asr else 4096):
                return self.send_error(413)
            self.connection.settimeout(12)
            raw = self.rfile.read(size)
            with lock:
                if asr:
                    body = json.dumps({"text": listen(raw)}).encode()
                else:
                    body = speak(json.loads(raw))
            self.send(body, "application/json" if asr else "audio/wav")
        except (TypeError, ValueError, OverflowError):
            self.send_error(400)
        except OSError:
            return
        except Exception:
            self.send_error(500)


if __name__ == "__main__":
    load()
    server = ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv)>1 else 8765), Handler)
    print("Ready", server.server_address, flush=True)
    server.serve_forever()
