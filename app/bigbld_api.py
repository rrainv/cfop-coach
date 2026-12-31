"""Addresses of 4x4 and 5x5 blindfolded (events ``fourbld`` and ``fivebld``): the library side and what practice needs.

Wiring in app.main: ``app.include_router(bigbld_router(con, _now))`` before the "/" mount.

LETTERS. Every letter in a request or an answer is the user's own letter, except ``speffz`` fields, ``targets`` and case
ids, which are Speffz (A to X, the fixed places of pipeline/bigbld.py). Orbits: corner, midge (5x5), wing, x, t (5x5).
Case ids: wing-KAB, x-CAB, t-CAB (buffer, first, second), r2-B, wpar-B, cpar-4 (stage "bigbld"); corner-EBC,
edge-BCD (= middle edges), flip-AB, twist-AB (stage "bldalg", shared with the 3x3).
``turn``: a cube rotation for the 4x4 hold ("" or one of ``holds``). ``scramble``: moves as nxn writes them.

GET  /api/bigbld/setup
     {letters: "ABC..X", top, front, events: {fourbld: {n: 4, orbits: [..]}, fivebld: {..}},
      solved: {"4": position string, "5": ..} as you hold it,
      orbits: {orbit: {scheme: 24 letters, buffer: speffz, places: [{speffz, letter, name,
               cells: {"4": [sticker indexes in the position string, lettered one first], "5": [..]}}]}}}
      (position string: faces U R F D L B, each row by row; a key of "cells" is missing where the cube has no such orbit)
PUT  /api/bigbld/setup  {wing_buffer?, x_buffer?, t_buffer?: a letter; wing_scheme?, x_scheme?, t_scheme?: 24 letters}
     -> as GET. Corners and middle edges use the 3x3 blindfolded settings (PUT /api/settings).
GET  /api/bigbld/case?id=   one case (any buffer), same shape as in cases.
GET  /api/{event}/cases
     {sets: [{id, name, about}], cases: [{id, set, stage, orbit, targets: [speffz], buffer: speffz|null,
      letters: [..], name, places: [..], direct: bool, trade?: letter (r2),
      own_from, algs: [{alg, notation, setup, a, b, length, key}]}]}
     key: what active_alg saves (0 = the first); your own alg number i has key own_from + i.
GET  /api/{event}/states   {case id: state row of app.db, with custom_info: [{alg, clean}] when you have own algs}
     A case never touched is not listed. Status, comfort, active_alg: PUT /api/state/{stage}/{id}; rating:
     POST /api/review {stage, case_id, rating}.
POST /api/{event}/known  {ids} -> states
GET  /api/{event}/drill?case=ID
     {case, n, scramble: moves that make the case from a solved cube, alg: the one you use, state: position string}
POST /api/{event}/alg   {case, alg}  -> {alg, moves, custom_algs}     your own alg, plain or [S: [A, B]], replayed
DELETE /api/{event}/alg {case, alg}  -> {custom_algs}
GET  /api/{event}/scramble  {event, n, scramble (ends in a random cube rotation), random_moves: true}
GET  /api/{event}/holds?scramble=
     {fixed: bool, holds: [{turn, unsolved: x-centres not home, letters: x-centre memo length, state}]}
     (5x5: fixed true and one entry with turn "")
GET  /api/{event}/memo?scramble=&turn=
     {n, turn, state, want: position strings as held, order: [orbit ids in the order of solving],
      orbits: {orbit: {letters: [..], turned: [..], buffer: letter, pairs: [{letters: [..], case: id|null}]}},
      parity: {orbit: bool},   (corner, wing, midge: odd number of letters)
      parity_algs: [{id, when, alg, notation, setup, before: orbit|null}]}
POST /api/{event}/trace  {scramble, turn?, orbit, letters: "ABCD" or [..], midge?: your middle-edge letters}
     {wrong: index of the first wrong letter|null, state: "follow"|"new cycle"|"done", next: [every letter right now],
      turned: [pieces still twisted or flipped], odd: centres only, an odd number of letters,
      correct: all followed, done and not odd}
     5x5 wings are traced as they will be after the parity step; "midge" says which middle-edge memo was odd.
POST /api/{event}/recall {scramble, turn?, orbits: {orbit: letters}, turned?: {orbit: letters}, memo?: {orbit: letters}}
     With ``memo`` (what you memorised) the pairs are compared with it, else each orbit is followed on the cube.
     {orbits: {orbit: {correct, wrong, state, pairs: [{pair, got, status}]|null, turned_ok}}, all_correct}
GET  /api/fivebld/parity?midge=&corner=    the 5x5 parity alg for your last middle-edge and corner letters
"""
from __future__ import annotations

import json
import random
import re
from functools import lru_cache

