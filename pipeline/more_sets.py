"""Builds data/vls_cases.json, data/ell_cases.json and data/roux_cases.json: four more sets of the 3x3.

VLS    Before: everything below the last layer is solved but the front right slot, and its pair sits joined on top, where
       R U' R' would put it in. After: the pair is in and all of the last layer shows yellow on top (where the pieces go
       does not matter). Counted: 27 ways the corners can lie times 8 ways the edges can, 216. The 27 with every edge
       already yellow on top are Winter Variation, which data/slot_cases.json has, so this file has the other 189.
ELL    Before: everything solved but the four edges of the last layer. After: solved. 29 cases.
CMLL   (Roux) Before: the left and right blocks are solved. After: the four top corners are solved too, up to a turn of
       the top. The six edges left and the four centres of the middle slice do not matter. 42 cases.
EO4A   (Roux) Before: blocks and corners solved. After: the six edges left all show white or yellow on top or bottom, and
       white or yellow centres are on top and bottom. The cases start with the centres like that. Counted: 11.

A turn of the top before the alg ("turn") and after it ("last") is free. Which cases there are is counted here. The listed
algs come from SpeedCubeDB's pages in data/raw/ (from "scdb"), the rest from our own search and from algs the app already
has (from "app"). An alg is filed by what it does on the simulator, never by the name over it.
Run: python -m pipeline.more_sets"""
from __future__ import annotations

import json
import re
import sys
import time
from itertools import combinations, permutations, product
from pathlib import Path

from . import coll_cases as coll
from . import clue_words, normal
from .cube import Cube, parse_moves
from .ingest import parse_page

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
TURNS = ("", "U", "U2", "U'")
ROTS = ("", "y", "y2", "y'")                       # an alg may leave the cube turned round, not tipped over
KEEP, LEAST = 5, 2
VLS_PAGES = {"ub": "VLSUB", "ubul": "VLSUBUL", "uf": "VLSUF", "ufub": "VLSUFUB", "uful": "VLSUFUL", "ul": "VLSUL", "ne": "VLSNE"}

_STICKERS = Cube.solved().stickers
_AT = {(p, n): i for i, (p, n, _) in enumerate(_STICKERS)}
_PAD = bytes(256 - 54)
_PIECES: dict = {}
for _p, _n, _c in _STICKERS:
    _PIECES.setdefault(_p, set()).add(_c)


def apply(state: bytes, moves: str) -> bytes:
    for t in parse_moves(moves):
        state = coll.move(t).translate(state + _PAD)
    return state


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


def undo(alg: str) -> str:
    return " ".join(coll._back(t) for t in reversed(parse_moves(alg)))


def at(pos: tuple, normal: tuple) -> int:
    return _AT[pos, normal]


# the four edges and corners of the top, going the way U takes them; index 0 is in front
def _round(pos: tuple, normal: tuple) -> list[tuple]:
    out = [(pos, normal)]
    for _ in range(3):
        p, n = out[-1]
        out.append(((-p[2], p[1], p[0]), (-n[2], n[1], n[0])))
    return out


EDGE_TOP = [at(p, (0, 1, 0)) for p, _ in _round((0, 1, 1), (0, 0, 1))]          # front, left, back, right
EDGE_SIDE = [at(p, n) for p, n in _round((0, 1, 1), (0, 0, 1))]
SIDE = ("front", "left", "back", "right")


def flip(state: bytearray, a: int, b: int) -> None:
    state[a], state[b] = state[b], state[a]


# ---------------- what has to be true at the end ----------------
def labels(of) -> bytes:
    """A solved cube with every sticker given the letter ``of(position, normal, colour)``."""
    return bytes(ord(of(p, n, c)) for p, n, c in _STICKERS)


SOLVED = labels(lambda p, n, c: c)
# VLS: of a last layer piece only whether a sticker is yellow
VLS_GOAL = labels(lambda p, n, c: ("Y" if c == "Y" else "x") if "Y" in _PIECES[p] and sum(map(abs, p)) > 1 else c)


def _blocks(p: tuple) -> bool:
    """A piece of the left or right block, its centre included."""
    return p[0] != 0 and p[1] <= 0


