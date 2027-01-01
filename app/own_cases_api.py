"""The cases you make yourself (web/own-cases.js). Those of the 3x3 are the pack "own" of More sets, those of another puzzle the set "own" of its
library, so practice, exams, reviews and your own sets treat them like any other case. pipeline/own_cases.py and own_puzzles.py check every alg
before anything is stored."""
from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException

from pipeline import own_cases, own_puzzles, sets

router = APIRouter(prefix="/api/own-cases")
MOST, NAME, GROUP, CLUE = 500, 60, 40, 500              # cases, letters in a name, in a group, in the words to recognise it by
ID = re.compile(r"own-[0-9a-f]{12}")
NO_GROUP = "My cases"
EVENTS = ("333", *own_puzzles.GOALS)
_read: list = [None, {}]
_kept: dict = {}


def _con():
    from app.main import con
    return con


def stage_of(event: str) -> str:
    """Where what you know of its cases is kept."""
    return "sets" if event == "333" else event


def src_of(event: str) -> str:
    """The library its cases are in, as an own set names it."""
    return "sets:own" if event == "333" else event


def _made(event: str, cid: str, name: str, group: str, setup: str, goal: str, clue: str, algs: list) -> dict:
    if event == "333":
        return {**own_cases.case_of(cid, name, group, setup, goal, clue, algs), "event": event}
    return {**own_puzzles.case_of(event, cid, name, group, goal, clue, algs), "event": event}


def check(c: dict, alg: str):
    return own_cases.check(c, alg) if c["event"] == "333" else own_puzzles.check(c["event"], c, alg)


def _rows() -> dict:
    """The stored cases by event. Read again only after a write."""
    con = _con()
    with con.locked():
        now = (id(con), con.version())
        if _read[0] != now:
            out: dict = {e: [] for e in EVENTS}
            for r in con.execute("SELECT * FROM own_cases ORDER BY ts, rowid").fetchall():
                if r["event"] in out:
                    out[r["event"]].append(tuple(r[k] for k in ("id", "name", "grp", "setup", "goal", "clue", "algs")))
            _read[:] = [now, out]
        return _read[1]


def mine(event: str = "333") -> dict:
    """The cases you made for a puzzle, by id, in the shape of its library. Made anew only when one of them has changed, and without holding up
    the database. One that cannot be read is left out."""
    rows = _rows()[event]
    if event not in _kept or _kept[event][0] != rows:
        out = {}
        for cid, name, group, setup, goal, clue, algs in rows:
            try:
                out[cid] = _made(event, cid, name, group or NO_GROUP, setup, goal, clue, json.loads(algs))
            except (ValueError, TypeError, KeyError, AttributeError):       # out of a damaged backup
                continue
        _kept[event] = (rows, out)
        return out
    return _kept[event][1]


def every() -> dict:
    return {i: c for e in EVENTS for i, c in mine(e).items()}


sets.own = mine
own_puzzles.own = mine


def stamp(event: str) -> str:
    """Changes when a case of yours does (app/fast.py)."""
    return json.dumps([as_file(c) for c in mine(event).values()])


def _text(body: dict, key: str, most: int, what: str) -> str:
    v = body.get(key) or ""
    if not isinstance(v, str) or len(v.strip()) > most:
        raise HTTPException(422, f"{what} has up to {most} letters.")
    return " ".join(v.split())


def read(body, name: bool = True, event: str | None = None) -> dict:
    """What somebody typed, or what is in a file, as a case. 422 says what is wrong. `event`: the only one it may be for."""
    if not isinstance(body, dict):
        raise HTTPException(422, "This is not a case.")
    algs, setup, goal = body.get("algs"), body.get("setup") or "", body.get("goal")
    if not isinstance(algs, list) or len(algs) > 2 * own_cases.ALGS or not all(isinstance(a, str) for a in algs) or not isinstance(setup, str) or not isinstance(goal, str):
        raise HTTPException(422, "This is not a case.")
    which = body.get("event") or "333"
    if which not in EVENTS or event and which != event:
        raise HTTPException(422, "This is not a case.")
    if len(setup) > own_cases.LONG or any(len(a) > own_cases.LONG for a in algs):
        raise HTTPException(422, "That is too long.")
    said = _text(body, "name", NAME, "A name")
    if name and not said:
        raise HTTPException(422, "Give the case a name.")
    try:
        return _made(which, "", said, _text(body, "group", GROUP, "A group") or NO_GROUP, setup, goal, _text(body, "clue", CLUE, "The description"), algs)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


def _put(con, cid: str, c: dict, ts: str) -> None:
    con.execute("INSERT INTO own_cases(id,event,name,grp,setup,goal,clue,algs,ts) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, grp=excluded.grp, setup=excluded.setup, goal=excluded.goal, clue=excluded.clue, algs=excluded.algs",
                (cid, c["event"], c["name"], c["group"], c["typed"], c["goal"], c["clue"], json.dumps([a["alg"] for a in c["algs"]]), ts))