from fastapi import APIRouter, Body, HTTPException

from pipeline import bigbld as bb
from pipeline import bigbld_library as bl
from pipeline import bld_library, bld_recall, nxn
from pipeline.bld import valid_scheme

from . import queue
from .fast import answer

ALPHA = bb.ALPHA
EVENTS = {"fourbld": 4, "fivebld": 5}
OWN = ("wing", "x", "t")                                    # orbits with their own letter and buffer settings
ALL_ORBITS = ("corner", "midge", "wing", "x", "t")
# The order of solving. On the 5x5 the middle-edge and corner pairs come before their parity alg, which carries the wings
# along, so the wings come after it.
ORDER = {4: ["x", "wing", "corner"], 5: ["x", "t", "midge", "corner", "wing"]}
SETS = {
    "r2": ("Wing letters (r2)", "One wing at a time: a setup, 2R2 and the setup undone. The buffer is the wing at DFr."),
    "wing": ("Wing pairs", "Two wing letters with one commutator."),
    "x": ("X-centre pairs", "Two x-centre letters with one commutator."),
    "t": ("T-centre pairs", "Two t-centre letters with one commutator."),
    "corner": ("Corners", "Two corner letters. These are your 3x3 algs that leave the big cube alone."),
    "edge": ("Middle edges", "Two middle-edge letters. M here is the middle layer only."),
    "turned": ("Flips and twists", "Two pieces in place but turned."),
    "parity": ("Parity", "For an odd number of letters."),
}
EVENT_SETS = {"fourbld": ("r2", "wing", "x", "corner", "parity"),
              "fivebld": ("r2", "wing", "x", "t", "corner", "edge", "turned", "parity")}
_FACES = {(0, 1, 0): "U", (1, 0, 0): "R", (0, 0, 1): "F", (0, -1, 0): "D", (-1, 0, 0): "L", (0, 0, -1): "B"}


# ---------------- places ----------------
def _name(orbit: str, n: int, speffz: str) -> str:
    """UBL for a corner, UF for a middle edge, UFr for a wing, Ufr and Uf for centres: the side of the sticker first."""
    pl = nxn.places(n)
    st = bb.stickers(orbit, n)[speffz]
    pos, nrm = pl[st[0]]
    own = _FACES[nrm]
    others = [_FACES[pl[i][1]] for i in st[1:]]
    if orbit in ("corner", "midge"):
        return own + "".join(others)
    near = []
    for axis, (lo, hi) in enumerate((("L", "R"), ("D", "U"), ("B", "F"))):
        face = hi if pos[axis] > 0 else lo
        if pos[axis] and face != own and face not in others:
            near.append(face.lower())
    near.sort(key="udfbrl".index)
    return own + "".join(others) + "".join(near)


@lru_cache(None)
def names(orbit: str) -> dict:
    n = 5 if orbit in ("midge", "t") else 4
    return {x: _name(orbit, n, x) for x in ALPHA}


# ---------------- own algs ----------------
def _expand(text: str, n: int) -> list[str]:
    """Plain moves, [A, B], [S: [A, B]] or [S: A] into turns."""
    text = str(text).replace("\u2019", "'").replace("\u2032", "'").strip()
    if len(text) > 500:
        raise ValueError("That is too long.")

    def split_top(s: str, sep: str):
        depth = 0
        for i, c in enumerate(s):
            depth += (c == "[") - (c == "]")
            if c == sep and not depth:
                return s[:i], s[i + 1:]
        return None

    def go(s: str, deep: int) -> list[str]:
        s = s.strip()
        if deep > 6:
            raise ValueError("Too many brackets.")
        if s.startswith("[") and s.endswith("]"):
            depth, whole = 0, True
            for i, c in enumerate(s):
                depth += (c == "[") - (c == "]")
                if not depth and i < len(s) - 1:
                    whole = False
                    break
            if whole:
                s = s[1:-1].strip()
        if parts := split_top(s, ":"):
            setup = go(parts[0], deep + 1)
            return [*setup, *go(parts[1], deep + 1), *bb.invert(setup)]
        if parts := split_top(s, ","):
            a, b = go(parts[0], deep + 1), go(parts[1], deep + 1)
            return [*a, *b, *bb.invert(a), *bb.invert(b)]
        if "[" in s or "]" in s:
            raise ValueError("The brackets do not match.")
        return nxn.parse(s, n)

    moves = go(text, 0)
    if not moves:
        raise ValueError("Type an alg first.")
    if len(moves) > 80:
        raise ValueError("That is longer than 80 moves.")
    return moves


