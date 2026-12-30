"""Two learning tools over the libraries: "Type the alg", and how long each angle of a case takes you to recognise.

app.main is imported inside the functions, because app.main includes this router."""
from __future__ import annotations

import re
from statistics import median

from fastapi import APIRouter, Body, HTTPException, Query

from pipeline import big_cases, fto_cases, mega_cases, oh_cases, pyra_cases, sets, skewb_cases, sq1_cases, two_cases
from pipeline.cube import _TOKEN, parse_moves
from pipeline.oll import rotate_mask, verify_alg
from pipeline.pll import verify_f2l_alg, verify_pll_alg

router = APIRouter()
CUBES = ("oll", "pll", "f2l", "sets", "two", "oh", *big_cases.EVENTS)        # here X2' is the same turn as X2
PER_ANGLE = 3                                                                # answers needed from each angle


def _clean(stage: str, text: str) -> str:
    """The typed moves as the app writes them, or a 422 that says what can be typed."""
    from app import main
    if len(text) > 500:
        raise HTTPException(422, "That is too long.")
    text = text.replace("\u2019", "'")                  # the apostrophe a phone or a word processor writes
    if stage == "pyra":
        return main._pyra_moves(text)
    if stage == "skewb":
        return main._skewb_moves(text, "scdb")
    if stage == "mega":
        return main._mega_moves(text)
    if stage == "sq":
        return main._sq_moves(text)
    if stage == "fto":
        return main.fto_api.moves(text)
    if stage in big_cases.EVENTS:
        return main._big_moves(text, big_cases.EVENTS[stage])
    if _TOKEN.sub("", re.sub(r"[()\[\]]", " ", text)).strip():     # the parser skips what it does not know; typed moves must not
        raise HTTPException(422, "The app cannot read these moves. Write them like R U R' U', with small letters or Rw for two layers.")
    try:
        moves = " ".join(parse_moves(text))
    except ValueError as e:
        raise HTTPException(422, str(e))
    if not moves:
        raise HTTPException(422, "Type some moves first.")
    if stage == "two" and any(m[0] in "MES" for m in moves.split()):
        raise HTTPException(422, "A 2x2 has no middle layers. Type moves like R U R'.")
    return moves


def _find(stage: str, cid: str):
    from app import main
    if stage in ("oll", "pll", "f2l"):
        return main.CASES.get(f"{stage}:{cid}")
    if stage in big_cases.EVENTS:
        return big_cases.by_id(stage).get(cid)
    lib = {"sets": sets, "two": two_cases, "pyra": pyra_cases, "skewb": skewb_cases, "mega": mega_cases,
           "sq": sq1_cases, "oh": oh_cases, "fto": fto_cases}.get(stage)
    return lib.by_id().get(cid) if lib else None


def _solves(stage: str, cid: str, c: dict, moves: str) -> bool:
    """Whether the simulator finds that these moves do the case, from any angle."""
    if not any(m[0] not in "xyz" for m in moves.split()):
        return False
    if stage == "oll":
        return verify_alg(c["fixed_setup"], moves).ok
    if stage == "pll":
        return verify_pll_alg(c["setup"], moves).ok
    if stage == "f2l":
        return verify_f2l_alg(c["setup"], moves).ok
    if stage in big_cases.EVENTS:
        return bool(big_cases.check(stage, cid, moves))
    if stage == "sq":
        return "/" in moves and bool(sq1_cases.check(cid, moves))
    if stage == "mega" and "y" in moves:
        return False
    lib = {"sets": sets, "two": two_cases, "pyra": pyra_cases, "skewb": skewb_cases, "mega": mega_cases,
           "oh": oh_cases, "fto": fto_cases}[stage]
    return bool(lib.check(cid, moves))


