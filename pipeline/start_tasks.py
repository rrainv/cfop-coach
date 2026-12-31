"""Exercises for the lessons from the first solve to CFOP: white edges, the whole cross, good and bad edges, following a
corner through the cross, and joining a pair. Every cube is held with yellow on top and green in front.

make(kind, rng) gives one, check(kind, setup, text, ...) judges moves somebody typed."""
from __future__ import annotations

import json
import random
from collections import deque
from functools import lru_cache
from pathlib import Path

from .cross import FACES, MOVES, _INV, _SOLVED, _T, _to_state, cross_length, cross_solutions, easy_cross, random_scramble
from .cube import Cube, typed_moves

DATA = Path(__file__).resolve().parent.parent / "data" / "cfop_dataset.json"
SIDES = "GOBR"                                                # front, right, back, left: the order of the cross edges in cross.py
WORD = {"G": "green", "O": "orange", "B": "blue", "R": "red"}
#: kinds with typed moves: how many edges, how long the shortest way is
EDGES = {"edge": (1, (1, 2, 3)), "edges": (2, (3, 4)), "order": (4, (3, 4)), "cross": (4, (4, 5)), "short-cross": (4, (2, 3))}
PAIRS = ("joined", "same", "different", "white", "stuck")
KINDS = (*EDGES, "eo", "follow", "colours", "next-corner", "next-edge", *(f"pair-{p}" for p in PAIRS))
PLACES = {(1, 1, 1): "Top, front right", (-1, 1, 1): "Top, front left", (1, 1, -1): "Top, back right", (-1, 1, -1): "Top, back left",
          (1, -1, 1): "Bottom, front right", (-1, -1, 1): "Bottom, front left", (1, -1, -1): "Bottom, back right", (-1, -1, -1): "Bottom, back left"}

EDGE_PLACES = {(0, 1, 1): "Top front", (1, 1, 0): "Top right", (0, 1, -1): "Top back", (-1, 1, 0): "Top left"}
#: ways to take the pair of another slot out: the back right one and the front left one
OUT = {"BO": ("R' U R", "R' U' R", "R' U2 R"), "GR": ("L' U L", "L' U' L", "L' U2 L")}


# ---- white edges
@lru_cache(maxsize=None)
def _far(want: tuple[int, ...]) -> dict:
    """How many turns bring these edges home (or, for the order, next to each other in the right way), for every place they can have."""
    start = tuple(_SOLVED[i] for i in want)
    dist, todo = {start: 0}, deque([start])
    while todo:
        s = todo.popleft()
        for m in MOVES:
            n = tuple(_T[m][x] for x in s)
            if n not in dist:
                dist[n] = dist[s] + 1; todo.append(n)
    return dist


def _ways(state: tuple, want: tuple[int, ...], limit: int = 4) -> list[str]:
    dist, out = _far(want), []

    def go(s, path):
        if len(out) >= limit:
            return
        if not dist[s]:
            out.append(" ".join(path)); return
        for m in MOVES:
            if path and path[-1][0] == m[0]:
                continue
            n = tuple(_T[m][x] for x in s)
            if dist[n] == dist[s] - 1:
                go(n, [*path, m])
    go(state, [])
    return out


def _ordered(state: tuple) -> bool:
    return any(tuple(_T[m][x] for x in state) == _SOLVED for m in ("D", "D2", "D'")) or state == _SOLVED


def _edges(kind: str, rng: random.Random) -> dict:
    n, far = EDGES[kind]
    if n == 4:
        r = easy_cross(rng.choice(far), "D", rng.randrange(1 << 30))
        return {"kind": kind, "setup": r["scramble"], "want": SIDES}
    while True:
        want = tuple(sorted(rng.sample(range(4), n)))
        setup = random_scramble(rng, 14)
        at = _to_state(setup, "D")
        if _far(want)[tuple(at[i] for i in want)] in far:
            return {"kind": kind, "setup": setup, "want": "".join(SIDES[i] for i in want)}


