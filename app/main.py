"""FastAPI app: serves the verified dataset, per-case state, FSRS reviews and the daily session."""
from __future__ import annotations

import csv
import html
import io
import json
import logging
from collections import Counter
import math
import os
import random
import re
import sqlite3
import sys
from typing import Annotated
from functools import lru_cache, wraps
from datetime import datetime, timezone
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from fsrs import Card, Rating, Scheduler

from pipeline.cross import cross_length, cross_solutions, easy_cross, random_scramble
from app import alg_moves, joining, other_timers
from app.front import Front
from pipeline import bld as bld_mod, loops as loops_mod
from pipeline import bld_course, bld_library, bld_mistakes, bld_recall, bld_moves
from pipeline import fmc as fmc_mod, fmc_library, fmc_review as fmc_look, fmc_tasks
from pipeline import two as two_mod
from pipeline import two_cases, two_tasks
from pipeline import pyra as pyra_mod
from pipeline import pyra_cases, pyra_tasks
from pipeline import skewb as skewb_mod
from pipeline import skewb_cases, skewb_tasks
from pipeline import mega_cases
from pipeline import mega as mega_mod
from pipeline import sq1 as sq1_mod
from pipeline import sq1_cases
from pipeline import big_cases, big_tasks, nxn, oh_cases, oh_cross
from pipeline import sq1_solver
from pipeline import fto as fto_mod
from pipeline import bigbld as bigbld_mod
from app import bigbld_api, cards_api, colpi, due_api, fto_api, left_api, neutral_api, roux_api, scrambles_api, shared_round, sets_api, skills_api, solves_api, start_api, summary_api, type_api
from app import openings_api
from app import first_steps_api
from pipeline import cross_colours
from app import my_solve_api
from app import met_api
from app import exam_api
from app import calendar_api
from app import notes_api
from app import own_cases_api, own_sets_api
from app import inspect_api
from app import backup_api
from app import report_api
from app.fast import answer
from app.fto_api import states as fto_states
from app import sq_parity_api
from app.mbld_api import make_router as mbld_router
from pipeline import lessons as lessons_mod
from pipeline import mistakes
from pipeline.bld_scramble import RANGES, conditioned
from pipeline.slots import slot_of_turn
from pipeline.cube import Cube, parse_moves, straight, typed_moves
from pipeline.triggers import MORE as MORE_TRIGGERS, default_triggers
from pipeline.oll import verify_alg
from pipeline.recognition import oll_corner, oll_text
from pipeline.pll import verify_f2l_alg, verify_pll_alg

from . import trigger_ideas, upgrades, beginner, coach, lookahead, steps as steps_mod, cstimer, known_solves, lookalikes, queue, stats as st_mod, suggest, updater
from . import builder, plan as plan_mod, profiles
from .presets import presets
from .db import connect_or_begin, row_to_state

from pipeline.paths import bundle_root, user_dir

ROOT = bundle_root()
DATA = json.loads((ROOT / "data/cfop_dataset.json").read_text("utf-8"))
CASES = {f"{s}:{c['id']}": c for s, cs in DATA["stages"].items() for c in cs}
STATUSES = {"unseen", "learning", "shaky", "comfortable", "mastered", "suspended"}
V4_STATUS = {"new": "unseen", "learning": "learning", "shaky": "shaky", "comfortable": "comfortable",
             "mastered": "mastered", "suspended": "suspended"}

app = FastAPI(title="Cubing Atlas", docs_url=None, redoc_url=None, openapi_url=None)       # the docs page would load scripts from the internet


@app.on_event("startup")
def _warm_cross_table():
    """Build the 190k-state cross table in the background so the first Cross Lab scramble is instant."""
    import threading
    from pipeline.cross import _table
    threading.Thread(target=_table, daemon=True).start()
    from pipeline import two_phase
    threading.Thread(target=two_phase.tables, daemon=True).start()          # so that the first scramble does not wait for them
con, damaged = connect_or_begin(os.environ.get("CFOP_DB", user_dir() / "user.db"))
if damaged:
    logging.error("the database was damaged and put aside as %s", damaged.name)
sched = Scheduler()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _atomic(f):
    """The whole call reads and writes as one, so two requests at once cannot undo each other."""
    @wraps(f)
    def run(*args, **kwargs):
        with con:
            return f(*args, **kwargs)
    return run


def _number(value, what: str) -> float:
    """A time or a count: a real number, not below zero."""
    try:
        x = float(value)
    except (TypeError, ValueError, OverflowError):
        x = math.nan
    if not (math.isfinite(x) and x >= 0):
        raise HTTPException(422, f"{what} must be a number, 0 or more")
    return x


def _whole(value, what: str) -> int:
    try:
        return int(value)
    except (TypeError, ValueError, OverflowError):
        raise HTTPException(422, f"{what} must be a whole number")


def _ensure(key: str) -> None:
    stage, cid = key.split(":", 1)
    con.execute("INSERT OR IGNORE INTO case_state(stage,case_id,status,updated) VALUES(?,?,?,?)",
                (stage, cid, queue.initial_status(stage, CASES.get(key, {})), _now().isoformat()))


_states_kept: list = [None, {}]


def _states() -> dict[str, dict]:
    """All 3x3 cases with their place in the plan. Worked out again only after a write; every caller gets its own copies."""
    with con.locked():                                          # a write between the reading and its version would be missed for good
        if _states_kept[0] != (id(con), con.version()):
            fresh = _read_states()                              # may write itself: new cases, first review dates
            _states_kept[:] = [(id(con), con.version()), fresh]
        kept = _states_kept[1]
    return {k: {**st, "custom_algs": [*st["custom_algs"]]} for k, st in kept.items()}


def _read_states() -> dict[str, dict]:
    have, changed = {f"{r['stage']}:{r['case_id']}" for r in con.execute("SELECT stage,case_id FROM case_state").fetchall()}, False
    for k in CASES:
        if k not in have:
            _ensure(k); changed = True
    for r in con.execute("SELECT stage,case_id FROM case_state WHERE due IS NULL AND status IN ('comfortable','mastered')").fetchall():
        due = queue.first_review(f"{r['stage']}:{r['case_id']}", _now()).isoformat()
        con.execute("UPDATE case_state SET due=? WHERE stage=? AND case_id=?", (due, r["stage"], r["case_id"]))
        changed = True
    if changed:
        con.commit()
    states = {f"{r['stage']}:{r['case_id']}": _with_slots(row_to_state(r)) for r in con.execute("SELECT * FROM case_state")
              if f"{r['stage']}:{r['case_id']}" in CASES}
    plan_mod.place(_plan(states), states)
    return states


