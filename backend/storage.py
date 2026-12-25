"""Single-device save slot. Transactions prevent stale browser snapshots winning."""
import json
import life
from datetime import datetime
import math
import os
import sqlite3
from contextlib import closing
from pathlib import Path

DATA = Path(os.environ.get("ISLAND_DATA", Path.home() / ".local/share/demo-constellation"))
FILE = DATA / "island.sqlite3"


def init():
    DATA.mkdir(parents=True, exist_ok=True, mode=0o700)
    FILE.touch(mode=0o600, exist_ok=True)
    with closing(sqlite3.connect(FILE)) as conn, conn:
        life.init(conn)
        conn.execute("""CREATE TABLE IF NOT EXISTS island (
            slot INTEGER PRIMARY KEY CHECK(slot=1), revision INTEGER NOT NULL,
            state TEXT NOT NULL, updated TEXT DEFAULT CURRENT_TIMESTAMP)""")


def read():
    with closing(sqlite3.connect(FILE)) as conn:
        row = conn.execute("SELECT revision,state FROM island WHERE slot=1").fetchone()
    if row is None:
        return {"revision": 0, "state": None}
    state=json.loads(row[1])
    for pet in state['pets'].values():
        life.advance(pet,int(datetime.now().timestamp()*1000))
    return {"revision": row[0], "state": state}


def number(value, maximum):
    return type(value) in (float, int) and 0 <= value <= maximum and math.isfinite(value)


def ids(values, limit):
    return (isinstance(values,list) and len(values)<=limit
            and all(type(i) is int and 0<=i<limit for i in values)
            and len(set(values))==len(values))


def valid(state):
    if not isinstance(state, dict) or type(state.get("id")) is not int or state["id"] not in range(12):
        return False
    pets = state.get("pets")
    if not isinstance(pets, dict) or not pets or not number(state.get("food"), 10**9):
        return False
    if not isinstance(state.get("items"), list) or any(i not in range(3) for i in state["items"]):
        return False
    theme=state.get('theme',0)
    if type(theme) is not int or theme not in range(4) or not ids(state.get('display',[]),3):
        return False
    for key, pet in pets.items():
        if key not in {str(i) for i in range(12)} or not isinstance(pet, dict):
            return False
        paths=pet.get('paths',[0,0,0])
        if (not isinstance(paths,list) or len(paths)!=3
                or any(type(i) is not int or not 0<=i<=9999 for i in paths)
                or not ids(pet.get('cards',[]),6) or pet.get('stamps',0) not in range(8)):
            return False
        if not all(number(pet.get(k), 100) for k in "hmebx"):
            return False
        if not number(pet.get("time"), 10**14) or not isinstance(pet.get("memory", {}), dict):
            return False
        if pet.get("end") and (not number(pet["end"], 10**14) or pet.get("dest") not in range(3)):
            return False
    day = state.get("day", {})
    return (isinstance(day, dict) and day.get('scene',0) in range(3)
            and day.get('choice',0) in range(2) and isinstance(day.get("list", []), list)
            and isinstance(state.get("companion", {}), dict))


def write(data):
    if not isinstance(data, dict) or not valid(data.get("state")):
        raise ValueError("Invalid save")
    revision = data.get("revision")
    if type(revision) is not int or not 0 <= revision < 2**53:
        raise ValueError("Invalid revision")
    encoded = json.dumps(data["state"], ensure_ascii=False, allow_nan=False)
    with closing(sqlite3.connect(FILE)) as conn, conn:
        if revision == 0:
            row = conn.execute("INSERT OR IGNORE INTO island(slot,revision,state) VALUES(1,1,?)",
                               (encoded,))
        else:
            row = conn.execute("""UPDATE island SET revision=revision+1,state=?,
                updated=CURRENT_TIMESTAMP WHERE slot=1 AND revision=?""", (encoded, revision))
        if not row.rowcount:
            return None
        now=datetime.now()
        pets=data['state']['pets']
        life.record(conn,data.get('events',[]),pets,now)
        for k,p in pets.items():
            life.daily(conn,k,p,now)
        return revision+1


def observe(journal=False, background=False):
    now=datetime.now()
    with closing(sqlite3.connect(FILE)) as c, c:
        c.execute('BEGIN IMMEDIATE' if background else 'BEGIN')
        row=c.execute('SELECT state FROM island WHERE slot=1').fetchone()
        if not row:
            return {}
        state=json.loads(row[0])
        result={}
        for k,p in state['pets'].items():
            if background:
                life.daily(c,k,p,now)
            result[k]=life.profile(c,k,p,now)
            if journal:
                result[k]['pages']=life.history(c,k)
        # Deterministic elapsed time is not a user edit. Keep the CAS revision.
        if background and state['pets']:
            c.execute('UPDATE island SET state=? WHERE slot=1',(json.dumps(state,ensure_ascii=False),))
        return result