CMLL_GOAL = labels(lambda p, n, c: c if _blocks(p) or (p[1] == 1 and p[0] and p[2]) else ".")
EO_GOAL = labels(lambda p, n, c: c if _blocks(p) or (p[1] == 1 and p[0] and p[2]) else "o" if c in "YW" else "s")


class Set:
    """One set: the goal, and the states of its cases ({case id: state})."""

    def __init__(self, goal: bytes, states: dict):
        self.goals = {apply(goal, t) for t in TURNS}
        self.ends = [(t, apply(goal, t)) for t in TURNS]
        self.index = {apply(s, ""): cid for cid, s in states.items()}
        self.states = states

    def match(self, alg: str) -> tuple | None:
        """(case id, turn, last, rotation) for what this alg solves, or None."""
        for rot in ROTS:
            back = undo(join(alg, rot))
            for last, end in self.ends:
                before = apply(end, back)
                for turn in TURNS:
                    cid = self.index.get(apply(before, coll._back(turn)) if turn else before)
                    if cid:
                        return cid, turn, TURNS[-TURNS.index(last) % 4], rot
        return None


def strip(alg: str) -> str:
    """Turns of the top before and after are said apart, as "turn" and "last"."""
    out = parse_moves(alg)
    while out and out[0][0] == "U":
        out.pop(0)
    while out and out[-1][0] == "U":
        out.pop()
    return " ".join(out)


# ---------------- filing and searching ----------------
def file(s: Set, algs, source: str, found: dict, dropped: list | None = None) -> None:
    for name, raw in algs:
        try:
            alg = strip(normal.clean(raw))
        except (ValueError, KeyError):
            alg = ""
        got = alg and s.match(alg)
        if got:
            found[got[0]].setdefault(alg, source)
        elif dropped is not None:
            dropped.append((name, raw))


def page_algs(page: str) -> list[tuple[str, str]]:
    cases = parse_page((RAW / f"set_{page}.html").read_text("utf-8"))
    return [(f"{page} {c.name}", a) for c in cases for v in c.algs.values() for a in v]


def search(s: Set, found: dict, faces: str, deep: int, near: int, want: int = LEAST) -> None:
    """Meets in the middle for the cases that have fewer than ``want`` algs."""
    need = [c for c in s.states if different(found[c]) < want]
    if not need:
        return
    names = coll._moves(faces)
    ends: dict = {}
    for _, end in s.ends:
        for k, v in coll._walk(end, faces, deep).items():
            if k not in ends or len(v) < len(ends[k]):
                ends[k] = v
    for cid in need:
        hits = []
        for turn in TURNS:
            for middle, way in coll._walk(apply(s.states[cid], turn), faces, near).items():
                tail = ends.get(middle)
                if tail is not None:
                    alg = [names[i] for i in way] + [coll._back(names[i]) for i in reversed(tail)]
                    if alg:
                        hits.append(" ".join(alg))
        kept = 0
        for alg in sorted({strip(normal.clean(strip(a))) for a in hits} - {""}, key=lambda a: (coll.cost(a), len(a.split()), a)):
            got = s.match(alg)
            if got and got[0] == cid:
                found[cid].setdefault(alg, "app")
                kept += 1
                if kept == 12:
                    break


def shape(alg: str) -> str:
    return " ".join(t for t in alg.split() if t[0] not in "Uxy")


def different(algs) -> int:
    """How many of these algs are really different ones."""
    return min(len({shape(a) for a in algs}), len({normal.key(a) for a in algs}))


def rows(s: Set, cid: str, algs: dict) -> list[dict]:
    """The listed algs, ours when there are too few, the easiest to turn first."""
    out, seen = [], set()
    order = sorted(algs, key=lambda a: (coll.cost(a), len(a.split()), a))
    for source in ("scdb", "app"):
        for alg in order:
            if algs[alg] != source or {shape(alg), normal.key(alg)} & seen or len(out) >= (KEEP if source == "scdb" else LEAST):
                continue
            _, turn, last, rot = s.match(alg)
            seen |= {shape(alg), normal.key(alg)}
            out.append({"alg": join(alg, rot), "turn": turn, "last": last,
                        "moves": sum(t[0] not in "xyz" for t in alg.split()), "shortest": False, "from": source})
    return sorted(out, key=lambda a: (coll.cost(a["alg"]), a["moves"], a["alg"]))