def _check_edges(kind: str, setup: str, text: str, want: str) -> dict:
    if any(c not in SIDES for c in want) or not want or len(set(want)) < len(want):
        raise ValueError("unknown edges")
    moves = typed_moves(text)
    if any(t[0] not in FACES for t in moves.split()):
        raise ValueError("Hold the cube still here: use only turns of the six sides.")
    idx = tuple(SIDES.index(c) for c in want)
    start, end = _to_state(setup, "D"), _to_state(f"{setup} {moves}", "D")
    count = len(moves.split())
    if len(idx) == 4:
        ways, short = cross_solutions(setup, "D", 4), cross_length(setup, "D")
    else:
        ways = _ways(tuple(start[i] for i in idx), idx); short = _far(idx)[tuple(start[i] for i in idx)]
    best = [{"alg": w, "moves": short} for w in ways]
    if not moves:
        return {"ok": False, "best": best}
    home = [i for i in idx if end[i] == _SOLVED[i]]
    if kind == "order" and _ordered(end):
        turn = 0 if end == _SOLVED else 1
        return {"ok": True, "moves": count, "short": short, "best": best, "say": "" if not turn else "The order is right. One turn of the bottom finishes it."}
    if len(home) == len(idx):
        return {"ok": True, "moves": count, "short": short, "best": best, "say": ""}
    off = [WORD[SIDES[i]] for i in idx if i not in home]
    white_down = [i for i in idx if end[i] in _SOLVED]
    why = "None of the edges is in its place yet." if len(off) == len(idx) > 1 else f"The {off[0]} and white edge is not in its place yet." if len(off) == 1 else f"{len(off)} of the {len(idx)} edges are not in their places yet: {', '.join(off)}."
    if kind == "order" and len(white_down) == 4:
        why = "All four are at the bottom, but in the wrong order. Going round from the front to the right: green, orange, blue, red."
    return {"ok": False, "moves": count, "best": best, "why": why}


# ---- good and bad edges
def edge_at(cube: Cube, colours: str) -> dict:
    """Where the edge with these two colours is: {normal: colour}, and its place."""
    by: dict = {}
    for p, n, c in cube.stickers:
        if sum(map(abs, p)) == 2:
            by.setdefault(p, {})[n] = c
    return next({"at": p, "stickers": s} for p, s in by.items() if sorted(s.values()) == sorted(colours))


def read_edge(p: tuple, s: dict) -> tuple[bool, str]:
    """(is it bad, the rule in words), read as the lesson says: yellow or white on top, green in front."""
    first = next(n for n in s if (n[1] if p[1] else n[2]))
    a, b = s[first], next(c for n, c in s.items() if n != first)
    side = "up" if p[1] == 1 else "down" if p[1] == -1 else "to the front" if p[2] == 1 else "to the back"
    name = {**WORD, "W": "white", "Y": "yellow"}
    if a in "WY":
        return False, f"The sticker that faces {side} is {name[a]}: good."
    if a in "OR":
        return True, f"The sticker that faces {side} is {name[a]}: bad."
    return b in "WY", f"The sticker that faces {side} is {name[a]}, so look at the other one. It is {name[b]}: {'bad' if b in 'WY' else 'good'}."


def _eo(rng: random.Random) -> dict:
    want = rng.random() < .5                                   # as many bad ones as good ones
    while True:
        setup, c = random_scramble(rng, 9), "W" + rng.choice(SIDES)
        e = edge_at(Cube.solved().apply(setup), c); p = e["at"]
        if not (p[1] == 1 or p[1] == 0 and p[2] == 1):            # in sight without turning the cube
            continue
        bad, why = read_edge(p, e["stickers"])
        if bad == want:
            return {"kind": "eo", "setup": setup, "edge": c, "name": f"{WORD[c[1]]} and white", "answer": "bad" if bad else "good", "why": why}


# ---- follow a corner through the cross
def corner_at(cube: Cube, colours: str) -> tuple:
    by: dict = {}
    for p, _n, c in cube.stickers:
        if sum(map(abs, p)) == 3:
            by.setdefault(p, []).append(c)
    return next(p for p, cs in by.items() if sorted(cs) == sorted(colours))


