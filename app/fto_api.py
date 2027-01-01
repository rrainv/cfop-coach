"""The addresses of the FTO: its cases, what you know of them, the exercises and the case finder.
Your status and own algs are kept under the stage "fto".

app.main is imported inside the functions that need the database, because app.main includes this router."""
from __future__ import annotations

import random
from datetime import datetime

from fastapi import APIRouter, Body, HTTPException

from pipeline import fto, fto_cases, fto_tasks

router = APIRouter()
FINDER = {"formed": ("triple",), "triangles": ("tri3", "tri"), "whole": ("whole",)}


def case_ids() -> set[str]:
    return set(fto_cases.by_id())


def case(cid: str) -> dict:
    if cid not in fto_cases.by_id():
        raise HTTPException(404, "unknown case")
    return fto_cases.by_id()[cid]


def moves(text) -> str:
    """The moves as typed, checked. For an exercise or an alg of your own."""
    try:
        out = fto.clean(str(text or ""))
    except ValueError:
        raise HTTPException(422, "The app cannot read these moves. Use the faces U, F, R, L, B, D, BR and BL, with ' for back, such as R U' R'.")
    if not out:
        raise HTTPException(422, "Type some moves first.")
    if fto.length(out) > 200:
        raise HTTPException(422, "That is too long.")
    return out


def own(case_id: str, alg: str) -> str:
    """An alg of your own for a case, once the simulator has checked it, written for the way the picture is held."""
    case(case_id)
    out = fto_cases.as_held(case_id, moves(alg))
    if not out:
        raise HTTPException(422, "This alg does not solve the case from any angle.")
    return out


def custom_info(st: dict) -> list[dict]:
    """What the page needs to draw your own algs."""
    return [fto_cases.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]


@router.get("/api/fto/cases")
def library():
    """Every case of the FTO with its algs and clue."""
    from app import main
    return main._library("fto", fto_cases.load)


@router.get("/api/fto/states")
def states():
    """What you know of the FTO. A case that is not listed was never touched."""
    from app import main
    out = {}
    for r in main.con.execute("SELECT * FROM case_state WHERE stage='fto'").fetchall():
        if r["case_id"] in fto_cases.by_id():
            st = main.row_to_state(r)
            if st["custom_algs"]:
                st["custom_info"] = custom_info(st)
            out[r["case_id"]] = st
    return out


@router.post("/api/fto/known")
def known(body: dict = Body(...)):
    """Marks several cases as known. What you already know better stays as it is."""
    from app import main
    ids = body.get("ids") or []
    if not isinstance(ids, list):
        raise HTTPException(422, "ids: a list")
    ids = [str(i) for i in ids]
    for i in ids:
        case(i)
    now = main._now()
    with main.con:
        for i in ids:
            main.con.execute("INSERT OR IGNORE INTO case_state(stage,case_id,status,updated) VALUES('fto',?,'unseen',?)", (i, now.isoformat()))
            row = main.con.execute("SELECT status,due FROM case_state WHERE stage='fto' AND case_id=?", (i,)).fetchone()
            if row["status"] in main.queue.KNOWN:
                continue
            due = row["due"]
            if not (due and datetime.fromisoformat(due) > now):
                due = main.queue.first_review(f"fto:{i}", now).isoformat()
            main.con.execute("UPDATE case_state SET status='comfortable', due=?, updated=? WHERE stage='fto' AND case_id=?", (due, now.isoformat(), i))
    return states()


@router.get("/api/fto/drill")
def drill(case: str):
    try:
        return fto_cases.drill(case, random.Random())
    except KeyError:
        raise HTTPException(404, "unknown case")


@router.get("/api/fto/task")
def task(kind: str = "centre"):
    """An exercise: a position and a short way through it."""
    if kind not in fto_tasks.KINDS:
        raise HTTPException(404, "unknown exercise")
    return fto_tasks.make(kind, random.Random())


@router.post("/api/fto/task")
def task_check(body: dict = Body(...)):
    """Checks your way. Any way that leaves the blocks of the exercise whole is right."""
    if body.get("kind") not in fto_tasks.KINDS:
        raise HTTPException(404, "unknown exercise")
    return fto_tasks.judge(body["kind"], moves(body.get("scramble")), moves(body.get("text")))


@router.post("/api/fto/finder")
def finder(body: dict = Body(...)):
    """The cases of the top that agree with the stickers given: {"mode", "stickers": {number: face}}.
    Each comes with the turn of U to do before its alg and the one to do after it, a whole top with the side to hold at F.
    `sure` is false while the case could still lie in more than one way, and then the turn is only one of them."""
    mode, given = body.get("mode"), body.get("stickers")
    if mode not in FINDER or not isinstance(given, dict):
        raise HTTPException(422, "need mode and stickers")
    try:
        seen = {int(i): str(f) for i, f in given.items()}
    except ValueError:
        raise HTTPException(422, "stickers: numbers and faces")
    if any(i not in fto_cases.FREE_TOP or f not in fto.FACES for i, f in seen.items()):
        raise HTTPException(422, "stickers of the top, and faces")
    found, solved = [], all(fto.SOLVED[i] == f for i, f in seen.items())
    for c in fto_cases.load()["cases"]:
        if c["set"] not in FINDER[mode]:
            continue
        pattern = bytes(fto_cases.COLOURS.index(x) for x in c["pic"])
        fits = {}                                                               # how the case can lie, and the advice for it
        for k in range(3):
            now = fto_cases.colours(fto_cases.turned(pattern, -k % 3, True))
            if all(now[i] == f for i, f in seen.items()):
                fits.setdefault("".join(now), fto_cases.advice(c["set"], k))
        if fits:
            found.append({"case": c["id"], **next(iter(fits.values())), "sure": len(fits) == 1})
    return {"cases": found, "solved": solved}