def finish(s: Set, meta: list[dict], found: dict) -> list[dict]:
    out = []
    for m in meta:
        algs = rows(s, m["id"], found[m["id"]])
        if len(algs) < LEAST:
            raise ValueError(f"{m['id']} has {len(algs)} algs")
        setup = next((t for a in algs for t in [undo(join(a["turn"], a["alg"], a["last"]))]), "")
        out.append({**m, "setup": setup, "algs": algs})
    return out


def listing(words: list[str]) -> str:
    return words[0] if len(words) == 1 else ", ".join(words[:-1]) + " and " + words[-1]


# ---------------- VLS ----------------
_PAIRED = apply(VLS_GOAL, "R U R'")
CORNERS = coll.CORNERS                                                       # (top, side, side) of the four places of the top
UP_EDGES = list(zip(EDGE_TOP, EDGE_SIDE))


def vls_state(co: tuple, eo: tuple) -> bytes:
    """The last layer twisted and flipped as said, as it lies after the plain insert, then the insert taken back."""
    s = bytearray(VLS_GOAL)
    for spots, t in zip(CORNERS, co):
        s[spots[0]], s[spots[t]] = s[spots[t]], s[spots[0]]
    for (a, b), f in zip(UP_EDGES, eo):
        if f:
            flip(s, a, b)
    return apply(bytes(s), "R U R'")


def _spot(i: int) -> str:
    p, n, _ = _STICKERS[i]
    if n[1] == 1:
        return "top"
    return {(0, 0, 1): "front", (1, 0, 0): "right", (-1, 0, 0): "left", (0, 0, -1): "back", (0, -1, 0): "under"}[n]


def _name_of(pos: tuple) -> str:
    x, y, z = pos
    if y < 1:
        return "slot"
    return " ".join(w for w in ("front" if z == 1 else "back" if z == -1 else "", "right" if x == 1 else "left" if x == -1 else "") if w)


def _loose(state: bytes) -> list[tuple]:
    """(position, its stickers) of the pieces of the last layer that are not in the pair."""
    out = []
    pieces: dict = {}
    for i, (p, n, _) in enumerate(_STICKERS):
        if sum(map(abs, p)) > 1:
            pieces.setdefault(p, []).append(i)
    for p, ii in pieces.items():
        if all(state[i] in b"Yx" for i in ii):
            out.append((p, ii))
    return out


def vls_clues(cases: list[dict]) -> None:
    """The top edges that show yellow, then the corners, told apart from the other cases of the group."""
    seen = {c["id"]: clue_words.of_state(apply(VLS_GOAL, c["setup"])) for c in cases}
    for c in cases:
        shown = seen[c["id"]]
        up = [clue_words.SPOT[s] for s in ("Uf", "Ur", "Ul", "Ub")]
        edges = [name for name, spot in zip(("front", "right", "left", "back"), up) if shown[spot] == "Y"]
        head = (f"Yellow top edge{'s' if len(edges) > 1 else ''}: {listing(edges)}." if edges
                else "All three top edges show side colours.")
        others = [seen[o["id"]] for o in cases if (o["set"], o["group"]) == (c["set"], c["group"]) and o is not c]
        c["clue"] = clue_words.yellow_clue(shown, others, clue_words.last_layer_corners(shown), head)


