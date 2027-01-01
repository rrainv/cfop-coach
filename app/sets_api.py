"""The addresses of the extra 3x3 sets. Your status and own algs are kept under the stage "sets".

app.main is imported inside the functions that need the database, because app.main includes this router."""
from __future__ import annotations

import random
from functools import lru_cache

from fastapi import APIRouter, Body, HTTPException

from app.fast import answer
from pipeline import oh_sets, sets
from pipeline.cube import typed_moves

router = APIRouter()
LARGE = 100                                   # as in web/sets.js: a larger pack is opened one part at a time


def _case(cid: str) -> dict:
    if cid not in sets.by_id():
        raise HTTPException(404, "unknown case")
    return sets.by_id()[cid]


@router.get("/api/sets/packs")
def packs():
    """What there is, with how much of it you know. No cases, so the overview stays quick."""
    from app import main
    rows = main.con.execute("SELECT case_id,status FROM case_state WHERE stage='sets'").fetchall()
    known = {r["case_id"] for r in rows if r["status"] in main.queue.KNOWN}
    return {"packs": [{"id": pid, "count": len(ids), "known": len(known & ids), "parts": [{**p, "known": len(known & mine)} for p, mine in parts]}
                      for pid, ids, parts in [*_overview(), *_yours()]]}


def _yours() -> list:
    """The cases you made yourself, which change."""
    mine, parts = sets.own(), {}
    for cid, c in mine.items():
        parts.setdefault(c["group"], set()).add(cid)
    return [("own", set(mine), [({"name": g, "count": len(ids)}, ids) for g, ids in parts.items()])] if mine else []


@lru_cache(None)
def _overview() -> list:
    """What never changes: each pack with its ids, and its parts with theirs."""
    out = []
    for pid, cases in sets.packs().items():
        if pid == "own":
            continue
        groups: dict = {}
        for c in cases:
            groups.setdefault(sets.part_of(c), []).append(c["id"])
        parts = [{"name": g, "count": len(ids)} for g, ids in groups.items()]
        if pid in ("1lll", "ollcp", "zbll"):
            _add_shapes(parts, groups, pid)
        out.append((pid, {c["id"] for c in cases}, [(p, set(groups[p["name"]])) for p in parts]))
    return out


def _add_shapes(parts: list, groups: dict, pack: str) -> None:
    """For a part that is one shape of the top: the yellow of the shape, and for 1LLL how many of its cases have one alg."""
    for part in parts:
        ids = groups[part["name"]]
        if pack == "1lll":
            part["single"] = sum(sets.by_id()[i]["algs"][0]["from"] != "two" for i in ids)
        part["pic"] = {k: "".join(x if x == "Y" else "X" for x in v) for k, v in sets.picture(ids[0]).items()}


def _shown(c: dict, pack: str) -> dict:
    out = {**c, "set": pack, "clue": sets.clue(c), "pic": sets.picture(c["id"])}
    return {**out, "oh": oh_sets.load()[c["id"]]} if c["id"] in oh_sets.load() else out


@router.get("/api/sets/cases")
def cases(pack: str, group: str = ""):
    """The cases of one pack, or of one part of it."""
    mine = [c for c in sets.packs().get(pack, []) if not group or sets.part_of(c) == group]
    if not mine:
        raise HTTPException(404, "no such pack")
    return {"cases": [_shown(c, pack) for c in mine]}


@router.post("/api/sets/cases")
def some_cases(body: dict = Body(...)):
    """The cases of one pack with these ids, for a round of reviews."""
    pack, ids = body.get("pack"), body.get("ids")
    if not isinstance(ids, list):
        raise HTTPException(422, "ids: a list")
    wanted = {str(i) for i in ids}
    mine = [c for c in sets.packs().get(str(pack), []) if c["id"] in wanted]
    if not mine:
        raise HTTPException(404, "no such cases")
    return {"cases": [_shown(c, pack) for c in mine]}


@router.get("/api/sets/names")
def names():
    """Every case with its name and algs and no picture, for the search. 1LLL is left out: thousands of numbered cases would drown the rest. So are the cases you made, which change and have an address of their own."""
    return answer("setnames", lambda: {"cases": [{"id": c["id"], "name": c["name"], "pack": pid, "part": sets.part_of(c), "group": c["group"], "large": len(cases) > LARGE,
                       "algs": [a["alg"] for a in c["algs"]]} for pid, cases in sets.packs().items() if pid not in ("1lll", "own") for c in cases]})


@router.get("/api/sets/states")
def states():
    """What you know of the extra sets. A case that is not listed was never touched."""
    from app import main
    out = {}
    for r in main.con.execute("SELECT * FROM case_state WHERE stage='sets'").fetchall():
        if r["case_id"] in sets.by_id():
            st = main.row_to_state(r)
            if st["custom_algs"]:
                st["custom_info"] = [sets.check(r["case_id"], alg) or {} for alg in st["custom_algs"]]
            out[r["case_id"]] = st
    return out


@router.post("/api/sets/known")
def known(body: dict = Body(...)):
    from app import main
    return main._mark_known("sets", body, states)


@router.get("/api/sets/drill")
def drill(case: str):
    _case(case)
    return sets.drill(case, random.Random())


def own(case_id: str, alg: str) -> dict:
    """An alg of your own, once the simulator has checked it. app.main calls this for the stage "sets"."""
    from app import main
    _case(case_id)
    if len(alg) > 500:
        raise HTTPException(422, "That is too long.")
    try:
        moves = typed_moves(alg)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if not sets.check(case_id, moves):
        raise HTTPException(422, "This alg does not solve the case.")
    return main._add_own("sets", case_id, moves)
