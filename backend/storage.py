"""Single-device save slot. Transactions prevent stale browser snapshots winning."""
import json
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
        conn.execute("""CREATE TABLE IF NOT EXISTS island (
            slot INTEGER PRIMARY KEY CHECK(slot=1), revision INTEGER NOT NULL,
            state TEXT NOT NULL, updated TEXT DEFAULT CURRENT_TIMESTAMP)""")


def read():
    with closing(sqlite3.connect(FILE)) as conn:
        row = conn.execute("SELECT revision,state FROM island WHERE slot=1").fetchone()
    if row is None:
        return {"revision": 0, "state": None}
    return {"revision": row[0], "state": json.loads(row[1])}


def number(value, maximum):
    return type(value) in (float, int) and 0 <= value <= maximum and math.isfinite(value)


def valid(state):
    if not isinstance(state, dict) or type(state.get("id")) is not int or state["id"] not in range(12):
        return False
    pets = state.get("pets")
    if not isinstance(pets, dict) or not pets or not number(state.get("food"), 10**9):
        return False
    if not isinstance(state.get("items"), list) or any(i not in range(3) for i in state["items"]):
        return False
    for key, pet in pets.items():
        if key not in {str(i) for i in range(12)} or not isinstance(pet, dict):
            return False
        if not all(number(pet.get(k), 100) for k in "hmebx"):
            return False
        if not number(pet.get("time"), 10**14) or not isinstance(pet.get("memory", {}), dict):
            return False
        if pet.get("end") and (not number(pet["end"], 10**14) or pet.get("dest") not in range(3)):
            return False
    day = state.get("day", {})
    return (isinstance(day, dict) and isinstance(day.get("list", []), list)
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
        return revision + 1 if row.rowcount else None
