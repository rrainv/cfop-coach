"""Builds data/fto_cases.json: the cases of the FTO's Bencisco method, as six sets of our own (plan/FTO.md, section 2).
Held with a corner towards you, U on top. The "slot" is the bottom corner on the right, the "top" the three corners of U.
"insert"  the last bottom triple (that corner and its two triangles), already together, goes into the slot,
"join"    one of its triangles is on the corner, the other is still on top,
"centre3" three edges, or two triangles that trade places, of the last two centres (U and F); the top and the slot
          with its triangles may be mixed, as the last triple comes after. What one U turn solves is left out,
"triple"  the three top triples, formed, go home,
"tri3"    three top triangles show wrong colours, the corners are solved,
"tri"     every other way the six top triangles can lie with the corners solved.
Which cases there are is counted on the simulator, the algs are from our own search and every one is played.
Triangles of one colour can trade places unseen, so positions are compared by colour.

A case is a pattern: the colours of the stickers that matter, "X" for the rest. An alg does the case when it takes the
pattern to the goal of its set, so it works however the X stickers are filled.

The search: all short move sequences are listed once. Two that leave the pieces to be kept alike give an alg, one
followed by the other undone. A second search, over every sequence, proves which algs are the shortest there are.
A case the search does not reach is built from algs it found: with a turn or two before that are undone after, or two
in a row.
Run: python -m pipeline.fto_cases"""
from __future__ import annotations

import json
import random
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import combinations, permutations, product
from pathlib import Path

from . import own_puzzles, fto

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "fto_cases.json"
SETS = ("insert", "join", "centre3", "triple", "tri3", "tri")
TOPSETS = ("triple", "tri3", "tri", "whole")       # "whole": corners and triangles in one alg, built by top_packs.py
TURNS = ("", "U", "U'")
KEEP = 4
LONG = 10                       # up to this length the second search proves an alg shortest

# ---------------- pieces and places ----------------
KEYS = fto.KEYS
COLOURS = ("X", *fto.FACES)                        # a state here is 72 bytes, each an index into this
_PAD = bytes(256 - 72)
GROUP_A = ("U", "F", "BR", "BL")
CORNERS: dict[frozenset, list[int]] = {}           # the four stickers of each corner place
TRIANGLES: dict[frozenset, list[int]] = {}         # the two R, L, B or D triangles next to each corner
EDGES: dict[frozenset, list[int]] = {}
CENTRE: dict[tuple, int] = {}                      # (face, corner it is next to) -> sticker
for _i, (_p, _f) in enumerate(KEYS):
    if _p[0] == "corner":
        CORNERS.setdefault(_p[1], []).append(_i)
    elif _p[0] == "edge":
        EDGES.setdefault(_p[1], []).append(_i)
    else:
        CENTRE[_p[1], _p[2]] = _i
        if _f not in GROUP_A:
            TRIANGLES.setdefault(_p[2], []).append(_i)


def _corner(*faces: str) -> frozenset:
    return next(c for c in CORNERS if set(faces) <= c)


FRONT, RIGHT, LEFT = _corner("U", "R", "L"), _corner("U", "R", "B"), _corner("U", "L", "B")
SLOT, LOW_LEFT, BACK = _corner("F", "R", "D"), _corner("F", "L", "D"), _corner("B", "D", "BL")
TOP = (FRONT, RIGHT, LEFT)
CORNER_NAME = {FRONT: "front", RIGHT: "back right", LEFT: "back left", SLOT: "bottom right", LOW_LEFT: "bottom left", BACK: "back"}
TOP_TRIANGLES = [CENTRE[f, c] for f, c in (("R", FRONT), ("L", FRONT), ("R", RIGHT), ("L", LEFT), ("B", RIGHT), ("B", LEFT))]
FREE_TOP = [i for c in TOP for i in CORNERS[c]] + TOP_TRIANGLES
SOLVED = bytes(COLOURS.index(f) for f in fto.SOLVED)
_U = fto._GO["U"]
# the rotation about the top corner of U does to the top pieces what a U turn does
_SPIN = next(r for r in fto._rotations() if all(r[i] == _U[i] for i in FREE_TOP))
_FACE_TURNED = {f: KEYS[_SPIN[fto.SOLVED.index(f)]][1] for f in fto.FACES}
_RECOLOUR = bytes([0, *(COLOURS.index(_FACE_TURNED[f]) for f in fto.FACES)]) + bytes(247)


def _state(colours: dict[int, int]) -> bytes:
    return bytes(colours.get(i, 0) for i in range(72))


