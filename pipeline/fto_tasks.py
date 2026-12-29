"""Exercises for the FTO, after Ben Streeter's method (Bencisco): the first centre, one triple, and a centre finished
while what is done stays done. The blocks of the method are defined here, and every answer is checked on the simulator.

A centre is the three edges and three triangles of one of the faces U, F, BR and BL. A triple is a corner with the two
triangles of R, L, B and D that sit on opposite sides of it. Blocks are whole when some way of holding a solved puzzle
has them like this, so where the whole group is does not matter, only that its pieces agree."""
from __future__ import annotations

import random
from functools import lru_cache
from operator import itemgetter

from . import fto

# the corners by the faces around them: t1 to t3 are the bottom ones, u1 to u3 the top ones
CORNERS = {"t1": "F L D BL", "t2": "B BR BL D", "t3": "F R D BR", "u1": "U R B BR", "u2": "U F R L", "u3": "U L B BL"}


def _centre(face: str) -> list[int]:
    return [i for i, (p, _) in enumerate(fto.KEYS) if p[0] == "edge" and face in p[1] or p[0] == "centre" and p[1] == face]


def _triple(faces: str) -> list[int]:
    corner = frozenset(faces.split())
    return [i for i, (p, _) in enumerate(fto.KEYS)
            if p == ("corner", corner) or p[0] == "centre" and p[2] == corner and p[1] in ("R", "L", "B", "D")]


BLOCKS = {**{f"c{f}": _centre(f) for f in ("U", "F", "BR", "BL")}, **{k: _triple(v) for k, v in CORNERS.items()}}
# one half of the orange centre: the edge it shares with D and the triangles beside it
BLOCKS["half"] = [i for i, (p, _) in enumerate(fto.KEYS)
                  if p == ("edge", frozenset(("BL", "D"))) or p[0] == "centre" and p[1] == "BL" and p[2] in (frozenset(CORNERS["t1"].split()), frozenset(CORNERS["t2"].split()))]

_HELD = fto._rotations()


def _sort(i: int) -> tuple:
    """The kind of the sticker's place, and for a triangle which of the two groups of faces it is in."""
    kind = fto.KEYS[i][0][0]
    return kind, kind == "centre" and fto.SOLVED[i] in ("U", "F", "BR", "BL")


def _goals(blocks: tuple) -> list:
    """For each way of holding it: where to look, and the colours to find there."""
    ix = [i for b in blocks for i in BLOCKS[b]]
    out = {}
    for r in _HELD:
        at, want = tuple(r[i] for i in ix), tuple(fto.SOLVED[i] for i in ix)
        if all(_sort(a) == _sort(i) for a, i in zip(at, ix)):     # a piece cannot sit where its kind never goes
            out[at, want] = (itemgetter(*at), want)
    return list(out.values())


@lru_cache(None)
def _goals_of(blocks: tuple) -> list:
    return _goals(blocks)


def whole(s: tuple, blocks) -> bool:
    """These blocks are each in one piece and agree with each other."""
    return any(get(s) == want for get, want in _goals_of(tuple(blocks)))


def placed(s: tuple, blocks) -> bool:
    """These blocks are where they belong on the puzzle as it is held."""
    return all(s[i] == fto.SOLVED[i] for b in blocks for i in BLOCKS[b])


# ---------------- short ways ----------------
MOVES = [f + p for f in fto.FACES for p in ("", "'")]


def _turner(move: str):
    back = [0] * 72
    for i, j in enumerate(fto._GO[move]):
        back[j] = i
    return itemgetter(*back)


_TURN = {m: _turner(m) for m in MOVES}
_BACK = {m: m[:-1] if m.endswith("'") else m + "'" for m in MOVES}
_NEXT = {None: MOVES, **{m: [n for n in MOVES if n.rstrip("'") != m.rstrip("'")] for m in MOVES}}


def _depth_first(s: tuple, goals: list, most: int, keep: int = 3) -> list[list[str]]:
    """The shortest ways of at most `most` moves to one of the goals, up to `keep` of them."""
    found: list[list[str]] = []

    def go(state, path, left):
        if not left:
            if any(get(state) == want for get, want in goals):
                found.append(path)
            return
        for m in _NEXT[path[-1] if path else None]:
            go(_TURN[m](state), path + [m], left - 1)
            if len(found) >= keep:
                return

    for n in range(most + 1):
        go(s, [], n)
        if found:
            break
    return found


