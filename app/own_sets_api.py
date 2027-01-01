"""Your own sets: a name and a list of cases, all of one library (web/own-sets.js). A set can be saved as a small file and opened by
somebody else, so what comes in is checked like anything from outside."""
from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException

from app import own_cases_api

router = APIRouter(prefix="/api/own-sets")
THREE = ("oll", "pll", "f2l")
EVENTS = ("oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto")
MOST, SETS, NAME = 500, 100, 60                 # cases in a set, sets, letters in a name


def stage_of(src: str, case: str) -> tuple[str, str]:
    """Where the reviews of a case are, and its id there. In the 3x3 a case is written "oll:21", because OLL, PLL and F2L may be mixed."""
    if src == "333":
        stage, _, case = case.partition(":")
        return (stage if stage in THREE else "", case)
    return ("sets" if src.startswith("sets:") else src, case)


def _known(src: str, case: str) -> bool:
    from app import main
    stage, one = stage_of(src, case)
    if not stage:
        return False
    try:
        main._key(stage, one)
    except HTTPException:
        return False
    return not src.startswith("sets:") or main.sets_api.sets.by_id()[one]["set"] == src[5:]


def read(body: dict) -> tuple[str, str, list[str], int]:
    """(name, library, cases, how many were left out because this version does not know them)."""
    name, src, cases = body.get("name"), body.get("src"), body.get("cases")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > NAME:
        raise HTTPException(422, f"A set needs a name of up to {NAME} letters.")
    if not isinstance(src, str) or not (src == "333" or src in EVENTS or re.fullmatch(r"sets:[a-z0-9_]{1,20}", src)):
        raise HTTPException(422, "This is not a library of the app.")
    if not isinstance(cases, list) or not 1 <= len(cases) <= MOST or not all(isinstance(c, str) and 0 < len(c) <= 80 for c in cases):
        raise HTTPException(422, f"A set has 1 to {MOST} cases.")
    once = list(dict.fromkeys(cases))
    good = [c for c in once if _known(src, c)]
    if not good:
        raise HTTPException(422, "This version of the app knows none of these cases.")
    return " ".join(name.split()), src, good, len(once) - len(good)


def _row(r) -> dict:
    return {"id": r["id"], "name": r["name"], "src": r["src"], "cases": json.loads(r["cases"])}


@router.get("")
def all_sets():
    from app.main import con
    return [_row(r) for r in con.execute("SELECT * FROM own_sets ORDER BY lower(name), ts")]


@router.put("")
def save(body: dict = Body(...)):
    """A new set, or with `id` a change to one."""
    from app.main import con
    name, src, cases, left = read(body)
    with con:
        which = body.get("id")
        if which is None:
            if con.execute("SELECT count(*) n FROM own_sets").fetchone()["n"] >= SETS:
                raise HTTPException(422, f"There is room for {SETS} sets.")
            which = uuid.uuid4().hex
        elif not con.execute("SELECT 1 FROM own_sets WHERE id=?", (str(which),)).fetchone():
            raise HTTPException(404, "This set is gone.")
        con.execute("INSERT INTO own_sets(id,name,src,cases,ts) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, src=excluded.src, cases=excluded.cases, ts=excluded.ts",
                    (str(which), name, src, json.dumps(cases), datetime.now(timezone.utc).isoformat()))
        row = con.execute("SELECT * FROM own_sets WHERE id=?", (str(which),)).fetchone()
    return {**_row(row), "left_out": left}


NOTE, ALGS, NOTES = 500, 20, 2000              # letters in a note, algs for a case, notes in a file
LETTERS = 300_000                              # in all algs of a file: checking them takes time