def _inverse(go: tuple) -> bytes:
    out = [0] * 72
    for i, j in enumerate(go):
        out[j] = i
    return bytes(out)


FACE_TURNS = [f + x for f in fto.FACES for x in ("", "'")]
_PULL = {m: _inverse(fto._GO[m]) for m in FACE_TURNS}         # pull.translate(state) is the state after the turn


def _after(alg: str, s: bytes) -> bytes:
    for m in fto.parse(alg):
        s = _inverse(fto._GO[m]).translate(s + _PAD)
    return s


def colours(s: bytes) -> list[str]:
    return [COLOURS[x] for x in s]


def turned(s: bytes, k: int, top: bool) -> bytes:
    """The free pieces on top as after k U turns, everything else left alone. In a set where the top pieces have homes
    (top), the colours go round with them: the same case held another way."""
    for _ in range(k % 3):
        out = bytearray(s)
        for i in FREE_TOP:
            out[_U[i]] = s[i]
        if top:
            for i in FREE_TOP:
                out[i] = _RECOLOUR[out[i]]
        s = bytes(out)
    return s


# ---------------- the goals ----------------
def _goal(kind: str) -> bytes:
    """Where a set has to end. Pieces that may be left mixed are X."""
    if kind == "top":
        return SOLVED
    free = set(FREE_TOP)
    if kind == "centre":                # the last bottom triple is done after the last centres
        free |= {*CORNERS[SLOT], *TRIANGLES[SLOT]}
    return _state({i: SOLVED[i] for i in range(72) if i not in free})


def _kept(kind: str) -> bytes:
    """What the two halves of the search must leave alike: the goal without the pieces the set moves."""
    if kind == "top":
        free = set(FREE_TOP)
    elif kind == "bottom":
        free = {*FREE_TOP, *CORNERS[SLOT], *TRIANGLES[SLOT]}
    else:
        free = {*FREE_TOP, *CORNERS[SLOT], *TRIANGLES[SLOT], *(CENTRE[f, c] for f, c in CENTRE if f in ("U", "F"))}
        free |= {i for e, at in EDGES.items() if e & {"U", "F"} for i in at}
    return _state({i: SOLVED[i] for i in range(72) if i not in free})


KIND = {"insert": "bottom", "join": "bottom", "centre3": "centre", "triple": "top", "tri3": "top", "tri": "top", "whole": "top"}
GOAL = {n: _goal(KIND[n]) for n in KIND}


# ---------------- the cases ----------------
def _group_rotations() -> list[tuple]:
    """The 12 rotations that keep the two groups of triangles apart."""
    u = fto.SOLVED.index("U")
    return [r for r in fto._rotations() if KEYS[r[u]][1] in GROUP_A]


def _placings(home: frozenset, at: frozenset) -> list[tuple]:
    """The two ways a corner can sit at a place, as rotations."""
    return [r for r in _group_rotations() if {r[i] for i in CORNERS[home]} == set(CORNERS[at])]


def _flipped(home: frozenset, at: frozenset, r: tuple) -> bool:
    """Whether this is the other one of the two ways, so that flips can be counted."""
    a, b = _placings(FRONT, home)[0], _placings(FRONT, at)[0]
    return any(r[a[i]] != b[i] for i in CORNERS[FRONT])


def _moved_top(pieces: tuple) -> dict[int, int]:
    d = {i: SOLVED[i] for i in range(72) if i not in set(FREE_TOP)}
    for home, r in pieces:
        for i in CORNERS[home] + TRIANGLES[home]:
            d[r[i]] = SOLVED[i]
    return d


def _triple_states() -> set[bytes]:
    out = set()
    for perm in permutations(range(3)):
        if sum(perm[i] > perm[j] for j in range(3) for i in range(j)) % 2:
            continue
        for rs in product(*(_placings(TOP[h], TOP[perm[h]]) for h in range(3))):
            if sum(_flipped(TOP[h], TOP[perm[h]], rs[h]) for h in range(3)) % 2 == 0:
                out.add(_state(_moved_top(tuple((TOP[h], rs[h]) for h in range(3)))))
    return out - {SOLVED}


def _triangle_states() -> set[bytes]:
    base = list(SOLVED)
    out = set()
    for words in set(permutations([SOLVED[i] for i in TOP_TRIANGLES])):
        for i, c in zip(TOP_TRIANGLES, words):
            base[i] = c
        out.add(bytes(base))
    return out - {SOLVED}


def _three_wrong() -> set[bytes]:
    return {s for s in _triangle_states() if sum(s[i] != SOLVED[i] for i in TOP_TRIANGLES) == 3}