_KIND = [p[0] for p, _ in fto.KEYS]
_MATE = {i: next(j for j, (q, _) in enumerate(fto.KEYS) if q == p and j != i) for i, (p, _) in enumerate(fto.KEYS) if p[0] == "edge"}


def _colours_of_centre(s: tuple) -> tuple:
    """The state with every sticker blank that is not on a piece of the orange centre."""
    return tuple(c if _KIND[i] == "centre" and c == "BL" or _KIND[i] == "edge" and "BL" in (c, s[_MATE[i]]) else "." for i, c in enumerate(s))


@lru_cache(None)
def _centre_table(depth: int = 4) -> dict:
    """How many moves every state near a finished orange centre still needs."""
    front = list({_colours_of_centre(tuple(fto._moved(r, fto.SOLVED))) for r in _HELD})
    table = dict.fromkeys(front, 0)
    for d in range(1, depth + 1):
        new = []
        for s in front:
            for m in MOVES:
                t = _TURN[m](s)
                if t not in table:
                    table[t] = d
                    new.append(t)
        front = new
    return table


def centre_ways(s: tuple, keep: int = 3) -> list[str]:
    """The shortest ways from this state to the orange centre."""
    table = _centre_table()
    front = {_colours_of_centre(s): []}
    seen = set(front)
    best, ends = 99, []
    for d in range(8):
        for state, path in front.items():
            if state in table and d + table[state] <= best:
                if d + table[state] < best:
                    best, ends = d + table[state], []
                ends.append((state, path))
        if best <= d + 4:
            break
        new = {}
        for state, path in front.items():
            for m in _NEXT[path[-1] if path else None]:
                t = _TURN[m](state)
                if t not in seen:
                    seen.add(t)
                    new[t] = path + [m]
        front = new
    out = []
    for state, path in ends:
        way = list(path)
        while table[state]:
            m = next(m for m in MOVES if table.get(_TURN[m](state), 99) < table[state])
            state = _TURN[m](state)
            way.append(m)
        alg = " ".join(way)
        if alg not in out:
            out.append(alg)
        if len(out) == keep:
            break
    return out


# ---------------- the exercises ----------------
KINDS = ("centre", "triple", "finish")
NEED = {"centre": ("cBL",), "triple": ("cBL", "t1"), "finish": ("cBL", "t1", "t2", "cBR")}
HAVE = {"centre": (), "triple": ("cBL",), "finish": ("cBL", "t1", "t2")}          # done before you start


@lru_cache(None)
def _quiet(blocks: tuple) -> list[str]:
    """Short sequences that leave these blocks where they are, to mix the rest of the puzzle."""
    out = [a for x in MOVES for y in MOVES if x.rstrip("'") != y.rstrip("'")
           for a in (f"{x} {y} {_BACK[x]}",) if placed(fto.play(a), blocks)]
    return out


def make(kind: str, rng: random.Random) -> dict:
    """A position for one exercise, with a short way or a few."""
    if kind not in KINDS:
        raise KeyError(kind)
    if kind == "centre":
        while True:
            scramble = fto.scramble(rng)
            ways = centre_ways(fto.play(scramble))
            if ways and fto.length(ways[0]) >= 3:
                return {"kind": kind, "scramble": scramble, "ways": [{"alg": a, "moves": fto.length(a)} for a in ways]}
    need, have = NEED[kind], HAVE[kind]
    quiet, goals = _quiet(need), _goals_of(need)
    mixed = " ".join(rng.choice(quiet) for _ in range(12))
    base = fto.play(mixed)
    while True:
        way = []
        for _ in range(5):
            way.append(rng.choice(_NEXT[way[-1] if way else None]))
        scramble = f"{mixed} {fto.undo(' '.join(way))}"
        s = fto.play(fto.undo(" ".join(way)), base)
        if not whole(s, have) or whole(s, need):
            continue
        found = _depth_first(s, goals, 3)
        ways = [" ".join(w) for w in found] or [" ".join(way)]
        if fto.length(ways[0]) >= 3:
            return {"kind": kind, "scramble": scramble, "ways": [{"alg": a, "moves": fto.length(a)} for a in ways]}


def judge(kind: str, scramble: str, text: str) -> dict:
    """Any way that leaves the blocks of the exercise whole is right."""
    return {"ok": whole(fto.play(text, fto.play(scramble)), NEED[kind]), "moves": fto.length(text)}