def _known(stage: str, cid: str, c: dict) -> list[str]:
    """The algs of the case as the library has them, then your own."""
    from app import main
    listed = [a["alg"] for a in c["algs"]]
    row = main.con.execute("SELECT * FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
    return listed + (main.row_to_state(row)["custom_algs"] if row else [])


def _split(stage: str, alg: str) -> tuple[list[str], list[str]]:
    """The turns of the top (or of the whole puzzle about the top) an alg opens with, and the rest."""
    t = alg.replace("(", "").replace(")", "").split()
    opening = (lambda m: m != "/") if stage == "sq" else (lambda m: m[0] in "Uy" and m[:2] != "Uw")
    n = 0
    while n < len(t) and opening(t[n]):
        n += 1
    return t[:n], t[n:]


def _same(stage: str, a: str, b: str) -> bool:
    norm = lambda m: m[:-1] if stage in CUBES and m.endswith("2'") else m
    return norm(a) == norm(b)


def parts(stage: str, typed: str, known: list[str]) -> dict:
    """Where the typed moves part from the nearest known alg.

    ``matched`` counts the moves after the opening turns that the two share. ``at`` is the number, counted from 1 in what
    was typed, of the first move that differs, and None when everything typed is the beginning of that alg."""
    lead, mine = _split(stage, typed)
    best, most = "", -1
    for alg in known:
        theirs = _split(stage, _clean_known(stage, alg))[1]
        n = 0
        while n < min(len(mine), len(theirs)) and _same(stage, mine[n], theirs[n]):
            n += 1
        if n > most:
            most, best = n, alg
    most = max(most, 0)
    before = lead + mine[:most]
    return {"matched": most, "at": len(before) + 1 if most < len(mine) else None, "typed": mine[most] if most < len(mine) else "",
            "before": " ".join(before), "nearest": best}


def _clean_known(stage: str, alg: str) -> str:
    try:
        return _clean(stage, alg)
    except HTTPException:
        return alg


@router.post("/api/type/check")
def type_check(body: dict = Body(...)):
    stage, cid, alg = str(body.get("stage")), str(body.get("case_id")), body.get("alg")
    if not isinstance(alg, str):
        raise HTTPException(422, "alg must be text")
    c = _find(stage, cid)
    if c is None:
        raise HTTPException(404, "unknown case")
    moves = _clean(stage, alg)
    if _solves(stage, cid, c, moves):
        return {"ok": True, "moves": moves}
    return {"ok": False, "moves": moves, **parts(stage, moves, _known(stage, cid, c))}


# ---------------- the angle that takes longest ----------------
def by_angle(rows: list[tuple[int, float]], same: str = "0123") -> dict:
    """``rows`` = (angle, recognising time in ms). Nothing is said until every angle has PER_ANGLE answers.
    ``same`` names for each angle the first one that looks like it; those count together."""
    firsts = sorted(set(same))
    seen = [[ms for a, ms in rows if same[a] == k] for k in firsts]
    out = {"need": PER_ANGLE, "counts": [len(s) for s in seen], "times": [median(s) if s else None for s in seen], "slowest": None,
           "angles": [int(k) for k in firsts]}
    if len(firsts) > 1 and all(n >= PER_ANGLE for n in out["counts"]):
        out["slowest"] = max(range(len(firsts)), key=lambda k: out["times"][k])
    return out


@router.get("/api/angles/{stage}/{case_id}")
def angles(stage: str, case_id: str, same: str = Query("0123", pattern="^[0-3]{4}$")):
    """Right answers only: a wrong name says nothing about how long seeing the case takes."""
    from app import main
    rows = main.con.execute("SELECT angle,recog_ms FROM review_log WHERE stage=? AND case_id=? AND angle IS NOT NULL "
                            "AND recog_ms>0 AND rating>1 ORDER BY id DESC LIMIT 200", (stage, case_id)).fetchall()
    return by_angle([(r["angle"], r["recog_ms"]) for r in rows], same)


MUCH_SLOWER = 1.25         # an angle counts as slow when it takes this many times the usual time of the case


@router.post("/api/angles/slow")
def slow_angles(body: dict = Body(...)):
    """{case id: angle} for the cases with one angle you are clearly slower from. ``same``: {case id: which angles look alike}."""
    from app import main
    stage, same = body.get("stage"), body.get("same")
    if stage not in ("oll", "pll") or not isinstance(same, dict) or not all(isinstance(v, str) and re.fullmatch("[0-3]{4}", v) for v in same.values()):
        raise HTTPException(422, "need a stage, oll or pll, and same")
    seen = {}
    for r in main.con.execute("SELECT case_id,angle,recog_ms FROM review_log WHERE stage=? AND angle IS NOT NULL AND recog_ms>0 AND rating>1 "
                              "ORDER BY id DESC LIMIT 5000", (stage,)):
        rows = seen.setdefault(r["case_id"], [])
        if len(rows) < 200:
            rows.append((r["angle"], r["recog_ms"]))
    out = {}
    for cid, rows in seen.items():
        if cid in same and (got := by_angle(rows, same[cid]))["slowest"] is not None:
            if got["times"][got["slowest"]] >= MUCH_SLOWER * median(ms for _, ms in rows):
                out[cid] = got["angles"][got["slowest"]]
    return out
