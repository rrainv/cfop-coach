"""Your own sets: a name and a list of cases, all of one library (web/own-sets.js). A set can be saved as a small file and opened by
somebody else, so what comes in is checked like anything from outside."""
from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException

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


@router.delete("/{which}")
def remove(which: str):
    from app.main import con
    with con:
        con.execute("DELETE FROM own_sets WHERE id=?", (which,))
    return {"ok": True}