def _follow(rng: random.Random) -> dict:
    while True:
        r = easy_cross(rng.choice((3, 4)), "D", rng.randrange(1 << 30)); start = Cube.solved().apply(r["scramble"]); alg = r["solutions"][0]
        i = rng.randrange(4); c = "W" + SIDES[i] + SIDES[(i + 1) % 4]
        a, b = corner_at(start, c), corner_at(start.apply(alg), c)
        if a[1] == 1 and a != (-1, 1, -1):                          # it may stay where it is, and that is worth knowing
            others = rng.sample([p for p in PLACES if p != b and p != a], 2 if a != b else 3)
            shown = sorted({a, b, *others}, key=list(PLACES).index)
            return {"kind": "follow", "setup": r["scramble"], "alg": alg, "corner": c, "name": f"white, {WORD[c[1]]} and {WORD[c[2]]}",
                    "from": PLACES[a], "answer": PLACES[b], "choices": [PLACES[p] for p in shown]}


# ---- pairs
def _pair_kind(cube: Cube) -> str:
    """Which of the lessons a pair for the front right slot belongs to."""
    corner = {n: c for p, n, c in cube.stickers if p == corner_at(cube, "WGO")}; at = corner_at(cube, "WGO")
    e = edge_at(cube, "GO")
    if at[1] != 1 or e["at"][1] != 1:
        return "stuck"
    if corner[(0, 1, 0)] == "W":
        return "white"
    same = corner[(0, 1, 0)] == e["stickers"][(0, 1, 0)]
    near = abs(at[0] - e["at"][0]) + abs(at[2] - e["at"][2]) == 1
    if same and near and all(corner.get(n) == c for n, c in e["stickers"].items()):
        return "joined"
    return "same" if same else "different"


@lru_cache(maxsize=1)
def pairs() -> dict:
    """{kind: [(case, setup)]} over the 41 cases of the library, each with the top turned in all four ways."""
    out: dict = {k: [] for k in PAIRS}
    for c in json.loads(DATA.read_text(encoding="utf-8"))["stages"]["f2l"]:
        for u in ("", " U", " U2", " U'"):
            setup = c["setup"] + u; cube = Cube.solved().apply(setup)
            if not cube.f2l_solved():
                out[_pair_kind(cube.held())].append((c["id"], setup))
    return out


@lru_cache(maxsize=1)
def _algs() -> dict:
    out = {}
    for c in json.loads(DATA.read_text(encoding="utf-8"))["stages"]["f2l"]:
        texts = [a["alg"] for a in c["algs"] if not a.get("slot_rot") and all(m[0] in "RULF" for m in a["alg"].split())]
        out[c["id"]] = texts or [a["alg"] for a in c["algs"] if not a.get("slot_rot")]
    return out


def _done(setup: str, moves: str) -> bool:
    return Cube.solved().apply(setup).apply(moves).f2l_solved()


def _join(first: str, alg: str) -> str:
    """A turn of the top in front of an alg, joined with the turn it may begin with."""
    if not first or alg.split()[0][0] != "U":
        return f"{first} {alg}".strip()
    n = lambda m: {"": 1, "2": 2, "'": 3}[m[1:]]
    head, *rest = alg.split(); k = (n(first) + n(head)) % 4
    return " ".join([*(["", "U", "U2", "U'"][k:k + 1] if k else []), *rest])


def _pair_ways(case, setup: str) -> list[dict]:
    """Ways of the library for this position, each played through on the simulator."""
    seen = {}
    for alg in _algs().get(case, []):
        for u in ("", "U", "U2", "U'"):
            text = _join(u, alg)
            if text and _done(setup, text):
                seen[text] = sum(t[0] not in "xyz" for t in text.split()); break
    return [{"alg": a, "moves": n} for a, n in sorted(seen.items(), key=lambda x: (any(c in x[0] for c in "xyz"), x[1], x[0]))[:3]]          # those without turning the cube first


@lru_cache(None)
def _hidden() -> list:
    """The pairs with different colours on top that do not go straight in, so that one piece has to be hidden first."""
    return [(c, s) for c, s in pairs()["different"] if min(w["moves"] for w in _pair_ways(c, s)) > 4]