def _room(con, more: int = 1) -> None:
    if con.execute("SELECT count(*) n FROM own_cases").fetchone()["n"] + more > MOST:
        raise HTTPException(422, f"There is room for {MOST} cases.")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def as_file(c: dict) -> dict:
    """A case as it goes into a file."""
    return {**{k: c[k] for k in ("id", "event", "name", "group", "goal", "clue")}, "setup": c["typed"], "algs": [a["alg"] for a in c["algs"]]}


@router.get("")
def all_cases(event: str | None = None):
    return [as_file(c) for c in (every() if event is None else mine(event) if event in EVENTS else {}).values()]


@router.post("/check")
def look(body: dict = Body(...)):
    """What you have typed so far: the picture, the setup and what each alg needs. Nothing is stored."""
    c = read(body, name=False)
    return {**c, "pic": sets.own_picture(c)} if c["event"] == "333" else c


@router.put("")
def save(body: dict = Body(...)):
    """A new case, or with `id` a change to one. Algs you added in its panel stay as long as they still do the case."""
    con, c, which = _con(), read(body), body.get("id")
    dropped = 0
    with con.as_one():
        if which is None:
            _room(con)
            which = f"own-{uuid.uuid4().hex[:12]}"
        else:
            was = every().get(str(which))
            if not was or was["event"] != c["event"]:
                raise HTTPException(404, "This case is gone.")
            dropped = _restate(con, was, c)
        _put(con, str(which), c, _now())
    return {**as_file(every()[str(which)]), "dropped": dropped}


def _restate(con, was: dict, now: dict) -> int:
    """After a change: the alg you use stays the one you use, and algs that no longer do the case go. How many went."""
    row = con.execute("SELECT active_alg,custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage_of(was["event"]), was["id"])).fetchone()
    if not row:
        return 0
    added, listed = json.loads(row["custom_algs"]), [a["alg"] for a in now["algs"]]
    before = [*(a["alg"] for a in was["algs"]), *added]
    stay = [a for a in added if a in listed or check(now, a)]
    own = [a for a in stay if a not in listed]
    used = before[row["active_alg"]] if row["active_alg"] < len(before) else ""
    after = [*listed, *own]
    con.execute("UPDATE case_state SET active_alg=?, custom_algs=? WHERE stage=? AND case_id=?", (after.index(used) if used in after else 0, json.dumps(own), stage_of(was["event"]), was["id"]))
    return len(added) - len(stay)


@router.post("/many")
def many(body: dict = Body(...)):
    """Several new cases at once. What is right is stored; `failed` names the others: [{at, name, why}]."""
    con, rows = _con(), body.get("cases")
    if not isinstance(rows, list) or not 1 <= len(rows) <= MOST:
        raise HTTPException(422, f"Send 1 to {MOST} cases.")
    good, failed = [], []
    for n, x in enumerate(rows):
        try:
            good.append(read(x))
        except HTTPException as e:
            name = x.get("name") if isinstance(x, dict) else ""
            failed.append({"at": n, "name": name if isinstance(name, str) else "", "why": e.detail, **({k: x[k] for k in ("group", "algs") if k in x} if isinstance(x, dict) else {})})
    with con.as_one():
        _room(con, len(good))
        ids = [f"own-{uuid.uuid4().hex[:12]}" for _ in good]
        for cid, c in zip(ids, good):
            _put(con, cid, c, _now())
    return {"added": ids, "failed": failed}


@router.delete("/{which}")
def remove(which: str):
    """The case, what you know of it and your notes on it. Sets go on without it, and a set that had no other case goes too."""
    con = _con()
    if not ID.fullmatch(which):
        raise HTTPException(404, "This case is gone.")
    with con.as_one():
        row = con.execute("SELECT event FROM own_cases WHERE id=?", (which,)).fetchone()
        if not row:
            raise HTTPException(404, "This case is gone.")
        stage = stage_of(row["event"])
        con.execute("DELETE FROM own_cases WHERE id=?", (which,))
        con.execute("DELETE FROM case_state WHERE stage=? AND case_id=?", (stage, which))
        con.execute("DELETE FROM notes WHERE stage=? AND case_id=?", (stage, which))
        for r in con.execute("SELECT id,cases FROM own_sets WHERE src=?", (src_of(row["event"]),)).fetchall():
            left = [c for c in json.loads(r["cases"]) if c != which]
            if left:
                con.execute("UPDATE own_sets SET cases=? WHERE id=?", (json.dumps(left), r["id"]))
            else:
                con.execute("DELETE FROM own_sets WHERE id=?", (r["id"],))
    return {"ok": True}
