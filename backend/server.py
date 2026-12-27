"""Loopback-only web and speech server. No external calls or saved recordings."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json
import re
import sys
import threading
import sqlite3
import storage

ROOT = Path(__file__).resolve().parents[1] / "web"
lock = threading.Lock()
speech = None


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
        if path in ("/api/life", "/api/diary"):
            if self.headers.get("X-Island") != "1":
                return self.send_error(403)
            return self.send(json.dumps(storage.observe(path.endswith("diary"))).encode())
        if path == "/api/backups":
            if self.headers.get("X-Island") != "1":
                return self.send_error(403)
            try:
                return self.send(json.dumps(storage.snapshots()).encode())
            except sqlite3.Error:
                return self.send_error(503)
        if path == "/api/state":
            if self.headers.get("X-Island") != "1":
                return self.send_error(403)
            try:
                return self.send(json.dumps(storage.read()).encode())
            except (sqlite3.Error, ValueError):
                return self.send_error(503)
        if path == "/api/voice":
            return self.send(json.dumps({"offline": speech is not None}).encode())
        if re.fullmatch(r"/(js/[a-z]+\.js|css/(?:pet|studio)\.css)", path):
            asset = ROOT / path[1:]
            if not asset.is_file():
                return self.send_error(404)
            mime = "text/javascript" if path.endswith(".js") else "text/css"
            return self.send(asset.read_bytes(), mime + "; charset=utf-8")
        if path not in ("/", "/index.html", "/pet.html", "/hologram.html"):
            return self.send_error(404)
        self.send((ROOT / (path[1:] or "index.html")).read_bytes(), "text/html; charset=utf-8")

    def do_POST(self):
        if not self.allowed() or self.headers.get("X-Island") != "1":
            return self.send_error(403)
        if self.path not in ("/api/listen", "/api/speak", "/api/state", "/api/backups"):
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if self.path == "/api/backups":
                if not 0 < size <= 1024:
                    return self.send_error(413)
                self.connection.settimeout(10)
                result=storage.snapshots(json.loads(self.rfile.read(size)))
                if result is None:
                    return self.send_error(409)
                return self.send(json.dumps(result).encode())
            if self.path == "/api/state":
                if not 0 < size <= 65536:
                    return self.send_error(413)
                self.connection.settimeout(10)
                rev = storage.write(json.loads(self.rfile.read(size)))
                if rev is None:
                    return self.send_error(409)
                return self.send(json.dumps({"revision": rev}).encode())
            if speech is None:
                return self.send_error(503)
            asr = self.path == "/api/listen"
            if not 0 < size <= (384000 if asr else 4096):
                return self.send_error(413)
            self.connection.settimeout(12)
            raw = self.rfile.read(size)
            with lock:
                if asr:
                    body = json.dumps({"text": speech.listen(raw)}).encode()
                else:
                    body = speech.speak(json.loads(raw))
            self.send(body, "application/json" if asr else "audio/wav")
        except (TypeError, ValueError, OverflowError):
            self.send_error(400)
        except sqlite3.Error:
            self.send_error(503)
        except OSError:
            return
        except Exception:
            self.send_error(500)


if __name__ == "__main__":
    storage.init()
    if "--text-only" not in sys.argv:
        import speech
        speech.load()
    server = ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1].isdigit() else 8765), Handler)
    def heartbeat():
        import time
        while True:
            storage.observe(background=True)
            time.sleep(300)

    def supervise():
        try:
            heartbeat()
        except Exception:
            import os, traceback
            traceback.print_exc()
            os._exit(1)
    threading.Thread(target=supervise,daemon=True).start()
    print("Ready", server.server_address, flush=True)
    server.serve_forever()
