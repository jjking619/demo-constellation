"""Loopback web and speech server, plus an opt-in LAN listener for paired phones.
No external calls or saved recordings."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json
import os
import re
import sys
import threading
import sqlite3
import storage
import remote

ROOT = Path(__file__).resolve().parents[1] / "web"
lock = threading.Lock()
speech = None
REMOTE = None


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

    def body(self, limit):
        size = int(self.headers.get("Content-Length", 0))
        if not 0 < size <= limit:
            raise OverflowError()
        self.connection.settimeout(10)
        return json.loads(self.rfile.read(size))

    def do_GET(self):
        if not self.allowed():
            return self.send_error(403)
        path = urlsplit(self.path).path
        if path in ("/api/life", "/api/diary"):
            if self.headers.get("X-Island") != "1":
                return self.send_error(403)
            return self.send(json.dumps(storage.observe(path.endswith("diary"))).encode())
        if path in ("/api/remote", "/api/remote/inbox"):
            if self.headers.get("X-Island") != "1":
                return self.send_error(403)
            try:
                data = remote.inbox() if path.endswith("inbox") else remote.overview(REMOTE)
                return self.send(json.dumps(data, ensure_ascii=False).encode())
            except sqlite3.Error:
                return self.send_error(503)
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
        if self.path not in ("/api/listen", "/api/speak", "/api/state", "/api/backups",
                             "/api/remote", "/api/remote/done"):
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if self.path == "/api/remote":
                remote.manage(self.body(1024))
                return self.send(json.dumps(remote.overview(REMOTE), ensure_ascii=False).encode())
            if self.path == "/api/remote/done":
                remote.done(self.body(1024))
                return self.send(b"{}")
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


class Phone(Handler):
    """LAN side: only the phone page, pairing and token-checked status/commands."""

    def paired(self):
        auth = self.headers.get("Authorization", "")
        return remote.device(auth[7:]) if auth.startswith("Bearer ") else None

    def do_GET(self):
        path = urlsplit(self.path).path
        try:
            if path in ("/", "/phone.html"):
                return self.send((ROOT / "phone.html").read_bytes(), "text/html; charset=utf-8")
            # The aquarium and gallery are self-contained and never touch the save.
            if path in ("/index.html", "/hologram.html"):
                return self.send((ROOT / path[1:]).read_bytes(), "text/html; charset=utf-8")
            if path == "/pet.html":
                self.send_response(302)
                self.send_header("Location", "/phone.html")
                self.send_header("Content-Length", "0")
                return self.end_headers()
            if path in ("/js/data.js", "/js/art.js", "/js/world.js", "/js/phone.js"):
                return self.send((ROOT / path[1:]).read_bytes(), "text/javascript; charset=utf-8")
            if path != "/api/status":
                return self.send_error(404)
            dev = self.paired()
            if not dev:
                return self.send_error(401)
            self.send(json.dumps(remote.status(dev), ensure_ascii=False).encode())
        except sqlite3.Error:
            self.send_error(503)

    def do_POST(self):
        if self.headers.get("X-Island") != "1":
            return self.send_error(403)
        if self.path not in ("/api/pair", "/api/command"):
            return self.send_error(404)
        try:
            if self.path == "/api/pair":
                data = self.body(512)
                if not isinstance(data, dict):
                    raise ValueError()
                result = remote.pair(data.get("code"), data.get("name", ""))
                if not result:
                    return self.send_error(403)
                return self.send(json.dumps(result, ensure_ascii=False).encode())
            dev = self.paired()
            if not dev:
                return self.send_error(401)
            data = self.body(256)
            if not isinstance(data, dict):
                raise ValueError()
            result = remote.enqueue(dev, data.get("cmd"), data.get("arg"), data.get("nonce"))
            self.send(json.dumps(result, ensure_ascii=False).encode())
        except PermissionError:
            self.send_error(403)
        except (TypeError, ValueError, OverflowError):
            self.send_error(400)
        except sqlite3.Error:
            self.send_error(503)
        except OSError:
            return


if __name__ == "__main__":
    storage.init()
    remote.init()
    if "--text-only" not in sys.argv:
        import speech
        speech.load()
    if os.environ.get("ISLAND_REMOTE", "").isdigit():
        REMOTE = int(os.environ["ISLAND_REMOTE"])
    server = ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1].isdigit() else 8765), Handler)
    if REMOTE:
        phone = ThreadingHTTPServer(("0.0.0.0", REMOTE), Phone)
        threading.Thread(target=phone.serve_forever, daemon=True).start()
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
    print("Ready", server.server_address, ("phone", REMOTE) if REMOTE else "", flush=True)
    server.serve_forever()