def _with_slots(st: dict) -> dict:
    """What the page needs to draw your own algs: the F2L slot each solves, or the OLL angle it is executed from."""
    if not st["custom_algs"]:
        return st
    case = CASES.get(f"{st['stage']}:{st['case_id']}")
    if st["stage"] == "bldalg":
        st["custom_info"] = [{"alg": bld_library.own(st["case_id"], alg)} for alg in st["custom_algs"]]
    elif st["stage"] == "fmcalg":
        st["custom_info"] = [{"alg": fmc_library.own(st["case_id"], alg)} for alg in st["custom_algs"]]
    elif st["stage"] == "two":
        st["custom_info"] = [two_cases.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif st["stage"] == "pyra":
        st["custom_info"] = [pyra_cases.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif st["stage"] == "skewb":
        st["custom_info"] = [skewb_cases.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif st["stage"] == "fto":
        st["custom_info"] = fto_api.custom_info(st)
    elif st["stage"] == "mega":
        st["custom_info"] = [mega_cases.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif st["stage"] == "sq":
        st["custom_info"] = [sq1_cases.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif st["stage"] in big_cases.EVENTS:
        st["custom_info"] = [big_cases.check(st["stage"], st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif st["stage"] == "sets":
        st["custom_info"] = [sets_api.sets.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif st["stage"] == "oh":
        st["custom_info"] = [oh_cases.check(st["case_id"], alg) or {} for alg in st["custom_algs"]]
    elif case and st["stage"] == "f2l":
        st["custom_slots"], st["custom_info"] = [], []
        for alg in st["custom_algs"]:
            r = verify_f2l_alg(case["setup"], alg)
            slot = slot_of_turn(r.angle) if r.ok else None
            state = slot and Cube.solved().apply(case["slots"][slot]["setup"])
            turns = [t for t in ("", "U", "U2", "U'") if slot and (state.apply(t) if t else state).apply(alg).f2l_solved()]
            st["custom_slots"].append(slot)
            st["custom_info"].append({"pre_auf": turns[0]} if turns else {})     # the turn it needs, counted from the picture
    elif case and st["stage"] == "pll":                       # the turn each needs, counted from the picture
        picture, st["custom_info"] = Cube.solved().apply(case["fixed_setup"]), []
        for alg in st["custom_algs"]:
            turns = [t for t in ("", "U", "U2", "U'")
                     if any((picture.apply(t) if t else picture).apply(alg).held().apply(p or []).is_solved() for p in ("", "U", "U2", "U'"))]
            st["custom_info"].append({"pre_auf": turns[0]} if turns else {})
    elif case and st["stage"] == "oll":
        masks = {c["id"]: c["algs"][0]["exec_mask"] for k, c in CASES.items() if k.startswith("oll:")}
        st["custom_info"] = []
        for alg in st["custom_algs"]:
            r = verify_alg(case["fixed_setup"], alg)
            st["custom_info"].append({"exec_mask": r.exec_mask, "pre_auf": r.pre_auf,
                                      "recog": oll_text(case["id"], r.exec_mask, masks), "best": oll_corner(r.exec_mask)} if r.ok else {})
    return st


def _state_of(stage: str, case_id: str) -> dict:
    key = f"{stage}:{case_id}"
    if key in CASES:
        return _states()[key]                       # its stage depends on the rest of the plan
    row = con.execute("SELECT * FROM case_state WHERE stage=? AND case_id=?", (stage, case_id)).fetchone()
    return _with_slots(row_to_state(row)) if row else {"stage": stage, "case_id": case_id, "custom_algs": []}


def _setting(key: str):
    r = con.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
    return json.loads(r["value"]) if r else None


def _put_setting(key: str, value) -> None:
    con.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, json.dumps(value)))


def _base():
    """The plan a saved order is laid over: a program built for you, else the default (None)."""
    program = _setting("study_program")
    return program and [(s["name"], s["cases"]) for s in program]


def _order_key() -> str:                                    # each keeps its own order, so neither destroys the other
    return "program_plan" if _setting("study_program") is not None else "study_plan"


def _plan(states: dict | None = None) -> list[dict]:
    """The plan as you see it: the saved or built or default order, plus any case outside it that you do not know."""
    states = _states() if states is None else states
    unknown = [k for k in CASES if k in states and states[k]["status"] not in queue.KNOWN | {"suspended"}]
    return plan_mod.current(_setting(_order_key()), unknown, _base())


def _key(stage: str, case_id: str) -> str:
    key = f"{stage}:{case_id}"
    if stage in ("bld", "bldword") and re.fullmatch(r"[A-Z]{2}", case_id) and case_id[0] != case_id[1]:
        return key                                   # letter pairs are virtual cases (FSRS-scheduled)
    if stage == "bigbld" and bigbld_api.exists(case_id) or stage == "bldalg" and bld_library.exists(case_id) or stage == "fmcalg" and case_id in fmc_library.by_id():
        return key
    if key not in CASES and not (stage == "fto" and case_id in fto_api.case_ids() or stage == "sets" and case_id in sets_api.sets.by_id() or stage == "two" and case_id in two_cases.by_id() or stage == "pyra" and case_id in pyra_cases.by_id() or stage == "skewb" and case_id in skewb_cases.by_id() or stage == "mega" and case_id in mega_cases.by_id() or stage == "sq" and case_id in sq1_cases.by_id() or stage == "oh" and case_id in oh_cases.by_id() or stage in big_cases.EVENTS and case_id in big_cases.by_id(stage)):
        raise HTTPException(404, f"unknown case {key}")
    return key


@app.get("/api/dataset")
def dataset():
    return FileResponse(ROOT / "data/cfop_dataset.json", media_type="application/json")


@app.get("/api/state")
def state():
    return _states()


def _learned(stage: str, case_id: str) -> None:
    """The first time a case went from being learned to known. One marked as known from the start is no progress."""
    if stage not in ("oll", "pll", "f2l", "sets", *OTHER.values()):                                        # letter pairs are no cases
        return
    con.execute("INSERT OR IGNORE INTO milestones(stage,case_id,ts) VALUES(?,?,?)", (stage, case_id, _now().isoformat()))


@app.put("/api/state/{stage}/{case_id}")
@_atomic
def set_state(stage: str, case_id: str, body: dict = Body(...)):
    key = _key(stage, case_id)
    _ensure(key)
    sets, vals = [], []
    if "status" in body:
        if not isinstance(body["status"], str) or body["status"] not in STATUSES:
            raise HTTPException(422, "bad status")
        sets.append("status=?"); vals.append(body["status"])
        was = con.execute("SELECT status,due,telemetry FROM case_state WHERE stage=? AND case_id=?", (stage, case_id)).fetchone()
        due = was["due"]
        if was["status"] in queue.SHAKY and body["status"] in queue.KNOWN:
            _learned(stage, case_id)
        if body["status"] == "unseen" or was["status"] in queue.KNOWN | {"suspended"} and body["status"] in queue.SHAKY:       # you say it is not known: the days count anew
            tel = json.loads(was["telemetry"])
            sets.append("telemetry=?"); vals.append(json.dumps({**tel, "held": {"days": [], "last": (tel.get("held") or {}).get("last")}}))
        if body["status"] in queue.SHAKY:                               # practise it now
            sets.append("due=?"); vals.append(_now().isoformat())
        elif body["status"] == "unseen":                                # not learned: nothing to schedule
            sets.append("due=?"); vals.append(None); sets.append("fsrs_json=?"); vals.append(None)
        elif body["status"] in queue.KNOWN and not (due and datetime.fromisoformat(due) > _now()):
            sets.append("due=?"); vals.append(queue.first_review(key, _now()).isoformat())
    if "comfort" in body:
        c = _whole(body["comfort"], "comfort")
        if not 1 <= c <= 5:
            raise HTTPException(422, "comfort 1..5")
        sets.append("comfort=?"); vals.append(c)
        if c <= 2 and "status" not in body:                             # flagged: practise it now
            sets.append("due=?"); vals.append(_now().isoformat())
    if "active_alg" in body:
        active = _whole(body["active_alg"], "active_alg")
        if not 0 <= active < 10_000:
            raise HTTPException(422, "active_alg counts from 0")
        sets.append("active_alg=?"); vals.append(active)
    if sets:
        sets.append("updated=?"); vals.append(_now().isoformat())
        con.execute(f"UPDATE case_state SET {','.join(sets)} WHERE stage=? AND case_id=?", (*vals, stage, case_id))
        con.commit()
    return _state_of(stage, case_id)


def _mixed_up(stage: str, a: str, b: str) -> None:
    con.execute("INSERT INTO confusion(stage,a,b,count,last_ts) VALUES(?,?,?,1,?) "
                "ON CONFLICT(stage,a,b) DO UPDATE SET count=count+1,last_ts=excluded.last_ts",
                (stage, min(a, b), max(a, b), _now().isoformat()))


def _held_before(stage: str, case_id: str) -> dict:
    """The count for a case last reviewed by a version that did not keep one, from its reviews. An answer that only has a
    recognition time was a name in the quiz, which says nothing about the alg."""
    out = None
    for r in con.execute("SELECT rating,ts,recog_ms IS NOT NULL AND total_ms IS NULL name FROM review_log WHERE stage=? AND case_id=? AND ts IS NOT NULL AND rating IS NOT NULL "
                         "AND NOT (recog_ms IS NOT NULL AND total_ms IS NULL AND rating>1) ORDER BY id", (stage, case_id)):
        if r["name"]:                                   # a wrong name ends the count, but is no try of the alg
            out = {"days": [], "last": (out or {}).get("last")}
        else:
            out = queue.held(out, r["rating"], _day(r["ts"]).isoformat())
    return out


def _log_review(body: dict, rating) -> None:
    con.execute("INSERT INTO review_log(stage,case_id,rating,recog_ms,exec_ms,total_ms,auf_ok,ts,angle) VALUES(?,?,?,?,?,?,?,?,?)",
                (body["stage"], str(body["case_id"]), int(rating), body.get("recog_ms"), body.get("exec_ms"),
                 body.get("total_ms"), body.get("auf_ok"), _now().isoformat(), body.get("angle")))
    if body.get("confused_with") is not None:
        _mixed_up(body["stage"], str(body["case_id"]), str(body["confused_with"]))


@app.post("/api/review")
@_atomic
def review(body: dict = Body(...)):
    if not isinstance(body.get("stage"), str) or body.get("case_id") is None:
        raise HTTPException(422, "need stage and case_id")
    rating = _whole(body.get("rating", 3), "rating")
    if rating not in (1, 2, 3, 4):
        raise HTTPException(422, "rating 1..4")
    for k in ("recog_ms", "exec_ms", "total_ms", "auf_ok"):
        if body.get(k) is not None:
            _number(body[k], k)
    if body.get("angle") not in (None, 0, 1, 2, 3):
        raise HTTPException(422, "angle 0..3")
    key = _key(body["stage"], str(body["case_id"]))
    _ensure(key)
    row = row_to_state(con.execute("SELECT * FROM case_state WHERE stage=? AND case_id=?",
                                   (body["stage"], str(body["case_id"]))).fetchone())
    rating = Rating(rating)
    # The quiz only asks for the name. That says nothing about the alg, so it never starts or finishes learning a case, and a
    # right name does not put off the next review of the alg. A case you know and no longer recognise does count as missed.
    quiz = bool(body.get("quiz"))
    # a case set back to unseen has no schedule, and what happened before that no longer counts
    before = row["telemetry"]["held"] if "held" in row["telemetry"] else _held_before(body["stage"], str(body["case_id"])) if row["fsrs"] else None
    if quiz and (row["status"] in ("unseen", "learning") or rating != Rating.Again):
        if before and "held" not in row["telemetry"]:
            row["telemetry"]["held"] = before               # before this answer is logged, which would look like a miss later
            con.execute("UPDATE case_state SET telemetry=? WHERE stage=? AND case_id=?", (json.dumps(row["telemetry"]), body["stage"], str(body["case_id"])))
        if row["status"] not in ("unseen", "learning") and body.get("recog_ms") is not None:
            seen = {**row["telemetry"], "recog_ms": [*row["telemetry"].get("recog_ms", []), float(body["recog_ms"])][-50:]}
            con.execute("UPDATE case_state SET telemetry=? WHERE stage=? AND case_id=?", (json.dumps(seen), body["stage"], str(body["case_id"])))
        _log_review(body, rating)
        con.commit()
        return _state_of(body["stage"], str(body["case_id"]))
    card = Card.from_dict(row["fsrs"]) if row["fsrs"] else Card()
    card, _log = sched.review_card(card, rating, review_datetime=_now().astimezone(timezone.utc))
    tel = row["telemetry"]
    for k in ("recog_ms", "exec_ms", "total_ms"):
        if body.get(k) is not None:
            tel.setdefault(k, []).append(float(body[k]))
            tel[k] = tel[k][-50:]
    if quiz:                                            # only a wrong name comes this far: it ends the count, but is no try of the alg
        tel["held"] = {"days": [], "last": (before or {}).get("last")}
    else:
        tel["held"] = queue.held(before, int(rating), _now().astimezone().date().isoformat())
    lapses = row["lapses"] + (1 if rating == Rating.Again else 0)
    status = row["status"]
    if rating == Rating.Again and status in queue.KNOWN:
        status = "shaky"
    else:
        if status == "unseen":
            status = "learning"
        if not quiz and status in queue.SHAKY and queue.graduates(int(rating), card.stability or 0, len(tel["held"]["days"])):
            status = "comfortable"
            _learned(body["stage"], str(body["case_id"]))
    con.execute("UPDATE case_state SET fsrs_json=?, due=?, reps=reps+1, lapses=?, telemetry=?, status=?, updated=? "
                "WHERE stage=? AND case_id=?",
                (json.dumps(card.to_dict(), default=str), card.due.isoformat(), lapses, json.dumps(tel), status,
                 _now().isoformat(), body["stage"], str(body["case_id"])))
    _log_review(body, rating)
    con.commit()
    return _state_of(body["stage"], str(body["case_id"]))


@app.post("/api/custom_alg/{stage}/{case_id}")
@_atomic
def custom_alg(stage: str, case_id: str, body: dict = Body(...)):
    key = _key(stage, case_id)
    alg = body.get("alg", "")
    if not isinstance(alg, str) or stage in ("bld", "bldword"):
        raise HTTPException(422, "a letter pair has no algs" if stage in ("bld", "bldword") else "alg must be text")
    if stage == "sets":
        return sets_api.own(case_id, str(alg))
    if stage == "two":
        return _own_two(case_id, str(alg))
    if stage == "pyra":
        return _own_pyra(case_id, str(alg))
    if stage == "skewb":
        return _own_skewb(case_id, str(alg))
    if stage == "mega":
        return _own_mega(case_id, str(alg))
    if stage == "fto":
        return _add_own("fto", case_id, fto_api.own(case_id, str(alg)))
    if stage == "sq":
        return _own_sq(case_id, str(alg))
    if stage == "oh":
        return _own_oh(case_id, str(alg), body.get("hand"))
    if stage in big_cases.EVENTS:
        return _own_big(stage, case_id, str(alg))
    if stage == "bldalg":
        return _own_checked("bldalg", bld_library, case_id, str(alg))
    if stage == "fmcalg":
        return _own_checked("fmcalg", fmc_library, case_id, str(alg))
    c = CASES[key]
    if len(alg) > 500:
        raise HTTPException(422, "That is too long.")
    try:
        alg = typed_moves(alg)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if not alg:
        raise HTTPException(422, "Type some moves first.")
    if stage == "oll":
        r = verify_alg(c["fixed_setup"], alg)
    elif stage == "pll":
        r = verify_pll_alg(c["setup"], alg)
    else:
        r = verify_f2l_alg(c["setup"], alg)
    if not r.ok:
        raise HTTPException(422, {"oll": "This alg does not solve the case, or it breaks the first two layers.", "pll": "This alg does not solve the case, whichever way you turn the top."}
                            .get(stage, "This alg does not solve the case from any slot."))
    _ensure(key)
    cur = _state_of(stage, case_id)["custom_algs"]
    if r.alg not in cur:
        cur.append(r.alg)
    con.execute("UPDATE case_state SET custom_algs=? WHERE stage=? AND case_id=?", (json.dumps(cur), stage, case_id))
    con.commit()
    return {"alg": r.alg, "custom_algs": cur}


@app.delete("/api/custom_alg/{stage}/{case_id}")
@_atomic
def remove_custom_alg(stage: str, case_id: str, body: dict = Body(...)):
    key = _key(stage, case_id)
    st = _state_of(stage, case_id)
    if body.get("alg") not in st["custom_algs"]:
        raise HTTPException(404, "not one of your algs")
    own = [a for a in st["custom_algs"] if a != body["alg"]]
    case = CASES.get(key) or (fto_api.case(case_id) if stage == "fto" else sets_api.sets.by_id()[case_id] if stage == "sets" else bld_library.case(case_id) if stage == "bldalg" else fmc_library.case(case_id) if stage == "fmcalg" else pyra_cases.by_id()[case_id] if stage == "pyra" else skewb_cases.by_id()[case_id] if stage == "skewb" else sq1_cases.by_id()[case_id] if stage == "sq" else mega_cases.by_id()[case_id] if stage == "mega" else oh_cases.by_id()[case_id] if stage == "oh" else big_cases.by_id(stage)[case_id] if stage in big_cases.EVENTS else two_cases.by_id()[case_id])
    gone, active = len(case["algs"]) + st["custom_algs"].index(body["alg"]), st["active_alg"]
    active = 0 if active == gone else active - (gone < active < bld_library.STORED_FIRST)       # 3-style algs keep their number
    con.execute("UPDATE case_state SET custom_algs=?, active_alg=? WHERE stage=? AND case_id=?", (json.dumps(own), active, stage, case_id))
    return _state_of(stage, case_id)


@app.get("/api/session")
def session(new_n: int | None = None):
    new_n = _settings()["new_per_day"] if new_n is None else new_n
    sts = _states()
    conf = [dict(r) for r in con.execute("SELECT * FROM confusion")]
    items = queue.daily_session(CASES, sts, conf, _now(), new_n)
    items.append({"kind": "warmup", "stage": "cross", "case_id": "easy-cross", "reason": "5-min Easy Cross burst"})
    return items


BACKUP_TABLES = ("case_state", "review_log", "confusion", "solves", "settings", "bld_words", "drills", "bld_ideas", "milestones", "looks", "rounds", "tries", "bld_defaults", "trash", "notes", "own_sets", "own_cases")
ALWAYS_IN_A_BACKUP = BACKUP_TABLES[:5]               # every version has written these; later ones may be missing


# ---------------- coach ----------------
def _attempts() -> list[dict]:
    return [dict(r) for r in con.execute("SELECT skill,case_id,time_ms,ok FROM drills WHERE skill!='lookahead' ORDER BY id")]


_times_kept: tuple = (None, [])


def _solve_times() -> list[float]:
    """Latest full solves, oldest first (csTimer imports keep their own dates, so order by date, not by row)."""
    global _times_kept
    now, had = con.version(), _times_kept
    if had[0] != now:                                    # several parts of one page ask for them
        had = _times_kept = (now, _read_solve_times())
    return list(had[1])


def _read_solve_times() -> list[float]:
    rows = con.execute("SELECT time_ms,penalty,ts FROM solves WHERE event='3x3' AND penalty!='DNF' AND session NOT IN ('warm-up','on-screen cube') ORDER BY ts,id").fetchall()
    since = skills_api.since_break(rows[::-1])
    if len(since) > 4:                                   # after a break your old times are not yours any more
        rows = since[::-1]
    return [r["time_ms"] + (2000 if r["penalty"] == "+2" else 0) for r in rows]


def _front_alg(cid: str, st: dict | None = None) -> dict:
    """Your alg for an F2L case in the front-right slot. The choice is kept per slot, by the alg itself."""
    case, st = CASES[f"f2l:{cid}"], st or _state_of("f2l", cid)
    front = [case["algs"][i] for i in case["slots"]["FR"]["algs"]]
    want = get_prefs().get(f"f2lAlg:{cid}:FR")
    own = [{"alg": a, "slot_rot": 0, "own": True, **i} for a, i in zip(st["custom_algs"], st.get("custom_info", []))]
    return next((a for a in front + own if a["alg"] == want), front[0])


def _with_scramble(item: dict) -> dict:
    """Every attempt starts from a real scramble, held yellow on top and green in front."""
    import random
    from pipeline import scrambles as sc
    rng, skill, cid = random.Random(), item["skill"], item["case_id"]
    if skill == "cross":
        r = easy_cross(int(cid), "D")
        extra = {"scramble": r["scramble"], "solutions": r["solutions"], "title": f"Cross in {cid} moves"}
    else:
        r = (sc.f2l_scramble(cid, rng, 0) if skill == "f2l"            # front-right only, so the alg shown is the right one
             else {"oll": sc.oll_scramble, "pll": sc.pll_scramble}[skill](cid, rng))
        case = CASES[f"{skill}:{cid}"]
        state = _state_of(skill, cid) if con.execute("SELECT 1 FROM case_state WHERE stage=? AND case_id=?", (skill, cid)).fetchone() else {}
        algs = [a["alg"] for a in case["algs"]] + list(state.get("custom_algs") or [])
        chosen = min(state.get("active_alg") or 0, len(algs) - 1)
        extra = {"scramble": r["scramble"], "alg": _front_alg(cid)["alg"] if skill == "f2l" else algs[chosen],
                 "title": f"{coach.NAMES[skill]} {cid}", **({"first": r["first"], "pre": _front_alg(cid).get("pre_auf", "")} if skill == "f2l" else {})}
    return {**item, **extra, "hold": "Yellow on top, green in front"}


@app.get("/api/coach/profile")
def coach_profile():
    return coach.profile(_attempts(), _states(), CASES, _solve_times(), skills_api.step_times("3x3"))


@app.get("/api/coach/checkup")
def coach_checkup():
    return [_with_scramble(i) for i in coach.checkup(_states(), CASES)]


@app.get("/api/coach/plan")
def coach_plan(only: str = "", new: bool = True):
    """`new`: false in the week of a competition, when no case is added that you have not learned."""
    states = _states()
    if only:
        if only not in coach.SKILLS:
            raise HTTPException(422, "unknown skill")
        return [_with_scramble(i) for i in coach.only(only, _attempts(), states, CASES, _solve_times())]
    conf = [dict(r) for r in con.execute("SELECT * FROM confusion")]
    queued = queue.daily_session(CASES, states, conf, _now(), 0)
    return [_with_scramble(i) for i in coach.plan(_attempts(), states, CASES, _solve_times(), queued, steps=skills_api.step_times("3x3"), new=new)]


def _lesson_progress(lesson_id: str, attempts: list[dict], target: float) -> dict:
    """Per case, from its latest attempt on the cube: new, missed, done, or fast (within the pair target)."""
    latest = {str(a["case_id"]): a for a in attempts if a["skill"] == "f2l"}
    cases = {}
    for cid in lessons_mod.cases_of(lesson_id):
        a = latest.get(cid)
        cases[cid] = "new" if not a else "missed" if not a["ok"] else "fast" if a["time_ms"] <= target * 1000 else "done"
    return {"cases": cases, "done": sum(v in ("done", "fast") for v in cases.values()), "total": len(cases)}


def _lessons() -> list[dict]:
    attempts, goal = _attempts(), coach.goal_seconds(_solve_times())
    target = round(goal * coach.SHARE["f2l"], 2)
    return [{**{k: l[k] for k in ("id", "title", "how", "look")}, "target": target, **_lesson_progress(l["id"], attempts, target)}
            for l in lessons_mod.LESSONS]


@app.get("/api/f2l/finder")
def f2l_finder():
    return FileResponse(ROOT / "data/f2l_finder.json", media_type="application/json")


@app.get("/api/f2l/lookahead")
def lookahead_records():
    return lookahead.records([dict(r) for r in con.execute("SELECT case_id,time_ms,ok FROM drills WHERE skill='lookahead' ORDER BY id")])


@app.get("/api/f2l/lookahead/{drill}")
def lookahead_rounds(drill: str):
    if drill not in lookahead.DRILLS:
        raise HTTPException(404, "unknown drill")
    return lookahead.rounds(drill)


@app.post("/api/f2l/lookahead")
def lookahead_answer(body: dict = Body(...)):
    drill, ms = body.get("drill"), body.get("ms")
    if drill not in lookahead.DRILLS or not isinstance(ms, (int, float)) or not 0 < ms < 3_600_000 or "ok" not in body:
        raise HTTPException(422, "need drill, ms and ok")
    con.execute("INSERT INTO drills(skill,case_id,time_ms,ok,source,ts) VALUES('lookahead',?,?,?,'lookahead',?)",
                (drill, float(ms), int(bool(body["ok"])), _now().isoformat()))
    con.commit()
    return {"ok": True}


@app.get("/api/f2l/pairs")
def f2l_pairs():
    return FileResponse(ROOT / "data/f2l_pairs.json", media_type="application/json")


@app.get("/api/f2l/case/{cid}")
def f2l_case(cid: str):
    """The best way by hand in each slot and, for the front right, the alg that beats it if there is one."""
    case = CASES.get(f"f2l:{cid}")
    if not case:
        raise HTTPException(404, "unknown case")
    better = next((r for g in f2l_upgrades()["groups"] for r in g["cases"] if r["case_id"] == cid), None)
    return {"hand": upgrades.by_hand(case), "better": better and {k: better[k] for k in ("alg", "turn", "saves", "moves", "turns")}}


@app.get("/api/f2l/upgrades")
def f2l_upgrades():
    prefs = get_prefs()
    avoid = {name for name, key in (("wide", "f2lWide"), ("slices", "f2lSlices")) if prefs.get(key) == "0"}
    seconds = {str(a["case_id"]): a["time_ms"] / 1000 for a in _attempts() if a["skill"] == "f2l"}
    return upgrades.overview(CASES, _states(), seconds, avoid)


@app.get("/api/f2l/upgrades/{group}/practice")
def f2l_upgrade_practice(group: str):
    """One attempt per case of the technique, in the order shown, with the alg being taught."""
    found = next((g for g in f2l_upgrades()["groups"] if g["id"] == group), None)
    if not found:
        raise HTTPException(404, "unknown technique")
    return [{**_with_scramble({"skill": "f2l", "case_id": r["case_id"], "reason": found["title"]}), "alg": r["alg"], "pre": r["turn"]} for r in found["cases"]]


@app.get("/api/lessons")
def lesson_list():
    ls = _lessons()
    return {"lessons": ls, "next": next((l["id"] for l in ls if l["done"] < l["total"]), None)}


@app.get("/api/lessons/{lesson_id}")
def lesson(lesson_id: str):
    found = next((l for l in _lessons() if l["id"] == lesson_id), None)
    if not found:
        raise HTTPException(404, "unknown lesson")
    steps = []
    for cid in found["cases"]:
        case, alg = CASES[f"f2l:{cid}"], _front_alg(cid)                       # lessons are taught in the front-right slot
        parts = next((p for t in dict.fromkeys((alg.get("pre_auf", ""), "", "U", "U2", "U'"))
                      if (p := lessons_mod.split(case["setup"], alg["alg"], t))), None)
        if parts is None:                                                      # an own alg for another slot
            alg = next(a for a in case["algs"] if a["slot_rot"] == 0)
            parts = lessons_mod.split(case["setup"], alg["alg"], alg["pre_auf"])
        steps.append({"case_id": cid, "alg": alg["alg"], "pre_auf": alg.get("pre_auf", ""), **parts, "state": found["cases"][cid]})
    return {**found, "steps": steps}


@app.get("/api/lessons/{lesson_id}/practice")
def lesson_practice(lesson_id: str):
    """Attempts for this lesson: what is new or missed first, then what is still slow."""
    if lesson_id not in {l["id"] for l in lessons_mod.LESSONS}:
        raise HTTPException(404, "unknown lesson")
    found = next(l for l in _lessons() if l["id"] == lesson_id)
    order = {"missed": 0, "new": 1, "done": 2, "fast": 3}
    why = {"missed": "missed last time", "new": "not tried yet", "done": "solved, now faster", "fast": "keeping it sharp"}
    todo = sorted(found["cases"].items(), key=lambda kv: order[kv[1]])
    return [_with_scramble({"skill": "f2l", "case_id": cid, "reason": why[state]}) for cid, state in todo]


@app.post("/api/coach/attempt")
def coach_attempt(body: dict = Body(...)):
    skill, cid, ms = body.get("skill"), str(body.get("case_id")), body.get("time_ms")
    if skill not in coach.SKILLS or not isinstance(ms, (int, float)) or not 0 < ms < 3_600_000 or "ok" not in body:
        raise HTTPException(422, "need skill, case_id, time_ms and ok")
    if skill != "cross":
        _key(skill, cid)
    ok = bool(body["ok"])
    con.execute("INSERT INTO drills(skill,case_id,time_ms,ok,source,ts) VALUES(?,?,?,?,?,?)",
                (skill, cid, float(ms), int(ok), str(body.get("source", "today")), _now().isoformat()))
    con.commit()
    if skill != "cross":                                  # the same attempt also schedules the case
        review({"stage": skill, "case_id": cid, "rating": 3 if ok else 1, "total_ms": ms})
    return {"ok": True}


@app.get("/api/export")
def export_all():
    return {"format": "cfop-coach-backup", "version": 1, "exported": _now().isoformat(),
            **{t: [dict(r) for r in con.execute(f"SELECT * FROM {t}")] for t in BACKUP_TABLES}}


JSON_COLUMNS = {("case_state", "custom_algs"): list, ("case_state", "telemetry"): dict, ("case_state", "fsrs_json"): dict,
                ("own_sets", "cases"): list, ("own_cases", "algs"): list, ("solves", "splits"): list, ("solves", "extra"): dict, ("trash", "solve"): dict, ("settings", "value"): object}


def _no_number(name):
    raise ValueError(f"{name} is no number")                    # Python reads NaN and Infinity, the page cannot


_texts = lambda v: isinstance(v, list) and all(isinstance(x, str) for x in v)
_stages = lambda v: v is None or isinstance(v, list) and all(isinstance(s, dict) and isinstance(s.get("name"), str) and _texts(s.get("cases")) for s in v)
_maybe = lambda v: v is None or isinstance(v, dict)
# the columns that hold a time, and with a None where there may be none
TIMES = {"drills": ("time_ms",), "tries": ("ms",), "looks": ("ms",), "rounds": ("ms",), "review_log": ("recog_ms", "exec_ms", "total_ms")}
SETTING_SHAPES = {
    "study_plan": _stages, "program_plan": _stages, "study_program": _stages, "fmc_current": _maybe, "mbld_current": _maybe, "trigger_no": lambda v: v is None or _texts(v),
    "previous_plan": lambda v: v is None or isinstance(v, dict) and _stages(v.get("program")) and _stages(v.get("order")),
    "prefs": lambda v: isinstance(v, dict),
    "today_no": lambda v: isinstance(v, list) and all(isinstance(n, dict) for n in v),
    "triggers": lambda v: isinstance(v, list) and all(isinstance(t, dict) and re.fullmatch(r"#[0-9a-fA-F]{6}", str(t.get("color", "")))
                                                      and isinstance(t.get("name"), str) and isinstance(t.get("moves"), str) for t in v)}


def _is_date(value) -> bool:
    try:
        datetime.fromisoformat(value)
        return True
    except (TypeError, ValueError):
        return False


def _json_is(value, good) -> bool:
    try:
        return bool(good(json.loads(value, parse_constant=_no_number)))
    except (TypeError, ValueError, RecursionError):
        return False


TEXT_LISTS = {("case_state", "custom_algs"), ("own_sets", "cases"), ("own_cases", "algs")}


def _readable(table: str, row: dict) -> bool:
    """The columns that hold JSON hold it: one that does not would break every page after the restore."""
    for column, value in row.items():
        kind = JSON_COLUMNS.get((table, column))
        if kind is None or value is None and column == "fsrs_json":
            continue
        try:
            if not isinstance(json.loads(value, parse_constant=_no_number), kind):
                return False
        except (TypeError, ValueError, RecursionError):
            return False
    if table == "case_state" and row.get("status", "unseen") not in STATUSES:
        return False
    if any(row.get(column) is not None and not _is_date(row[column]) for column in ("due", "ts", "last_ts", "updated") if column in row):
        return False
    if table == "case_state" and row.get("due") is not None and datetime.fromisoformat(row["due"]).tzinfo is None:
        return False                             # it is compared with now, and that has a time zone
    if any(type(row[column]) not in (int, float, type(None)) or row[column] is None and table == "drills" for column in TIMES.get(table, ()) if column in row):
        return False
    if any((table, column) in TEXT_LISTS and not _json_is(row[column], _texts) for column in row):
        return False
    if table == "settings" and str(row.get("key")).startswith("session:") and not _json_is(row.get("value"), lambda v: isinstance(v, dict)):
        return False
    if table == "bld_ideas" and "words" in row and not _json_is(row["words"], lambda v: isinstance(v, list) and all(isinstance(w, str) for w in v)):
        return False
    if table == "settings" and row.get("key") in SETTING_SHAPES and not _json_is(row.get("value"), SETTING_SHAPES[row["key"]]):
        return False
    if table == "case_state" and "active_alg" in row and not (type(row["active_alg"]) is int and row["active_alg"] >= 0):
        return False                             # a place in a list of algs
    if table == "solves":
        # the rules of solves_api, but a time below zero passes: early versions could save one from a text import
        if "time_ms" in row and not (type(row["time_ms"]) in (int, float) and abs(row["time_ms"]) < 1e15):
            return False
        if "penalty" in row and row["penalty"] not in solves_api.PENALTIES:
            return False
    return True


@app.post("/api/import/backup")
def import_backup(body: dict = Body(...)):
    # what there is now is saved first; the tests leave this out unless they ask for it
    return restore_backup(body, None if os.environ.get("CFOP_NO_BACKUP") else app.state.backups.before_restore)


def _tables_of(body: dict) -> list:
    """The tables a backup brings, after every check that can be made without writing."""
    if body.get("format") != "cfop-coach-backup":
        raise HTTPException(422, "not a Cubing Atlas backup")
    if not all(isinstance(body.get(t), list) for t in ALWAYS_IN_A_BACKUP):
        raise HTTPException(422, "this backup is incomplete; nothing was changed")
    tables = [t for t in BACKUP_TABLES if isinstance(body.get(t), list)]        # one an older file lacks is left alone
    if any(isinstance(rows, list) and rows and t not in BACKUP_TABLES for t, rows in body.items()):
        raise HTTPException(422, "this backup comes from a newer version of the app. Update the app first, then restore it; nothing was changed")
    for t in tables:
        known = {r["name"] for r in con.execute(f"PRAGMA table_info({t})")}
        if not all(isinstance(r, dict) and r and set(r) <= known and _readable(t, r) for r in body[t]):
            raise HTTPException(422, f"this backup has rows that do not fit the {t} table; nothing was changed")
    return tables


def join_backup(theirs: dict, first=None, look: bool = False) -> dict:
    """Adds what only ``theirs`` has. With ``look`` it only says what would come in."""
    _tables_of(theirs)
    said = {r.get("key"): r.get("value") for r in theirs["settings"]}
    keeper, came = app.state.profiles, {}
    try:
        with keeper.gate.alone(profiles.WAIT, mine=1):       # nothing may be saved between the reading and the writing
            mine = export_all()
            have = {r["key"]: r["value"] for r in mine["settings"]}
            if any(said.get(name) != have.get(name) for name, _ in alg_moves.MARKERS):       # the chosen algs are places in other lists
                raise HTTPException(422, "This backup comes from another version of the app. Update the app there, make a new backup, and add that one.")
            try:
                both, came = joining.joined(mine, theirs)
            except (TypeError, ValueError, KeyError, AttributeError):
                raise HTTPException(422, "this backup has rows that cannot be read; nothing was changed")
            if not look and any(came.values()):
                tables = _tables_of(both)
                if first:
                    first()
                _restore(both, tables, keeper)
    except TimeoutError:
        raise HTTPException(409, "the app is still busy with something; try again in a moment")
    return came


def restore_backup(body: dict, first=None) -> dict:
    """Every check of a restore, then ``first()`` and the restore itself, with no other request running."""
    tables, keeper = _tables_of(body), app.state.profiles
    try:                                             # alone: nothing made for the old ids may run across the restore
        with keeper.gate.alone(profiles.WAIT, mine=1):
            if first:
                first()
            return _restore(body, tables, keeper)
    except TimeoutError:
        raise HTTPException(409, "the app is still busy with something; try again in a moment")


def _restore(body: dict, tables: list, keeper) -> dict:
    counts = {}
    try:
        with con.as_one():
            auto_update = keeper._auto_update(con)   # it belongs to the computer, not to the backup
            for t in tables:
                con.execute(f"DELETE FROM {t}")
                for r in body[t]:
                    cols = ",".join(r)
                    con.execute(f"INSERT INTO {t}({cols}) VALUES({','.join('?' * len(r))})", list(r.values()))
                counts[t] = len(body[t])
            keeper._carry(auto_update, con)
            keeper.renew_mark(con)
            keep_the_plan_you_had()                  # the backup may come from before the plan changed
            _move_to_classic_corner_buffer()
            alg_moves.run(con, CASES)                # and from before an alg in two spellings was listed once
            queue.configure(_settings())
            _read_states()                           # what every page begins with: if it cannot be read, nothing of this is kept
    except (sqlite3.Error, OverflowError):
        _states_kept[:] = [None, {}]
        raise HTTPException(422, "this backup has rows the database cannot hold; nothing was changed")
    except Exception:
        logging.warning("a backup could not be restored", exc_info=True)
        _states_kept[:] = [None, {}]
        queue.configure(_settings())                 # the ones that were there before
        raise HTTPException(422, "this backup cannot be restored; nothing was changed")
    return counts


@app.get("/api/confusions")
def confusions():
    return [dict(r) for r in con.execute("SELECT stage,a,b,count,last_ts FROM confusion ORDER BY count DESC LIMIT 30")]


@app.get("/api/mistakes/{stage}/{case_id}")
def mistakes_of(stage: str, case_id: str):
    """What this case turns into when your alg goes wrong, for reading the result backwards."""
    if stage not in ("oll", "pll"):
        raise HTTPException(404, "only for OLL and PLL")
    key, states = _key(stage, case_id), _states()

    def yours(k):
        algs = [a["alg"] for a in CASES[k]["algs"]] + states[k]["custom_algs"]
        return algs[min(states[k]["active_alg"], len(algs) - 1)]
    near = {i for s in lookalikes.SETS if s["stage"] == stage and str(case_id) in s["ids"] for i in s["ids"]} - {str(case_id)}
    near |= {b for r in con.execute("SELECT a,b FROM confusion WHERE stage=? AND ? IN (a,b)", (stage, str(case_id)))
             for b in (str(r["a"]), str(r["b"]))} - {str(case_id)}
    return mistakes.results(stage, str(case_id), yours(key), {i: yours(f"{stage}:{i}") for i in sorted(near)}, _case_names())


@lru_cache(maxsize=1)
def _case_names() -> dict[str, str]:
    names = {c["canonical_mask"]: str(c["id"]) for c in DATA["stages"]["oll"]}
    return {**names, **{c["fingerprint"]: c["id"] for c in DATA["stages"]["pll"]}}


def _looks() -> list[dict]:
    return [{**dict(r), "day": _day(r["ts"]) if r["ts"] else None} for r in con.execute("SELECT stage,shown,said,ms,ts FROM looks ORDER BY id")]


def _confusions() -> list[dict]:
    return [{**dict(r), "day": _day(r["last_ts"]) if r["last_ts"] else None} for r in con.execute("SELECT * FROM confusion")]


@app.get("/api/rounds")
def rounds_of(kind: str = "speed"):
    return _rounds(kind)


def _rounds(kind: str) -> list[dict]:
    """The finished rounds of one kind, oldest first, each with the day it was done on this computer's calendar."""
    return [{**dict(r), "ids": r["ids"].split(" "), "day": _day(r["ts"])} for r in
            con.execute("SELECT stage,ids,tries,wrong,ms,ts FROM rounds WHERE kind=? AND ts IS NOT NULL ORDER BY id", (kind,))]


@app.get("/api/lookalikes")
def lookalike_sets():
    return lookalikes.ordered(_looks(), _confusions(), _states(), _rounds("look"), _now().astimezone().date())


@app.post("/api/rounds")
@_atomic
def finished_round(body: dict = Body(...)):
    """A finished round of lookalikes, a speed round, or one timed try of an alg. It never touches the review schedule. Answers with the round of the
    same cases before it and, for lookalikes, the day the set comes back."""
    kind, stage, ids = body.get("kind"), body.get("stage"), body.get("ids")
    if kind not in ("look", "speed", "timed") or not isinstance(stage, str) or not isinstance(ids, list) or not 1 <= len(ids) <= (1 if kind == "timed" else 12):
        raise HTTPException(422, "need kind, stage and ids")
    ids = [str(i) for i in ids]
    for i in ids:
        _key(stage, i)
    tries, wrong = _whole(body.get("tries"), "tries"), _whole(body.get("wrong"), "wrong")
    if not 0 <= wrong <= tries <= 1000 or not tries:
        raise HTTPException(422, "wrong is a part of tries")
    ms = None if body.get("ms") is None else _number(body["ms"], "ms")
    ids = lookalikes.in_order(stage, ids)
    last = con.execute("SELECT tries,wrong,ms,ts FROM rounds WHERE kind=? AND stage=? AND ids=? ORDER BY id DESC LIMIT 1", (kind, stage, " ".join(ids))).fetchone()
    con.execute("INSERT INTO rounds(kind,stage,ids,tries,wrong,ms,ts) VALUES(?,?,?,?,?,?,?)", (kind, stage, " ".join(ids), tries, wrong, ms, _now().isoformat()))
    out = {"last": dict(last) if last else None}
    if kind == "look":
        mine = next((s for s in lookalike_sets() if s["stage"] == stage and s["ids"] == ids), None)
        out["back"] = mine and mine["back"]
    return out


@app.post("/api/lookalikes")
def lookalike_answer(body: dict = Body(...)):
    stage, shown, said = str(body.get("stage")), str(body.get("shown")), str(body.get("said"))
    _key(stage, shown); _key(stage, said)
    ms = _number(body.get("ms"), "ms")
    con.execute("INSERT INTO looks(stage,shown,said,ms,ts) VALUES(?,?,?,?,?)", (stage, shown, said, ms, _now().isoformat()))
    if shown != said:
        _mixed_up(stage, shown, said)
    con.commit()
    return {"ok": True}


@app.get("/api/stats")
def stats():
    sts = _states()
    out = {}
    for stage in ("oll", "pll"):
        et = 0.0
        for k, c in CASES.items():
            if k.startswith(stage + ":"):
                et += queue.prob(c) * queue.est_time(stage, sts[k])
        out[f"E_T_{stage}"] = round(et, 3)
    known = {s: queue.known_triggers({k: c for k, c in CASES.items() if k.startswith(s + ":")}, sts)
             for s in ("oll", "pll", "f2l")}
    rank = []
    for k, c in CASES.items():
        s = k.split(":")[0]
        if s in ("oll", "pll"):
            gain = queue.prob(c) * max(0.0, queue.est_time(s, sts[k]) - queue.TARGET[s])
            rank.append({"stage": s, "case_id": str(c["id"]), "gain_ms": round(gain * 1000, 1),
                         "priority": round(queue.priority(s, c, sts[k], known[s]), 3)})
    rank.sort(key=lambda r: -r["priority"])
    out["top_roi"] = rank[:10]
    return out


def _text(value) -> str:
    if not isinstance(value, str):
        raise TypeError("text")
    return value


def _back_up_first() -> None:
    """A backup before a change that cannot be taken back; the tests leave it out unless they ask for it."""
    if not os.environ.get("CFOP_NO_BACKUP"):
        app.state.backups.before_restore()


@app.post("/api/import/v4")
def import_v4(body: dict = Body(...)):
    if not isinstance(body.get("status"), dict):
        raise HTTPException(422, "this is not a file from the v4 trainer; nothing was changed")
    _back_up_first()
    try:
        with con:
            return _import_v4(body)
    except (AttributeError, TypeError, ValueError, KeyError, OverflowError, sqlite3.Error):
        raise HTTPException(422, "this is not a file from the v4 trainer; nothing was changed")


def _import_v4(body: dict) -> dict:
    imported, skipped, kept = 0, [], 0
    for cid, status in body.get("status", {}).items():
        key = f"oll:{cid}"
        if key not in CASES:
            skipped.append(cid)
            continue
        _ensure(key)
        here = con.execute("SELECT status,reps FROM case_state WHERE stage='oll' AND case_id=?", (str(cid),)).fetchone()
        if here["reps"] or here["status"] != "unseen":
            kept += 1                                # you have worked on it here since: the old file does not undo that
            continue
        con.execute("UPDATE case_state SET status=?, active_alg=?, custom_algs=? WHERE stage='oll' AND case_id=?",
                    (V4_STATUS.get(status, "unseen"), max(0, int(body.get("selectedAlg", {}).get(cid, 0))),
                     json.dumps([_text(a["alg"] if isinstance(a, dict) else a) for a in body.get("customAlgs", {}).get(cid, [])]),
                     str(cid)))
        st = body.get("stats", {}).get(cid, {})
        if st.get("times"):
            tel = {k: [float(x) for x in st.get(name, [])[-50:] if x is not None]
                   for k, name in (("total_ms", "times"), ("recog_ms", "recogTimes"), ("exec_ms", "execTimes"))}
            con.execute("UPDATE case_state SET telemetry=? WHERE stage='oll' AND case_id=?", (json.dumps(tel), str(cid)))
        alg_moves.move_rows(con, CASES, {key})          # the v4 trainer counted places in the longer list
        imported += 1
    for k, n in body.get("confusions", {}).items():
        try:
            a, b = k.split("-")
        except ValueError:
            continue
        con.execute("INSERT OR REPLACE INTO confusion(stage,a,b,count,last_ts) VALUES('oll',?,?,?,?)",
                    (min(a, b), max(a, b), int(n), _now().isoformat()))
    return {"imported": imported, "skipped": skipped, "kept": kept}


# ---------------- timer / cross lab ----------------
EVENTS = {"cross", "oll", "pll", "f2l", "lastlayer", "3x3", "3bld", "3bld-memo", "free"}


@app.get("/api/cross/scramble")
def cross_scramble(n: int = 4, face: str = "D", count: int = 1):
    if face not in ("D", "U") or not 0 <= n <= 8:
        raise HTTPException(422, "face D|U, n 0..8")
    return [easy_cross(n, face) for _ in range(min(count, 10))]


@app.get("/api/cross/solve")
def cross_solve(scramble: str, face: str = "D"):
    try:
        return {"length": cross_length(scramble, face), "solutions": cross_solutions(scramble, face, 8)}
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.get("/api/scramble")
def scramble(event: str = "3x3", case: str | None = None, oll: str | None = None, pll: str | None = None, turn: int | None = None):
    """3x3/3bld: random-state when the two-phase tables are ready, else random-move (flagged).
    oll/pll/f2l/ll: case-targeted scrambles from the verified catalogue (random weighted case if none given)."""
    import random
    from pipeline import randstate, scrambles as sc
    rng = random.Random()
    if event == "pyra-l4e":
        raise HTTPException(422, "these scrambles come from the Pyraminx drill")
    if event == "2x2":
        return {"event": event, "scramble": two_mod.scramble(rng), "random_state": True}
    if event == "pyra":
        return {"event": event, "scramble": pyra_mod.scramble(rng), "random_state": True}
    if event == "skewb":
        return {"event": event, "scramble": skewb_mod.scramble(rng), "random_state": True}
    if event == "fto":
        return {"event": event, "scramble": fto_mod.scramble(rng), "random_state": False, "random_moves": True}
    if event == "megaminx":                                                    # seven lines, joined by newlines
        return {"event": event, "scramble": mega_mod.scramble(rng), "random_state": False, "random_moves": True}
    if event == "square1":
        import threading
        if sq1_solver.ready():
            return {"event": event, "scramble": sq1_solver.scramble(rng), "random_state": True, "random_moves": False}
        threading.Thread(target=sq1_solver.tables, daemon=True).start()       # some seconds, then every scramble is a random position
        return {"event": event, "scramble": sq1_mod.scramble(rng), "random_state": False, "random_moves": True}
    if event in ("4bld", "5bld"):
        return {"event": event, "scramble": bigbld_mod.scramble(int(event[0]), rng), "random_state": False, "random_moves": True}
    if event in BIG_TIMER:                                                     # random moves, as in competitions from the 5x5 on
        return {"event": event, "scramble": nxn.scramble(BIG_TIMER[event], rng), "random_state": False, "random_moves": True}
    try:
        if event == "oll":
            r = sc.oll_scramble(case or sc.weighted_case("oll", rng), rng)
        elif event == "pll":
            r = sc.pll_scramble(case or sc.weighted_case("pll", rng), rng)
        elif event == "f2l":
            r = sc.f2l_scramble(case or sc.weighted_case("f2l", rng), rng, turn)
        elif event == "ll":
            r = sc.ll_scramble(oll or sc.weighted_case("oll", rng), pll or sc.weighted_case("pll", rng), rng)
        else:
            rs, blind = randstate.ready(), event == "3bld"
            if rs:
                s = randstate.blind_scramble(rng) if blind else randstate.random_state_scramble()["scramble"]
            else:
                s = random_scramble(rng, 25 if blind else 20)
                s = randstate.hold_at_random(s, rng) if blind else s
            return {"event": event, "scramble": " ".join(s.split()), "random_state": rs}
    except StopIteration:
        raise HTTPException(404, "unknown case")
    return {"event": event, "scramble": r["scramble"], "random_state": False, "case_scramble": True,
            "solution": r.get("solution"), "first": r.get("first"), "case": r.get("case"), "oll": r.get("oll"), "pll": r.get("pll")}


@app.get("/api/scramble/status")
def scramble_status():
    from pipeline import randstate
    return {"random_state_ready": randstate.ready()}


@app.post("/api/solves")
def add_solve(body: dict = Body(...)):
    ev, session, scramble = body.get("event", "free"), body.get("session", "main"), body.get("scramble")
    time_ms, penalty = _number(body.get("time_ms"), "time_ms"), body.get("penalty", "")
    if penalty not in ("", "+2", "DNF"):
        raise HTTPException(422, "penalty '', '+2' or 'DNF'")
    if time_ms >= cstimer.LONGEST:
        raise HTTPException(422, "time_ms is too long")
    if not isinstance(ev, str) or not isinstance(session, str) or not (scramble is None or isinstance(scramble, str)):
        raise HTTPException(422, "event, session and scramble are text")
    splits, extra = body.get("splits", []), body.get("extra", {})
    try:
        if not isinstance(splits, list) or not isinstance(extra, dict):
            raise ValueError
        kept = json.dumps(splits, allow_nan=False), json.dumps(extra, allow_nan=False)
    except ValueError:
        raise HTTPException(422, "splits is a list and extra an object, with real numbers")
    kind = extra.get("steps")
    if kind and (why := steps_mod.problem(str(kind), splits, time_ms, ev)):
        raise HTTPException(422, why)
    cur = con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES(?,?,?,?,?,?,?,?)",
                      (ev, session, scramble, time_ms, penalty, *kept, _now().isoformat()))
    con.commit()
    return {"id": cur.lastrowid, **_solve_stats(ev, session)}


def _solve_stats(event: str, session: str) -> dict:
    if event == "mbld":                                # ranked by cubes, so an average of times says nothing
        return {"stats": None}
    if _stats_kept[0] != (key := (id(con), con.version(), event, session)):       # asked for after the save and again with the list
        _stats_kept[:] = [key, _read_solve_stats(event, session)]
    return _stats_kept[1]


_stats_kept: list = [None, {}]


def _read_solve_stats(event: str, session: str) -> dict:
    rows = con.execute("SELECT id,time_ms,penalty FROM solves WHERE event=? AND session=? ORDER BY id", (event, session)).fetchall()
    return {"stats": st_mod.summary([(r["time_ms"], r["penalty"]) for r in rows])}


@app.get("/api/solves")
def list_solves(event: str, session: str = "main", limit: int = 50):
    rows = con.execute("SELECT * FROM solves WHERE event=? AND session=? ORDER BY id DESC LIMIT ?", (event, session, limit)).fetchall()
    out = []
    for r in rows:
        d = dict(r); d["splits"] = json.loads(d["splits"]); d["extra"] = json.loads(d["extra"]); out.append(d)
    return {"solves": out, **_solve_stats(event, session)}


@app.get("/api/solves/steps")
def solve_steps(event: str = "3x3", session: str = "main"):
    return answer("steps", lambda: _solve_steps(event, session), (con.version(), event, session))


def _solve_steps(event: str, session: str) -> dict:
    rows = con.execute("SELECT time_ms,penalty,splits,extra FROM solves WHERE event=? AND session=? ORDER BY id", (event, session)).fetchall()
    return steps_mod.analyse([{"time_ms": r["time_ms"], "penalty": r["penalty"], "splits": json.loads(r["splits"]),
                               "kind": json.loads(r["extra"]).get("steps")} for r in rows], event)


@app.get("/api/sessions")
def sessions(event: str):
    rows = con.execute("SELECT session, COUNT(*) n, MAX(id) last FROM solves WHERE event=? GROUP BY session ORDER BY last DESC", (event,)).fetchall()
    names = [r["session"] for r in rows]
    if "main" not in names:
        names.append("main")
    return {"sessions": [{"name": r["session"], "count": r["n"]} for r in rows] + ([{"name": "main", "count": 0}] if "main" not in [r["session"] for r in rows] else [])}


@app.get("/api/solves/series")
def series(event: str, session: str = "main", limit: int = 5000):
    return answer("series", lambda: _series(event, session, limit), (con.version(), event, session, limit))


def _series(event: str, session: str, limit: int) -> dict:
    rows = con.execute("SELECT id,time_ms,penalty,ts FROM solves WHERE event=? AND session=? ORDER BY id DESC LIMIT ?", (event, session, limit)).fetchall()[::-1]
    eff = [st_mod.effective(r["time_ms"], r["penalty"]) for r in rows]
    pb, best = [], None                              # over the whole session; "index" is the place in the times sent, below 0 for one before them
    for i, r in enumerate(con.execute("SELECT time_ms,penalty,ts FROM solves WHERE event=? AND session=? ORDER BY id", (event, session)).fetchall()):
        v = st_mod.effective(r["time_ms"], r["penalty"])
        if v is not None and (best is None or v < best):
            best = v
            pb.append({"number": i + 1, "time_ms": v, "ts": r["ts"]})
    total = con.execute("SELECT COUNT(*) n FROM solves WHERE event=? AND session=?", (event, session)).fetchone()["n"]
    for p in pb:
        p["index"] = p["number"] - 1 - (total - len(rows))
    return {"ids": [r["id"] for r in rows], "ts": [r["ts"] for r in rows], "times": eff, "ao5": st_mod.rolling(eff, 5), "ao12": st_mod.rolling(eff, 12),
            "ao100": st_mod.rolling(eff, 100), "pbs": pb, **_solve_stats(event, session)}


def _moment(seconds) -> str:
    """csTimer's date for a solve; now when it has none, or one no calendar holds."""
    if isinstance(seconds, (int, float)):
        try:
            return datetime.fromtimestamp(seconds, timezone.utc).isoformat()
        except (OverflowError, OSError, ValueError):
            pass
    return _now().isoformat()


def _times_in(data, ev, into) -> list[dict]:
    """The sessions of a timer's export file, or one session from a text."""
    if found := other_timers.read(data):
        app_name, groups = found
        return [{**g, "name": f"{g['name']} ({app_name})"} for g in groups]           # apart from the sessions made here
    if isinstance(data, dict):
        return [{**g, "event": ev or g["event"], "name": into or "cs:" + g["name"]} for g in cstimer.parse_json(data)]
    text = str(data or "")
    return [{"name": "imported" if into is None else into, "event": ev or "3x3", "solves": other_timers.twisty_list(text) or cstimer.parse_text(text)}]


@app.post("/api/import/cstimer")
def import_cstimer(body: dict = Body(...)):
    """body: {data: <what the JSON of an export says | text>, event?: str, session?: str}.
    An export of a timer (csTimer, Twisty Timer, CubeDesk, Acubemy) brings its own sessions and events; a list of times goes into one session."""
    data, ev, into = body.get("data"), body.get("event"), body.get("session")
    if not all(x is None or isinstance(x, str) for x in (ev, into)):
        raise HTTPException(422, "event and session are text")
    if isinstance(data, str):
        try:
            data = json.loads(data)
        except (ValueError, RecursionError):
            pass
    try:
        groups = _times_in(data, ev, into)
    except (csv.Error, OverflowError, RecursionError):
        raise HTTPException(422, "This cannot be read as a list of times.")
    summary, skipped, thrown = [], 0, 0
    incoming = {}                                     # (event, session) -> the times this file has for it, in order
    for g in groups:
        incoming.setdefault((g["event"], g["name"]), []).extend(known_solves.hundredths(s["time_ms"]) for s in g["solves"])
    with con:
        # what was there before this import. Cases and parts of a solve came in as "free" before 0.14: they are known there too
        known = {event: known_solves.read(con, (event, "free") if event in cstimer.WAS_FREE else (event,)) for event in {e for e, _ in incoming}}
        bare = {(event, name): known[event].repeated(name, times) for (event, name), times in incoming.items()}
        place = Counter()
        for g in groups:
            event, name = g["event"], g["name"]
            added = 0
            for sv in g["solves"]:
                when, own_date = _moment(sv.get("date") if sv["ts"] is None else sv["ts"]), isinstance(sv["ts"], (int, float))
                at = place[event, name]
                place[event, name] += 1
                if own_date or known_solves.line(sv["scramble"]):
                    found = known[event].find(sv["time_ms"], sv["scramble"], when if own_date else None)
                else:                                                     # no date and no scramble: only the list as a whole can be known
                    found = bare[event, name].get(at)
                if found is not None:
                    skipped, thrown = skipped + 1, thrown + found
                    continue
                con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,note,ts) VALUES(?,?,?,?,?,?,?)",
                            (event, name, sv["scramble"], sv["time_ms"], sv["penalty"], sv["note"], when))
                added += 1
            summary.append({"event": event, "session": name, "count": added})
    if not any(g["solves"] for g in groups):
        raise HTTPException(422, "no solves found in that data")
    return {"imported": summary, "skipped": skipped, "trash": thrown}


@app.delete("/api/sessions/{event}/{name:path}")
def delete_session(event: str, name: str):
    with con:
        n = len(solves_api.throw_away("event=? AND session=?", (event, name)))
        con.execute("DELETE FROM settings WHERE key=?", (solves_api._key(event, name),))            # its note and goal
    return {"deleted": n}


NOTE_MOST = 2000


@app.patch("/api/solves/{sid}")
def patch_solve(sid: int, body: dict = Body(...)):
    if body.get("penalty", "") not in ("", "+2", "DNF"):
        raise HTTPException(422, "penalty '', '+2' or 'DNF'")
    note = body.get("note")
    if note is not None and (not isinstance(note, str) or len(note) > NOTE_MOST):
        raise HTTPException(422, f"a note is text of at most {NOTE_MOST} characters")
    if body.get("splits", []) != []:
        raise HTTPException(422, "step times can only be taken off")
    r = con.execute("SELECT event,session,extra,time_ms FROM solves WHERE id=?", (sid,)).fetchone()
    if not r:
        raise HTTPException(404, "no such solve")
    solves_api.keep_dnf(r["time_ms"], body.get("penalty"))
    with con:
        con.execute("UPDATE solves SET penalty=COALESCE(?,penalty), note=COALESCE(?,note) WHERE id=?", (body.get("penalty"), body.get("note"), sid))
        if "splits" in body:                                  # a press was missed: the time stays, the steps go
            extra = {k: v for k, v in json.loads(r["extra"]).items() if k != "steps"}
            con.execute("UPDATE solves SET splits='[]', extra=? WHERE id=?", (json.dumps(extra), sid))
    return _solve_stats(r["event"], r["session"])


@app.delete("/api/solves/{sid}")
def del_solve(sid: int):
    r = con.execute("SELECT event,session FROM solves WHERE id=?", (sid,)).fetchone()
    if not r:
        raise HTTPException(404, "no such solve")
    solves_api.throw_away("id=?", (sid,))
    return _solve_stats(r["event"], r["session"])


# ---------------- settings / today / focus / loops / audit ----------------
def _settings() -> dict:
    cfg, chosen = dict(queue.DEFAULT_SETTINGS), set()
    for r in con.execute("SELECT key,value FROM settings"):
        if r["key"] in cfg and (value := _fitting(r["key"], r["value"])) is not None:
            cfg[r["key"]] = value
            chosen.add(r["key"])
    if "hold_ms" not in chosen and cfg["hold_to_start"]:          # until 0.13 these two were only on or off
        cfg["hold_ms"] = 300
    if "running_clock" not in chosen and cfg["hide_running"]:
        cfg["running_clock"] = "inspection"
    if not _holdable(cfg):                           # an older version could save opposite colours
        cfg.update({k: queue.DEFAULT_SETTINGS[k] for k in ("bld_top", "bld_front")})
    return cfg


def _holdable(cfg: dict) -> bool:
    return not {cfg["bld_top"], cfg["bld_front"]} in ({"W", "Y"}, {"G", "B"}, {"R", "O"}) and cfg["bld_top"] != cfg["bld_front"]


def _fits(key: str, value) -> bool:
    """The type a setting has, and the shape of a letter scheme and a colour."""
    was = queue.DEFAULT_SETTINGS[key]
    if type(value) is not type(was) and not (isinstance(was, float) and type(value) is int):
        return False
    if key in queue.SETTING_CHOICES:
        return value in queue.SETTING_CHOICES[key]
    if key.endswith("_scheme"):
        return bool(bld_mod.valid_scheme(value))
    return key not in ("bld_top", "bld_front") or len(value) == 1 and value in "WYGBRO"


def _fitting(key: str, text: str):
    """A saved setting, or None when it does not fit: then the default counts, and the app still opens."""
    try:
        value = json.loads(text)
        return value if _fits(key, value) else None
    except (TypeError, ValueError):
        return None


def _move_to_classic_corner_buffer() -> None:
    """Before 0.5 the Old Pochmann and M2 presets saved corner buffer A; they now mean the classic LUB (E).
    A buffer chosen by hand is saved as 'custom' and is left alone."""
    cfg = _settings()
    scheme = cfg["bld_corner_scheme"]
    if cfg["bld_method"] in ("op", "m2") and cfg["bld_corner_buffer"] == scheme[0]:
        with con:
            con.execute("UPDATE settings SET value=? WHERE key='bld_corner_buffer'", (json.dumps(scheme[4]),))


_move_to_classic_corner_buffer()
queue.configure(_settings())


@app.get("/api/settings")
def get_settings():
    return _settings()


@app.put("/api/settings")
def put_settings(body: dict = Body(...)):
    defaults = queue.DEFAULT_SETTINGS
    with con:
        for k, v in body.items():
            if k not in defaults or type(v) is not type(defaults[k]) and not (isinstance(defaults[k], float) and isinstance(v, int)):
                raise HTTPException(422, f"bad setting {k}")
            if k.endswith("_scheme") and not bld_mod.valid_scheme(v):
                raise HTTPException(422, "a letter scheme needs 24 distinct letters A-Z")
            if k in ("bld_top", "bld_front") and v not in "WYGBRO" or k in ("bld_top", "bld_front") and len(v) != 1:
                raise HTTPException(422, "colour must be one of W Y G B R O")
            if k in queue.SETTING_CHOICES and v not in queue.SETTING_CHOICES[k]:
                raise HTTPException(422, f"bad setting {k}")
            if type(v) in (int, float) and v < 0:
                raise HTTPException(422, "a number, 0 or more")
            if k == "bld_setups":
                try:
                    v = {key: _moves_only(setup) for key, setup in v.items()}
                    for key, setup in v.items():
                        kind, letter = key.split(":")
                        bld_moves.check_setup(kind, letter, setup)
                except (ValueError, KeyError, TypeError, AttributeError):
                    raise HTTPException(422, "a setup is saved per target, like corner:B, as moves")
            con.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, json.dumps(v)))
        saved = {r["key"]: json.loads(r["value"]) for r in con.execute("SELECT key,value FROM settings WHERE key IN ('bld_top','bld_front')")}
        if {"bld_top", "bld_front"} & set(body) and not _holdable({**defaults, **saved}):
            raise HTTPException(422, "the top and the front cannot be opposite colours")
    queue.configure(_settings())
    return _settings()


def _noes() -> list[dict]:
    r = con.execute("SELECT value FROM settings WHERE key='today_no'").fetchone()
    return [n for n in (json.loads(r["value"]) if r else []) if suggest.active(n, _now())]


def _keep_noes(noes: list[dict]) -> None:
    with con:
        con.execute("DELETE FROM settings WHERE key='today_no'")
        if noes:
            con.execute("INSERT INTO settings(key,value) VALUES('today_no',?)", (json.dumps(noes),))


def _left_off() -> list[dict]:
    """The fewest moves attempt you are in the middle of, and the session you last timed in."""
    out = [{"type": "fmc", "timed": bool(fmc_current().get("timed"))}] if fmc_current() else []
    if _setting("mbld_current"):
        out.append({"type": "mbld"})
    r = con.execute("SELECT event,session,time_ms,penalty,ts FROM solves WHERE event IN ('3x3','oll','pll','ll','f2l','3bld','4bld','5bld','3x3-oh','2x2','pyra','skewb','4x4','5x5','6x6','7x7','megaminx','square1','fto','coll','zbll','hls','cmll','own','2x2-ortega','2x2-cll','2x2-eg1','2x2-eg2','2x2-leg1','pyra-l4e','square1-ori','square1-layer','easycross','lsll','corners','edges','rug','lse','4x4-edges','4x4-three','4x4-ll','relay') AND session NOT IN ('competition rounds','warm-up','on-screen cube') ORDER BY ts DESC,id DESC LIMIT 1").fetchone()
    if r:
        n = con.execute("SELECT COUNT(*) n FROM solves WHERE event=? AND session=?", (r["event"], r["session"])).fetchone()["n"]
        out.append({"type": "timer", **dict(r), "count": n})
    return out


@app.get("/api/suggest")
def suggestions(days: Annotated[int | None, Query(ge=0, le=7)] = None, event: Annotated[str, Query(max_length=20)] = "3x3", calm: bool = False, rounds: bool = True):
    """Up to three things to practise, each with its reasons, what you set aside, and where you left off. `days`: until a competition. `calm`: nothing new now.
    `rounds`: whether the list of that week has a round for today."""
    cfg, noes = _settings(), _noes()
    if not cfg["suggest"]:
        return {"on": False, "choices": [], "aside": [], "left": _left_off(), "rule": suggest.RULE}
    states, confusions, looks = _states(), _confusions(), _looks()
    steps = skills_api.step_times("3x3")
    found = suggest.choices(queued=queue.daily_session(CASES, states, confusions, _now(), 0), states=states, cases=CASES,
                            sets=lookalikes.ordered(looks, confusions, states, _rounds("look"), _now().astimezone().date()), looks=looks, confusions=confusions,
                            speed=_rounds("speed"), steps=steps,
                            profile=coach.profile(_attempts(), states, CASES, _solve_times(), steps), lessons=_lessons(),
                            at_once=0 if calm else cfg["new_per_day"], noes=noes, now=_now(), comp=None if days is None else {"days": days, "event": event, "rounds": rounds})
    if not _solve_times() and not _attempts() and con.execute("SELECT 1 FROM solves WHERE event!='3x3' LIMIT 1").fetchone():
        found = [f for f in found if f["group"] != "measure"]            # someone who only times other puzzles is not asked for 3x3 solves
    return {"on": True, "choices": found, "aside": noes, "left": _left_off(), "rule": suggest.RULE}


@app.post("/api/suggest/no")
def suggestion_no(body: dict = Body(...), days: Annotated[int | None, Query(ge=0, le=7)] = None, event: Annotated[str, Query(max_length=20)] = "3x3", calm: bool = False, rounds: bool = True):
    how = body.get("how")
    if not isinstance(how, str) or how not in suggest.HOW or not all(isinstance(body.get(k), str) and body[k] for k in ("id", "group", "title")):
        raise HTTPException(422, "need id, group, title, and how long")
    no = {**{k: body[k][:200] for k in ("id", "group", "title")}, "how": how, "words": str(body.get("words") or "")[:200],
          "until": suggest.until(how, _now().astimezone())}
    _keep_noes([n for n in _noes() if n["id"] != no["id"]] + [no])
    return suggestions(days, event, calm, rounds)


@app.delete("/api/suggest/no")
def suggestion_back(body: dict = Body(...), days: Annotated[int | None, Query(ge=0, le=7)] = None, event: Annotated[str, Query(max_length=20)] = "3x3", calm: bool = False, rounds: bool = True):
    _keep_noes([n for n in _noes() if n["id"] != body.get("id")])
    return suggestions(days, event, calm, rounds)


@app.get("/api/today")
def today():
    from datetime import timedelta
    now, back = _now(), 14
    d0 = now.astimezone().date()
    while True:                                             # only as far back as the days in a row go
        since = (now - timedelta(days=back)).isoformat()
        dates = [_day(r["ts"]) for r in con.execute("SELECT ts FROM review_log WHERE ts>=?", (since,))]
        days = set(dates)
        streak, d = 0, d0 if d0 in days else d0 - timedelta(days=1)
        while d in days:
            streak += 1
            d -= timedelta(days=1)
        if streak < back - 3:
            break
        back *= 4
    n = dates.count(d0)
    sess = queue.daily_session(CASES, _states(), [dict(r) for r in con.execute("SELECT * FROM confusion")], _now(), 0)
    return {"reviews_today": n, "days_of_7": _practice_days(_now()), "streak": streak, "goal": _settings()["daily_goal"], "queued": len(sess)}


def _day(ts: str):
    """The date on this computer's calendar."""
    return datetime.fromisoformat(ts).astimezone().date()


def _practice_days(now) -> int:
    """How many of the last seven dates, today among them, had a review, a drill or a solve."""
    from datetime import timedelta
    today, since = now.astimezone().date(), now - timedelta(days=8)
    days = {_day(r["ts"]) for t in ("review_log", "drills", "solves")
            for r in con.execute(f"SELECT ts FROM {t} WHERE ts>=?", (since.isoformat(),))}
    return sum(0 <= (today - d).days < 7 for d in days)


OTHER = {"oh": "oh", "two": "two", "four": "four", "five": "five", "six": "six", "seven": "seven", "pyra": "pyra", "skewb": "skewb", "mega": "mega", "sq": "sq", "fto": "fto", "bld": "bldalg", "bigbld": "bigbld", "fmc": "fmcalg"}                              # the events with a library of their own


@app.get("/api/events/overview")
def events_overview():
    """Your cases in the other events: how many you know and are learning, what is due, and the reviews of the last week."""
    from datetime import timedelta
    week, out = (_now() - timedelta(days=7)).isoformat(), []
    for event, stage in OTHER.items():
        states = {"oh": oh_states, "two": two_states, "pyra": pyra_states, "skewb": skewb_states, "mega": mega_states, "sq": sq_states, "fto": fto_states, "bld": bld_states, "bigbld": bigbld_states, "fmc": fmc_states, **{e: (lambda e=e: big_states(e)) for e in big_cases.EVENTS}}[event]()
        due = sorted((s["due"], i) for i, s in states.items() if s["due"] and s["status"] not in ("unseen", "suspended") and datetime.fromisoformat(s["due"]) <= _now())
        if due and event == "bld":                                              # another buffer has other cases
            mine = {c["id"] for c in bld_library_all()["cases"]}
            due = [d for d in due if d[1] in mine]
        out.append({"event": event, "known": sum(s["status"] in queue.KNOWN for s in states.values()), "learning": sum(s["status"] in queue.SHAKY for s in states.values()),
                    "due": [i for _, i in due], "reviews": con.execute("SELECT COUNT(*) n FROM review_log WHERE stage=? AND ts>=?", (stage, week)).fetchone()["n"]})
    extra = sets_api.states()                                                  # the extra 3x3 sets, all packs as one line
    due = sorted((s["due"], i) for i, s in extra.items() if s["due"] and s["status"] not in ("unseen", "suspended") and datetime.fromisoformat(s["due"]) <= _now())
    out.append({"event": "sets", "known": sum(s["status"] in queue.KNOWN for s in extra.values()), "learning": sum(s["status"] in queue.SHAKY for s in extra.values()),
                "due": [i for _, i in due], "reviews": con.execute("SELECT COUNT(*) n FROM review_log WHERE stage='sets' AND ts>=?", (week,)).fetchone()["n"]})
    return out


@app.get("/api/progress")
def progress():
    """The last seven days, and how many cases a week you have been learning. Only counts, no scores."""
    from datetime import timedelta
    now = _now()
    week, before = now - timedelta(days=7), now - timedelta(days=35)
    keys = lambda rows: [f"{r['stage']}:{r['case_id']}" for r in rows]

    def mean(a, b):
        t = [r["time_ms"] + (2000 if r["penalty"] == "+2" else 0) for r in con.execute(
            "SELECT time_ms,penalty FROM solves WHERE event='3x3' AND penalty!='DNF' AND session NOT IN ('warm-up','on-screen cube') AND ts>=? AND ts<?", (a.isoformat(), b.isoformat()))]
        return round(sum(t) / len(t) / 1000, 2) if len(t) >= 5 else None                 # fewer say nothing
    recent, earlier = mean(week, now), mean(before, week)
    everything = con.execute("SELECT stage,case_id,ts FROM milestones ORDER BY ts").fetchall()
    learned = [r for r in everything if r["stage"] not in (*OTHER.values(), "sets")]                  # the pace is that of the 3x3 plan
    pace = None
    if learned:
        age = (now - datetime.fromisoformat(learned[0]["ts"])).days
        weeks = min(4, max(1, -(-age // 7)))
        since = now - timedelta(days=7 * weeks)
        pace = {"per_week": round(sum(r["ts"] >= since.isoformat() for r in learned) / weeks, 2), "weeks": weeks}
    return {"week": {"days": _practice_days(now), "reviews": con.execute("SELECT COUNT(*) n FROM review_log WHERE ts>=?", (week.isoformat(),)).fetchone()["n"],
                     "learned": keys(r for r in learned if r["ts"] >= week.isoformat()),
                     "elsewhere": {e: n for e, s in (*OTHER.items(), ("sets", "sets")) if (n := sum(r["stage"] == s and r["ts"] >= week.isoformat() for r in everything))},
                     "slipped": keys(con.execute("SELECT DISTINCT l.stage,l.case_id FROM review_log l JOIN case_state s ON s.stage=l.stage AND s.case_id=l.case_id "
                                                 "WHERE l.ts>=? AND l.rating=1 AND l.stage IN ('oll','pll','f2l') AND s.status!='mastered'", (week.isoformat(),))),
                     "solve": {"now": recent, "before": earlier} if recent and earlier else None},
            "pace": pace}


def _known_mass(sts: dict, stage="oll") -> int:
    return 1 + sum(c["weight"] for k, c in CASES.items() if k.startswith(stage + ":") and sts[k]["status"] in queue.KNOWN)


@app.get("/api/focus")
def focus(n: int = 4):
    """The next cases worth learning (ROI + trigger readiness) and what 1-look OLL coverage they would add."""
    sts = _states()
    known = queue.known_triggers({k: c for k, c in CASES.items() if k.startswith("oll:")}, sts)
    cand = [(queue.priority("oll", c, sts[k], known), k, c) for k, c in CASES.items()
            if k.startswith("oll:") and sts[k]["status"] == "unseen"]
    cand.sort(key=lambda t: sts[t[1]]["rank"])
    pick = cand[:n]
    plan, oll = _plan(), [k for k in CASES if k.startswith("oll:")]
    base = _known_mass(sts)
    return {"known_216": base, "known_pct": round(base / 2.16, 1),
            "after_pct": round((base + sum(c["weight"] for _, _, c in pick)) / 2.16, 1),
            "cases": [{"id": c["id"], "name": c["name"], "group": c["group"], "weight": c["weight"],
                       "readiness": round(queue.readiness(c, known), 2), "groups": len(c["algs"][0].get("triggers", [])), "priority": round(p, 2)} for p, _, c in pick],
            "tiers": [{"tier": t, "name": "Not in the plan" if not t else plan[t - 1]["name"],
                       "cases": sum(1 for k in oll if sts[k]["tier"] == t),
                       "known": sum(1 for k in oll if sts[k]["tier"] == t and sts[k]["status"] in queue.KNOWN)}
                      for t in range(len(plan) + 1) if any(sts[k]["tier"] == t for k in oll)]}


_loops_cache: dict = {}


@app.get("/api/loops")
def loops():
    if not _loops_cache:
        _loops_cache["inverse_pairs"] = loops_mod.inverse_pairs()
        _loops_cache["fidget"] = loops_mod.fidget_loops()
    return _loops_cache


@app.get("/api/audit")
def audit():
    import time
    from pipeline.oll import verify_alg as v_oll
    from pipeline.pll import verify_f2l_alg as v_f2l, verify_pll_alg as v_pll
    t0, total, bad = time.time(), 0, []
    for key, c in CASES.items():
        stage = key.split(":")[0]
        for a in c["algs"]:
            total += 1
            r = (v_oll(c["fixed_setup"], a["alg"]) if stage == "oll" else v_pll(c["setup"], a["alg"]) if stage == "pll"
                 else v_f2l(c["setup"], a["alg"]))
            if not r.ok:
                bad.append({"case": key, "alg": a["alg"], "reason": r.reason})
    return {"algs_checked": total, "failures": bad, "seconds": round(time.time() - t0, 2), "cases": len(CASES),
            "leading_rotations_in_oll_pll": sum(1 for k, c in CASES.items() if not k.startswith("f2l") for a in c["algs"] if a["alg"].split()[0][0] == "y")}


# ---------------- updates ----------------
def _own_page(request: Request) -> None:
    """A custom header forces a CORS preflight, so another website cannot trigger an install from a browser."""
    if request.headers.get("x-cfop") != "1":
        raise HTTPException(403, "not allowed")


@app.get("/api/version")
def version():
    return {"version": updater.VERSION}


@app.get("/api/update/check")
def update_check():
    try:
        return updater.check()
    except updater.UpdateError as e:
        raise HTTPException(502, str(e))


@app.post("/api/update/install")
def update_install(request: Request):
    _own_page(request)
    try:
        done = updater.install()
    except updater.UpdateError as e:
        raise HTTPException(409, str(e))
    try:                                             # the new version may change the database when it first opens it
        app.state.backups.write_now()
    except Exception:
        logging.warning("no backup before the update starts", exc_info=True)
    return done


@app.post("/api/update/restart")
def update_restart(request: Request):
    _own_page(request)
    restart = getattr(app.state, "restart", None)
    if not restart or not updater.state["ready"]:
        raise HTTPException(409, "No installed update is waiting.")
    if not Path(sys.executable).exists():
        raise HTTPException(409, updater.MOVED)
    import threading
    threading.Timer(0.4, restart).start()           # let this response reach the page first
    return {"restarting": True}


# ---------------- interface preferences ----------------
@app.get("/api/prefs")
def get_prefs():
    r = con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()
    return json.loads(r["value"]) if r else {}


LONG_PREFS = {"mbldRoutes": 20000, "mbldRoute": 20000, "readBefore": 20000}      # your own lists; web/mbld-places.js says so when one gets too long


@app.put("/api/prefs")
def put_prefs(body: dict = Body(...)):
    """Merge a patch; a null value removes the key."""
    if any(len(k) > 40 or (v is not None and (not isinstance(v, str) or len(v) > LONG_PREFS.get(k, 20000 if k.startswith("cases:") else 2000))) for k, v in body.items()):
        raise HTTPException(422, "preferences are short strings")
    with con:
        prefs = get_prefs()
        prefs.update(body)
        prefs = {k: v for k, v in prefs.items() if v is not None}
        con.execute_quietly("INSERT INTO settings(key,value) VALUES('prefs',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (json.dumps(prefs),))
    return prefs


# ---------------- study plan ----------------
@app.get("/api/plan")
def get_plan():
    custom = _setting(_order_key()) is not None
    learning, upcoming = queue.lineup(_states())
    limit = _settings()["new_per_day"]
    return {"stages": _plan(), "custom": custom, "built": _setting("study_program") is not None, "previous": _setting("previous_plan") is not None,
            "limit": limit, "learning": learning, "next": upcoming[:limit]}


@app.put("/api/plan")
def put_plan(body: dict = Body(...)):
    try:
        stages = plan_mod.check(body.get("stages") or [], CASES, _base())
    except ValueError as e:
        raise HTTPException(422, str(e))
    with con:
        _put_setting(_order_key(), stages)
    return get_plan()


@app.delete("/api/plan")
def reset_plan():
    with con:
        con.execute("DELETE FROM settings WHERE key=?", (_order_key(),))
    return get_plan()


# ---------------- a program built from your own baseline ----------------
def _build(body: dict) -> dict:
    known, prefs = body.get("known"), body.get("prefs") or {}
    cases = {k: v for k, v in CASES.items() if k.startswith(("oll:", "pll:"))}
    if not isinstance(known, list) or not isinstance(prefs, dict) or not all(isinstance(k, str) and k in cases for k in known):
        raise HTTPException(422, "send the cases you know and your preferences")
    program = builder.build(cases, set(known), prefs)
    for key, alg in _kept(_states()).items():                # the preview shows the alg you will really have
        if key in program["algs"]:
            program["algs"][key], program["why"][key] = alg, "You use this alg already. It stays."
    return program


def _kept(states: dict) -> dict:
    """The algs a new plan leaves alone: of cases in work, with algs of your own, or that the switch to left-hand algs gave.
    {case: its place in the library, or the alg itself when it is one of your own}"""
    left, out = _setting("left_switch") or {}, {}
    for key, st in states.items():
        if not key.startswith(("oll:", "pll:")):
            continue
        at, algs = st["active_alg"], [a["alg"] for a in CASES[key]["algs"]]
        alg = [*algs, *st["custom_algs"]][at] if at < len(algs) + len(st["custom_algs"]) else algs[0]
        if st["custom_algs"] or st["status"] not in ("unseen", "comfortable", "mastered") or alg == left.get(key, {}).get("alg"):
            out[key] = algs.index(alg) if alg in algs else alg
    return out


@app.post("/api/program/preview")
def preview_program(body: dict = Body(...)):
    return _build(body)


@app.post("/api/known")
@_atomic
def mark_known(body: dict = Body(...)):
    """Many OLL and PLL cases at once: `add` become known, `drop` no longer are. What you are learning or set aside stays unless it is named."""
    add, drop = body.get("add", []), body.get("drop", [])
    if not all(isinstance(x, list) and all(isinstance(k, str) and k in CASES and k.startswith(("oll:", "pll:")) for k in x) for x in (add, drop)) or set(add) & set(drop):
        raise HTTPException(422, "add and drop are lists of OLL and PLL cases, each in one of them only")
    states = _states()
    for keys, status in ((add, "comfortable"), (drop, "unseen")):
        for key in dict.fromkeys(keys):
            if (states[key]["status"] in queue.KNOWN) != (status == "comfortable"):
                set_state(*key.split(":"), {"status": status})
    return {"known": sum(s["status"] in queue.KNOWN for k, s in _states().items() if k.startswith(("oll:", "pll:")))}


@app.post("/api/program")
def apply_program(body: dict = Body(...)):
    _build(body)                                     # refuses a wrong body before anything is saved
    _back_up_first()
    return _apply_program(body)


@_atomic
def _apply_program(body: dict) -> dict:
    program, known, states = _build(body), set(body["known"]), _states()
    kept = _kept(states)
    for key, state in states.items():
        puzzle, _, case_id = key.partition(":")
        if puzzle not in ("oll", "pll"):
            continue
        knew = state["status"] in queue.KNOWN
        if key in known and not knew:
            set_state(puzzle, case_id, {"status": "comfortable"})
        elif key not in known and knew:
            set_state(puzzle, case_id, {"status": "unseen"})
    with con:
        for key, index in program["algs"].items():
            if key not in kept:
                con.execute("UPDATE case_state SET active_alg=? WHERE stage=? AND case_id=?", (index, *key.split(":")))
        _switch_plan(program["stages"])
    return get_plan()


def _switch_plan(program: list | None, order: list | None = None) -> None:
    """Puts a plan in place and remembers the one it replaces, with the order you gave it."""
    old = {"program": _setting("study_program"), "order": _setting(_order_key())}
    if old != json.loads(json.dumps({"program": program, "order": order})):      # the same plan again replaces nothing
        _put_setting("previous_plan", old)
    for key, value in (("study_program", program), ("program_plan", order if program is not None else None),
                       ("study_plan", order if program is None else None)):
        if value is None:
            con.execute("DELETE FROM settings WHERE key=?", (key,))
        else:
            _put_setting(key, value)


@app.delete("/api/program")
def previous_program():
    """Back to the plan before this one (and back again, if asked twice)."""
    before = _setting("previous_plan") or {"program": None, "order": None}
    with con:
        _switch_plan(before["program"], before["order"])
    return get_plan()


# ---------------- a plan as a file, to give to someone else ----------------
@app.get("/api/plan/file")
def plan_file():
    """Stages and the alg chosen for each case. Nothing about your progress, times or name is in it."""
    states, algs = _states(), {}
    for stage in _plan(states):
        for key in stage["cases"]:
            own = [a["alg"] for a in CASES[key]["algs"]] + states[key]["custom_algs"]
            algs[key] = own[min(states[key]["active_alg"], len(own) - 1)]
    return {"format": "cfop-coach-plan", "version": 1, "stages": _plan(states), "algs": algs}


@app.post("/api/plan/file")
def use_plan_file(body: dict = Body(...)):
    stages, algs = body.get("stages"), body.get("algs", {})
    if body.get("format") != "cfop-coach-plan" or not isinstance(stages, list) or not stages or not isinstance(algs, dict):
        raise HTTPException(422, "this is not a Cubing Atlas plan")
    try:
        base = [(str(s["name"])[:60], [str(k) for k in s["cases"]]) for s in stages]
        stages = plan_mod.check(stages, CASES, [(str(s["name"]), keys) for s, (_, keys) in zip(stages, base)])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(422, "this plan has cases or stages the app cannot read")
    if len({s["name"] for s in stages}) != len(stages):
        raise HTTPException(422, "two stages of this plan have the same name")
    states = _states()
    with con:
        for s in stages:
            for key in s["cases"]:
                known = [a["alg"] for a in CASES[key]["algs"]]
                if states[key]["status"] == "unseen" and algs.get(key) in known:       # never your own choice for a case you use
                    con.execute("UPDATE case_state SET active_alg=? WHERE stage=? AND case_id=?", (known.index(algs[key]), *key.split(":")))
        _switch_plan(stages)
    return get_plan()


# ---------------- first start ----------------
def _has_started() -> bool:
    return any(con.execute(q).fetchone() for q in (
        "SELECT 1 FROM case_state WHERE status!='unseen' LIMIT 1", "SELECT 1 FROM solves LIMIT 1", "SELECT 1 FROM drills LIMIT 1",
        "SELECT 1 FROM review_log LIMIT 1", "SELECT 1 FROM settings WHERE key IN ('study_plan','study_program','previous_plan') LIMIT 1"))


def keep_the_plan_you_had() -> None:
    """Up to 0.7 the default plan was one person's. It is neutral now, so a profile that was using the old one keeps it."""
    if _setting("plan_version") is None:
        with con:
            if _has_started() and _setting("study_program") is None:
                _put_setting("study_program", [{"name": n, "cases": k} for n, k in plan_mod.FIRST_PLAN])
                order = _setting("study_plan")
                if order is not None:
                    _put_setting("program_plan", order)
                    con.execute("DELETE FROM settings WHERE key='study_plan'")
            _put_setting("plan_version", 2)


keep_the_plan_you_had()
alg_moves.run(con, CASES)


@app.get("/api/welcome")
def welcome():
    return {"damaged": damaged.name if damaged else None, "repaired": con.doubt.name if con.doubt else None, "unmended": con.unmended, "needed": not _has_started() and _setting("welcomed") is None, "presets": presets(CASES)}


@app.post("/api/welcome/repaired")
def repair_seen():
    """The message about a repaired database has been read."""
    con.doubt_seen()
    return {"repaired": None}


@app.post("/api/welcome/done")
def welcome_done():
    with con:
        _put_setting("welcomed", True)
    return {"needed": False}


# ---------------- user-editable triggers ----------------
def _triggers() -> list[dict]:
    r = con.execute("SELECT value FROM settings WHERE key='triggers'").fetchone()
    return json.loads(r["value"]) if r else default_triggers()


@app.get("/api/triggers")
def get_triggers():
    return _triggers()


@app.put("/api/triggers")
def put_triggers(body: list = Body(...)):
    out, ids = [], set()
    for t in body[:60]:
        if not isinstance(t, dict):
            raise HTTPException(422, "each trigger is an object")
        name, moves, color = str(t.get("name", "")).strip(), str(t.get("moves", "")).strip(), str(t.get("color", ""))
        toks = parse_moves(moves)
        leftover = re.sub(r"[RLUDFBMESxyzrludfb]w?(2'|2|3|')?|[\s()\[\]]", "", moves)
        if not name or len(name) > 30:
            raise HTTPException(422, "every trigger needs a name of 1 to 30 characters")
        if len(toks) < 2 or leftover:
            raise HTTPException(422, f"{name}: enter at least two moves in cube notation")
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
            raise HTTPException(422, f"{name}: pick a colour")
        tid = re.sub(r"[^a-z0-9]", "", str(t.get("id") or name).lower()) or "custom"
        while tid in ids:
            tid += "x"
        ids.add(tid)
        out.append({"id": tid, "name": name, "moves": " ".join(toks), "color": color.lower()})
    with con:
        con.execute("INSERT INTO settings(key,value) VALUES('triggers',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (json.dumps(out),))
    return out


@app.delete("/api/triggers")
def reset_triggers():
    with con:
        con.execute("DELETE FROM settings WHERE key='triggers'")
    return default_triggers()


def _algs_in_use() -> dict[str, str]:
    """The alg for every case you know or are learning, and for the next few in your plan."""
    states = _states()
    soon = set(queue.lineup(states)[1][:8])
    out = {}
    for key, st in states.items():
        if st["status"] == "suspended" or (st["status"] == "unseen" and key not in soon):
            continue
        algs = [a["alg"] for a in CASES[key]["algs"]]
        if key.startswith("f2l:"):                      # chosen per slot, by the alg itself
            out[key] = _front_alg(key[4:], st)["alg"]
        else:
            algs += st["custom_algs"]
            out[key] = algs[min(st["active_alg"], len(algs) - 1)]
    return out


@app.get("/api/trigger_ideas")
def get_trigger_ideas():
    return trigger_ideas.suggest(_algs_in_use(), [t["moves"] for t in _triggers()], _setting("trigger_no") or [])


@app.get("/api/trigger_library")
def get_trigger_library():
    """Known triggers you do not have, each with how many OLL, PLL and F2L cases have it in their first alg."""
    have = {tuple(parse_moves(t["moves"])) for t in _triggers()}
    firsts = [tuple(parse_moves(c["algs"][0]["alg"])) for c in CASES.values()]
    def used(moves):
        m = tuple(parse_moves(moves))
        return sum(any(a[i:i + len(m)] == m for i in range(len(a) - len(m) + 1)) for a in firsts)
    return [{"group": group, "triggers": [{"name": n, "moves": m, "cases": used(m)} for n, m in rows if tuple(parse_moves(m)) not in have]}
            for group, rows in MORE_TRIGGERS]


@app.post("/api/trigger_ideas/no")
def refuse_trigger_idea(body: dict = Body(...)):
    moves = " ".join(parse_moves(str(body.get("moves", ""))[:200]))
    if moves:
        with con:
            _put_setting("trigger_no", sorted({*(_setting("trigger_no") or []), moves}))
    return get_trigger_ideas()


# ---------------- BLD ----------------
def _bld_cfg(method: str | None = None) -> dict:
    """Effective BLD setup: scheme + buffers (user letters -> Speffz) + orientation. A named preset overrides the buffers."""
    cfg = _settings()
    scheme = bld_mod.Scheme(cfg["bld_corner_scheme"], cfg["bld_edge_scheme"])
    if method:
        if method not in bld_mod.PRESETS:
            raise HTTPException(422, "method op|m2|3style")
        buffers = {"corner": bld_mod.PRESETS[method]["corner"], "edge": bld_mod.PRESETS[method]["edge"]}
    else:
        try:
            buffers = {"corner": scheme.to_speffz("corner", cfg["bld_corner_buffer"]), "edge": scheme.to_speffz("edge", cfg["bld_edge_buffer"])}
        except KeyError:
            raise HTTPException(422, "buffer letter is not in your letter scheme")
    return {"scheme": scheme, "buffers": buffers, "top": cfg["bld_top"], "front": cfg["bld_front"]}


def _pairs_of(letters: list[str]) -> list[str]:
    return ["".join(letters[i:i + 2]) for i in range(0, len(letters), 2)]


@app.get("/api/bld/methods")
def bld_methods():
    cfg = _settings()
    return {"current": cfg["bld_method"], "methods": bld_mod.PRESETS, "names": bld_mod.piece_names(), "cells": bld_course.cells(),
            "setup": {k: cfg[k] for k in ("bld_corner_buffer", "bld_edge_buffer", "bld_corner_scheme", "bld_edge_scheme", "bld_top", "bld_front")}}


@app.get("/api/bld/scramble")
def bld_scramble(request: Request):
    """Plain 3BLD scramble, or one meeting the training conditions given as query parameters."""
    q = dict(request.query_params)
    want: dict = {}
    if q.get("parity") in ("yes", "no"):
        want["parity"] = q["parity"]
    if q.get("pieces") in ("corners", "edges"):
        want["pieces"] = q["pieces"]
    for name in RANGES:
        for end in ("min", "max"):
            v = q.get(f"{name}_{end}", "")
            if v.isdigit():
                want[f"{name}_{end}"] = int(v)
    if not want:
        return scramble(event="3bld")
    cfg = _bld_cfg()
    try:
        r = conditioned(want, cfg["top"], cfg["front"], cfg["buffers"])
    except ValueError as e:
        raise HTTPException(422, str(e))
    return {"event": "3bld", **r}


# ---------------- BLD execution moves ----------------
def _moves_method() -> str | None:
    """The tables are for white top / green front with the standard Old Pochmann or M2 buffers."""
    cfg = _bld_cfg()
    if (cfg["top"], cfg["front"]) != ("W", "G"):
        return None
    return next((m for m, b in bld_moves.BUFFERS.items() if b == cfg["buffers"]), None)


def _my_setups(method: str) -> dict:
    """{(kind, speffz): {setup, alg}} for the targets where you use your own setup. M2 edges are not set up and swapped,
    so only its corners take yours."""
    out = {}
    for key, setup in _settings()["bld_setups"].items():
        kind, letter = key.split(":")
        if kind == "corner" or method == "op":
            out[(kind, letter)] = {"setup": setup, "alg": bld_moves.check_setup(kind, letter, setup)}
    return out


@app.put("/api/bld/setup")
def bld_setup(body: dict = Body(...)):
    """Save your setup for one target (your lettering), or ``setup`` null to go back to the default."""
    kind, cfg = body.get("kind"), _bld_cfg()
    if kind not in ("corner", "edge"):
        raise HTTPException(422, "kind is corner or edge")
    try:
        letter = cfg["scheme"].to_speffz(kind, str(body.get("letter", "")).upper())
    except KeyError:
        raise HTTPException(422, "that letter is not in your letter scheme")
    saved = dict(_settings()["bld_setups"])
    if body.get("setup") is None:
        saved.pop(f"{kind}:{letter}", None)
    else:
        setup = _moves_only(str(body["setup"]).strip())
        try:
            bld_moves.check_setup(kind, letter, setup)
        except ValueError as e:
            raise HTTPException(422, str(e))
        saved[f"{kind}:{letter}"] = " ".join(parse_moves(setup))
    put_settings({"bld_setups": saved})
    return {"ok": True}


@app.get("/api/bld/table")
def bld_table(method: str = "m2"):
    if method not in bld_moves.BUFFERS:
        raise HTTPException(422, "method op|m2")
    cfg, t, names = _bld_cfg(), bld_moves.tables(method), bld_mod.piece_names()
    mine = _my_setups(method)
    rows = {kind: [{"letter": cfg["scheme"].to_user(kind, [x])[0], "piece": names[kind][x], **t[kind][x], **mine.get((kind, x), {}),
                    "mine": (kind, x) in mine, "editable": kind == "corner" or method == "op"} for x in sorted(t[kind])]
            for kind in ("corner", "edge")}
    return {"method": method, "parity": t["parity"], **rows,
            "buffers": {k: cfg["scheme"].to_user(k, [v])[0] for k, v in t["buffers"].items()}}


@app.get("/api/bld/solution")
def bld_solution(scramble: str):
    method = _moves_method()
    if not method:
        raise HTTPException(409, "Move tables cover white top, green front with the Old Pochmann or M2 preset buffers.")
    cfg = _bld_cfg()
    m = bld_mod.memo_for(bld_mod.bld_cube(_moves_only(scramble)), buffers=cfg["buffers"])
    out, mine = bld_moves.steps(m, method), _my_setups(method)
    for step in out:
        if step["kind"] != "parity":
            step.update(mine.get((step["kind"], step["as"]), {}))
            for key in ("letter", "as"):
                step[key] = cfg["scheme"].to_user(step["kind"], [step[key]])[0]
    return {"method": method, "steps": out, "flips": len(m.edge_flips), "twists": len(m.corner_twists)}


@app.post("/api/bld/wrong")
def bld_wrong(body: dict = Body(...)):
    """Which slip leaves these pieces wrong? ``wrong``: one letter of each piece, like "edge:B". Without letters of your
    own the app's memo is taken."""
    method, cfg = _moves_method(), _bld_cfg()
    if not method:
        raise HTTPException(409, "The moves can only be replayed with white on top, green in front and the Old Pochmann or M2 buffers.")
    scheme, places = cfg["scheme"], set()
    try:
        cube = bld_mod.bld_cube(_moves_only(str(body.get("scramble", ""))))
        for x in body.get("wrong") or []:
            kind, letter = str(x).split(":")
            places.add(bld_mod.LOCS[kind][scheme.to_speffz(kind, letter)][0])
        m = bld_mod.memo_for(cube, buffers=cfg["buffers"])
        letters = {}
        for kind, name, own, fixes in (("edge", "edges", m.edges, m.edge_fixes), ("corner", "corners", m.corners, m.corner_fixes)):
            typed = body.get(name)
            letters[kind] = [scheme.to_speffz(kind, x) for x in _letters(str(typed))] if typed is not None else own + [x for f in fixes for x in f]
            bad = [x for x in letters[kind] if x not in bld_moves.tables(method)[kind]]
            if bad:
                raise HTTPException(422, f"{scheme.to_user(kind, bad)[0]} is on your buffer piece, which never gets a letter.")
    except (KeyError, ValueError, TypeError):
        raise HTTPException(422, "There is a letter in there that you do not use.")
    if not places:
        raise HTTPException(422, "Tap the pieces that are wrong first.")
    r = bld_mistakes.search(cube, letters["edge"], letters["corner"], method, places, _my_setups(method))
    for w in r["ways"]:
        del w["wrong"]
        w.pop("left", None)
        if w["part"] in letters:
            w["letter"], w["as"] = scheme.to_user(w["part"], [w["letter"], w["as"]])
            if w["kind"] in ("sticker", "order"):
                w["did"] = scheme.to_user(w["part"], [w["did"]])[0]
    return {"method": method, **r}


@app.get("/api/bld/commutator")
def bld_commutator(kind: str, first: str, second: str, buffer: str | None = None):
    """Commutators cycling buffer -> first -> second, named in YOUR letters. The buffer defaults to your saved one.
    A three-cycle is the same moves however the cube is held, so this works for every orientation setting."""
    from pipeline import commutator
    if kind not in ("corner", "edge"):
        raise HTTPException(422, "kind is corner or edge")
    cfg = _settings()
    scheme = bld_mod.Scheme(cfg["bld_corner_scheme"], cfg["bld_edge_scheme"])
    letters = [(buffer or cfg[f"bld_{kind}_buffer"]).upper(), first.upper(), second.upper()]
    try:
        speffz = [scheme.to_speffz(kind, x) for x in letters]
        results = commutator.find(kind, *speffz)
    except KeyError:
        raise HTTPException(422, "that letter is not in your letter scheme")
    except ValueError as e:
        raise HTTPException(422, str(e))
    names = bld_mod.piece_names()[kind]
    return {"kind": kind, "buffer": letters[0], "first": letters[1], "second": letters[2],
            "pieces": [names[x] for x in speffz], "results": results}


# ---------------- blindfolded library ----------------
def _bld_library_key() -> str:
    """All that the blindfolded library depends on."""
    cfg = _settings()
    return json.dumps([_moves_method(), *(cfg[k] for k in ("bld_corner_scheme", "bld_edge_scheme", "bld_corner_buffer", "bld_edge_buffer", "bld_setups"))], sort_keys=True)


def _bld_spot(kind: str, x: str) -> str:
    """The way cubers write a sticker: its own side first, so FU is the front of the edge UF."""
    piece, side = bld_mod.piece_names()[kind][x].replace("(", "").split(" ")[:2]
    return side + piece.replace(side, "")


def _bld_pairs(cfg: dict, kind: str, buffer: str) -> list[dict]:
    """The commutators of every pair of targets from this buffer, in your letters."""
    names, out = bld_mod.piece_names()[kind], []
    for r in bld_library.cycles(kind, buffer):
        two = [r["first"], r["second"]]
        letters = cfg["scheme"].to_user(kind, two)
        out.append({"id": r["id"], "set": kind, "kind": kind, "name": "".join(letters), "letters": letters, "pieces": [names[x].split(" ")[0] for x in two],
                    "spots": [_bld_spot(kind, x) for x in two], "direct": r["direct"], "algs": r["algs"]})
    return out


@app.get("/api/bld/library")
def bld_library_page():
    return answer("bld", bld_library_all, _bld_library_key())


def bld_library_all():
    """Every case for your buffers, in your letters: single letters, commutators, and pieces turned in place."""
    cfg, method, names = _bld_cfg(), _moves_method(), bld_mod.piece_names()
    scheme, out = cfg["scheme"], []
    at = lambda kind, x: names[kind][x].split(" ")[0]
    spot = _bld_spot
    user = lambda kind, x: scheme.to_user(kind, [x])[0]
    for kind, own in (("edge", method), ("corner", "op")) if method else ():
        mine = _my_setups(own)
        for x, row in sorted(bld_moves.tables(own)[kind].items()):
            row = {**row, **mine.get((kind, x), {})}
            out.append({"id": f"{own}-{kind}-{x}", "set": "letters", "kind": kind, "name": user(kind, x), "letters": [user(kind, x)], "pieces": [at(kind, x)], "spots": [spot(kind, x)],
                        "mine": (kind, x) in mine, "algs": [{**row, "notation": "", "length": len(row["alg"].split())}]})
    for kind in ("corner", "edge"):
        out += _bld_pairs(cfg, kind, cfg["buffers"][kind])
    for r in bld_library.turned():
        kind, two = "edge" if r["kind"] == "flip" else "corner", [r["first"], r["second"]]
        out.append({"id": r["id"], "set": "turned", "kind": kind, "name": " and ".join(at(kind, x) for x in two), "letters": scheme.to_user(kind, two),
                    "pieces": [at(kind, x) for x in two], "turn": r["kind"], "algs": r["algs"]})
    own = cfg["buffers"]["corner"]
    for r in bld_library.endings(own):              # the last corner target with UB and UL swapped: UFR and LUB only
        two = [r["first"], *r["second"]]
        letters = scheme.to_user("corner", two)
        out.append({"id": r["id"], "set": r["kind"], "kind": "corner", "name": "".join(letters), "letters": letters, "from": spot("corner", own),
                    "pieces": [at("corner", x) for x in two], "spots": [spot("corner", x) for x in two], "algs": r["algs"]})
    others = {k: [{"letter": user(k, b), "spot": spot(k, b)} for b in bld_library.ts.buffers_of(k) if at(k, b) != at(k, cfg["buffers"][k])] for k in cfg["buffers"]}
    return {"method": method, "buffers": {k: user(k, b) for k, b in cfg["buffers"].items()}, "others": others, "cases": out}


@app.get("/api/bld/pairs-from")
def bld_pairs_from(kind: str, buffer: str):
    """Every pair from another buffer than your own, for floating. ``buffer`` is one of your letters."""
    cfg = _bld_cfg()
    if kind not in cfg["buffers"]:
        raise HTTPException(422, "kind is corner or edge")
    try:
        other = cfg["scheme"].to_speffz(kind, buffer)
    except KeyError:
        raise HTTPException(422, "that letter is not in your letter scheme")
    return {"cases": [{**c, "buffer": buffer} for c in _bld_pairs(cfg, kind, other)]}


@app.get("/api/bld/states")
def bld_states():
    """What you know of the blindfolded library. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='bldalg'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if bld_library.exists(r["case_id"])}


@app.post("/api/bld/known")
def bld_known(body: dict = Body(...)):
    """Marks several blindfolded cases as known. What you already know better stays as it is."""
    return _mark_known("bldalg", body, bld_states)


@_atomic
def _own_checked(stage: str, library, case_id: str, alg: str) -> dict:
    """Adds an alg of your own to a case of the blindfolded or the fewest moves library, once the simulator has checked it."""
    text = " ".join(alg.split())
    try:
        moves = library.own(case_id, text)
    except ValueError as e:
        raise HTTPException(422, str(e))
    _ensure(f"{stage}:{case_id}")
    cur = _state_of(stage, case_id)["custom_algs"]
    known = library.case(case_id)
    if moves in [a["alg"] for a in known["algs"]] + known.get("also", []) + [library.own(case_id, x) for x in cur]:
        raise HTTPException(409, "This one is already in the list.")
    cur.append(text)
    con.execute("UPDATE case_state SET custom_algs=? WHERE stage=? AND case_id=?", (json.dumps(cur), stage, case_id))
    return {"alg": text, "moves": moves, "custom_algs": cur}


@app.get("/api/bld/swap-question")
def bld_swap_question(kind: str = "corner"):
    """A commutator lesson question: which turn swaps two of these three places? In your letters."""
    if kind not in ("corner", "edge"):
        raise HTTPException(422, "kind is corner or edge")
    cfg = _bld_cfg()
    user = lambda x: cfg["scheme"].to_user(kind, [x])[0]
    q = bld_library.question(kind, cfg["buffers"][kind], random.Random())
    return {**q, **{k: user(q[k]) for k in ("buffer", "first", "second")}, "links": {m: [user(x) for x in l] for m, l in q["links"].items()}}


# ---------------- 2x2 ----------------
def _library(event: str, load):
    """The cases of an event, with the ones you made yourself at the end."""
    return answer(event, lambda: {**(got := load()), "cases": [*got["cases"], *own_cases_api.mine(event).values()]}, own_cases_api.stamp(event))


@app.get("/api/two/cases")
def two_library():
    """Every case of the 2x2 with its algs, clue and picture."""
    return _library("two", two_cases.load)


@app.get("/api/two/states")
def two_states():
    """What you know of the 2x2. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='two'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in two_cases.by_id()}


@app.post("/api/two/known")
def two_known(body: dict = Body(...)):
    """Marks several cases as known. What you already know better stays as it is."""
    return _mark_known("two", body, two_states)


def _mark_known(stage: str, body: dict, states) -> dict:
    ids = body.get("ids") or []
    if not isinstance(ids, list):
        raise HTTPException(422, "ids: a list")
    ids = [str(i) for i in ids]
    for i in ids:
        _key(stage, i)
    have = states()
    for i in ids:
        if have.get(i, {}).get("status") not in queue.KNOWN:
            set_state(stage, i, {"status": "comfortable"})
    return states()


def _own_two(case_id: str, alg: str) -> dict:
    try:
        moves = typed_moves(alg)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if not moves or len(moves.split()) > 60 or any(m[0] in "MES" for m in moves.split()):
        raise HTTPException(422, "A 2x2 has no middle layers. Type moves like R U R'.")
    if not two_cases.check(case_id, moves):
        raise HTTPException(422, "This alg does not solve the case from any angle.")
    return _add_own("two", case_id, moves)


@_atomic
def _add_own(stage: str, case_id: str, moves: str) -> dict:
    _ensure(f"{stage}:{case_id}")
    cur = _state_of(stage, case_id)["custom_algs"]
    if moves not in cur:
        cur.append(moves)
    con.execute("UPDATE case_state SET custom_algs=? WHERE stage=? AND case_id=?", (json.dumps(cur), stage, case_id))
    return {"alg": moves, "custom_algs": cur}


@app.get("/api/two/drill")
def two_drill(case: str):
    import random
    try:
        return two_cases.drill(case, random.Random())
    except KeyError:
        raise HTTPException(404, "unknown case")


@app.get("/api/two/task")
def two_task(kind: str, case: str = "", alg: str = ""):
    """An exercise: a first side, a first layer, the top that follows, or the last turn after a CLL alg."""
    if kind not in two_tasks.KINDS:
        raise HTTPException(422, "unknown exercise")
    try:
        return two_cases.last_turn(case, alg, random.Random()) if kind == "turn" else two_tasks.make(kind, random.Random())
    except (KeyError, ValueError):
        raise HTTPException(404, "no exercise for this case")


@app.post("/api/two/task")
def two_task_check(body: dict = Body(...)):
    """Checks your first side or layer. Without moves it shows the shortest ones."""
    if body.get("kind") not in ("side", "layer", "cancel"):
        raise HTTPException(422, "unknown exercise")
    return two_tasks.check(body["kind"], _two_moves(body.get("scramble")), _two_moves(body.get("text"), False))


def _two_moves(text, needed: bool = True) -> str:
    try:
        moves = " ".join(parse_moves(_moves_only(str(text or ""))))
    except (HTTPException, ValueError):
        raise HTTPException(422, "The app cannot read these moves. Write them like R U' F2.")
    if needed and not moves:
        raise HTTPException(422, "Type a scramble first.")
    if len(moves.split()) > 200 or any(t[0] in "MESrludfb" for t in parse_moves(moves)):
        raise HTTPException(422, "A 2x2 only has turns of its six sides, and x, y and z for the whole cube.")
    return moves


@app.post("/api/two/solve")
def two_solve(body: dict = Body(...)):
    """The shortest solutions for a scramble (white on top, green in front) or for the colours of a real cube."""
    try:
        if body.get("faces"):
            faces = {k: str(v) for k, v in dict(body["faces"]).items()}
        else:
            faces = two_mod.net(f"z2 {_two_moves(body.get('scramble'))}")
        firsts = two_mod.first_faces(faces)
        for f in firsts:                                                    # what comes after this side, by name
            f["case"] = two_cases.which(two_mod._faces(two_mod.play(faces, two_cases.join(f["alg"], f["over"]))))
        return {**two_mod.solve_faces(faces), "net": faces, "faces": firsts, "case": two_cases.which(faces)}
    except two_mod.Problem as e:
        raise HTTPException(422, str(e))
    except (TypeError, ValueError):
        raise HTTPException(422, "faces: the colours of each side")


# ---------------- Pyraminx ----------------
@app.get("/api/pyra/cases")
def pyra_library():
    """Every case of the Pyraminx with its algs, clue and picture."""
    return _library("pyra", pyra_cases.load)


@app.get("/api/pyra/states")
def pyra_states():
    """What you know of the Pyraminx. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='pyra'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in pyra_cases.by_id()}


@app.post("/api/pyra/known")
def pyra_known(body: dict = Body(...)):
    """Marks several cases as known. What you already know better stays as it is."""
    return _mark_known("pyra", body, pyra_states)


def _own_pyra(case_id: str, alg: str) -> dict:
    moves = _pyra_moves(alg)
    if not pyra_mod.length(moves) or not pyra_cases.check(case_id, moves):
        raise HTTPException(422, "This alg does not solve the case from any angle.")
    return _add_own("pyra", case_id, moves)


def _pyra_moves(text, needed: bool = True) -> str:
    try:
        moves = " ".join(pyra_mod.parse(str(text or "")))
    except ValueError:
        raise HTTPException(422, "The app cannot read these moves. A Pyraminx turns with U, L, R and B, and its tips with small letters, such as R U' l.")
    if needed and not moves:
        raise HTTPException(422, "Type some moves first.")
    if len(moves.split()) > 200:
        raise HTTPException(422, "That is too long.")
    return moves


@app.get("/api/pyra/drill")
def pyra_drill(case: str):
    import random
    try:
        return pyra_cases.drill(case, random.Random())
    except KeyError:
        raise HTTPException(404, "unknown case")


@app.get("/api/pyra/task")
def pyra_task(kind: str, case: str = "", alg: str = ""):
    """An exercise: a V, a layer or a top, where the last edge goes, or the last turn after an alg."""
    if kind not in pyra_tasks.KINDS:
        raise HTTPException(422, "unknown exercise")
    try:
        return pyra_tasks.last_turn(case, alg, random.Random()) if kind == "turn" else pyra_tasks.make(kind, random.Random())
    except (KeyError, ValueError):
        raise HTTPException(404, "no exercise for this case")


@app.post("/api/pyra/task")
def pyra_task_check(body: dict = Body(...)):
    """Checks your start. Without moves it shows the shortest ones."""
    if body.get("kind") not in pyra_tasks.FIND:
        raise HTTPException(422, "unknown exercise")
    return pyra_tasks.check(body["kind"], _pyra_moves(body.get("scramble")), _pyra_moves(body.get("text"), False))


@app.post("/api/pyra/solve")
def pyra_solve(body: dict = Body(...)):
    """The shortest solutions for a scramble (green in front, yellow at the bottom) or for the colours of a real one."""
    try:
        if body.get("faces"):
            net, start = {k: str(v) for k, v in dict(body["faces"]).items()}, ""
        else:
            start = _pyra_moves(body.get("scramble"))
            net = pyra_mod.net(start)
        r = pyra_mod.solve(net)
        return {**r, "net": net, "start": start or pyra_mod.undo(f"{r['solutions'][0]} {r['tips']}"), "cases": pyra_cases.which(net),
                "ways": pyra_tasks.ways(net)}
    except pyra_mod.Problem as e:
        raise HTTPException(422, str(e))
    except (TypeError, ValueError):
        raise HTTPException(422, "faces: the colours of each side")


# ---------------- Skewb ----------------
@app.get("/api/skewb/cases")
def skewb_library():
    """Every case of the Skewb with its algs, clue and picture."""
    return _library("skewb", skewb_cases.load)


@app.get("/api/skewb/states")
def skewb_states():
    """What you know of the Skewb. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='skewb'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in skewb_cases.by_id()}


@app.post("/api/skewb/known")
def skewb_known(body: dict = Body(...)):
    """Marks several cases as known. What you already know better stays as it is."""
    return _mark_known("skewb", body, skewb_states)


def _own_skewb(case_id: str, alg: str) -> dict:
    moves = _skewb_moves(alg, "scdb")
    if not skewb_mod.length(moves, "scdb") or not skewb_cases.check(case_id, moves):
        raise HTTPException(422, "This alg does not solve the case from any angle.")
    return _add_own("skewb", case_id, moves)


def _skewb_moves(text, letters: str, needed: bool = True) -> str:
    """`letters`: "wca" for a scramble, "scdb" for everything else."""
    try:
        moves = " ".join(skewb_mod.parse(str(text or ""), letters))
    except ValueError:
        raise HTTPException(422, "The app cannot read these moves. " + ("A Skewb scramble has only R, U, L and B, such as R U' L." if letters == "wca" else "Algs use R, B, L and F for the upper corners, small letters for the lower ones, S and H, and x, y, z, such as S z' H."))
    if needed and not moves:
        raise HTTPException(422, "Type some moves first.")
    if len(moves.split()) > 200:
        raise HTTPException(422, "That is too long.")
    return moves


@app.get("/api/skewb/drill")
def skewb_drill(case: str):
    try:
        return skewb_cases.drill(case, random.Random())
    except KeyError:
        raise HTTPException(404, "unknown case")


@app.get("/api/skewb/task")
def skewb_task(kind: str):
    """An exercise: a layer to find, or what a layer leaves."""
    if kind not in skewb_tasks.KINDS:
        raise HTTPException(422, "unknown exercise")
    return skewb_tasks.make(kind, random.Random())


@app.post("/api/skewb/task")
def skewb_task_check(body: dict = Body(...)):
    """Checks your layer. Without moves it shows the shortest ones."""
    if body.get("kind") not in skewb_tasks.FIND:
        raise HTTPException(422, "unknown exercise")
    return skewb_tasks.check(body["kind"], _skewb_moves(body.get("scramble"), "wca"), _skewb_moves(body.get("text"), "scdb", False))


@app.post("/api/skewb/solve")
def skewb_solve(body: dict = Body(...)):
    """The shortest solutions for a scramble (white on top, green in front) or for the colours of a real one."""
    try:
        net = {k: str(v) for k, v in dict(body["faces"]).items()} if body.get("faces") else skewb_mod.net(_skewb_moves(body.get("scramble"), "wca"))
        return {**skewb_tasks.solve(net), "net": net, "cases": skewb_cases.which(net), "ways": skewb_tasks.ways(net)}
    except skewb_mod.Problem as e:
        raise HTTPException(422, str(e))
    except (TypeError, ValueError):
        raise HTTPException(422, "faces: the colours of each side")


# ---------------- Megaminx ----------------
@app.get("/api/mega/cases")
def mega_library():
    """Every case of the Megaminx with its algs and clue."""
    return _library("mega", mega_cases.load)


@app.get("/api/mega/states")
def mega_states():
    """What you know of the Megaminx. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='mega'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in mega_cases.by_id()}


def bigbld_states():
    """What you know of the wings and centres, with the buffers you use now. The 4x4 and the 5x5 share them."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='bigbld'").fetchall()
    mine = bigbld_router.mine() if rows else ()
    return {r["case_id"]: row_to_state(r) for r in rows if r["case_id"] in mine}


@app.post("/api/mega/known")
def mega_known(body: dict = Body(...)):
    """Marks several cases as known. What you already know better stays as it is."""
    return _mark_known("mega", body, mega_states)


def _mega_moves(text) -> str:
    try:
        moves = " ".join(mega_mod.parse(str(text or "")))
    except ValueError:
        raise HTTPException(422, "The app cannot read these moves. Use the sides U, R, F, L, BR and BL, with ' for back and 2 for two fifths, such as R U2' R'.")
    if not moves:
        raise HTTPException(422, "Type some moves first.")
    if len(moves.split()) > 200:
        raise HTTPException(422, "That is too long.")
    return moves


def _own_mega(case_id: str, alg: str) -> dict:
    moves = _mega_moves(alg)
    if "y" in moves:
        raise HTTPException(422, "Write the alg without y. The app turns the top for you when you hold it another way.")
    if not mega_mod.length(moves) or not mega_cases.check(case_id, moves):
        raise HTTPException(422, "This alg does not solve the case from any angle.")
    return _add_own("mega", case_id, moves)


@app.get("/api/mega/drill")
def mega_drill(case: str):
    try:
        return mega_cases.drill(case, random.Random())
    except KeyError:
        raise HTTPException(404, "unknown case")


@app.get("/api/mega/task")
def mega_task():
    """An exercise: a pair to put in, as it lies on the puzzle."""
    c = random.choice([c for c in mega_cases.load()["cases"] if c["set"] == "pair"])
    return {"case": c["id"], **mega_cases.pair_task(c["id"], random.Random())}


@app.post("/api/mega/task")
def mega_task_check(body: dict = Body(...)):
    """Checks your way to put the pair in. Any way that leaves everything below the top solved is right."""
    if body.get("case") not in mega_cases.by_id():
        raise HTTPException(404, "unknown case")
    return mega_cases.judge_pair(_mega_moves(body.get("setup")), _mega_moves(body.get("text")))


# ---------------- Square-1 ----------------
@app.get("/api/sq/cases")
def sq_library():
    """Every case of the Square-1 with its algs and clue."""
    return _library("sq", sq1_cases.load)


@app.get("/api/sq/states")
def sq_states():
    """What you know of the Square-1. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='sq'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in sq1_cases.by_id()}


@app.post("/api/sq/known")
def sq_known(body: dict = Body(...)):
    """Marks several cases as known. What you already know better stays as it is."""
    return _mark_known("sq", body, sq_states)


def _sq_moves(text) -> str:
    text = str(text or "")
    if len(text) > 2000:
        raise HTTPException(422, "That is too long.")
    try:
        moves = sq1_mod.clean(text)
    except ValueError:
        raise HTTPException(422, "The app cannot read these moves. Write the turn of the top, a comma, the turn of the bottom, and / for a slice, such as 1,0 / 3,0 / -1,0.")
    if not moves:
        raise HTTPException(422, "Type some moves first.")
    return moves


def _own_sq(case_id: str, alg: str) -> dict:
    moves = _sq_moves(alg)
    fit = sq1_cases.check(case_id, moves) if "/" in moves else None
    if not fit:
        raise HTTPException(422, "This alg does not solve the case from any angle.")
    return _add_own("sq", case_id, fit["alg"])         # with its first and last small turn, as the page shows it


@app.get("/api/sq/drill")
def sq_drill(case: str):
    try:
        return sq1_cases.drill(case, random.Random())
    except KeyError:
        raise HTTPException(404, "unknown case")


@app.get("/api/sq/task")
def sq_task(kind: str = "cs"):
    """An exercise: a step of a solve to do your own way."""
    if kind not in ("cs", "co", "eo"):
        raise HTTPException(404, "unknown exercise")
    c = random.choice([c for c in sq1_cases.load()["cases"] if c["set"] == kind])
    return sq1_cases.task(c["id"], random.Random())


@app.post("/api/sq/task")
def sq_task_check(body: dict = Body(...)):
    """Checks your way to do the step. What comes later in a solve may be open."""
    c = sq1_cases.by_id().get(str(body.get("case")))
    if not c:
        raise HTTPException(404, "unknown case")
    setup, text = _sq_moves(body.get("setup")), _sq_moves(body.get("text"))
    try:
        return sq1_cases.judge(c["set"], setup, text)
    except ValueError:
        raise HTTPException(422, "A corner is in the way of one of the slices. Turn the layers so that the cut is free on both of them.")


# ---------------- 4x4 to 7x7 ----------------
BIG_TIMER = {f"{n}x{n}": n for n in big_cases.EVENTS.values()}


def big_states(event: str) -> dict:
    """What you know of this cube. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage=?", (event,)).fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in big_cases.by_id(event)}


def _big_moves(text, n: int, needed: bool = True, most: int = 250) -> str:
    if len(str(text or "")) > 8 * most:
        raise HTTPException(422, "That is too long.")
    try:
        moves = " ".join(nxn.parse(str(text or ""), n))
    except nxn.Problem as e:
        raise HTTPException(422, f"{e}. Write moves like R, Rw (two layers), 3Rw (three layers) or 2R (only the second layer).")
    if needed and not moves:
        raise HTTPException(422, "Type some moves first.")
    if len(moves.split()) > most:
        raise HTTPException(422, "That is too long.")
    return moves


def _own_big(event: str, case_id: str, alg: str) -> dict:
    n = big_cases.EVENTS[event]
    moves = _big_moves(alg, n)
    if not nxn.length(moves, n) or not big_cases.check(event, case_id, moves):
        raise HTTPException(422, "This alg does not solve the case from any angle.")
    return _add_own(event, case_id, moves)


def _big_task_check(event: str, body: dict) -> dict:
    n, kind = big_cases.EVENTS[event], body.get("kind")
    if kind not in big_tasks.TYPED or kind not in big_tasks.KINDS[event]:
        raise HTTPException(422, "unknown exercise")
    setup, text = _big_moves(body.get("setup"), n, most=1500), _big_moves(body.get("text"), n, False)      # the setup grows when you go on from your own position
    if body.get("finish") and kind == "last":
        try:
            return big_tasks.finish(event, setup, text)
        except nxn.Problem as e:
            raise HTTPException(422, f"{e}.")
    return big_tasks.check(event, kind, setup, text)


def _big_find(event: str, body: dict) -> dict:
    """The case for what you see: the last two centres, the last two edges, or the last layer."""
    n = big_cases.EVENTS[event]
    try:
        if body.get("what") == "centres":
            return big_tasks.find_centres(n, [int(x) for x in body.get("front") or []], [int(x) for x in body.get("top") or []])
        if body.get("what") == "edges" and n in (5, 7):
            return big_tasks.find_edges(n, list(body.get("front") or []), list(body.get("back") or []))
        if body.get("what") == "top" and n in (4, 6):
            return {"found": big_tasks.find_top(n, str(body.get("row", "")))}
    except nxn.Problem as e:
        raise HTTPException(422, str(e))
    except (TypeError, ValueError, OverflowError):
        pass
    raise HTTPException(422, "unknown search")


def _big_routes(event: str) -> None:
    """The same addresses for each of the four cubes as for every other event."""
    n = big_cases.EVENTS[event]

    @app.get(f"/api/{event}/cases")
    def library():
        return _library(event, lambda: {"cases": big_cases.load()[event]})

    @app.get(f"/api/{event}/states")
    def states():
        return big_states(event)

    @app.post(f"/api/{event}/known")
    def known(body: dict = Body(...)):
        return _mark_known(event, body, lambda: big_states(event))

    @app.get(f"/api/{event}/drill")
    def drill(case: str):
        if case not in big_cases.by_id(event):
            raise HTTPException(404, "unknown case")
        return big_cases.drill(event, case, random.Random())

    @app.get(f"/api/{event}/task")
    def task(kind: str):
        if kind not in big_tasks.KINDS[event]:
            raise HTTPException(422, "unknown exercise")
        return big_tasks.make(event, kind, random.Random())

    @app.post(f"/api/{event}/task")
    def task_check(body: dict = Body(...)):
        return _big_task_check(event, body)

    @app.post(f"/api/{event}/find")
    def find(body: dict = Body(...)):
        return _big_find(event, body)


for _event in big_cases.EVENTS:
    _big_routes(_event)


@app.get("/api/oh/cases")
def oh_library():
    """The one-handed cases. Names and clues are those of the 3x3, and every case has algs for either hand."""
    return answer("oh", lambda: {"cases": oh_cases.library()})


@app.get("/api/oh/states")
def oh_states():
    """What you know one-handed. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='oh'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in oh_cases.by_id()}


@app.post("/api/oh/known")
def oh_known(body: dict = Body(...)):
    return _mark_known("oh", body, oh_states)


def _oh_moves(text, needed: bool = True) -> str:
    if len(str(text or "")) > 500:
        raise HTTPException(422, "That is too long.")
    try:
        moves = typed_moves(str(text or ""))
    except ValueError as e:
        raise HTTPException(422, str(e))
    if needed and not moves:
        raise HTTPException(422, "Type some moves first.")
    return moves


def _own_oh(case_id: str, alg: str, hand=None) -> dict:
    moves = _oh_moves(alg)
    fits = None if all(t[0] in "xyz" for t in moves.split()) else oh_cases.check(case_id, moves)
    if not fits:
        raise HTTPException(422, "This alg does not solve the case.")
    if hand and _oh_hand(hand) not in fits:                       # a pair for the slot on the other side would never show up here
        raise HTTPException(422, f"This alg fills the other slot. With the cube in the {hand} hand it is the one at the front {'right' if hand == 'left' else 'left'}.")
    return _add_own("oh", case_id, moves)


def _oh_hand(hand) -> str:
    if hand not in oh_cases.HANDS:
        raise HTTPException(422, "hand: left or right")
    return hand


@app.get("/api/oh/drill")
def oh_drill(case: str, hand: str = "left"):
    if case not in oh_cases.by_id():
        raise HTTPException(404, "unknown case")
    return oh_cases.drill(case, _oh_hand(hand), random.Random())


@app.get("/api/oh/task")
def oh_task(kind: str, hand: str = "left"):
    if kind == "cross":
        return {**oh_cross.make(random.Random()), "hand": _oh_hand(hand)}
    if kind not in oh_cases.KINDS:
        raise HTTPException(422, "unknown exercise")
    return oh_cases.make(kind, _oh_hand(hand), random.Random())


@app.post("/api/oh/task")
def oh_task_check(body: dict = Body(...)):
    """Your moves for a pair. Without moves it only lists the good ways."""
    kind, case = body.get("kind"), str(body.get("case"))
    if kind == "cross":
        return oh_cross.judge(_oh_hand(body.get("hand")), _oh_moves(body.get("setup")), _oh_moves(body.get("text"), False))
    if kind not in oh_cases.KINDS or not case.startswith("f2l-") or case not in oh_cases.by_id():
        raise HTTPException(422, "unknown exercise")
    return oh_cases.judge(kind, _oh_hand(body.get("hand")), case, _oh_moves(body.get("text"), False))


def _fmc_scramble(body: dict) -> str:
    scramble = _moves_only(str(body.get("scramble", "")).strip())
    if not scramble:
        raise HTTPException(422, "a scramble")
    return scramble


def _fmc_text(body: dict, key: str, most: int = 20000) -> str:
    text = str(body.get(key, ""))
    if len(text) > most:
        raise HTTPException(422, "that is too long")
    return text


@app.get("/api/fmc/library")
def fmc_library_all():
    """Every case of the fewest moves library with its algs, picture and marks."""
    return answer("fmclib", lambda: {"cases": fmc_library.cases()})


@app.get("/api/fmc/states")
def fmc_states():
    """What you know of the fewest moves library. A case that is not listed was never touched."""
    rows = con.execute("SELECT * FROM case_state WHERE stage='fmcalg'").fetchall()
    return {r["case_id"]: _with_slots(row_to_state(r)) for r in rows if r["case_id"] in fmc_library.by_id()}


@app.post("/api/fmc/known")
def fmc_known(body: dict = Body(...)):
    return _mark_known("fmcalg", body, fmc_states)


def _fmc_found(find, text: str) -> dict:
    try:
        return {"algs": find(text.replace(",", " ").split())}
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.get("/api/fmc/edges")
def fmc_edges(bad: str = ""):
    """The shortest ways to turn these edges the right way."""
    return _fmc_found(fmc_library.for_edges, bad)


@app.get("/api/fmc/cycle")
def fmc_cycle(places: str):
    """Algs for three pieces: the first goes to the second place, that one to the third, and that one to the first."""
    return _fmc_found(fmc_library.for_cycle, places)


@app.get("/api/fmc/task")
def fmc_task(kind: str):
    from pipeline import randstate
    if kind not in fmc_tasks.KINDS:
        raise HTTPException(422, "unknown exercise")
    return fmc_tasks.make(kind, random.Random(), randstate.ready())


@app.post("/api/fmc/task")
def fmc_task_check(body: dict = Body(...)):
    """Checks what you found. Without an answer it shows the best ways."""
    if body.get("kind") not in fmc_tasks.KINDS or body["kind"] in fmc_tasks.LOOKS:
        raise HTTPException(422, "unknown exercise")
    extra = {k: _fmc_text(body, k, 2000) for k in ("skeleton", "answer")}
    try:
        return fmc_tasks.check(body["kind"], _fmc_scramble(body), _fmc_text(body, "text", 2000), extra)
    except fmc_mod.Unreadable as e:
        raise HTTPException(422, str(e))


@app.get("/api/fmc/scramble")
def fmc_scramble():
    import random
    from pipeline import randstate
    return fmc_mod.scramble(random.Random(), randstate.ready())


@app.post("/api/fmc/draft")
def fmc_draft(body: dict = Body(...)):
    """What every line of a draft does to the cube, and the solution it adds up to."""
    return fmc_mod.draft(_fmc_scramble(body), _fmc_text(body, "draft").split("\n")[:300])


@app.post("/api/fmc/check")
def fmc_check(body: dict = Body(...)):
    return fmc_mod.check(_fmc_scramble(body), _fmc_text(body, "solution", 2000))


@app.post("/api/fmc/insertions")
def fmc_insertions(body: dict = Body(...)):
    try:
        return fmc_mod.insertions(_fmc_scramble(body), _fmc_text(body, "skeleton", 2000))
    except fmc_mod.Unreadable as e:
        return {"why": str(e), "left": ""}


@app.post("/api/fmc/review")
def fmc_review(body: dict = Body(...)):
    """What else the scramble had: short 2x2x2 blocks, short EOs, and a whole solution by the computer."""
    s = _fmc_scramble(body)
    return {"blocks": fmc_mod.blocks(s)[:8], "starts": fmc_mod.starts(s), "chain": fmc_mod.chain(s)}


@app.post("/api/fmc/steps")
def fmc_steps(body: dict = Body(...)):
    """The steps of a finished attempt, each with the shortest ways there were for it."""
    try:
        return fmc_look.steps(_fmc_scramble(body), _fmc_text(body, "draft").split("\n")[:300], _fmc_text(body, "solution", 2000))
    except fmc_mod.Unreadable:
        return {"own": False, "rows": []}


@app.post("/api/fmc/onward")
def fmc_onward(body: dict = Body(...)):
    """The shortest solution the app finds from one point of a draft."""
    try:
        return fmc_look.onward(_fmc_scramble(body), _fmc_text(body, "normal", 2000), _fmc_text(body, "inverse", 2000))
    except fmc_mod.Unreadable as e:
        raise HTTPException(422, str(e)) from e


@app.get("/api/fmc/current")
def fmc_current():
    r = con.execute("SELECT value FROM settings WHERE key='fmc_current'").fetchone()
    return json.loads(r["value"]) if r else {}


@app.put("/api/fmc/current")
def fmc_keep(body: dict = Body(...)):
    """The attempt you are in the middle of. An empty one clears it."""
    text = json.dumps(body)
    if len(text) > 25000:
        raise HTTPException(422, "that is too long")
    with con:
        con.execute("DELETE FROM settings WHERE key='fmc_current'")
        if body:
            con.execute("INSERT INTO settings(key,value) VALUES('fmc_current',?)", (text,))
    return {"ok": True}


def _fmc_results() -> dict:
    """Every attempt, latest first; best single, the mean of the last three and the best mean of three in a row."""
    rows = con.execute("SELECT id,scramble,time_ms,penalty,extra,ts FROM solves WHERE event='fmc' ORDER BY id").fetchall()
    all_ = []
    for r in rows:
        x = json.loads(r["extra"])
        all_.append({"id": r["id"], "scramble": r["scramble"], "time_ms": r["time_ms"], "ts": r["ts"], "clock": bool(x.get("clock")),
                     "solution": x.get("solution", ""), "draft": x.get("draft", ""), "moves": None if r["penalty"] == "DNF" else x.get("moves")})
    n = [a["moves"] for a in all_]
    means = [round(sum(t) / 3, 2) for t in (n[i:i + 3] for i in range(len(n) - 2)) if None not in t]
    last = n[-3:]
    return {"attempts": all_[::-1], "best": min((x for x in n if x is not None), default=None),
            "mean": round(sum(last) / 3, 2) if len(last) == 3 and None not in last else None, "best_mean": min(means, default=None)}


@app.get("/api/fmc/attempts")
def fmc_attempts():
    return _fmc_results()


@app.post("/api/fmc/attempts")
def fmc_hand_in(body: dict = Body(...)):
    """Checks a solution the way a judge does and keeps it, solved or not."""
    scramble, solution, draft = _fmc_scramble(body), _fmc_text(body, "solution", 2000), _fmc_text(body, "draft")
    spent = _number(body.get("time_ms") or 0, "time_ms")
    r = fmc_mod.check(scramble, solution)
    extra = {"moves": r["moves"], "solution": solution, "draft": draft, "clock": bool(body.get("clock"))}
    with con:
        cur = con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES('fmc','main',?,?,?,'[]',?,?)",
                          (scramble, spent, "" if r["ok"] else "DNF", json.dumps(extra), _now().isoformat()))
    results = _fmc_results()
    return {"id": cur.lastrowid, **r, **{k: results[k] for k in ("best", "mean", "best_mean")}}


# ---------------- the beginner route ----------------
@app.post("/api/beginner/walk")
def beginner_walk(body: dict = Body(...)):
    """Every step to solve a cube the beginner's way: from a ``scramble``, or from the ``faces`` of your own cube."""
    faces, gentle = body.get("faces"), bool(body.get("gentle"))
    if faces is not None:
        if not beginner.valid_faces(faces):
            raise HTTPException(422, "six faces with nine colours each, yellow on top and green in front")
        if wrong := beginner.problem(faces):
            return wrong
        cube = beginner.from_faces(faces)
    else:
        moves = str(body.get("scramble", "")).strip()
        if not moves:
            raise HTTPException(422, "a scramble or the faces of a cube")
        cube = Cube.solved().apply(_moves_only(moves)).held()
    try:
        steps = beginner.walk(cube, gentle)
    except beginner.Stuck as e:
        return {"problem": str(e), "marks": []}
    return {"setup": beginner.setup_for(cube, steps), "steps": steps}


@app.get("/api/beginner/practice")
def beginner_practice(stage: str, gentle: bool = False):
    if stage not in beginner.STAGES:
        raise HTTPException(404, "unknown stage")
    return beginner.practice(stage, gentle)


# ---------------- timer tools ----------------
def _moves_only(text: str) -> str:
    text = straight(text)
    if len(text) > 600 or re.sub(r"(?:[RLUDFBrludfb]w?|[MESxyz])(2'|2|')?|\s", "", text):
        raise HTTPException(422, "not a scramble")
    return text


@app.get("/api/tools/draw")
def draw(scramble: str, top: str = "W"):
    """The scrambled cube as a net. ``top`` W = WCA hold (white up, green front); Y = yellow up (cross and case drills);
    BLD = turned back to your memo orientation, since 3BLD scrambles end up rotating the cube."""
    if top == "BLD":
        cfg = _bld_cfg()
        return bld_mod.bld_cube(_moves_only(scramble), cfg["top"], cfg["front"]).net()
    base = Cube.solved().apply("z2") if top == "W" else Cube.solved()
    return base.apply(_moves_only(scramble)).net()


@app.get("/api/tools/net")
def tool_net(event: str, scramble: str):
    """The colours of a scrambled 2x2, Pyraminx or Skewb, for the picture under the timer. Nothing is solved here."""
    some = scramble.strip()                                                  # without moves it is the solved puzzle
    if event == "2x2":
        return two_mod.net(f"z2 {_two_moves(scramble) if some else ''}")
    if event == "pyra":
        return pyra_mod.net(_pyra_moves(scramble) if some else "")
    if event == "skewb":
        return skewb_mod.net(_skewb_moves(scramble, "wca") if some else "")
    raise HTTPException(404, "no picture for this event")


def _cross_frame(scramble: str, color: str, held: str) -> tuple[dict, str]:
    moves = _moves_only(scramble)
    try:
        frame = cross_colours.frame(color, held)
        return frame, cross_colours.renamed(moves, frame)
    except (ValueError, KeyError):
        raise HTTPException(422, "color is one of the six colours, held is W or Y, and the scramble turns sides only")


@app.get("/api/tools/cross")
def cross_for(scramble: str, color: str = "white", held: str = "W"):
    """The shortest crosses of one colour, and how many moves each of the six colours needs. ``held``: which side is on top while
    you scramble, W for a normal scramble and Y for the drills."""
    frame, moves = _cross_frame(scramble, color, held)
    try:
        return {"length": cross_length(moves), "solutions": cross_solutions(moves, "D", 6), "hold": frame["hold"],
                "all": {c: cross_length(_cross_frame(scramble, c, held)[1]) for c in cross_colours.COLOURS}}
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.get("/api/tools/pairs")
def pairs_for(scramble: str, color: str = "white", held: str = "W", slot: str | None = None):
    """Shortest ways to finish the cross and one pair. ``held`` as above. The answer says how to hold the cube for the moves shown."""
    from pipeline import xcross
    if slot and slot not in ("FR", "FL", "BL", "BR"):
        raise HTTPException(422, "slot is FR, FL, BL or BR")
    frame, moves = _cross_frame(scramble, color, held)
    cube = Cube.solved().apply(moves)
    found = [{**xcross.solve(cube, s, "D", limit=3), "colours": frame["slots"][s]} for s in ([slot] if slot else ["FR", "FL", "BL", "BR"])]
    return {"slots": sorted(found, key=lambda r: (r["length"] is None, r["length"])), "hold": frame["hold"]}


# ---------------- timer tools end ----------------


@app.get("/api/bld/memo")
def bld_memo(scramble: str, method: str | None = None):
    """Memo in YOUR letters, using your saved buffers/scheme/orientation (or a named preset's buffers)."""
    cfg = _bld_cfg(method)
    try:
        cube = bld_mod.bld_cube(_moves_only(scramble), cfg["top"], cfg["front"])
        m = bld_mod.memo_for(cube, cfg["top"], cfg["front"], buffers=cfg["buffers"])
    except (ValueError, KeyError) as e:
        raise HTTPException(422, f"bad scramble or orientation: {e}")
    d = cfg["scheme"].memo_to_user(m)
    d["corner_pairs"], d["edge_pairs"] = _pairs_of(d["corners"]), _pairs_of(d["edges"])
    d["floats"] = _bld_floats(cube, cfg)
    s = _settings()
    d["scheme"] = {"name": "custom" if not method else method, "label": f"corners {s['bld_corner_buffer']} · edges {s['bld_edge_buffer']}" if not method else bld_mod.PRESETS[method]["name"],
                   "method": method or "custom", "top": cfg["top"], "front": cfg["front"],
                   "corner_buffer": s["bld_corner_buffer"] if not method else cfg["scheme"].to_user("corner", [cfg["buffers"]["corner"]])[0],
                   "edge_buffer": s["bld_edge_buffer"] if not method else cfg["scheme"].to_user("edge", [cfg["buffers"]["edge"]])[0]}
    return d


def _letters(s: str) -> list[str]:
    return [ch for ch in s.upper() if "A" <= ch <= "Z"]


@app.post("/api/bld/check")
def bld_check(body: dict = Body(...)):
    cfg = _bld_cfg(body.get("method"))
    scramble = _moves_only(str(body.get("scramble", "")))
    if not scramble.strip():
        raise HTTPException(422, "a scramble")
    m = bld_mod.memo_for(bld_mod.bld_cube(scramble, cfg["top"], cfg["front"]), cfg["top"], cfg["front"], buffers=cfg["buffers"])
    u = cfg["scheme"].memo_to_user(m)
    out = {}
    cube = bld_mod.bld_cube(scramble, cfg["top"], cfg["front"])
    for kind, want in (("corners", u["corners"]), ("edges", u["edges"])):
        got, one = _letters(str(body.get(kind, ""))), kind[:-1]
        letters = cfg["scheme"].corners if one == "corner" else cfg["scheme"].edges
        def follow(memo):                  # where this memo leaves the pieces; a letter that does not exist is just wrong
            usable = next((i for i, x in enumerate(memo) if x not in letters), len(memo))
            done = bld_mod.trace(cube, one, [cfg["scheme"].to_speffz(one, x) for x in memo[:usable]], cfg["buffers"], cfg["top"], cfg["front"])
            if done["wrong"] is None and usable < len(memo):
                done["wrong"] = usable
            return done
        mine, ref = follow(got), follow(want)
        # any cycle break is fine: all solved, or only what the memo lists apart (twists, flips) is left
        ok = got == want or (mine["wrong"] is None and (mine["state"] == "done" or (mine["state"], mine["next"]) == (ref["state"], ref["next"])))
        bad = None if ok else (mine["wrong"] if mine["wrong"] is not None else len(got))
        out[kind] = {"correct": ok, "first_error": bad, "expected": want, "given": got}
    out["twists_flips"] = {"corner_twists": u["corner_twists"], "edge_flips": u["edge_flips"], "parity": m.parity}
    out["all_correct"] = out["corners"]["correct"] and out["edges"]["correct"]
    return out


@app.post("/api/bld/trace")
def bld_trace(body: dict = Body(...)):
    """Is each letter typed so far right, and what may come next? Any piece may start a new cycle."""
    kind = body.get("kind")
    if kind not in ("corner", "edge"):
        raise HTTPException(422, "kind is corner or edge")
    cfg = _bld_cfg(body.get("method"))
    scheme = cfg["scheme"]
    mine = scheme.corners if kind == "corner" else scheme.edges
    given = [x for x in _letters(str(body.get("letters", ""))) if x in mine]
    cube = bld_mod.bld_cube(_moves_only(str(body.get("scramble", ""))), cfg["top"], cfg["front"])
    r = bld_mod.trace(cube, kind, [scheme.to_speffz(kind, x) for x in given], cfg["buffers"], cfg["top"], cfg["front"])
    right = [scheme.to_speffz(kind, x) for x in given[:r["wrong"]]]
    out = {**r, "next": sorted(scheme.to_user(kind, r["next"])), "given": given,
           "turned": [scheme.to_user(kind, g) for g in bld_course.turned(cube, kind, cfg["buffers"], cfg["top"], cfg["front"], right)]}
    if r["state"] == "follow":             # you read the next letter off the last place you wrote down
        out["look"] = bld_course.look_at(cube, kind, right[-1] if right else cfg["buffers"][kind])
        out["look"]["look"] = scheme.to_user(kind, [out["look"]["look"]])[0]
    return out


@app.get("/api/bld/exercise")
def bld_exercise(task: str, example: bool = False):
    """A cube with exactly what one lesson of the course is about, and the reason for every letter of its memo."""
    import random
    from pipeline import randstate
    if task not in bld_course.TASKS:
        raise HTTPException(422, "no such exercise")
    cfg, kind = _bld_cfg(), task.split("-")[0]
    hold = (cfg["top"], cfg["front"])
    if randstate.ready():
        cube = bld_course.build(task, cfg["buffers"], *hold, random.Random(), example)
        scr = randstate.scramble_for(bld_course.facelets(cube))
    else:
        try:
            scr = conditioned(bld_course.conditions(task), *hold, cfg["buffers"])["scramble"]
        except ValueError as e:
            raise HTTPException(422, str(e))
        cube = bld_mod.bld_cube(scr, *hold)
    mine = lambda x: x and cfg["scheme"].to_user(kind, [x])[0]
    steps = [{**s, "letter": mine(s["letter"]), "look": mine(s["look"])} for s in bld_course.walk(cube, kind, cfg["buffers"], *hold)]
    out = {"kind": kind, "scramble": scr, "net": cube.net(), "walk": steps}
    if example:
        out["pieces"] = bld_course.pieces(cube, kind, cfg["buffers"], *hold)
        for place in (p for f in out["pieces"]["frames"] for p in f):
            place["letters"], place["to"] = cfg["scheme"].to_user(kind, place["letters"]), mine(place["to"])
    return out


def _bld_floats(cube, cfg: dict) -> list[dict]:
    """The cycles of a memo that cost less from another buffer with 3-style algs, in your letters."""
    place = bld_mod.LOCS
    others = {k: [b for b in bld_library.ts.buffers_of(k) if place[k][b][0] != place[k][own][0]] for k, own in cfg["buffers"].items()}
    user = lambda kind, xs: cfg["scheme"].to_user(kind, xs)
    return [{"kind": f["kind"], "buffer": user(f["kind"], [f["buffer"]])[0], "spot": _bld_spot(f["kind"], f["buffer"]),
             "letters": user(f["kind"], f["letters"]), "instead": user(f["kind"], f["instead"])}
            for f in bld_mod.floats(cube, cfg["buffers"], others, cfg["top"], cfg["front"])]


@app.get("/api/bld/float-exercise")
def bld_float_exercise(kind: str = "edge"):
    """A scrambled cube on which floating saves two letters, and the letters both ways."""
    if kind not in ("corner", "edge"):
        raise HTTPException(422, "kind is corner or edge")
    from pipeline import openings
    cfg, rng = _bld_cfg(), random.Random()
    for n in range(600):                                                # about one scramble in ten will do, and short cycles are the better exercise
        scr = openings.scramble(rng)
        cube = bld_mod.bld_cube(scr, cfg["top"], cfg["front"])
        found = next((f for f in _bld_floats(cube, cfg) if f["kind"] == kind and (n > 200 or len(f["letters"]) < 5)), None)
        if found:
            return {**found, "scramble": scr, "net": cube.net()}
    raise HTTPException(503, "No cube was found. Try again.")


@app.get("/api/bld/recall")
def bld_recall_set(size: str = "4"):
    """Letters to memorise, in your own lettering."""
    import random
    if size != "whole" and size not in map(str, bld_recall.SIZES):
        raise HTTPException(422, "no such size")
    cfg = _bld_cfg()
    parts = bld_recall.build(size if size == "whole" else int(size), cfg["buffers"], cfg["top"], cfg["front"], random.Random())
    return {"parts": [{"kind": p["kind"], "pairs": bld_recall.pairs(cfg["scheme"].to_user(p["kind"], p["letters"]))} for p in parts]}


@app.post("/api/bld/recall")
def bld_recall_check(body: dict = Body(...)):
    want, got = body.get("want"), body.get("got", [])
    if not all(isinstance(x, list) and len(x) <= 40 and all(isinstance(p, str) for p in x) for x in (want, got)):
        raise HTTPException(422, "want and got are lists of letter pairs")
    return bld_recall.compare(want, got)


@app.get("/api/bld/pairs/due")
def bld_due(new: int = 8, kind: str = "edges"):
    import random as _r
    now = _now().isoformat()
    due = [r["case_id"] for r in con.execute("SELECT case_id FROM case_state WHERE stage='bld' AND due<=? AND status!='suspended' ORDER BY due", (now,))]
    seen = {r["case_id"] for r in con.execute("SELECT case_id FROM case_state WHERE stage='bld'")}
    cfg = _settings()
    alpha = cfg["bld_edge_scheme" if kind == "edges" else "bld_corner_scheme"]
    pool = [a + b for a in alpha for b in alpha if a != b and a + b not in seen]
    letters = {*cfg["bld_edge_scheme"], *cfg["bld_corner_scheme"]}
    due = [p for p in due if set(p) <= letters][:30]     # pairs of a lettering you gave up wait until you use it again
    _r.shuffle(pool)
    ids = due + pool[:new]
    words = {**colpi.defaults(), **bld_words()}
    return [{"pair": i, "word": words.get(i, ""), "due": i in due} for i in ids]


_PAIR = re.compile(r"[A-Z]{2}")


def _save_word(pair: str, word: str) -> None:
    con.execute("INSERT INTO bld_words(pair,word) VALUES(?,?) ON CONFLICT(pair) DO UPDATE SET word=excluded.word", (pair, word.strip()[:120]))


@app.get("/api/bld/words.csv")
def bld_words_csv():
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(["pair", "word"])
    w.writerows((r["pair"], r["word"]) for r in con.execute("SELECT * FROM bld_words WHERE word!='' ORDER BY pair"))
    return Response(out.getvalue(), media_type="text/csv", headers={"content-disposition": "attachment; filename=letter-pairs.csv"})


def _read_words(text: str) -> list[tuple[str, list[str]]]:
    """(pair, words) from the shapes these lists come in: rows of pair,word; a grid with the second letter across the
    top and the first down the side; or tab-separated flashcard rows with the words split by <br>."""
    text = text.lstrip("\ufeff")
    if "\t" in text:
        rows = [line.split("\t") for line in text.splitlines()]
    else:
        rows = list(csv.reader(io.StringIO(text)))
    rows = [[c.strip() for c in r] for r in rows if any(c.strip() for c in r)]
    if not rows:
        return []
    columns = [c for c in rows[0][1:] if c]
    if len(columns) > 1 and all(len(c) == 1 for c in columns):          # a letter across the top of each column
        found = [((r[0] + col).upper(), [word]) for r in rows[1:] for col, word in zip(rows[0][1:], r[1:]) if col and word]
    else:
        if rows[0][0].lower() in ("pair", "letter pair", "lp", "letters"):
            rows = rows[1:]
        found = []
        for r in rows:
            cells = [x for x in r[1:] if x]
            several = any("<br>" in x for x in cells)
            words = [html.unescape(w).strip() for x in cells for w in x.split("<br>")] if several else [", ".join(cells)]
            found.append((r[0].upper(), list(dict.fromkeys(w for w in words if w))))
    return found


@app.post("/api/bld/words/import")
def bld_words_import(body: dict = Body(...)):
    """Import a word list. Words you already have are kept unless ``replace``; where a list offers several words for a
    pair they are all kept as ideas and the first one fills the pair."""
    text = str(body.get("text", ""))
    if len(text) > 2_000_000:
        raise HTTPException(422, "that file is too large for a letter-pair list")
    have = {r["pair"] for r in con.execute("SELECT pair FROM bld_words WHERE word!=''")}
    added = kept = skipped = 0
    with con:
        for pair, words in _read_words(text):
            if not _PAIR.fullmatch(pair) or not words:
                skipped += 1
                continue
            if len(words) > 1:
                con.execute("INSERT INTO bld_ideas(pair,words) VALUES(?,?) ON CONFLICT(pair) DO UPDATE SET words=excluded.words", (pair, json.dumps(words[:12])))
            if pair in have and not body.get("replace"):
                kept += 1
            else:
                _save_word(pair, words[0])
                added += 1
    return {"added": added, "kept": kept, "skipped": skipped}


@app.get("/api/bld/ideas/{pair}")
def bld_ideas(pair: str):
    row = con.execute("SELECT words FROM bld_ideas WHERE pair=?", (pair,)).fetchone()
    return json.loads(row["words"]) if row else []


@app.get("/api/bld/options")
def bld_options(pairs: str = ""):
    """What to call these pairs: your own word, and the ideas that came with an imported list."""
    out, given = {}, colpi.defaults()
    ideas_of = lambda p: [*bld_ideas(p), *([given[p]] if p in given else [])]
    for pair in [p for p in pairs.split(",") if _PAIR.fullmatch(p)][:40]:
        row = con.execute("SELECT word FROM bld_words WHERE pair=?", (pair,)).fetchone()
        mine = row["word"] if row else ""
        out[pair] = {"mine": mine, "ideas": [w for w in dict.fromkeys(ideas_of(pair)) if w != mine]}
    return out


@app.put("/api/bld/word/{pair}")
def bld_word(pair: str, body: dict = Body(...)):
    if not _PAIR.fullmatch(pair):
        raise HTTPException(422, "a letter pair is two capital letters")
    _save_word(pair, str(body.get("word", "")))
    con.commit()
    return {"pair": pair, "word": body.get("word", "")}


@app.get("/api/bld/words")
def bld_words():
    return {r["pair"]: r["word"] for r in con.execute("SELECT * FROM bld_words WHERE word!=''")}


class WebFiles(StaticFiles):
    """The browser asks each time whether a file changed, so an update never runs half old and half new."""
    def file_response(self, *args, **kwargs):
        r = super().file_response(*args, **kwargs)
        r.headers["cache-control"] = "no-cache"
        return r


app.include_router(sets_api.router)
app.include_router(due_api.router)
app.include_router(left_api.router)
app.include_router(summary_api.router)
app.include_router(skills_api.router)
app.include_router(colpi.router)
app.include_router(cards_api.router)
app.include_router(roux_api.router)
app.include_router(start_api.router)
app.include_router(neutral_api.router)
app.include_router(solves_api.router)
app.include_router(openings_api.router)
app.include_router(first_steps_api.router)
app.include_router(scrambles_api.router)
app.include_router(shared_round.router)
bigbld_router = bigbld_api.make_router(con, _now)
app.include_router(bigbld_router)
app.include_router(fto_api.router)
app.include_router(type_api.router)
app.include_router(sq_parity_api.router)
app.include_router(my_solve_api.router)
app.include_router(met_api.router)
app.include_router(exam_api.router)
app.include_router(calendar_api.router)
app.include_router(notes_api.router)
app.include_router(own_cases_api.router)
app.include_router(own_sets_api.router)
app.include_router(inspect_api.router)
app.include_router(mbld_router(con, lambda: scramble(event="3bld")["scramble"], _now))
keeper = profiles.install(app, con, lambda: (queue.configure(_settings()), _move_to_classic_corner_buffer(), keep_the_plan_you_had(),
                                    alg_moves.run(con, CASES)))
backup_api.install(app, keeper, export_all, restore_backup, join_backup)
app.state.error_log = report_api.install(app, Path(os.environ["CFOP_DB"]).parent if os.environ.get("CFOP_DB") else user_dir())      # last, so that it sees the errors of all the others
app.add_middleware(Front, web=ROOT / "web")                       # added last, so it is the first to see a request
app.mount("/", WebFiles(directory=ROOT / "web", html=True), name="web")