def _slot_states() -> list[bytes]:
    """The corner of the slot with both its triangles, at the slot or on top, either way round."""
    goal = _goal("bottom")
    base = {i: c for i, c in enumerate(goal) if i not in {*CORNERS[SLOT], *TRIANGLES[SLOT]}}
    out = []
    for at in (SLOT, *TOP):
        for r in _placings(SLOT, at):
            s = _state(base | {r[i]: SOLVED[i] for i in CORNERS[SLOT] + TRIANGLES[SLOT]})
            if s != goal:
                out.append(s)
    return out


def _join_states() -> list[bytes]:
    """The corner with one triangle on it and the other one somewhere on top. Every other top sticker is X."""
    base = dict(enumerate(_kept("bottom")))
    out = []
    for at in (SLOT, *TOP):
        for r in _placings(SLOT, at):
            corner = {r[i]: SOLVED[i] for i in CORNERS[SLOT]}
            beside = {r[i] for i in TRIANGLES[SLOT]}
            for on, off in permutations(TRIANGLES[SLOT]):
                for place in TOP_TRIANGLES:
                    if place not in beside:
                        out.append(_state(base | corner | {r[on]: SOLVED[on], place: SOLVED[off]}))
    return out


def _last_centres() -> tuple[list, list]:
    """The six edges and the six triangles of U and F, front ones first."""
    edges = [EDGES[frozenset(e)] for e in (("U", "R"), ("U", "L"), ("F", "R"), ("F", "L"), ("U", "B"), ("F", "D"))]
    triangles = [CENTRE[f, c] for f, c in (("U", FRONT), ("F", FRONT), ("U", RIGHT), ("U", LEFT), ("F", SLOT), ("F", LOW_LEFT))]
    return edges, triangles


def _centre_states() -> list[bytes]:
    goal = dict(enumerate(_goal("centre")))
    edges, triangles = _last_centres()
    out = []
    for a, b, c in combinations(edges, 3):
        for x, y in ((b, c), (c, b)):
            d = dict(goal)
            for src, dst in ((a, x), (x, y), (y, a)):
                for i in src:                                             # an edge keeps each sticker on its group of faces
                    d[next(j for j in dst if (KEYS[j][1] in GROUP_A) == (KEYS[i][1] in GROUP_A))] = SOLVED[i]
            out.append(_state(d))
    for a, b in combinations(triangles, 2):
        if goal[a] != goal[b]:
            out.append(_state(goal | {a: goal[b], b: goal[a]}))
    return [s for s in out if _after("U", s) != _state(goal) != _after("U'", s)]     # a single U turn is no case


@lru_cache(None)
def cases_of(name: str) -> list[tuple[bytes, int]]:
    """Every case of a set once: (its pattern, how many positions show it)."""
    states = {"triple": _triple_states, "tri3": _three_wrong, "tri": lambda: _triangle_states() - _three_wrong(),
              "insert": _slot_states, "join": _join_states, "centre3": _centre_states}[name]()
    if name == "centre3":
        return [(s, 1) for s in states]
    left, out = set(states), []
    for s in sorted(states, key=lambda s: _rank(s)):
        if s in left:
            same = {turned(s, k, name in TOPSETS) for k in range(3)}
            assert same <= left
            left -= same
            out.append((s, len(same)))
    return out


def _rank(s: bytes) -> tuple:
    """Which way of holding stands for a case: the corner in the slot or in front, else the piece nearer the front."""
    corner = next((n for n, c in enumerate((SLOT, FRONT, RIGHT, LEFT)) if _is_slot_corner(s, c)), 4)
    return corner, [s[i] == 0 for i in TOP_TRIANGLES], s


def _is_slot_corner(s: bytes, at: frozenset) -> bool:
    return sorted(s[i] for i in CORNERS[at]) == sorted(SOLVED[i] for i in CORNERS[SLOT])


# ---------------- moves ----------------
_AT_FACE = {f: n for n, f in enumerate(fto.FACES)}


def tidy(moves: list[str]) -> list[str]:
    """Turns of one face that meet are added up, also across a turn of the opposite face."""
    out: list[tuple[str, int]] = []
    for m in moves:
        face, n = m.rstrip("'"), 2 if m.endswith("'") else 1
        i = len(out) - 1
        if i >= 0 and out[i][0] == fto.OPPOSITE[face]:
            i -= 1
        if i >= 0 and out[i][0] == face:
            n = (n + out[i][1]) % 3
            if n:
                out[i] = face, n
            else:
                del out[i]
        else:
            out.append((face, n))
    return [f + ("'" if n == 2 else "") for f, n in out]


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


