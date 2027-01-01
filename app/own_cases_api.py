"""The cases you make yourself for the 3x3 (web/own-cases.js). They are the pack "own" of More sets, so the library, practice, exams,
reviews and your own sets treat them like any other case. pipeline/own_cases.py checks every alg before anything is stored."""
from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException

from pipeline import own_cases, sets

router = APIRouter(prefix="/api/own-cases")
MOST, NAME, GROUP, CLUE = 500, 60, 40, 500              # cases, letters in a name, in a group, in the words to recognise it by
ID = re.compile(r"own-[0-9a-f]{12}")
NO_GROUP = "My cases"
_kept: list = [None, {}]


def _con():
    from app.main import con
    return con


def mine() -> dict:
    """Every case you made, by id, in the shape of the packs. Read again only after a write. One that cannot be read is left out."""
    con = _con()
    with con.locked():
        if _kept[0] != (id(con), con.version()):
            out = {}
            for r in con.execute("SELECT * FROM own_cases ORDER BY ts, rowid").fetchall():
                try:
                    out[r["id"]] = own_cases.case_of(r["id"], r["name"], r["grp"] or NO_GROUP, r["setup"], r["goal"], r["clue"], json.loads(r["algs"]))
                except (ValueError, TypeError, KeyError, AttributeError):       # out of a damaged backup
                    continue
            _kept[:] = [(id(con), con.version()), out]
        return _kept[1]


sets.own = mine


def _text(body: dict, key: str, most: int, what: str) -> str:
    v = body.get(key) or ""
    if not isinstance(v, str) or len(v.strip()) > most:
        raise HTTPException(422, f"{what} has up to {most} letters.")
    return " ".join(v.split())


def read(body, name: bool = True) -> dict:
    """What somebody typed, or what is in a file, as a case. 422 says what is wrong."""
    if not isinstance(body, dict):
        raise HTTPException(422, "This is not a case.")
    algs, setup, goal = body.get("algs"), body.get("setup") or "", body.get("goal")
    if not isinstance(algs, list) or len(algs) > 2 * own_cases.ALGS or not all(isinstance(a, str) for a in algs) or not isinstance(setup, str) or not isinstance(goal, str):
        raise HTTPException(422, "This is not a case.")
    if len(setup) > own_cases.LONG or any(len(a) > own_cases.LONG for a in algs):
        raise HTTPException(422, "That is too long.")
    said = _text(body, "name", NAME, "A name")
    if name and not said:
        raise HTTPException(422, "Give the case a name.")
    try:
        return own_cases.case_of("", said, _text(body, "group", GROUP, "A group") or NO_GROUP, setup, goal, _text(body, "clue", CLUE, "The description"), algs)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


def _put(con, cid: str, c: dict, ts: str) -> None:
    con.execute("INSERT INTO own_cases(id,name,grp,setup,goal,clue,algs,ts) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, grp=excluded.grp, setup=excluded.setup, goal=excluded.goal, clue=excluded.clue, algs=excluded.algs",
                (cid, c["name"], c["group"], c["typed"], c["goal"], c["clue"], json.dumps([a["alg"] for a in c["algs"]]), ts))


def _room(con, more: int = 1) -> None:
    if con.execute("SELECT count(*) n FROM own_cases").fetchone()["n"] + more > MOST:
        raise HTTPException(422, f"There is room for {MOST} cases.")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def as_file(c: dict) -> dict:
    """A case as it goes into a file."""
    return {**{k: c[k] for k in ("id", "name", "group", "goal", "clue")}, "setup": c["typed"], "algs": [a["alg"] for a in c["algs"]]}


@router.get("")
def all_cases():
    return [as_file(c) for c in mine().values()]


@router.post("/check")
def look(body: dict = Body(...)):
    """What you have typed so far: the picture, the setup and what each alg needs. Nothing is stored."""
    c = read(body, name=False)
    return {**c, "pic": sets.own_picture(c)}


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
            was = mine().get(str(which))
            if not was:
                raise HTTPException(404, "This case is gone.")
            dropped = _restate(con, was, c)
        _put(con, str(which), c, _now())
    return {**as_file(mine()[str(which)]), "dropped": dropped}


def _restate(con, was: dict, now: dict) -> int:
    """After a change: the alg you use stays the one you use, and algs that no longer do the case go. How many went."""
    row = con.execute("SELECT active_alg,custom_algs FROM case_state WHERE stage='sets' AND case_id=?", (was["id"],)).fetchone()
    if not row:
        return 0
    added, listed = json.loads(row["custom_algs"]), [a["alg"] for a in now["algs"]]
    before = [*(a["alg"] for a in was["algs"]), *added]
    stay = [a for a in added if a in listed or own_cases.check(now, a)]
    own = [a for a in stay if a not in listed]
    used = before[row["active_alg"]] if row["active_alg"] < len(before) else ""
    after = [*listed, *own]
    con.execute("UPDATE case_state SET active_alg=?, custom_algs=? WHERE stage='sets' AND case_id=?", (after.index(used) if used in after else 0, json.dumps(own), was["id"]))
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
        con.execute("DELETE FROM own_cases WHERE id=?", (which,))
        con.execute("DELETE FROM case_state WHERE stage='sets' AND case_id=?", (which,))
        con.execute("DELETE FROM notes WHERE stage='sets' AND case_id=?", (which,))
        for r in con.execute("SELECT id,cases FROM own_sets WHERE src='sets:own'").fetchall():
            left = [c for c in json.loads(r["cases"]) if c != which]
            if left:
                con.execute("UPDATE own_sets SET cases=? WHERE id=?", (json.dumps(left), r["id"]))
            else:
                con.execute("DELETE FROM own_sets WHERE id=?", (r["id"],))
    return {"ok": True}