def vls(say) -> tuple[dict, list]:
    twists = [(*t, -sum(t) % 3) for t in product(range(3), repeat=3)]
    flips = [(*t, sum(t) % 2) for t in product(range(2), repeat=3)]
    states = {(co, eo): vls_state(co, eo) for co in twists for eo in flips}
    if len({bytes(v) for v in states.values()}) != 216:
        raise ValueError("VLS is not 216 cases")
    s = Set(VLS_GOAL, states)
    found: dict = {c: {} for c in states}
    dropped: list = []
    # which edge pattern each page is: what most of its algs solve
    pattern, first = {}, {}
    for key, page in VLS_PAGES.items():
        tally: dict = {}
        for n, case in enumerate(parse_page((RAW / f"set_{page}.html").read_text("utf-8"))):
            algs = [(f"{page} {case.name}", a) for v in case.algs.values() for a in v]
            for _, a in algs:
                got = s.match(strip(a))
                if got:
                    tally[got[0][1]] = tally.get(got[0][1], 0) + 1
                    first.setdefault(got[0], n)
            file(s, algs, "scdb", found, dropped)
        pattern[key] = max(tally, key=tally.get)
    if len(set(pattern.values())) != 7 or (0, 0, 0, 0) in pattern.values():
        raise ValueError(f"the pages are not the seven edge patterns: {pattern}")
    wanted = [(key, co) for key in VLS_PAGES for co in twists]
    s.states = {(co, pattern[key]): states[co, pattern[key]] for key, co in wanted}
    say(f"vls: listed algs filed, {sum(len(found[c]) < LEAST for c in s.states)} cases short")
    for faces, deep, near in (("RUF", 5, 5), ("RUL", 5, 4), ("RUr", 5, 5), ("RUFLD", 5, 4), ("RUFr", 6, 6)):
        search(s, found, faces, deep, near)
        say(f"vls <{faces}>: {sum(different(found[c]) < LEAST for c in s.states)} cases short")
    meta = []
    group = {"front": "Slot corner yellow in front", "right": "Slot corner yellow on the right", "under": "Slot corner yellow underneath"}
    for key in VLS_PAGES:
        eo = pattern[key]
        mine = []
        for co in twists:
            st = states[co, eo]
            slot = next(_spot(i) for p, ii in _loose(st) if p[1] < 1 and len(ii) == 3 for i in ii if st[i] == ord("Y"))
            mine.append((("front", "right", "under").index(slot), first.get((co, eo), 99), co, slot, st))
        for n, (_, _, co, slot, st) in enumerate(sorted(mine), 1):
            meta.append({"id": (co, eo), "cid": f"vls-{key}-{n}", "set": f"vls-{key}", "group": group[slot],
                         "name": f"VLS {key.upper() if key != 'ne' else 'NE'} {n}", "clue": "", "odds": [1, 216]})
    out = finish(s, meta, found)
    for c in out:
        c["id"] = c.pop("cid")
    vls_clues(out)
    return {"source": "speedcubedb.com/a/3x3/VLS", "cases": out}, dropped


# ---------------- ELL ----------------
def ell_state(perm: tuple, eo: tuple) -> bytes:
    s = bytearray(SOLVED)
    for i, (k, f) in enumerate(zip(perm, eo)):
        top, side = SOLVED[EDGE_TOP[k]], SOLVED[EDGE_SIDE[k]]
        s[EDGE_TOP[i]], s[EDGE_SIDE[i]] = (side, top) if f else (top, side)
    return bytes(s)


def _even(perm: tuple) -> bool:
    return sum(a > b for i, a in enumerate(perm) for b in perm[i + 1:]) % 2 == 0


def spun(perm: tuple, eo: tuple, a: int) -> tuple:
    """The same case seen with the top turned: every edge moves ``a`` places, and so does its home."""
    p = tuple((perm[(i - a) % 4] + a) % 4 for i in range(4))
    return p, tuple(eo[(i - a) % 4] for i in range(4))


# the colour of each side, named from the two you see
ELL_COLOUR = ("the front's colour", "the opposite of the right side's colour", "the opposite of the front's colour",
              "the right side's colour")                                        # front, left, back, right, as SIDE has them


