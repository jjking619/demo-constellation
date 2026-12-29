"""Single-device save slot. Transactions prevent stale browser snapshots winning."""
import json, hashlib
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
        conn.execute("""CREATE TABLE IF NOT EXISTS checkpoints(
            id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, created TEXT,
            revision INTEGER, payload TEXT)""")
        conn.execute("CREATE TABLE IF NOT EXISTS receipt(slot INTEGER PRIMARY KEY, rev INTEGER, digest TEXT)")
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
    return {"revision": row[0], "state": state, "serverTime": int(datetime.now().timestamp()*1000)}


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
        conn.execute("BEGIN IMMEDIATE")
        digest=hashlib.sha256(json.dumps(data,sort_keys=True,allow_nan=False).encode()).hexdigest()
        current=conn.execute("SELECT revision,state FROM island WHERE slot=1").fetchone()
        if revision != (current[0] if current else 0):
            if current and current[0]==revision+1 and conn.execute(
                    "SELECT 1 FROM receipt WHERE rev=? AND digest=?", (current[0],digest)).fetchone():
                return current[0]
            return None
        events=data.get('events',[])
        if not isinstance(events,list):
            raise ValueError()
        previous=json.loads(current[1]) if current else {}
        check_rewards(previous,data['state'],events)
        if any(isinstance(e,list) and e[1:]==['清空'] for e in events):
            conn.execute("DELETE FROM checkpoints")
        elif current and not conn.execute(
                "SELECT 1 FROM checkpoints WHERE kind='daily' AND substr(created,1,10)=?",
                (datetime.now().date().isoformat(),)).fetchone():
            checkpoint(conn,'daily')
        conn.execute("INSERT OR REPLACE INTO receipt VALUES(1,?,?)",(revision+1,digest))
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
            life.daily(conn,k,p,now,data['state'])
        return revision+1


def revision():
    with closing(sqlite3.connect(FILE)) as conn:
        row = conn.execute("SELECT revision FROM island WHERE slot=1").fetchone()
    return row[0] if row else 0


def act(settle):
    """Apply settle(state, ms, now) -> (message, events) as one server-side transaction.
    Exceptions roll back. Returns (revision, message)."""
    now = datetime.now()
    ms = int(now.timestamp() * 1000)
    with closing(sqlite3.connect(FILE, timeout=10)) as conn, conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT revision,state FROM island WHERE slot=1").fetchone()
        if row is None:
            raise LookupError("No save")
        old = json.loads(row[1])
        for pet in old['pets'].values():
            life.advance(pet, ms)
        state = json.loads(json.dumps(old))
        message, events = settle(state, ms, now)
        # Read-only outcomes (e.g. revealing an already shown event) must not bump the revision.
        if state == old:
            return row[0], message
        if not valid(state):
            raise ValueError("Invalid result")
        check_rewards(old, state, events)
        if not conn.execute("SELECT 1 FROM checkpoints WHERE kind='daily' AND substr(created,1,10)=?",
                            (now.date().isoformat(),)).fetchone():
            checkpoint(conn, 'daily')
        conn.execute("""UPDATE island SET revision=revision+1,state=?,updated=CURRENT_TIMESTAMP
            WHERE slot=1""", (json.dumps(state, ensure_ascii=False, allow_nan=False),))
        life.record(conn, events, state['pets'], now)
        for k, p in state['pets'].items():
            life.daily(conn, k, p, now, state)
        return row[0] + 1, message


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
                life.daily(c,k,p,now,state)
            result[k]=life.profile(c,k,p,now,state)
            if background:
                life.wander(c,k,result[k],now)
            if journal:
                result[k]['pages']=life.history(c,k)
        # Deterministic elapsed time is not a user edit. Keep the CAS revision.
        if background and state['pets']:
            c.execute('UPDATE island SET state=? WHERE slot=1',(json.dumps(state,ensure_ascii=False),))
        return result