@router.get("/{which}/more")
def more(which: str):
    """What can go into the file besides the names of the cases: the cases you made yourself, and your own algs and notes."""
    from app.main import con
    row = con.execute("SELECT * FROM own_sets WHERE id=?", (which,)).fetchone()
    if not row:
        raise HTTPException(404, "This set is gone.")
    src, cases, made = row["src"], json.loads(row["cases"]), own_cases_api.every()
    algs, notes = {}, []
    for x in cases:
        stage, cid = stage_of(src, x)
        st = con.execute("SELECT custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
        if st and (own := json.loads(st["custom_algs"])):
            algs[x] = own[:ALGS]
        notes += [{"case": x, "alg": r["alg"], "text": r["text"]} for r in con.execute("SELECT alg,text FROM notes WHERE stage=? AND case_id=? ORDER BY alg", (stage, cid))]
    return {"own": [own_cases_api.as_file(made[x]) for x in cases if x in made], "algs": algs, "notes": notes[:NOTES]}


def _checked(rows, event: str) -> list:
    """The cases in a file with what the simulator makes of them, or None. This takes the time, so it comes before the lock."""
    if not isinstance(rows, list) or len(rows) > MOST or len(json.dumps(rows)) > LETTERS:
        raise HTTPException(422, "This file is not a set of cases.")
    out = []
    for x in rows:
        try:
            out.append((x, own_cases_api.read(x, event=event)))
        except HTTPException:
            out.append((x, None))
    return out


def _bring_cases(con, rows: list) -> dict:
    """The cases somebody made, out of a file. One that is here already stays as it is here."""
    here, new, kept, bad = own_cases_api.every(), {}, 0, 0
    for x, c in rows:
        cid = x.get("id") if isinstance(x, dict) else None
        if not isinstance(cid, str) or not own_cases_api.ID.fullmatch(cid):
            bad += 1
        elif cid in here:
            kept += own_cases_api.as_file(here[cid]) != {"event": "333", **x}
        elif c is None:
            bad += 1
        else:
            new[cid] = c
    own_cases_api._room(con, len(new))
    for cid, c in new.items():
        own_cases_api._put(con, cid, c, own_cases_api._now())
    return {"cases": len(new), "kept": kept, "bad": bad}


def _bring_extras(con, src: str, cases: list, algs, notes) -> dict:
    """Algs and notes out of a file, for the cases of the set. Each alg is checked like one you type, and a note of yours stays."""
    from app import main
    got, wrong, came = 0, 0, 0
    for x, own in algs.items() if isinstance(algs, dict) else ():
        if x not in cases or not isinstance(own, list):
            continue
        stage, cid = stage_of(src, x)
        for alg in own[:ALGS]:
            have = con.execute("SELECT custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
            if not isinstance(alg, str) or have and alg in json.loads(have["custom_algs"]):
                continue
            try:
                main.custom_alg(stage, cid, {"alg": alg}); got += 1
            except HTTPException:
                wrong += 1
    for n in notes[:NOTES] if isinstance(notes, list) else ():
        if not isinstance(n, dict) or n.get("case") not in cases or not isinstance(n.get("text"), str) or not isinstance(n.get("alg", ""), str):
            continue
        stage, cid = stage_of(src, n["case"])
        text, alg = n["text"].strip()[:NOTE], n.get("alg", "").strip()[:NOTE]
        if text and not con.execute("SELECT 1 FROM notes WHERE stage=? AND case_id=? AND alg=?", (stage, cid, alg)).fetchone():
            main.notes_api._put(con, stage, cid, alg, text); came += 1
    return {"algs": got, "wrong_algs": wrong, "notes": came}


@router.post("/open")
def open_file(body: dict = Body(...)):
    """A set out of a file. The cases its maker made come along; their algs and notes only with `extras`. All of it is stored, or nothing."""
    from app.main import con
    event = next((e for e in own_cases_api.EVENTS if own_cases_api.src_of(e) == body.get("src")), None)
    rows = _checked(body.get("own") or [], event) if event else []
    if len(json.dumps(body.get("algs") or {})) > LETTERS:
        raise HTTPException(422, "This file is not a set of cases.")
    with con.as_one():
        made = _bring_cases(con, rows) if event else {"cases": 0, "kept": 0, "bad": 0}
        got = save({k: body.get(k) for k in ("name", "src", "cases")})
        extra = _bring_extras(con, got["src"], got["cases"], body.get("algs"), body.get("notes")) if body.get("extras") is True else {"algs": 0, "wrong_algs": 0, "notes": 0}
    return {**got, "made": made, **extra}


@router.delete("/{which}")
def remove(which: str):
    from app.main import con
    with con:
        con.execute("DELETE FROM own_sets WHERE id=?", (which,))
    return {"ok": True}
