"""Builds data/pyra_cases.json: the last three edges, the last four edges, the last edge of a layer, and the two
steps after a finished top: its three corners, then the three edges of the bottom side. Each case with algs, a clue and how often it comes up.

The algs for the last edges come from SpeedCubeDB pages saved by fetch_raw.py, each checked here. The other sets
and the shortest algs are found by our own search. Run: python -m pipeline.pyra_cases"""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from itertools import combinations, product
from pathlib import Path

from . import pyra
from .pyra import undo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "pyra_cases.json"
SPIN, WHOLE = ("", "U", "U'"), ("", "y", "y'")
SETS = ("insert", "l3e", "l4e", "turn", "base")
WHOLE_SOLVE = ("l3e", "l4e", "base")                                        # one alg finishes the puzzle
TOPS = ("UL", "UR", "UB")


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


def bare(alg: str) -> str:
    """The alg without turns of the top or of the whole puzzle before and after it."""
    t = pyra.parse(alg)
    while t and t[0][0] in "Uy":
        t.pop(0)
    while t and t[-1][0] in "Uy":
        t.pop()
    return " ".join(t)


# ---------------- which case it is ----------------
def at(moves: str) -> tuple[int, int]:
    return pyra._read(pyra.play(moves))[:2]


def _recolour(s: dict) -> dict:
    """The same position with the top solved one turn further: the three upper sides swap their colours on the top's pieces."""
    go = {"G": "R", "R": "B", "B": "G"}
    out = {}
    for piece in pyra.AT:
        keys = pyra.SLOTS[piece]
        got = [s[k] for k in keys]
        top = "Y" not in got or piece == "U"
        out.update({k: go.get(c, c) if top else c for k, c in zip(keys, got)})
    return out


def _back(w: tuple[int, int]) -> str:
    """Moves that make this position from a solved one."""
    return undo(" ".join(pyra._ways(w, pyra._far()[w[0] * 81 + w[1]], 1)[0]))


def _state_of(w: tuple[int, int]) -> dict:
    return pyra.play(_back(w))


def key(w: tuple[int, int]) -> tuple[int, int]:
    """One name for a last edges case, whatever way the top is turned before and after."""
    s, out = _state_of(w), []
    for _ in range(3):
        for u in SPIN:
            out.append(pyra._read(pyra.play(u, s))[:2])
        s = _recolour(s)
    return min(out)


def held(sides: dict, up: str, front: str) -> dict:
    """The same puzzle, held with this corner on top and this edge at the bottom in front."""
    for a, i, b, j in product("ULRB", range(3), "ULRB", range(3)):
        s = pyra.state(sides)
        spot = lambda p: _spun(_spun(p, a, i), b, j)
        if spot(pyra.AT[up]) == pyra.AT["U"] and spot(pyra.AT[front]) == pyra.AT["LR"]:
            return pyra.faces({(spot(p), spot(n)): c for (p, n), c in s.items()})
    raise ValueError((up, front))


def _spun(p, corner, times):
    for _ in range(times):
        p = pyra._spin(corner, p)
    return p