def check_rewards(old,new,events):
    # Only allow a return from an existing, completed trip, once per pet per write.
    claimed=set()
    for event in events:
        if not isinstance(event,list) or len(event)!=2 or not isinstance(event[0],str):
            raise ValueError()
        key,action=event
        if action!='探索':
            continue
        before=old.get('pets',{}).get(key,{})
        after=new['pets'].get(key,{})
        if (key in claimed or not before.get('end') or before['end']>datetime.now().timestamp()*1000
                or after.get('end') or after.get('dest')!=before['dest']):
            raise ValueError('Invalid return')
        dest=before['dest']
        cards=set(before.get('cards',[]))
        choices={2*dest,2*dest+1}-cards
        received=set(after.get('cards',[]))
        if (not cards<=received or not received-cards<=choices
                or len(received-cards)!=int(bool(choices))
                or dest not in new['items']
                or after.get('x')!=min(100,before['x']+15+5*dest)
                or new['food']!=old['food']+2+dest+int(not choices)):
            raise ValueError('Incorrect travel payout')
        claimed.add(key)
    for k,p in old.get('pets',{}).items():
        if p.get('end') and k not in claimed:
            q=new['pets'].get(k,{})
            if (q.get('end'),q.get('dest'))!=(p['end'],p['dest']):
                raise ValueError('Trip changed')
    d=new.get('day',{})
    prev=old.get('day',{})
    if prev.get('paid') and d.get('date')==prev.get('date') and not d.get('paid'):
        raise ValueError('Already paid')
    if d.get('paid') and (not ids(d.get('list'),3) or len(d['list'])!=3):
        raise ValueError('Incomplete tasks')


def checkpoint(c,kind):
    row=c.execute('SELECT revision,state FROM island WHERE slot=1').fetchone()
    if not row:
        raise ValueError('No save')
    payload={'state':json.loads(row[1])}
    for t in ('moments','diary'):
        payload[t]=c.execute('SELECT * FROM '+t).fetchall()
    c.execute('INSERT INTO checkpoints(kind,created,revision,payload) VALUES(?,?,?,?)',
              (kind,datetime.now().isoformat(timespec='seconds'),row[0],json.dumps(payload,ensure_ascii=False)))
    c.execute('''DELETE FROM checkpoints WHERE kind=? AND id NOT IN
        (SELECT id FROM checkpoints WHERE kind=? ORDER BY id DESC LIMIT ?)''',
        (kind,kind,{'manual':5,'daily':7,'undo':1}[kind]))


def snapshots(data=None):
    with closing(sqlite3.connect(FILE)) as c,c:
        c.execute('BEGIN IMMEDIATE' if data is not None else 'BEGIN')
        row=c.execute('SELECT revision FROM island WHERE slot=1').fetchone()
        rev=row[0] if row else 0
        if data is not None:
            if not isinstance(data,dict) or not row:
                raise ValueError()
            if data.get('revision')!=rev:
                return None
            if data.get('action')=='restore' and type(data.get('id')) is int:
                saved=c.execute('SELECT payload FROM checkpoints WHERE id=?',(data['id'],)).fetchone()
                if not saved:
                    raise ValueError()
                doc=json.loads(saved[0])
                if not valid(doc['state']):
                    raise ValueError()
                checkpoint(c,'undo')
                for t,marks in [('moments','?,?,?,?,?'),('diary','?,?,?')]:
                    c.execute('DELETE FROM '+t)
                    c.executemany('INSERT INTO '+t+' VALUES('+marks+')',doc[t])
                rev+=1
                c.execute('UPDATE island SET state=?,revision=?,updated=CURRENT_TIMESTAMP WHERE slot=1',
                          (json.dumps(doc['state'],ensure_ascii=False),rev))
                c.execute('DELETE FROM receipt')
            elif data.get('action')=='create':
                checkpoint(c,'manual')
            else:
                raise ValueError()
        rows=c.execute('SELECT id,kind,created,revision FROM checkpoints ORDER BY id DESC')
        return {'revision':rev,'entries':[dict(zip(('id','kind','created','revision'),r)) for r in rows]}