def _relabel(alg: str, k: int) -> str:
    """The same alg with the puzzle held k thirds round the top."""
    out = []
    for m in alg.split():
        face = m.rstrip("'")
        for _ in range(k % 3):
            face = _FACE_TURNED[face]
        out.append(face + m[len(m.rstrip("'")):])
    return " ".join(out)


_EASE = {"R": 1, "L": 1, "U": 1, "F": 1.3, "BL": 1.8, "BR": 1.8, "B": 2.2, "D": 2.2}


def cost(alg: str) -> float:
    """How we sort the algs: easy faces first, then few turns. Our own judgement."""
    return round(sum(_EASE[m.rstrip("'")] for m in alg.split()), 2)


# ---------------- the search ----------------
def _turns(faces: tuple) -> dict[str | None, list]:
    """What may follow a turn: not the same face, and of two opposite faces only one order."""
    every = [(f, f + x, _PULL[f + x]) for f in faces for x in ("", "'")]
    out = {None: every}
    for g in faces:
        out[g] = [t for t in every if t[0] != g and not (t[0] == fto.OPPOSITE[g] and _AT_FACE[t[0]] < _AT_FACE[g])]
    return out


def _reach(start: bytes, faces: tuple, depth: int):
    """Level by level the new positions these faces reach: [(state, way, last face)], and all seen so far."""
    after, seen = _turns(faces), {start: ()}
    front = [(start, (), None)]
    yield front, seen
    for _ in range(depth):
        new = []
        for s, way, last in front:
            table = s + _PAD
            for face, move, pull in after[last]:
                n = pull.translate(table)
                if n not in seen:
                    seen[n] = way + (move,)
                    new.append((n, seen[n], face))
        front = new
        yield front, seen


def _reverse(way: tuple) -> tuple:
    return tuple(m[:-1] if m.endswith("'") else m + "'" for m in reversed(way))


def wanted(kind: str) -> set[bytes]:
    """Every pattern of the sets of one kind, held each way."""
    return {turned(s, k, kind == "top") for n in SETS if KIND[n] == kind for s, _ in cases_of(n)
            for k in range(1 if kind == "centre" else 3)}


_PLAIN = bytes(range(72))


def _pairs(job: tuple, want: set[bytes] | None = None) -> dict[bytes, list[str]]:
    """Algs made of two halves, by the pattern they do."""
    kind, faces, depth, most = job
    want, kept, goal = want or wanted(kind), _kept(kind) + _PAD, _goal(kind) + _PAD
    same: dict[bytes, dict] = {}
    for front, _ in _reach(_PLAIN, faces, depth):                       # a state here says which sticker lies where
        for s, way, _last in front:
            same.setdefault(s.translate(kept), {}).setdefault(s.translate(goal), (s, way))
    out: dict[bytes, set] = {}
    for group in same.values():
        if len(group) < 2:
            continue
        halves = list(group.items())                                    # shortest first
        for _, (sa, a) in halves:
            where = bytes.maketrans(sa, _PLAIN)[:72]
            for end, (sb, b) in halves:
                if len(a) + len(b) > most:
                    break
                pattern = where.translate(end + _PAD)
                if pattern in want and sa != sb:
                    alg = tidy(list(a + _reverse(b)))
                    got = out.setdefault(pattern, set())
                    got.add(" ".join(alg))
                    if len(got) > 60:
                        out[pattern] = set(sorted(got, key=lambda x: (cost(x), x))[:30])
    return {p: sorted(a) for p, a in out.items()}


def _fewest(kind: str) -> dict[bytes, tuple[int, list[str]]]:
    """Every sequence of face turns up to LONG - 1: for each pattern that has one, the fewest turns and the algs of that length."""
    for _, back in _reach(_goal(kind), tuple(fto.FACES), 5):
        pass
    out = {}
    for pattern in sorted(wanted(kind)):
        for level, (front, _) in enumerate(_reach(pattern, tuple(fto.FACES), LONG - 6)):
            ways = [tidy(list(way + _reverse(back[s]))) for s, way, _last in front if s in back]
            if ways:
                n = min(map(len, ways))
                assert level == 0 or n == level + 5
                out[pattern] = n, sorted({" ".join(w) for w in ways if len(w) == n})
                break
    return out


_ALL = tuple(fto.FACES)
JOBS = [(kind, faces, depth, most)
        for kind, most in (("top", 18), ("bottom", 16), ("centre", 16))
        for faces, depth in ((_ALL, 5), (("R", "U", "L"), 9), (("R", "U", "L", "F"), 7), (("R", "U", "F"), 8))]