def ell_facts(state: bytes) -> list:
    """What the stickers you see of the four edges show: all four on top, and the sides in front and on the right."""
    colour = {SOLVED[EDGE_SIDE[k]]: k for k in range(4)}
    out = []
    for cost, i, on_top in ((1, 0, False), (2, 3, False), (3, 0, True), (3.2, 3, True), (3.6, 2, True), (3.8, 1, True)):
        spot = (EDGE_TOP if on_top else EDGE_SIDE)[i]
        shown = state[spot]
        if shown == ord("Y"):
            continue
        k = colour[shown]
        where = f"on top, the {SIDE[i]} edge" if on_top else f"the {SIDE[i]} edge"
        said = ELL_COLOUR[k]
        if not on_top:
            where = "in front, the edge" if i == 0 else "on the right, the edge"
        out.append(clue_words.Fact(cost, (2 if on_top else 0 if i == 0 else 1), clue_words.sentence(f"{where} shows {said}"),
                                   lambda s, p=spot, v=shown: s[p] == v))
    return out


def ell_say(facts: list) -> str:
    """Two edges read on top are said in one sentence."""
    text = clue_words.say(facts)
    top = re.findall(r"On top, the (\w+) edge shows (.+?)\.", text)
    if len(top) < 2:
        return text
    (a, x), (b, y) = top[:2]
    joined = f"On top, the {a} edge shows {x}, and the {b} edge {y}."
    text = text.replace(f"On top, the {a} edge shows {x}.", joined, 1)
    return text.replace(f" On top, the {b} edge shows {y}.", "", 1)


def ell_clues(cases: list[dict]) -> None:
    """Which edges are flipped, then what tells the case from the others of its group."""
    seen = {c["id"]: apply(SOLVED, c["setup"]) for c in cases}
    for c in cases:
        state = seen[c["id"]]
        flipped = [SIDE[i] for i in (0, 3, 1, 2) if state[EDGE_TOP[i]] != ord("Y")]
        if len(flipped) == 2:
            head = f"The {listing(flipped)} edges are flipped."
        else:
            head = "All four edges show a side colour on top." if flipped else "All four edges are yellow on top."
        render = lambda chosen, h=head: f"{h} {ell_say(chosen)}"
        others = [seen[o["id"]] for o in cases if o["group"] == c["group"] and o is not c]
        got = clue_words.fewest(ell_facts(state), others, render)
        if not got:
            raise ValueError(f"no clue tells {c['id']} apart")
        c["clue"] = render(got)


def ell(say) -> tuple[dict, list]:
    every = [(p, e) for p in permutations(range(4)) if _even(p) for e in product(range(2), repeat=4) if sum(e) % 2 == 0]
    orbits: dict = {}
    for p, e in every:
        orbits.setdefault(min(spun(p, e, a) for a in range(4)), set()).add((p, e))
    orbits.pop(((0, 1, 2, 3), (0, 0, 0, 0)))
    if len(orbits) != 29:
        raise ValueError(f"ELL has {len(orbits)} cases")
    groups = [("0", "No edges flipped"), ("adj", "Two flipped, next to each other"), ("opp", "Two flipped, across"), ("4", "All four flipped")]

    def kind(e: tuple) -> str:
        return {0: "0", 4: "4"}.get(sum(e), "opp" if e[0] == e[2] else "adj")

    canon = {"0": (0, 0, 0, 0), "adj": (1, 0, 0, 1), "opp": (1, 0, 1, 0), "4": (1, 1, 1, 1)}
    picked = []
    for key, members in orbits.items():
        k = kind(key[1])
        # held with the flips where the group has them; of two ways, the one with more edges at home
        best = min((m for m in members if m[1] == canon[k]), key=lambda m: (sum(m[0][i] != i for i in range(4)), m[0] != m[0][::-1], m))
        picked.append((k, best, members))
    picked.sort(key=lambda x: ([g[0] for g in groups].index(x[0]), x[1]))
    states, meta = {}, []
    number: dict = {}
    for k, best, members in picked:
        number[k] = number.get(k, 0) + 1
        cid = f"ell-{k}-{number[k]}"
        states[cid] = ell_state(*best)
        meta.append({"id": cid, "set": "ell", "group": dict(groups)[k], "name": f"ELL {k.upper()} {number[k]}",
                     "clue": "", "odds": [len(members), 96]})
    s = Set(SOLVED, states)
    found: dict = {c: {} for c in states}
    dropped: list = []
    file(s, page_algs("ELL"), "scdb", found, dropped)
    file(s, _app_algs(), "app", found)
    say(f"ell: listed algs filed, {sum(len(found[c]) < LEAST for c in states)} cases short")
    for faces, deep, near in (("MU", 10, 10), ("MUr", 7, 7), ("MURr", 6, 6), ("MURrF", 5, 5)):
        search(s, found, faces, deep, near)
        say(f"ell <{faces}>: {sum(different(found[c]) < LEAST for c in states)} cases short")
    out = finish(s, meta, found)
    ell_clues(out)
    return {"source": "speedcubedb.com/a/3x3/ELL", "cases": out}, dropped