def _pair(kind: str, rng: random.Random) -> dict:
    case, setup = rng.choice(_hidden() if kind == "pair-different" else pairs()[kind[5:]])
    return {"kind": kind, "setup": setup, "case": str(case)}


def _check_pair(kind: str, setup: str, text: str) -> dict:
    case = next((c for c, s in pairs()[kind[5:]] if s == setup), None)
    if case is None:
        raise ValueError("unknown position")
    moves, best = typed_moves(text), _pair_ways(case, setup)
    if not moves:
        return {"ok": False, "best": best}
    count = sum(t[0] not in "xyz" for t in moves.split())
    if _done(setup, moves):
        return {"ok": True, "moves": count, "short": min((b["moves"] for b in best), default=count), "best": best, "say": ""}
    cube = Cube.solved().apply(setup).apply(moves).held(); home = Cube.solved()
    down = {(p, n): c for p, n, c in cube.stickers if p[1] == -1 and sum(map(abs, p)) == 2}
    cross = all(down[(p, n)] == c for p, n, c in home.stickers if (p, n) in down)
    return {"ok": False, "moves": count, "best": best, "why": "The pair is not in yet, and the cross is whole." if cross else "The cross is broken. A side turn was not turned back."}


def _colours(rng: random.Random) -> dict:
    kind = rng.choice(("same", "different")); case, setup = rng.choice([x for k in (("same", "joined") if kind == "same" else ("different",)) for x in pairs()[k]])
    cube = Cube.solved().apply(setup).held(); at = corner_at(cube, "WGO"); e = edge_at(cube, "GO")
    name = lambda c: {**WORD, "W": "white"}[c]
    top = next(c for p, n, c in cube.stickers if p == at and n == (0, 1, 0))
    return {"kind": "colours", "setup": setup, "case": str(case), "answer": kind, "corner": name(top), "edge": name(e["stickers"][(0, 1, 0)])}


def _next_pair(kind: str, rng: random.Random) -> dict:
    """One pair goes in; where is a piece of the next one afterwards? Both places are in the top layer."""
    corner = kind == "next-corner"; places = {p: w for p, w in PLACES.items() if p[1] == 1} if corner else EDGE_PLACES
    stay = rng.random() < .4                                    # often enough that staying is a real answer
    while True:
        case, setup = rng.choice(pairs()[rng.choice(("joined", "different"))]); c = rng.choice(tuple(OUT))
        setup = f"{rng.choice(OUT[c])} {setup}"; start = Cube.solved().apply(setup)
        way = next((w for w in _pair_ways(case, setup.split(" ", 3)[3]) if w["moves"] <= 4 and not any(x in w["alg"] for x in "xyz")), None)
        if not way:
            continue
        where = (lambda k: corner_at(k, "W" + c)) if corner else (lambda k: edge_at(k, c)["at"])
        a, b = where(start), where(start.apply(way["alg"]))
        if a in places and b in places and a != (-1, 1, -1) and (a == b) == stay:
            name = f"{WORD[c[0]]} and {WORD[c[1]]}"
            return {"kind": kind, "setup": setup, "alg": way["alg"], "piece": ("W" if corner else "") + c, "name": f"white, {name}" if corner else name,
                    "from": places[a], "answer": places[b], "choices": list(places.values())}


def make(kind: str, rng: random.Random) -> dict:
    if kind in EDGES:
        return _edges(kind, rng)
    if kind.startswith("pair-") and kind in KINDS:
        return _pair(kind, rng)
    if kind.startswith("next-"):
        return _next_pair(kind, rng)
    return {"eo": _eo, "follow": _follow, "colours": _colours}[kind](rng)


def check(kind: str, setup: str, text: str, want: str = "") -> dict:
    if len(text) > 300 or len(setup) > 200:
        raise ValueError("That is too long.")
    if kind in EDGES:
        return _check_edges(kind, setup, text, want)
    if kind.startswith("pair-") and kind in KINDS:
        return _check_pair(kind, setup, text)
    raise ValueError("this exercise takes no moves")