def _run(job: tuple):
    return _fewest(job[1]) if job[0] == "fewest" else _pairs(job)


def _from_known(missing: list[bytes], found: dict[bytes, set], goal: bytes) -> None:
    """For a pattern with fewer than two algs: a known alg with one or two turns before it that are undone after it,
    or two known algs in a row. Each is played, and kept only when it reaches the goal."""
    best = {p: min(a, key=lambda x: (cost(x), x)) for p, a in found.items() if a}
    firsts = sorted(set(best.values()), key=lambda x: (cost(x), x))[:400]
    setups = [*FACE_TURNS, *(f"{a} {b}" for a in FACE_TURNS for b in FACE_TURNS if a.rstrip("'") != b.rstrip("'"))]
    for pattern in missing:
        ways = []
        for before, undone in [(x, fto.undo(x)) for x in setups] + [(x, "") for x in firsts]:
            then = best.get(_after(before, pattern))
            if then:
                alg = join(*tidy(f"{before} {then} {undone}".split()))
                if _after(alg, pattern) == goal:
                    ways.append(alg)
        found.setdefault(pattern, set()).update(sorted(set(ways), key=lambda x: (cost(x), x))[:8])


def _choose(rows: list[tuple]) -> list[tuple]:
    """The easiest, then others that use other faces or start differently. rows are (cost, alg, turn)."""
    out, kinds, algs = [], Counter(), set()
    for limit in (1, 2, 99):
        for row in sorted(rows):
            kind = frozenset(m.rstrip("'") for m in row[1].split())
            if len(out) < (KEEP if limit < 99 else 2) and row[1] not in algs and kinds[kind] < limit:
                kinds[kind] += 1
                algs.add(row[1])
                out.append(row)
    return sorted(out)


# ---------------- words ----------------
def _place(i: int) -> str:
    (_, face, corner), _ = KEYS[i]
    return f"on {face} by the {CORNER_NAME[corner]} corner"


def _on(s: bytes, at: frozenset, face: str) -> str:
    """The colour the corner at this place shows on this face."""
    return COLOURS[s[next(i for i in CORNERS[at] if KEYS[i][1] == face)]]


def _corner_at(s: bytes, at: frozenset) -> frozenset:
    """Which corner lies at this place."""
    seen = {COLOURS[s[i]] for i in CORNERS[at]}
    return next(c for c in CORNERS if set(c) == seen)


def _slot_corner(s: bytes) -> tuple[frozenset, str]:
    at = next(c for c in (SLOT, *TOP) if _is_slot_corner(s, c))
    if at == SLOT:
        way = "the right way round" if _on(s, SLOT, "F") == "F" else "turned over, with its F and BR colours traded"
        return at, f"in the slot, {way}"
    return at, f"on top at the {CORNER_NAME[at]}, its {_on(s, at, 'U')} colour facing up"


def clue(name: str, s: bytes) -> str:
    if name == "triple":
        out = []
        for at in TOP:
            home = _corner_at(s, at)
            up = "U colour up" if _on(s, at, "U") == "U" else "U colour on the side"
            if home != at:
                out.append(f"At the {CORNER_NAME[at]}: the {CORNER_NAME[home]} corner, {up}.")
            else:
                out.append(f"At the {CORNER_NAME[at]}: its own corner, {'already home' if _on(s, at, 'U') == 'U' else 'turned over'}.")
        return " ".join(out)
    if name in ("tri3", "tri"):
        wrong = [f"{_place(i)} an {c} triangle" if c in "RL" else f"{_place(i)} a {c} triangle"
                 for i in TOP_TRIANGLES if s[i] != SOLVED[i] for c in (COLOURS[s[i]],)]
        text = "; ".join(wrong)
        return f"{text[0].upper()}{text[1:]}." + (" The other triangles are home." if len(wrong) < 6 else "")
    if name == "insert":
        return f"The corner and both its triangles are together, {_slot_corner(s)[1]}."
    if name == "join":
        at, where = _slot_corner(s)
        mine = {SOLVED[i] for i in TRIANGLES[SLOT]}
        on = next(i for i in TRIANGLES[at] if s[i] in mine)
        other = next(COLOURS[c] for c in mine if c != s[on])
        off = next(i for i in TOP_TRIANGLES if i not in TRIANGLES[at] and s[i])
        return f"The corner is {where}. Its {COLOURS[s[on]]} triangle is on it, its {other} triangle is {_place(off)}."
    edges, triangles = _last_centres()
    goal = GOAL[name]
    out = []
    for spots in edges:
        if any(s[i] != goal[i] for i in spots):
            here = sorted((KEYS[i][1] for i in spots), key=lambda f: f not in ("U", "F"))
            holds = sorted((COLOURS[s[i]] for i in spots), key=lambda f: f not in ("U", "F"))
            out.append(f"between {here[0]} and {here[1]} lies the {holds[0]} {holds[1]} edge")
    out += [f"{_place(i)} lies {'an' if COLOURS[s[i]] == 'F' else 'a'} {COLOURS[s[i]]} triangle" for i in triangles if s[i] != goal[i]]
    text = "; ".join(out)
    return f"{text[0].upper()}{text[1:]}."