def _app_algs() -> list[tuple[str, str]]:
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
    out = [(c["name"], a["alg"]) for k in ("oll", "pll") for c in data[k] for a in c["algs"]]
    coll_data = json.loads((ROOT / "data" / "coll_cases.json").read_text("utf-8"))
    return out + [(c["name"], a["alg"]) for c in coll_data["cases"] for a in c["algs"]]


# ---------------- CMLL ----------------
def cmll_state(corner_state: bytes) -> bytes:
    """coll's picture of the corners, with what CMLL does not care about blanked."""
    cp, co = coll.read(corner_state)
    s = bytearray(CMLL_GOAL)
    pieces = [tuple(CMLL_GOAL[i] for i in c) for c in CORNERS]
    for i, spots in enumerate(CORNERS):
        for k in range(3):
            s[spots[(co[i] + k) % 3]] = pieces[cp[i]][k]
    return bytes(s)


def cmll(say) -> tuple[list, list]:
    base = coll._cases()
    if len(base) != 42:
        raise ValueError(f"CMLL has {len(base)} cases")
    states, meta, number = {}, [], {}
    for c in base:
        number[c["shape"]] = number.get(c["shape"], 0) + 1
        cid = f"cmll-{c['shape']}-{number[c['shape']]}"
        states[cid] = cmll_state(c["state"])
        name = c["name"] if c["shape"] == "cp" else f"{c['group']} {number[c['shape']]}"
        meta.append({"id": cid, "set": "cmll", "group": c["group"], "name": name,
                     "clue": "", "hold": "", "odds": c["odds"]})
    s = Set(CMLL_GOAL, states)
    found: dict = {c: {} for c in states}
    dropped: list = []
    file(s, page_algs("CMLL"), "scdb", found, dropped)
    file(s, _app_algs(), "app", found)
    say(f"cmll: filed, {sum(different(found[c]) < LEAST for c in states)} cases short")
    for faces, deep, near in (("RUr", 6, 6), ("RUF", 6, 6), ("RUrF", 6, 5)):
        search(s, found, faces, deep, near)
    out = finish(s, meta, found)
    cmll_clues(out)
    return out, dropped


def cmll_clues(cases: list[dict]) -> None:
    """The clue and the hold of every CMLL case, told apart from the other cases of its shape."""
    seen = {}
    for c in cases:
        ways = [clue_words.of_state(apply(CMLL_GOAL, join(c["setup"], t))) for t in TURNS]
        seen[c["id"]] = ways[0], [w for w in ways if clue_words.yellow_spots(w) == clue_words.yellow_spots(ways[0])]
    for c in cases:
        shown, ways = seen[c["id"]]
        others = [w for o in cases if o["group"] == c["group"] and o is not c for w in seen[o["id"]][1]]
        c["clue"], always = clue_words.colour_clue(ways, shown, others)
        c["hold"] = coll.hold_text(shown) + ("" if always else coll.MORE_WAYS)


def write_clues(cases: list[dict]) -> None:
    """The clues of the cases of one of the three files."""
    for prefix, write in (("vls-", vls_clues), ("ell", ell_clues), ("cmll", cmll_clues), ("eo4a", eo_clues)):
        mine = [c for c in cases if c["set"].startswith(prefix)]
        if mine:
            write(mine)


# ---------------- EO4A ----------------
LSE = UP_EDGES + [(at((0, -1, z), (0, -1, 0)), at((0, -1, z), (0, 0, z))) for z in (1, -1)]     # top four, then bottom front and back
LSE_NAMES = ("front", "left", "back", "right", "front", "back")