def _twists(sides: dict) -> tuple:
    """How the left, right and back corner are turned, by the side that shows the colour of the bottom."""
    a = pyra._read(pyra._plain(sides))[1]
    return tuple((a // 3 ** (3 - "ULRB".index(c))) % 3 for c in "LRB")


def _corners_right(sides: dict) -> dict:
    """With the top done but turned, the lower corners are read against the top: turn it back first."""
    return next(n for u in SPIN if (n := pyra.after(sides, u)) and pyra._read(pyra._plain(n))[1] // 27 == 0)


def does(c: dict, end: dict) -> bool:
    """Is the job of this set done? The last edge finishes a layer, turning corners keeps the top."""
    if c["set"] == "insert":
        return ("U", "") in pyra.done(end, "layer")
    if c["set"] == "turn":
        return ("U", "") in pyra.done(end, "top") and ("U", "") in pyra.done(end, "corners")
    return pyra.solved(pyra.state(end))


def fits(start: str | dict, alg: str, c: dict | None = None) -> tuple[str, str] | None:
    """The turn that brings the picture to where the alg starts, and the turn of the top that is left afterwards."""
    s = pyra.play(start) if isinstance(start, str) else start
    for y, u in sorted(product(WHOLE, SPIN), key=lambda p: (bool(p[0]) + bool(p[1]), bool(p[0]))):
        end = pyra.play(join(y, u, alg), s)
        if c and c["set"] not in WHOLE_SOLVE:
            if does(c, pyra.faces(end)):
                return join(y, u), ""
            continue
        for last in SPIN:
            if pyra.solved(pyra.play(last, end) if last else end):
                return join(y, u), last
    return None


# ---------------- the clue ----------------
WHERE = {"UL": "left", "UR": "right", "UB": "back"}
SIDES = {"F": "in front", "L": "on the left side", "R": "on the right side"}
THE = {"F": "front", "L": "left side", "R": "right side"}


def _colour(s: dict, piece: str, side: str) -> str:
    return s[pyra.AT[piece], pyra._N[side]]


def _spots() -> list[tuple]:
    return [(e, f) for e in ("LR", *TOPS) for f in "FLR" if e in pyra.FACES[f]]


def facts(s: dict) -> dict:
    """Every sticker of the last four edges, by the side on which the top corner shows the same colour. Y is the bottom's."""
    where = {_colour(s, "U", f): f for f in "FLR"} | {"Y": "Y"}
    return {(e, f): where[_colour(s, e, f)] for e, f in _spots()} | {("LR", "D"): where[_colour(s, "LR", "D")]}


def yellow(s: dict) -> tuple[str, str]:
    """Where the edge of the bottom layer is, and the side that shows its yellow."""
    return next(k for k, v in facts(s).items() if v == "Y")


def _start(s: dict) -> str:
    e, f = yellow(s)
    if e == "LR":
        return "The bottom layer is done." if f == "D" else "The front bottom edge is in its place and shows yellow in front."
    return f"The edge at the top {WHERE[e]} shows yellow {SIDES[f]}."


def _say(e: str, sides: list, got: list) -> str:
    name = "the front bottom edge" if e == "LR" else f"the {WHERE[e]} edge"
    if len(sides) == 2 and got == sides:
        return f"{name} matches the top corner on both sides"
    f, g = sides[0], got[0]
    if f == g:
        return f"{name} matches the top corner {SIDES[f]}"
    if e == "LR":
        return f"{name} has the colour that the top corner shows {SIDES[g]}"
    return f"{name} shows {SIDES[f]} the colour that the top corner has {SIDES[g]}"


def clue(s: dict, others: list[dict]) -> str:
    """The least you have to see to know this case among those with the yellow in the same place."""
    f, mine = facts(s), []
    here = yellow(s)
    rest = [facts(o) for o in others if yellow(o) == here]
    for e in ("LR", *TOPS):
        if e == here[0]:
            continue
        both = [x for x in "FLR" if (e, x) in f]
        if len(both) == 2 and all(f[e, x] == x for x in both):
            mine.append((0, e, both, both))
        for x in both:
            if f[e, x] != "Y":
                mine.append(((1 if f[e, x] == x else 2) + (x != "F") * .5, e, [x], [f[e, x]]))
    fits_other = lambda items, o: all(o.get((e, x)) == g for _, e, xs, gs in items for x, g in zip(xs, gs))
    for n in range(0, 4):
        found = [c for c in combinations(sorted(mine, key=lambda m: m[0]), n) if not any(fits_other(c, o) for o in rest)]
        if found:
            best = min(found, key=lambda c: sum(m[0] for m in c))
            said = [_say(e, xs, gs) for _, e, xs, gs in best]
            more = " and ".join(said)
            return join(_start(s), more[:1].upper() + more[1:] + "." if more else "")
    raise ValueError("nothing tells this case apart")


def _views(s: dict) -> list[dict]:
    """The three ways the top can be turned."""
    return [pyra.play(u, s) if u else s for u in SPIN]


# ---------------- all of it ----------------
GROUPS = {"L3E": "Three edges", "Flipped Edges": "Flips", "Polish Flip": "Polish flips", "Separated Bar": "Separated bar",
          "Connected Bar": "Connected bar", "No Bar": "Without a bar", "Last Layer": "Last three edges"}
NAMES = {"AntiSune": "Anti-Sune", "SUS": "SUS", "Anti SUS": "Anti-SUS", "DR Flip": "Bottom Flip"}


def _solver(start: str, most: int = 2) -> tuple[int, list[str]]:
    best, algs = 99, []
    for before, u, y in product(SPIN, SPIN, WHOLE):
        got = pyra.solve(pyra.net(join(before, start, u, y)), 30)
        if got["moves"] < best:
            best, algs = got["moves"], []
        if got["moves"] == best:
            algs += [a for a in got["solutions"] if a not in algs]
    return best, sorted(algs, key=_ease)


def _ease(alg: str) -> tuple:
    """Rather R, L and U than B, and few changes of corner."""
    t = alg.split()
    return sum(m[0] == "B" for m in t), len({m[0] for m in t}), t[0][0] == "U", alg


def _algs(c: dict, listed: list[str]) -> list[dict]:
    least, quick = _solver(c["setup"])
    out = []
    for source, algs in (("scdb", listed), ("solver", quick)):
        kept = 0
        for alg in algs:
            alg = bare(alg)
            if any(a["alg"] == alg for a in out) or (source == "solver" and (kept == 2 or any(a["shortest"] for a in out if a["from"] == "scdb"))):
                continue
            got = fits(c["setup"], alg)
            if not got:
                print("left out, solves another case:", c["name"], alg)
                continue
            n = pyra.length(alg)
            out.append({"alg": alg, "turn": got[0], "last": got[1], "moves": n, "shortest": n == least, "from": source})
            kept += 1
    return out


def _reach(goal: list[int], most: int) -> dict:
    """Moves to the nearest of these positions, for every position within `most` moves of one."""
    edges, corners = pyra._tables()
    far, front = {g: 0 for g in goal}, list(goal)
    for d in range(1, most + 1):
        new = []
        for n in front:
            e, a = divmod(n, 81)
            for eg, ag in zip(edges, corners):
                m = eg[e] * 81 + ag[a]
                if m not in far:
                    far[m] = d
                    new.append(m)
        front = new
    return far


def _find(start: str, far: dict, more: int = 0) -> list[str]:
    edges, corners = pyra._tables()
    e, a = at(start)
    out = []

    def go(e, a, left, last, path):
        if not left:
            out.append(" ".join(path))
            return
        for t in range(8):
            if t // 2 != last:
                x, y = edges[t][e], corners[t][a]
                if far.get(x * 81 + y, 99) < left:
                    go(x, y, left - 1, t // 2, path + [pyra.TURNS[t]])
    go(e, a, far[e * 81 + a] + more, -1, [])
    return sorted(out, key=_ease)


# the last edge of a layer. The setup of each is the way back from its alg
INSERT = [("insert-right", "From the right", "R U' R'"), ("insert-left", "From the left", "L' U L"), ("insert-flip", "Flipped in place", "L' U L U' R U' R'")]
INSERT_CLUE = {"insert-right": "The yellow edge is at the top left. Yellow is on the left side, and the front matches the front side.",
               "insert-left": "The yellow edge is at the top right. Yellow is on the right side, and the front matches the front side.",
               "insert-flip": "The edge is in its place and shows yellow in front."}


def _corner_words(tw: tuple) -> tuple[str, str]:
    """A name and a clue for the way the three lower corners are turned. 1: the corner itself has turned clockwise."""
    s = pyra.play("")
    side = {}
    for c in "LRB":
        for t in (1, 2):
            n = pyra.play(c + ("" if t == 1 else "'"))
            side[c, t] = next(f for f in "FLR" if c in pyra.FACES[f] and n[pyra.AT[c], pyra._N[f]] == "Y")
    parts = [f"the {pyra.PLACE[c]} corner shows yellow {SIDES[side[c, t]]}" for c, t in zip("LRB", tw) if t]
    if len(parts) == 3:
        same = len(set(tw)) == 1
        text = "All three corners are turned. " if same else ""
    else:
        text = ""
    more = ", ".join(parts[:-1]) + " and " + parts[-1] if len(parts) > 1 else parts[0]
    n = [t for t in tw if t]
    way = {1: "clockwise", 2: "anticlockwise"}
    if len(n) == 1:
        name = f"One corner, {way[n[0]]}"
    elif len(set(n)) == 1:
        name = f"{'Two' if len(n) == 2 else 'Three'} corners, {way[n[0]]}"
    elif len(n) == 2:
        name = f"Two corners, {'away from' if side['L', tw[0]] == 'L' else 'towards'} each other"
    else:
        name = f"Three corners, two {way[max(set(n), key=n.count)]}"
    return name, text + more[0].upper() + more[1:] + "."


def _turn_cases() -> list[dict]:
    good = pyra._good("top")[("U", "")]
    es = [e for e in good[0][0]]
    far = _reach([e * 81 for e in es], 9)
    out, seen = [], set()
    solved_edges = pyra._PNO[tuple(range(6))] * 32
    order = sorted(product(range(3), repeat=3), key=lambda t: (sum(x > 0 for x in t), len(set(t) - {0}), t[2] > 0, t))
    for tw in order:
        ring = [tw]                                                          # going around the top: left, back, right
        for _ in range(2):
            l, r, b = ring[-1]
            ring.append((b, l, r))
        if not any(tw) or min(ring) in seen:
            continue
        seen.add(min(ring))
        a = tw[0] * 9 + tw[1] * 3 + tw[2]
        # the edges below do not matter, so take the position that is closest to a finished top and corners
        e = min(es, key=lambda e: far.get(e * 81 + a, 99))
        way = pyra._ways((e, a), pyra._far()[e * 81 + a], 1)[0]
        setup = undo(" ".join(way))
        name, text = _corner_words(tw)
        algs = _find(setup, far)
        c = {"id": f"turn-{len(out) + 1}", "set": "turn", "group": {1: "One corner", 2: "Two corners", 3: "Three corners"}[sum(x > 0 for x in tw)],
             "name": name, "clue": text, "setup": setup, "net": pyra.net(setup), "odds": len(set(ring)), "also": [], "angles": []}
        least = pyra.length(algs[0])
        c["algs"] = [{"alg": x, "turn": "", "last": "", "moves": least, "shortest": True, "from": "solver"} for x in algs[:4]]
        out.append(c)
    return out


LOWER = (("LR", "F", "front"), ("LB", "L", "left"), ("RB", "R", "right"))


def _base_words(s: dict) -> tuple[str, str]:
    """A name and a clue for the three edges of the bottom side, everything else being solved."""
    own = {"G": "F", "R": "L", "B": "R", "Y": "Y"}
    shows = {f: own[s[pyra.AT[e], pyra._N[f]]] for e, f, _ in LOWER}
    side = {"F": "front", "L": "left side", "R": "right side"}
    say = {f: "is right" if shows[f] == f else "shows yellow" if shows[f] == "Y" else f"has the colour of the {side[shows[f]]}" for f in shows}
    flips = sum(v == "Y" for v in shows.values())
    same = sum(v == f for f, v in shows.items())
    # which way the pieces have to go around, as you look at the bottom
    piece = {e: next(i for i, x in enumerate(pyra.EDGES) if frozenset(s[k] for k in pyra.SLOTS[e]) == frozenset(pyra._HOME[x])) for e, _, _ in LOWER}
    way = "" if same else "clockwise" if pyra.EDGES[piece["LR"]] == "RB" else "anticlockwise"
    name = "Two flipped" if same else f"Three go around {way}" + (", two flipped" if flips else "")
    f, l, r = (say[x] for x in "FLR")
    return name, f"The bottom edge in front {f}, the left one {l} and the right one {r}."


def _base_cases() -> list[dict]:
    goal = pyra._good("top")[("U", "")][0][0]
    out, seen = [], set()
    for e in sorted(goal):
        ring = [pyra._read(pyra._plain(pyra.net(join(_back((e, 0)), y))))[0] for y in WHOLE] if e != pyra._PNO[tuple(range(6))] * 32 else [None]
        if ring[0] is None or min(ring) in seen:
            continue
        seen.add(min(ring))
        best = min(((alg, y) for y in WHOLE for alg in pyra.solve(pyra.net(join(_back((e, 0)), y)), 60)["solutions"]), key=lambda p: _ease(p[0]))
        setup = undo(best[0])
        s = pyra.play(setup)
        name, text = _base_words(s)
        c = {"id": "", "set": "base", "group": "The bottom side", "name": name, "clue": text, "setup": setup, "net": pyra.net(setup), "odds": len(set(ring)), "also": [], "angles": [], "algs": []}
        n = pyra.length(best[0])
        for alg in sorted({a for y in WHOLE for a in pyra.solve(pyra.net(join(setup, y)), 60)["solutions"]}, key=lambda a: (a != best[0], _ease(a)))[:5]:
            got = fits(setup, alg)
            c["algs"].append({"alg": alg, "turn": got[0], "last": got[1], "moves": n, "shortest": True, "from": "solver"})
        out.append(c)
    out.sort(key=lambda c: (c["name"].count("flipped"), c["name"]))
    for i, c in enumerate(out):
        c["id"] = f"base-{i + 1}"
    return out


def _insert_cases() -> list[dict]:
    es, as_ = pyra._good("layer")[("U", "")][0]
    far = _reach([e * 81 + a for e in es for a in as_], 7)
    out = []
    for cid, name, alg in INSERT:
        setup = undo(alg)
        algs = [alg] + [a for a in _find(setup, far) if a != alg and a.split()[-1][0] != "U"][:3]
        out.append({"id": cid, "set": "insert", "group": "The last edge of a layer", "name": name, "clue": INSERT_CLUE[cid], "setup": setup, "net": pyra.net(setup),
                    "odds": {"insert-flip": 1}.get(cid, 3), "also": [], "angles": [],
                    "algs": [{"alg": a, "turn": "", "last": "", "moves": pyra.length(a), "shortest": pyra.length(a) == far[at(setup)[0] * 81 + at(setup)[1]], "from": "app" if a == alg else "solver"} for a in algs]})
    return out


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    from .ingest import parse_page
    page = lambda n: parse_page((raw / f"pyra_{n}.html").read_text("utf-8"))
    found: dict[tuple, dict] = {}
    for sid in ("L3E", "L4E"):
        for p in page(sid):
            algs = [a for v in p.algs.values() for a in v]
            first = next(a for a in algs if ("U", "LR") in pyra.done(pyra.net(undo(bare(a))), "v"))
            setup = undo(bare(first))
            k = key(at(setup))
            if k in found:
                c = found[k]
                if p.name not in (c["source"], *c["also"]):
                    c["also"].append(p.name)
                c["listed"] += algs
                continue
            name = NAMES.get(p.name, p.name)
            found[k] = {"id": f"{'l3e' if sid == 'L3E' else 'l4e'}-{name.lower().replace(' ', '-')}", "set": sid.lower(), "group": GROUPS.get(p.subgroup, "Last three edges"),
                        "name": name, "setup": setup, "net": pyra.net(setup), "also": [] if name == p.name or p.name == "AntiSune" else [p.name], "source": p.name, "listed": [bare(first), *algs]}
    size: dict[tuple, int] = {}
    es, as_ = pyra._good("v")[("U", "LR")][0]
    for e in es:
        for a in as_:
            if a // 27 == 0:
                size[k] = size.get(k := key((e, a)), 0) + 1
    cases = list(found.values())
    states = {c["id"]: pyra.play(c["setup"]) for c in cases}
    done = pyra.play("")
    for k, c in found.items():
        c["odds"] = size[k]
        others = [v for i, s in states.items() if i != c["id"] for v in _views(s)] + [done]
        s = states[c["id"]]
        c["clue"] = clue(s, others)
        c["angles"] = [{"turn": u, "net": pyra.faces(v), "clue": clue(v, others)} for u, v in zip(SPIN[1:], _views(s)[1:])]
        e, f = yellow(s)
        c["yellow"] = ("done" if f == "D" else "flipped") if e == "LR" else "left" if (e, f) in (("UL", "F"), ("UR", "R"), ("UB", "L")) else "right"
        c["algs"] = _algs(c, c.pop("listed"))
        c.pop("source")
    order = list(GROUPS.values())
    cases.sort(key=lambda c: (c["set"], order.index(c["group"])))
    return {"source": "speedcubedb.com/a/Pyraminx", "cases": _insert_cases() + cases + _turn_cases() + _base_cases()}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "pyra_cases.json").read_text("utf-8"))


@lru_cache(None)
def by_id() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


@lru_cache(None)
def _keys() -> dict:
    return {key(at(c["setup"])): c["id"] for c in load()["cases"] if c["set"] in ("l3e", "l4e")}


@lru_cache(None)
def _turns() -> dict:
    out = {}
    for c in load()["cases"]:
        if c["set"] == "turn":
            n = c["net"]
            for y in WHOLE:
                out[_twists(_corners_right(pyra.after(n, y)))] = c["id"]
    return out


@lru_cache(None)
def _bases() -> dict:
    return {pyra._read(pyra._plain(pyra.after(c["net"], y)))[0]: c["id"] for c in load()["cases"] if c["set"] == "base" for y in WHOLE}


NAME = {"G": "green", "R": "red", "B": "blue", "Y": "yellow"}


def which(sides: dict) -> list[dict]:
    """The cases on this puzzle, however it is held: which side goes to the bottom and which in front, and the first alg."""
    out = []
    if pyra.solve(sides, 1)["moves"] <= 1:
        return out
    layers = {c for c, _ in pyra.done(sides, "layer")}
    for corner, open_edge in pyra.done(sides, "v"):
        if corner in layers and any(w["corner"] == corner for w in out):
            continue
        n = held(sides, corner, open_edge)
        c = by_id()[_keys()[key(pyra._read(pyra._plain(n))[:2])]]
        out.append({"corner": corner, **_first(n, c)})
    for corner, _ in pyra.done(sides, "top"):
        n = held(sides, corner, next(e for e in pyra.EDGES if corner not in e))
        flat = _corners_right(n)
        cid = _turns().get(_twists(flat)) or _bases().get(pyra._read(pyra._plain(flat))[0])
        if cid:
            out.append({"corner": corner, **_first(n, by_id()[cid])})
    return out


def _first(n: dict, c: dict) -> dict:
    # the colour of a side is the one its solved pieces show: for the bottom and the front the two lower corners, or the top
    s = pyra.state(n)
    bottom = NAME[next(iter(set("GRBY") - {s[k] for k in pyra.SLOTS["U"]}))]
    a = c["algs"][0]
    got = fits(_state_of(pyra._read(pyra._plain(n))[:2]), a["alg"], c)                                   # a tip that is not turned yet changes nothing
    front = NAME[s[pyra.AT["L"], pyra._N["F"]]] if c["set"] not in ("turn", "base") else NAME[s[pyra.AT["U"], pyra._N["F"]]]
    return {"case": c["id"], "set": c["set"], "bottom": bottom, "front": front, "net": n, "alg": a["alg"], "turn": got[0], "last": got[1]}


def check(cid: str, alg: str) -> dict | None:
    """The turns an alg of your own needs from the picture, or None when it does not solve the case."""
    c = by_id()[cid]
    got = fits(c["setup"], alg, c)
    return got and {"turn": got[0], "last": got[1], "moves": pyra.length(alg)}


def drill(cid: str, rng) -> dict:
    """A scramble that leaves this case, from a solved puzzle, at any angle."""
    c = by_id()[cid]
    first = rng.choice(SPIN) if c["set"] != "base" else ""
    if c["set"] in ("insert", "turn"):                                       # what these sets leave open is mixed up as well
        es, as_ = pyra._good("layer" if c["set"] == "insert" else "top")[("U", "")][0]
        first = _back((rng.choice(sorted(es)), rng.choice(sorted(as_)) if c["set"] == "insert" else 0))
    s = pyra.play(join(first, c["setup"], rng.choice(WHOLE), rng.choice(SPIN)))
    return {"case": cid, "scramble": pyra.written(pyra.faces(s), rng, 9)}


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