def _group(name: str, s: bytes) -> str:
    wrong = [i for i in TOP_TRIANGLES if s[i] != SOLVED[i]]
    if name == "triple":
        return "Corners turned over" if all(_corner_at(s, c) == c for c in TOP) else "Corners going round"
    if name == "tri3":
        return "On three faces" if len({KEYS[i][1] for i in wrong}) == 3 else "Two on one face"
    if name == "tri":
        return f"{ {2: 'Two', 4: 'Four', 5: 'Five', 6: 'Six'}[len(wrong)]} wrong"
    if name in ("insert", "join"):
        return "Corner in the slot" if _is_slot_corner(s, SLOT) else "Corner on top"
    edges, _ = _last_centres()
    moved = [spots for spots in edges if any(s[i] != GOAL[name][i] for i in spots)]
    if not moved:
        return "Triangles trade"
    n = sum("U" in {KEYS[i][1] for i in spots} for spots in moved)
    return ["Three F edges", "One U edge, two F", "Two U edges, one F", "Three U edges"][n]


GROUPS = {"insert": ["Corner in the slot", "Corner on top"], "join": ["Corner in the slot", "Corner on top"],
          "centre3": ["Three U edges", "Three F edges", "Two U edges, one F", "One U edge, two F", "Triangles trade"],
          "triple": ["Corners turned over", "Corners going round"], "tri3": ["On three faces", "Two on one face"],
          "tri": ["Two wrong", "Four wrong", "Five wrong", "Six wrong"]}
NAMES = {"insert": "Insert", "join": "Join", "centre3": "Centres", "triple": "Triples", "tri3": "Three triangles", "tri": "Triangles"}


# ---------------- the build ----------------
def _positions(name: str, cases_of) -> int | None:
    """In how many equally likely positions of its step a case of this set is counted, the solved one included.
    None where the number of ways a case comes up is not its share of them: the last centres can lie in 7,200 ways,
    and in "join" a triangle of R is three times as likely to be on the corner as one of D."""
    if name in ("join", "centre3"):
        return None
    # the two triangle sets are one step
    together = ("tri3", "tri") if name in ("tri3", "tri") else (name,)
    return 1 + sum(n for s in together for _, n in cases_of(s))