def _turned_clean(case_id: str, alg: str) -> bool:
    """A flip or twist alg of the 3x3: on the big cubes it may move nothing but those two pieces."""
    kind, two = case_id.split("-")
    orbit, cubes = ("midge", (5,)) if kind == "flip" else ("corner", (4, 5))
    moves = alg.split()
    if any(m[0] in "rludfbxyz" or "w" in m for m in moves) or (orbit == "corner" and any(m[0] in "MES" for m in moves)):
        return False
    for n in cubes:
        got, centres, k = bl._run(n, moves), bl._centre_places(n), n * n
        free = {i for x in two for i in bb.stickers(orbit, n)[x]}
        for i, g in enumerate(got):
            if i not in free and g != i and not (i in centres and g in centres and g // k == i // k):
                return False
    return True


def check_own(case_id: str, text: str, wing_buffer: str = bl.R2_BUFFER) -> list[str]:
    """The moves of an alg somebody typed, if it does what this case needs on the big cubes. ValueError otherwise."""
    head, _, tail = case_id.rpartition("-")
    wrong = ValueError("That moves other pieces, or the same ones another way.")
    if head in ("corner", "edge", "flip", "twist"):
        moves = bld_library.own(case_id, " ".join(text.split()))
        ok = _turned_clean(case_id, moves) if head in ("flip", "twist") else \
            bl.clean("corner" if head == "corner" else "midge", tail, moves)
        if not ok:
            raise ValueError("That is right on the 3x3 but it moves other pieces on the big cube.")
        return moves.split()
    cubes = (5,) if head == "t" else (4,) if head == "cpar" else (4, 5)
    moves = _expand(text, cubes[0])
    for n in cubes:
        got = bl._run(n, nxn.parse(" ".join(moves), n))
        if head in OWN:
            if got != bl._wanted(head, n, tail):
                raise wrong
        elif head == "r2":
            if got != bl._then(bl._swap_state(n, bl.R2_BUFFER, tail), bl._r2_side(n)):
                raise wrong
        else:
            row = bl.corner_parity_4() if head == "cpar" else None
            want = bl._run(n, row["alg"].split()) if row else bl._swap_state(n, wing_buffer, tail)
            if not bl._same_to_the_eye(n, got, want):
                raise wrong
    return moves


# ---------------- cases ----------------
def _case_exists(case_id: str) -> bool:
    head, _, tail = case_id.rpartition("-")
    if head in OWN:
        return len(tail) == 3 and set(tail) <= set(ALPHA) and len({bb.piece(head, 5, x) for x in tail}) == 3
    if head == "r2":
        return tail in ALPHA and len(tail) == 1 and tail != bl.R2_BUFFER
    if head == "wpar":
        return len(tail) == 1 and tail in ALPHA
    if case_id == "cpar-4":
        return True
    return head in ("corner", "edge", "flip", "twist") and bld_library.exists(case_id)


def exists(case_id: str) -> bool:
    """A case of the stage "bigbld" (for app.main._key)."""
    return case_id.split("-")[0] in ("wing", "x", "t", "r2", "wpar", "cpar") and _case_exists(case_id)


def stage_of(case_id: str) -> str:
    return "bldalg" if case_id.split("-")[0] in ("corner", "edge", "flip", "twist") else "bigbld"


def _alg_row(a: dict, key: int) -> dict:
    return {"alg": a["alg"], "notation": a.get("notation", ""), "setup": a.get("setup", ""), "a": a.get("a", ""), "b": a.get("b", ""),
            "length": a.get("length") or len(a["alg"].split()), "key": key}


@lru_cache(None)
def _algs(case_id: str, wing_buffer: str) -> tuple:
    head, _, tail = case_id.rpartition("-")
    if head in OWN:
        return tuple(_alg_row(a, i) for i, a in enumerate(bl.case(case_id)["algs"]))
    if head in ("corner", "edge"):
        # the keys are those of the 3x3 library, so a choice made in either place means the same alg
        orbit = "corner" if head == "corner" else "midge"
        rows = [_alg_row(a, a.get("key", i)) for i, a in enumerate(bld_library.case(case_id)["algs"]) if bl.clean(orbit, tail, a["alg"])]
        if not rows:
            own = bl._data().get("midge", {}).get(bl._key(tail), [])
            rows = [_alg_row(bl._entry(*x), 2000 + i) for i, x in enumerate(own)]
        return tuple(rows)
    if head in ("flip", "twist"):
        return tuple(_alg_row(a, a.get("key", i)) for i, a in enumerate(bld_library.case(case_id)["algs"]) if _turned_clean(case_id, a["alg"]))
    if head == "r2":
        return (_alg_row(bl.r2_table()[tail], 0),)
    if head == "wpar":
        row = bl.wing_parity(wing_buffer).get(tail)
        return (_alg_row(row, 0),) if row else ()
    return (_alg_row(bl.corner_parity_4(), 0),)


def _own_from(case_id: str, wing_buffer: str) -> int:
    """The key of your first own alg. Corners and middle edges count the 3x3 library's list, clean or not."""
    if stage_of(case_id) == "bigbld":
        return len(_algs(case_id, wing_buffer))
    return sum(a.get("key", 0) < 1000 for a in bld_library.case(case_id)["algs"])


def _setting_rows(con) -> dict:
    cfg = dict(queue.DEFAULT_SETTINGS)
    for r in con.execute("SELECT key,value FROM settings"):
        if r["key"] in cfg or r["key"].startswith("bigbld_"):
            cfg[r["key"]] = json.loads(r["value"])
    return cfg


def make_router(con, now) -> APIRouter:
    """``con``: the database. ``now``: the time as a datetime."""
    api = APIRouter()

    # ---------------- setup ----------------
    def config() -> dict:
        cfg = _setting_rows(con)
        schemes = {"corner": cfg["bld_corner_scheme"], "midge": cfg["bld_edge_scheme"],
                   **{o: cfg.get(f"bigbld_{o}_scheme", ALPHA) for o in OWN}}
        buffers = {o: cfg.get(f"bigbld_{o}_buffer", bb.BUFFERS[o]) for o in OWN}
        for orbit, key, scheme in (("corner", "bld_corner_buffer", "corner"), ("midge", "bld_edge_buffer", "midge")):
            letter = cfg[key]
            buffers[orbit] = ALPHA[schemes[scheme].index(letter)] if letter in schemes[scheme] else bb.BUFFERS[orbit]
        return {"schemes": schemes, "buffers": buffers, "top": cfg["bld_top"], "front": cfg["bld_front"]}

    def user(cfg, orbit, speffz) -> str:
        return cfg["schemes"][orbit][ALPHA.index(speffz)]

    def speffz(cfg, orbit, text) -> list[str]:
        """Typed letters into places."""
        if isinstance(text, (list, tuple)):
            text = "".join(map(str, text))
        text = re.sub(r"[\s,.|-]", "", str(text or "")).upper()
        if len(text) > 100:
            raise HTTPException(422, "That is too long.")
        scheme = cfg["schemes"][orbit]
        bad = next((c for c in text if c not in scheme), None)
        if bad:
            raise HTTPException(422, f"{bad} is not one of your letters.")
        return [ALPHA[scheme.index(c)] for c in text]

    def setup_answer():
        cfg = config()
        orbits = {}
        for orbit in ALL_ORBITS:
            places = []
            for x in ALPHA:
                cells = {str(n): list(bb.stickers(orbit, n)[x]) for n in (4, 5) if orbit in bb.ORBITS[n]}
                places.append({"speffz": x, "letter": user(cfg, orbit, x), "name": names(orbit)[x], "cells": cells})
            orbits[orbit] = {"scheme": cfg["schemes"][orbit], "buffer": cfg["buffers"][orbit], "places": places}
        return {"letters": ALPHA, "top": cfg["top"], "front": cfg["front"], "orbits": orbits,
                "solved": {str(n): bb.target(n, cfg["top"], cfg["front"]) for n in (4, 5)},
                "order": {str(n): ORDER[n] for n in ORDER},
                "events": {e: {"n": n, "orbits": list(bb.ORBITS[n])} for e, n in EVENTS.items()}}

    @api.get("/api/bigbld/setup")
    def get_setup():
        return setup_answer()

    @api.put("/api/bigbld/setup")
    def put_setup(body: dict = Body(...)):
        cfg, save = config(), {}
        for orbit in OWN:
            scheme = body.get(f"{orbit}_scheme")
            if scheme is not None:
                scheme = str(scheme).upper()
                if not valid_scheme(scheme):
                    raise HTTPException(422, "a letter scheme needs 24 distinct letters A-Z")
                save[f"bigbld_{orbit}_scheme"] = cfg["schemes"][orbit] = scheme
        for orbit in OWN:
            letter = body.get(f"{orbit}_buffer")
            if letter is not None:
                got = speffz(cfg, orbit, letter)
                if len(got) != 1:
                    raise HTTPException(422, "the buffer is one letter")
                save[f"bigbld_{orbit}_buffer"] = got[0]
        old = config()["buffers"]["wing"]
        with con:
            new = save.get("bigbld_wing_buffer", old)
            if new != old:            # "wpar-X" names no buffer: what you know of it is put aside with the buffer it belongs to
                park_wing_parity(old, new)
            for k, v in save.items():
                con.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, json.dumps(v)))
        return setup_answer()

    def park_wing_parity(old: str, new: str) -> None:
        """Keeps the wing parity cases of each buffer apart. Another buffer's rows wait as "wpar-X@buffer"."""
        con.execute("DELETE FROM case_state WHERE stage='bigbld' AND case_id LIKE ?", (f"wpar-_@{old}",))
        con.execute("UPDATE case_state SET case_id = case_id || ? WHERE stage='bigbld' AND case_id LIKE 'wpar-_'", (f"@{old}",))
        con.execute("UPDATE case_state SET case_id = substr(case_id, 1, 6) WHERE stage='bigbld' AND case_id LIKE ?", (f"wpar-_@{new}",))

    # ---------------- the library ----------------
    def ids(event: str, cfg) -> list[tuple[str, str]]:
        """(set, case id) of every case of an event for your buffers."""
        buf = cfg["buffers"]
        out = []
        for s in EVENT_SETS[event]:
            if s == "r2":
                out += [(s, f"r2-{x}") for x in ALPHA if x != bl.R2_BUFFER]
            elif s in OWN:
                out += [(s, f"{s}-{c}") for c in bl.cycle_ids(s, buf[s])]
            elif s in ("corner", "edge"):
                orbit = "corner" if s == "corner" else "midge"
                out += [(s, f"{s}-{c}") for c in bl.cycle_ids(orbit, buf[orbit])]
            elif s == "turned":
                out += [(s, r["id"]) for r in bld_library.turned()]
            else:
                rows = bl.wing_parity(buf["wing"])
                out += [(s, f"wpar-{x}") for x in ALPHA if x in rows]
                if event == "fourbld":
                    out.append((s, "cpar-4"))
        return out

    api.mine = lambda: {i for e in EVENT_SETS for _, i in ids(e, config())}          # another buffer has other cases

    def case_row(cfg, set_id: str, case_id: str) -> dict:
        head, _, tail = case_id.rpartition("-")
        orbit = {"r2": "wing", "wpar": "wing", "cpar": "corner", "edge": "midge", "flip": "midge", "twist": "corner"}.get(head, head)
        buffer, targets = None, []
        if head in OWN or head in ("corner", "edge"):
            buffer, targets = tail[0], [tail[1], tail[2]]
        elif head in ("flip", "twist"):
            targets = list(tail)
        elif head in ("r2", "wpar"):
            buffer, targets = bl.R2_BUFFER if head == "r2" else cfg["buffers"]["wing"], [tail]
        algs = list(_algs(case_id, cfg["buffers"]["wing"]))
        letters = [user(cfg, orbit, x) for x in targets]
        out = {"id": case_id, "set": set_id, "stage": stage_of(case_id), "orbit": orbit, "buffer": buffer, "targets": targets,
               "letters": letters, "name": "".join(letters) or "Odd corners", "places": [names(orbit)[x] for x in targets],
               "direct": any(not a["setup"] for a in algs), "algs": algs, "own_from": _own_from(case_id, cfg["buffers"]["wing"])}
        if head == "r2":
            out["trade"] = user(cfg, "wing", bl.r2_table()[tail]["trade"])
        return out

    @api.get("/api/bigbld/case")
    def one_case(id: str):
        head = id.split("-")[0]
        if not _case_exists(id):
            raise HTTPException(404, "unknown case")
        cfg = config()
        if head == "wpar" and id.rpartition("-")[2] not in bl.wing_parity(cfg["buffers"]["wing"]):
            raise HTTPException(404, "unknown case")
        set_id = {"wpar": "parity", "cpar": "parity", "flip": "turned", "twist": "turned"}.get(head, head)
        return case_row(cfg, set_id, id)

    # ---------------- what you know ----------------
    def row_state(r) -> dict:
        d = dict(r)
        d["custom_algs"] = json.loads(d["custom_algs"])
        d["telemetry"] = json.loads(d["telemetry"])
        raw = d.pop("fsrs_json")
        d["fsrs"] = json.loads(raw) if raw else None
        return d

    def in_event(event: str, stage: str, case_id: str) -> bool:
        head = case_id.split("-")[0]
        sets = EVENT_SETS[event]
        if stage == "bldalg":
            return head in ("corner", "edge") and head in sets or head in ("flip", "twist") and "turned" in sets
        return head in sets or head == "wpar" or head == "cpar" and event == "fourbld"

    def states_of(event: str) -> dict:
        out = {}
        for r in con.execute("SELECT * FROM case_state WHERE stage IN ('bigbld','bldalg')").fetchall():
            cid = r["case_id"]
            if not in_event(event, r["stage"], cid) or not _case_exists(cid):
                continue
            st = row_state(r)
            if st["custom_algs"]:
                st["custom_info"] = []
                for alg in st["custom_algs"]:
                    try:
                        st["custom_info"].append({"alg": " ".join(check_own(cid, alg, config()["buffers"]["wing"])), "clean": True})
                    except ValueError:
                        st["custom_info"].append({"alg": alg, "clean": False})
            out[cid] = st
        return out

    def ensure(case_id: str) -> str:
        stage = stage_of(case_id)
        con.execute("INSERT OR IGNORE INTO case_state(stage,case_id,status,updated) VALUES(?,?,'unseen',?)", (stage, case_id, now().isoformat()))
        return stage

    def own_of(case_id: str) -> list:
        r = con.execute("SELECT custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage_of(case_id), case_id)).fetchone()
        return json.loads(r["custom_algs"]) if r else []

    # ---------------- positions ----------------
    def position(cfg, n: int, scramble: str, turn: str = "") -> tuple[str, str]:
        """(the cube in your hands, the solved cube as you hold it)."""
        if len(str(scramble or "")) > 2000:
            raise HTTPException(422, "That is too long.")
        try:
            moves = " ".join(nxn.parse(str(scramble or ""), n))
        except nxn.Problem as e:
            raise HTTPException(422, str(e))
        if turn and (n != 4 or turn not in nxn.rotations()):
            raise HTTPException(422, "turn is one of the 24 ways to hold a 4x4")
        return bb.held(moves, n, cfg["top"], cfg["front"], turn or ""), bb.target(n, cfg["top"], cfg["front"])

    def memos(cfg, n, state, want) -> dict:
        return bb.memo_all(state, n, want, cfg["buffers"])

    def pair_rows(cfg, orbit, letters) -> list:
        buf, head = cfg["buffers"][orbit], "edge" if orbit == "midge" else orbit
        out = []
        for i in range(0, len(letters), 2):
            two = letters[i:i + 2]
            cid = None
            if len(two) == 2 and len({bb.piece(orbit, 5 if orbit in ("midge", "t") else 4, x) for x in (buf, *two)}) == 3:
                cid = f"{head}-{buf}{two[0]}{two[1]}"
            out.append({"letters": [user(cfg, orbit, x) for x in two], "case": cid})
        return out

    def orbit_state(cfg, n, orbit, state, want, midge_letters) -> str:
        """The wings of a 5x5 with odd middle edges are followed as they will be after the parity step."""
        if orbit == "wing" and n == 5:
            m = midge_letters if midge_letters is not None else bb.memo(state, n, "midge", want, cfg["buffers"]["midge"])["letters"]
            if len(m) % 2 and bb.piece("midge", 5, m[-1]) != bb.piece("midge", 5, cfg["buffers"]["midge"]):
                return bb.edge_swap_wings(state, cfg["buffers"]["midge"], m[-1])
        return state

    def follow(cfg, n, orbit, state, want, letters) -> dict:
        buf = cfg["buffers"][orbit]
        t = bb.trace(state, n, orbit, letters, want, buf)
        done = letters if t["wrong"] is None else letters[:t["wrong"]]
        turned, situation = [], t["state"]
        if orbit in ("corner", "midge") and t["wrong"] is None:
            # nothing left to shoot: what is still wrong is only twisted or flipped where it belongs
            rest = bb.memo(bb.replay(state, n, orbit, done, buf), n, orbit, want, buf)
            if not rest["letters"]:
                situation, turned = "done", rest["turned"]
        odd = orbit in bb.CENTRES and len(letters) % 2 == 1
        return {"wrong": t["wrong"], "state": situation, "next": [user(cfg, orbit, x) for x in t["next"]],
                "turned": [user(cfg, orbit, x) for x in turned], "turned_at": turned, "odd": odd,
                "correct": t["wrong"] is None and situation == "done" and not odd}

    def par5(cfg, midge: str, corner: str) -> dict:
        try:
            r = bl.parity_5(cfg["buffers"]["midge"], midge, cfg["buffers"]["corner"], corner)
        except ValueError as e:
            raise HTTPException(422, str(e))
        return {k: r[k] for k in ("id", "alg", "notation", "setup", "length")}

    @api.get("/api/fivebld/parity")
    def parity_five(midge: str, corner: str):
        cfg = config()
        m, c = speffz(cfg, "midge", midge), speffz(cfg, "corner", corner)
        if len(m) != 1 or len(c) != 1 or bb.piece("midge", 5, m[0]) == bb.piece("midge", 5, cfg["buffers"]["midge"]) \
                or bb.piece("corner", 5, c[0]) == bb.piece("corner", 5, cfg["buffers"]["corner"]):
            raise HTTPException(422, "one middle-edge letter and one corner letter, neither on the buffer piece")
        return par5(cfg, m[0], c[0])

    # ---------------- the same addresses for both events ----------------
    def routes(event: str) -> None:
        n = EVENTS[event]

        def must(case_id) -> str:
            case_id = str(case_id)
            if not _case_exists(case_id) or not in_event(event, stage_of(case_id), case_id):
                raise HTTPException(404, "unknown case")
            return case_id

        @api.get(f"/api/{event}/cases")
        def cases():
            cfg = config()
            return answer(f"{event}lib", lambda: {"sets": [{"id": s, "name": SETS[s][0], "about": SETS[s][1]} for s in EVENT_SETS[event]],
                                                  "cases": [case_row(cfg, s, i) for s, i in ids(event, cfg)]}, json.dumps(cfg, sort_keys=True))

        @api.get(f"/api/{event}/states")
        def states():
            return states_of(event)

        @api.post(f"/api/{event}/known")
        def known(body: dict = Body(...)):
            wanted = body.get("ids") or []
            if not isinstance(wanted, list) or len(wanted) > 5000:
                raise HTTPException(422, "ids: a list")
            wanted = [must(i) for i in wanted]
            with con:
                for cid in wanted:
                    stage = ensure(cid)
                    r = con.execute("SELECT status,due FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
                    if r["status"] in queue.KNOWN:
                        continue
                    due = queue.first_review(f"{stage}:{cid}", now()).isoformat()
                    con.execute("UPDATE case_state SET status='comfortable', due=?, updated=? WHERE stage=? AND case_id=?",
                                (due, now().isoformat(), stage, cid))
            return states_of(event)

        @api.get(f"/api/{event}/drill")
        def drill(case: str):
            cid = must(case)
            cfg = config()
            algs = list(_algs(cid, cfg["buffers"]["wing"]))
            if not algs:
                raise HTTPException(404, "unknown case")
            r = con.execute("SELECT active_alg,custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage_of(cid), cid)).fetchone()
            use = algs[0]["alg"]
            if r and r["active_alg"]:
                own = json.loads(r["custom_algs"])
                stored = _own_from(cid, cfg["buffers"]["wing"])
                use = next((a["alg"] for a in algs if a["key"] == r["active_alg"]), use)
                i = r["active_alg"] - stored
                if 0 <= i < len(own):
                    try:
                        use = " ".join(check_own(cid, own[i], cfg["buffers"]["wing"]))
                    except ValueError:
                        pass
            scramble = " ".join(bb.invert(use.split()))
            return {"case": cid, "n": n, "scramble": scramble, "alg": use,
                    "state": nxn.play(scramble, n, bb.target(n, cfg["top"], cfg["front"]))}

        @api.post(f"/api/{event}/alg")
        def add_alg(body: dict = Body(...)):
            cid = must(body.get("case"))
            text = " ".join(str(body.get("alg") or "").split())
            cfg = config()
            try:
                moves = check_own(cid, text, cfg["buffers"]["wing"])
                have = [a["alg"] for a in _algs(cid, cfg["buffers"]["wing"])]
                for old in own_of(cid):
                    try:
                        have.append(" ".join(check_own(cid, old, cfg["buffers"]["wing"])))
                    except ValueError:
                        pass
            except ValueError as e:
                raise HTTPException(422, str(e))
            if " ".join(moves) in have:
                raise HTTPException(409, "This one is already in the list.")
            with con:
                stage = ensure(cid)
                own = [*own_of(cid), text]
                con.execute("UPDATE case_state SET custom_algs=? WHERE stage=? AND case_id=?", (json.dumps(own), stage, cid))
            return {"alg": text, "moves": " ".join(moves), "custom_algs": own}

        @api.delete(f"/api/{event}/alg")
        def remove_alg(body: dict = Body(...)):
            cid = must(body.get("case"))
            with con:
                own = own_of(cid)
                if body.get("alg") not in own:
                    raise HTTPException(404, "not one of your algs")
                at = own.index(body["alg"])
                own.pop(at)
                stored = _own_from(cid, config()["buffers"]["wing"])
                active = con.execute("SELECT active_alg FROM case_state WHERE stage=? AND case_id=?", (stage_of(cid), cid)).fetchone()["active_alg"]
                gone = stored + at
                if active == gone:
                    active = 0
                elif gone < active < 1000:
                    active -= 1
                con.execute("UPDATE case_state SET custom_algs=?, active_alg=? WHERE stage=? AND case_id=?",
                            (json.dumps(own), active, stage_of(cid), cid))
            return {"custom_algs": own}

        @api.get(f"/api/{event}/scramble")
        def scramble():
            return {"event": event, "n": n, "scramble": bb.scramble(n, random.Random()), "random_moves": True}

        @api.get(f"/api/{event}/holds")
        def holds(scramble: str):
            cfg = config()
            state, want = position(cfg, n, scramble)
            if n == 5:
                m = bb.memo(state, n, "x", want, cfg["buffers"]["x"])
                unsolved = sum(state[i] != want[i] for i in bb.index("x", n).values())
                return {"fixed": True, "holds": [{"turn": "", "unsolved": unsolved, "letters": len(m["letters"]), "state": state}]}
            return {"fixed": False, "holds": [{**h, "state": nxn.play(h["turn"], n, state)} for h in bb.holds(state, n, want, cfg["buffers"]["x"])]}

        @api.get(f"/api/{event}/memo")
        def memo(scramble: str, turn: str = ""):
            cfg = config()
            state, want = position(cfg, n, scramble, turn)
            m = memos(cfg, n, state, want)
            orbits = {o: {"letters": [user(cfg, o, x) for x in m[o]["letters"]], "turned": [user(cfg, o, x) for x in m[o]["turned"]],
                          "buffer": user(cfg, o, cfg["buffers"][o]), "pairs": pair_rows(cfg, o, m[o]["letters"])} for o in bb.ORBITS[n]}
            odd, extra = m["parity"], []
            if n == 5 and odd["midge"] and odd["corner"]:
                extra.append({**par5(cfg, m["midge"]["letters"][-1], m["corner"]["letters"][-1]),
                              "when": "The last middle edge and the last corner together.", "before": "wing"})
            if odd["wing"]:
                last = m["wing"]["letters"][-1]
                row = bl.wing_parity(cfg["buffers"]["wing"]).get(last)
                if row:
                    extra.append({**{k: row[k] for k in ("id", "alg", "notation", "setup")}, "when": "The last wing, after the wing pairs.", "before": None})
            if n == 4 and odd["corner"]:
                row = bl.corner_parity_4()
                extra.append({**{k: row[k] for k in ("id", "alg", "notation", "setup")},
                              "when": "After the last corner, shot with its Old Pochmann alg.", "before": None})
            return {"n": n, "turn": turn, "state": state, "want": want, "order": ORDER[n], "orbits": orbits, "parity": odd, "parity_algs": extra}

        def orbit_name(value) -> str:
            if value not in bb.ORBITS[n]:
                raise HTTPException(422, f"orbit is one of {', '.join(bb.ORBITS[n])}")
            return value

        @api.post(f"/api/{event}/trace")
        def trace(body: dict = Body(...)):
            cfg = config()
            orbit = orbit_name(body.get("orbit"))
            state, want = position(cfg, n, body.get("scramble"), body.get("turn") or "")
            midge = speffz(cfg, "midge", body["midge"]) if n == 5 and body.get("midge") is not None else None
            state = orbit_state(cfg, n, orbit, state, want, midge)
            out = follow(cfg, n, orbit, state, want, speffz(cfg, orbit, body.get("letters")))
            del out["turned_at"]
            return out

        @api.post(f"/api/{event}/recall")
        def recall(body: dict = Body(...)):
            cfg = config()
            typed, turned, learned = body.get("orbits"), body.get("turned") or {}, body.get("memo")
            if not isinstance(typed, dict) or not typed or not isinstance(turned, dict) or not (learned is None or isinstance(learned, dict)):
                raise HTTPException(422, "orbits: {orbit: letters}")
            state, want = position(cfg, n, body.get("scramble"), body.get("turn") or "")
            midge = speffz(cfg, "midge", typed["midge"]) if n == 5 and "midge" in typed else None
            out = {}
            for orbit, text in typed.items():
                orbit = orbit_name(orbit)
                got = speffz(cfg, orbit, text)
                pairs = None
                if learned is not None:
                    letters = lambda x: "".join(user(cfg, orbit, c) for c in speffz(cfg, orbit, x))
                    cut = lambda s: [s[i:i + 2] for i in range(0, len(s), 2)]
                    want_pairs, got_pairs = cut(letters(learned.get(orbit))), cut(letters(text))
                    pairs = bld_recall.compare(want_pairs, got_pairs)
                    ok = all(p["status"] == "right" for p in pairs) and len(got_pairs) == len(want_pairs)
                    wrong, situation = None, None
                else:
                    m = orbit_state(cfg, n, orbit, state, want, midge)
                    r = follow(cfg, n, orbit, m, want, got)
                    ok, wrong, situation, left = r["correct"], r["wrong"], r["state"], r["turned_at"]
                turned_ok = None
                if orbit in ("corner", "midge"):
                    size = 5 if orbit == "midge" else n
                    have = {bb.piece(orbit, size, x) for x in speffz(cfg, orbit, turned.get(orbit))}
                    if learned is not None:
                        left = bb.memo(state, n, orbit, want, cfg["buffers"][orbit])["turned"]
                    need = {bb.piece(orbit, size, x) for x in left}
                    turned_ok = have == need if orbit in turned or learned is None else None
                out[orbit] = {"correct": ok and turned_ok is not False, "wrong": wrong, "state": situation, "pairs": pairs, "turned_ok": turned_ok}
            return {"orbits": out, "all_correct": all(v["correct"] for v in out.values())}

    for event in EVENTS:
        routes(event)
    return api