def eo_state(bad: tuple) -> bytes:
    s = bytearray(EO_GOAL)
    for (a, b), f in zip(LSE, bad):
        if f:
            flip(s, a, b)
    return bytes(s)


def eo_clue(bad: tuple) -> str:
    """The four top edges, then the front edge underneath, whose side in front you see. The edge at the back underneath
    follows from these, as the bad edges always come to an even number."""
    top = [LSE_NAMES[i] for i in (0, 3, 1, 2) if bad[i]]
    if len(top) == 4:
        up = "All four top edges are bad."
    elif top:
        up = f"Bad on top: {listing(top)}."
    else:
        up = "All four top edges are good."
    colour = "white or yellow" if bad[4] else "a side colour"
    return f"{up} The edge at the bottom front shows {colour} in front."


def eo_clues(cases: list[dict]) -> None:
    for c in cases:
        state = apply(EO_GOAL, c["setup"])
        c["clue"] = eo_clue(tuple(int(state[a] != EO_GOAL[a]) for a, _ in LSE))


def eo4a(say) -> tuple[list, list]:
    orbits: dict = {}
    for bad in product(range(2), repeat=6):
        if sum(bad) % 2 == 0 and any(bad):
            key = min(tuple(bad[(i - a) % 4] for i in range(4)) + bad[4:] for a in range(4))
            orbits.setdefault(key, set()).add(bad)
    picked = []
    for members in orbits.values():
        best = max(members, key=lambda b: (b[0], b[3], b[1]))              # bad edges in front first
        picked.append((sum(best[4:]), sum(best[:4]), best, members))
    picked.sort(key=lambda x: (x[0], x[1], x[2]))
    groups = ("Bottom edges good", "One bad edge underneath", "Both bottom edges bad")
    states, meta = {}, []
    for n, (low, high, best, members) in enumerate(picked, 1):
        cid = f"eo4a-{n}"
        states[cid] = eo_state(best)
        meta.append({"id": cid, "set": "eo4a", "group": groups[low], "name": f"{high} top, {low} bottom" + (
            "" if (low, high) not in ((0, 2), (2, 2)) else (", across" if best[0] == best[2] else ", side by side")) + (
            "" if low != 1 else (", front" if best[4] else ", back")), "clue": "", "odds": [len(members), 32]})
    s = Set(EO_GOAL, states)
    found: dict = {c: {} for c in states}
    dropped: list = []
    file(s, page_algs("EO4A"), "scdb", found, dropped)
    say(f"eo4a: {len(states)} cases, {sum(different(found[c]) < LEAST for c in states)} short")
    for faces, deep, near in (("MU", 9, 9),):
        search(s, found, faces, deep, near)
    out = finish(s, meta, found)
    eo_clues(out)
    return out, dropped


def build(say=lambda text: None) -> tuple[dict, dict]:
    """({file name: its data}, {set: algs of the pages that do none of its cases})."""
    started = time.time()
    tell = lambda text: say(f"{text}, {time.time() - started:.0f}s")
    v, v_drop = vls(tell)
    e, e_drop = ell(tell)
    c, c_drop = cmll(tell)
    o, o_drop = eo4a(tell)
    files = {"vls_cases.json": v, "ell_cases.json": e,
             "roux_cases.json": {"source": "speedcubedb.com/a/3x3/CMLL and /EO4A", "cases": c + o}}
    return files, {"vls": v_drop, "ell": e_drop, "cmll": c_drop, "eo4a": o_drop}


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the files as they are
        for name in ("vls_cases.json", "ell_cases.json", "roux_cases.json"):
            clue_words.rewrite(ROOT / "data" / name, write_clues)
        sys.exit()
    files, dropped = build(lambda text: print(text, file=sys.stderr, flush=True))
    for name, data in files.items():
        (ROOT / "data" / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(name, len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs", file=sys.stderr)
    for k, v in dropped.items():
        print(k, "dropped", len(v), v[:60], file=sys.stderr)