def build(log: bool = True) -> dict:
    began = time.time()

    def say(*words):
        if log:
            print(*words, round(time.time() - began), "s", file=sys.stderr, flush=True)

    found: dict[str, dict[bytes, set]] = {k: {} for k in ("top", "bottom", "centre")}
    jobs = [("fewest", k) for k in found] + JOBS
    fewest: dict[str, dict] = {}
    with ProcessPoolExecutor(2) as pool:
        for job, got in zip(jobs, pool.map(_run, jobs)):
            kind = job[1] if job[0] == "fewest" else job[0]
            if job[0] == "fewest":
                fewest[kind] = got
                got = {p: a for p, (_, a) in got.items()}
            for pattern, algs in got.items():
                found[kind].setdefault(pattern, set()).update(algs)
            say(*job[:3], len(got), "patterns;")
    # cases that are short of a second alg, or of any
    for _ in range(2):
        for kind, algs in found.items():
            names = [n for n in SETS if KIND[n] == kind]
            holds = range(1 if kind == "centre" else 3)
            missing = []
            for n in names:
                for s, _ in cases_of(n):
                    held = [turned(s, k, kind == "top") for k in holds]
                    if len({_relabel(a, -k) if kind == "top" else (k, a) for k in holds for a in algs.get(held[k], ())}) < 2:
                        missing += held
            _from_known(missing, algs, _goal(kind))
            say(kind, len(missing), "patterns filled from known algs,")
    cases, lost = [], []
    for name in SETS:
        kind, goal = KIND[name], GOAL[name]
        total = _positions(name, cases_of)
        done = []
        for s, shows in cases_of(name):
            ways = [(k, a) for k in range(1 if kind == "centre" else 3) for a in found[kind].get(turned(s, k, kind == "top"), ())]
            if not ways:
                lost.append((name, clue(name, s)))
                continue
            if kind == "top":
                # held so that the first alg is as easy as it gets
                held = min(range(3), key=lambda h: (min(cost(_relabel(a, h - k)) for k, a in ways), h))
                s = turned(s, held, True)
                rows = {(cost(x), x, "") for x in (_relabel(a, held - k) for k, a in ways)}
            else:
                rows = {(cost(a), a, TURNS[k]) for k, a in ways}
            rows = _choose(list(rows))
            proven = fewest[kind].get(s, (LONG, []))[0]
            algs = []
            for _, alg, turn in rows:
                last = fto.undo(turn)
                assert _after(join(turn, alg, last), s) == goal, (name, alg)
                n = fto.length(alg)
                assert n >= proven or turn or n > LONG
                algs.append({"alg": alg, "turn": turn, "last": last, "moves": n, "shortest": not turn and n == proven, "from": "app"})
            setup = _setup(name, s, algs)
            done.append({"set": name, "group": _group(name, s), "clue": clue(name, s), "odds": [shows, total] if total else None, "setup": setup,
                         "view": "flat" if kind == "top" else "net", "pic": colours(s), "algs": algs})
        done.sort(key=lambda c: (GROUPS[name].index(c["group"]), cost(c["algs"][0]["alg"]), c["clue"]))
        for n, c in enumerate(done, 1):
            cases.append({"id": f"{name}-{n}", "name": f"{NAMES[name]} {n}", **c})
        say(name, len(done), "cases,")
    assert not lost, lost
    order = ("id", "set", "group", "name", "setup", "clue", "odds", "view", "pic", "algs")
    return {"source": "app", "cases": [{k: c[k] for k in order} for c in cases]}


# ---------------- a position and its case ----------------
def _whole(row: dict) -> str:
    return join(row["turn"], row["alg"], row["last"])


def _fill(name: str, rng) -> str:
    """Moves from solved that keep the goal of this set and mix what may be left mixed. While the centres are finished
    that is the slot too, so a case of "insert" or "join" is set up first."""
    later = {"insert": ("triple", "tri3"), "join": ("triple", "tri3", "triple"), "centre3": (rng.choice(("insert", "join")), "triple", "tri3")}.get(name, ())
    while True:
        parts = []
        for other in later:
            c = rng.choice([x for x in load()["cases"] if x["set"] == other])
            turn = rng.choice(TURNS)
            row = _whole(rng.choice(c["algs"]))
            parts.append(fto.undo(row) if KIND[other] == "bottom" else join(turn, row, fto.undo(turn)))
        out = join(*parts)
        # an alg is only sure to keep a finished piece where its own case has it, so the whole mix is looked at
        if name not in KIND or _holds(_after(out, SOLVED), GOAL[name]):
            return out


def _holds(s: bytes, pattern: bytes) -> bool:
    return all(not p or p == c for p, c in zip(pattern, s))


def _whole_triple(s: bytes) -> bool:
    """The slot's corner already has both its triangles, so it is not a case of "join"."""
    at = next((c for c in (SLOT, *TOP) if _is_slot_corner(s, c)), None)
    if at is None:
        return False
    return all(any(s[t] == s[i] for i in CORNERS[at] if KEYS[i][1] == KEYS[t][1]) for t in TRIANGLES[at])


def _setup(name: str, s: bytes, algs: list[dict]) -> str:
    """Moves from solved to the pictured case."""
    plain = [join(*tidy(fto.undo(_whole(a)).split())) for a in algs]
    if name != "join":
        return plain[0]
    for setup in plain:
        if not _whole_triple(_after(setup, SOLVED)):
            return setup
    rng = random.Random(str(colours(s)))
    for _ in range(500):
        turn = rng.choice(TURNS)
        mix = join(turn, _mixers()[rng.randrange(len(_mixers()))], fto.undo(turn))
        setup = join(*tidy(join(mix, plain[0]).split()))
        if not _whole_triple(_after(setup, SOLVED)):
            return setup
    raise AssertionError(("no setup", colours(s)))


