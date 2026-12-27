"""Phone pairing. Phones never write the save; paired controllers only queue commands
that the display page runs through its normal buttons and save path."""
from contextlib import closing
from datetime import datetime
import hashlib
import hmac
import secrets
import socket
import sqlite3
import threading
import time
import storage

ROLES = ("view", "control")
COMMANDS = ("feed", "pet", "sleep", "switch", "immerse", "wish", "scene", "trip", "game")
# Allowed integer args. scene: -1 reveals today's event, 0/1 picks a choice. trip: -1 claims,
# 0-2 departs. game: 0 is a won pair round, 1-25 is stars caught in a 15 s shower.
ARGS = {"switch": range(12), "scene": range(-1, 2), "trip": range(-1, 3), "game": range(26)}
GAP = 8
CODE_TTL = 120
TRIES = 5
QUEUE = 8
STALE = 30
DISPLAY = 10
ONLINE = 15

lock = threading.Lock()
offer = None
queue = []
sent = {}
results = {}
active = {}
played = {}
display = 0.0
serial = 0


def init():
    with closing(sqlite3.connect(storage.FILE)) as c, c:
        c.execute("""CREATE TABLE IF NOT EXISTS devices(
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL,
            token TEXT UNIQUE NOT NULL, created TEXT)""")


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def addresses():
    # A UDP connect only selects the outgoing interface; no packet is sent.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            return [s.getsockname()[0]]
    except OSError:
        return []


def invite(role):
    global offer
    if role not in ROLES:
        raise ValueError()
    with lock:
        offer = dict(code=f"{secrets.randbelow(10**6):06d}", role=role,
                     until=time.monotonic() + CODE_TTL, tries=0)


def pending():
    with lock:
        if offer and offer["until"] > time.monotonic():
            return dict(code=offer["code"], role=offer["role"],
                        ttl=int(offer["until"] - time.monotonic()))
    return None


def pair(code, name):
    global offer
    if not isinstance(code, str) or not isinstance(name, str) or len(code) > 16 or len(name) > 64:
        raise ValueError()
    name = "".join(ch for ch in name.strip() if ch.isprintable())[:24] or "手机"
    with lock:
        if not offer or offer["until"] <= time.monotonic():
            return None
        if not hmac.compare_digest(code.strip().encode(), offer["code"].encode()):
            offer["tries"] += 1
            if offer["tries"] >= TRIES:
                offer = None
            return None
        role = offer["role"]
        offer = None
    token = secrets.token_urlsafe(32)
    with closing(sqlite3.connect(storage.FILE)) as c, c:
        c.execute("INSERT INTO devices(name,role,token,created) VALUES(?,?,?,?)",
                  (name, role, digest(token), datetime.now().isoformat(timespec="seconds")))
    return dict(token=token, role=role, name=name)


def device(token):
    if not isinstance(token, str) or not 20 <= len(token) <= 100:
        return None
    with closing(sqlite3.connect(storage.FILE)) as c:
        row = c.execute("SELECT id,name,role FROM devices WHERE token=?", (digest(token),)).fetchone()
    if not row:
        return None
    with lock:
        active[row[0]] = time.monotonic()
    return dict(zip(("id", "name", "role"), row))


def devices():
    with closing(sqlite3.connect(storage.FILE)) as c:
        rows = c.execute("SELECT id,name,role,created FROM devices ORDER BY id").fetchall()
    now = time.monotonic()
    with lock:
        return [dict(id=i, name=n, role=r, created=t, online=now - active.get(i, -ONLINE) < ONLINE)
                for i, n, r, t in rows]


def manage(data):
    if not isinstance(data, dict):
        raise ValueError()
    action = data.get("action")
    if action == "invite":
        return invite(data.get("role"))
    if type(data.get("id")) is not int:
        raise ValueError()
    with closing(sqlite3.connect(storage.FILE)) as c, c:
        if action == "revoke":
            c.execute("DELETE FROM devices WHERE id=?", (data["id"],))
        elif action == "role" and data.get("role") in ROLES:
            c.execute("UPDATE devices SET role=? WHERE id=?", (data["role"], data["id"]))
        else:
            raise ValueError()


def overview(port):
    return dict(enabled=port is not None, port=port,
                urls=[f"http://{ip}:{port}/phone.html" for ip in addresses()] if port else [],
                code=pending(), devices=devices())


def expire(now):
    queue[:] = [q for q in queue if now - q["at"] < STALE]


def enqueue(dev, cmd, arg=None):
    global serial
    if dev["role"] != "control":
        raise PermissionError()
    if cmd not in COMMANDS:
        raise ValueError()
    if cmd in ARGS:
        if type(arg) is not int or arg not in ARGS[cmd]:
            raise ValueError()
    else:
        arg = None
    now = time.monotonic()
    with lock:
        expire(now)
        if now - display > DISPLAY:
            return dict(error="展示端未打开星灵岛页面")
        # Games are played on the phone, so throttle reward claims per device.
        if cmd == "game" and now - played.get(dev["id"], -GAP) < GAP:
            return dict(error="休息一下再领奖励吧")
        if len(queue) >= QUEUE:
            return dict(error="指令太多，请稍后再试")
        if cmd == "game":
            played[dev["id"]] = now
        serial += 1
        queue.append(dict(id=serial, cmd=cmd, arg=arg, device=dev["id"], at=now))
        return dict(id=serial)


def inbox():
    global display
    now = time.monotonic()
    with lock:
        display = now
        expire(now)
        taken = queue[:]
        queue.clear()
        for q in taken:
            sent[q["id"]] = (q["device"], q["cmd"])
        while len(sent) > 64:
            sent.pop(next(iter(sent)))
    return [dict(id=q["id"], cmd=q["cmd"], arg=q["arg"]) for q in taken]


def done(data):
    if not isinstance(data, dict) or type(data.get("id")) is not int or not isinstance(data.get("msg"), str):
        raise ValueError()
    with lock:
        owner = sent.pop(data["id"], None)
        if owner:
            log = results.setdefault(owner[0], [])
            log.append(dict(id=data["id"], cmd=owner[1], msg=data["msg"][:80]))
            del log[:-5]


def status(dev):
    saved = storage.read()
    state = saved["state"] or {}
    now = saved.get("serverTime", 0)
    pets = [dict(sign=int(k), sleep=bool(p.get("sleep")), away=bool(p.get("end")) and p["end"] > now,
                 trip=p.get("dest") if p.get("end") else None, left=int(max(0, (p.get("end") or now) - now) // 1000),
                 paths=p.get("paths", [0, 0, 0]), stamps=p.get("stamps", 0),
                 **{k2: int(p.get(k2, 0)) for k2 in "hmebx"})
            for k, p in sorted(state.get("pets", {}).items(), key=lambda kv: int(kv[0]))]
    selected = str(state.get("id"))
    mode = storage.observe().get(selected, {}) if pets else {}
    with lock:
        shown = time.monotonic() - display < DISPLAY
        log = list(results.get(dev["id"], []))
    return dict(name=dev["name"], role=dev["role"], display=shown, results=log,
                island=dict(id=state.get("id"), food=int(state.get("food", 0)), pets=pets,
                            day=state.get("day"), items=state.get("items", []), wins=state.get("pairWins", 0),
                            mode=mode.get("mode", ""), why=mode.get("why", "")))