@lru_cache(None)
def _mixers() -> list[str]:
    """Short algs that move only the top pieces, for filling in what a case leaves open."""
    for _, back in _reach(SOLVED, tuple(fto.FACES), 4):
        pass
    out = []
    for s, _ in cases_of("triple"):
        for front, _seen in _reach(s, tuple(fto.FACES), 4):
            ways = [way + _reverse(back[t]) for t, way, _last in front if t in back]
            if ways:
                out.append(" ".join(tidy(list(min(ways, key=len)))))
                break
    return sorted(out, key=lambda a: (cost(a), a))


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    read = lambda name: json.loads((bundle_root() / "data" / name).read_text("utf-8"))
    main = read("fto_cases.json")
    return {**main, "cases": main["cases"] + read("fto_packs.json")["cases"]}         # the extra set of top_packs.py


@lru_cache(None)
def _fixed() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


def by_id() -> dict[str, dict]:
    """Every case of the library, and the ones you made yourself."""
    return own_puzzles.with_own("fto", _fixed())


def _pattern(c: dict) -> bytes:
    return bytes(COLOURS.index(x) for x in c["pic"])


def fits(c: dict, alg: str) -> tuple[str, str] | None:
    """The U turn this alg needs first and the one after it. None when it does not do the case."""
    s, goal = _pattern(c), GOAL[c["set"]]
    for turn in TURNS:
        if _after(join(turn, alg, fto.undo(turn)), s) == goal:
            return turn, fto.undo(turn)
    return None


def as_held(cid: str, alg: str) -> str | None:
    """An alg you typed, written for the way the picture is held, or None when it does not do the case. You may know the alg of a
    whole top from holding the puzzle another way, which no turn of U can stand for."""
    if by_id()[cid]["set"] == own_puzzles.SET:
        return alg if check(cid, alg) else None
    ways = [_relabel(alg, k) for k in range(3 if by_id()[cid]["set"] == "whole" else 1)]
    return next((a for a in ways if fits(by_id()[cid], a)), None)


def check(cid: str, alg: str) -> dict | None:
    """What an alg of your own needs before and after it from the picture, or None when it does not do the case."""
    if by_id()[cid]["set"] == own_puzzles.SET:
        return own_puzzles.check("fto", by_id()[cid], alg)
    got = fits(by_id()[cid], alg)
    return got and {"turn": got[0], "last": got[1], "moves": fto.length(alg)}


def holding(k: int) -> str:
    """The side that comes to F when the whole puzzle goes k thirds round, clockwise as you look at U."""
    face = "F"
    for _ in range(-k % 3):
        face = _FACE_TURNED[face]
    return face


def advice(name: str, k: int) -> dict:
    """How to get from what you see to the picture of a case, k thirds round. In a whole top the alg may change a triangle on top
    with one of its colour below, so a turn of U before it would not do: there the whole puzzle is held another way."""
    return {"hold": holding(k), "turn": "", "last": ""} if name == "whole" else {"turn": TURNS[k], "last": fto.undo(TURNS[k])}


def matches(s) -> list[dict]:
    """Every case a position shows: {"case", "turn", "last"}, and "hold" for a whole top, see advice(). s is 72 face names, as fto.play gives them.
    The sets come in the order of a solve, so a finished piece of work comes before an unfinished one."""
    now = bytes(COLOURS.index(x) for x in s)
    out, held = [], {top: [turned(now, k, top) for k in range(3)] for top in (False, True)}
    for c in load()["cases"]:
        name, pattern = c["set"], _pattern(c)
        if name == "join" and _whole_triple(now):
            continue
        for k in range(1 if name == "centre3" else 3):
            if _holds(held[name in TOPSETS][k], pattern):
                out.append({"case": c["id"], **advice(name, k)})
                break
    return out


def which(s) -> dict | None:
    """The case finder: the first of matches(s), or None."""
    return next(iter(matches(s)), None)


def drill(cid: str, rng) -> dict:
    """A scramble that leaves this case, from a solved puzzle. What may be mixed at that point is mixed."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.drill("fto", c, rng)
    for _ in range(200):
        turn = rng.choice(TURNS)
        row = rng.choice(c["algs"])
        if c["set"] == "whole":
            back = fto.undo(_relabel(_whole(row), TURNS.index(turn)))        # the puzzle held another way
        else:
            back = fto.undo(join(turn, _whole(row), fto.undo(turn))) if c["set"] in TOPSETS else fto.undo(_whole(row))
        scramble = join(*tidy(join(_fill(c["set"], rng), back).split()))
        if any(m["case"] == cid for m in matches(fto.play(scramble))):
            return {"case": cid, "scramble": scramble}
    raise AssertionError(("no scramble", cid))


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(Counter(c["set"] for c in data["cases"]), sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
