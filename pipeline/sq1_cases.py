"""Builds data/sq_cases.json: the Square-1 cases, in the order of a solve, as six sets:
"cs"  the shape: both layers become square again,
"co"  all yellow corners go to the top and the white ones to the bottom,
"eo"  the same for the edges,
"cp"  the corners of both layers go to their places,
"ep"  the edges of both layers go to their places,
"par" two edges of the top trade, or all four go round, with everything else done: the parity.
Which cases there are is counted, not looked up. The listed algs and most words for the shapes come from
SpeedCubeDB's Square-1 pages, saved in data/raw/; the other algs come from our own search. Every one is played on the simulator.
What a step does to the parts that come later is left open. A step may also turn the right part of the middle over.
Run: python -m pipeline.sq1_cases"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import combinations, permutations, product
from pathlib import Path

from . import own_puzzles, clue_words, sq1
from .ingest import parse_page
from .sq1 import BOTTOM, PIECE, SOLVED, TOP, cut, play, slices, turn, turns, undo, write

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "sq_cases.json"
SETS = ("cs", "co", "eo", "cp", "ep", "par")
KEEP = 5
AHEAD = {"co": 2, "eo": 2, "cp": 3}                                       # the search goes this many slices from the case, and BACK from the end
BACK, DEEP = 3, 4                                                         # for the edges DEEP slices from either side
LATER = {"cs": "eo", "co": "cp", "eo": "cp", "cp": "ep", "ori": "cp"}
AUF = [(x, y) for x in (0, 3, 6, -3) for y in (0, 3, 6, -3)]
E_AT = ["in front", "on the right", "at the back", "on the left"]
C_AT = ["at the front right", "at the back right", "at the back left", "at the front left"]


# ---------------- where a position stands ----------------
def _square(s: tuple) -> tuple | None:
    """Both layers turned so that they look square to the front, each at its nearest. None when a layer is not square."""
    if not (sq1.square(s[0]) and sq1.square(s[1])):
        return None
    straight = lambda l: all((u % 3 > 0) == (i % 3 > 0) for i, u in enumerate(l)) and PIECE[l[1]] == PIECE[l[2]]
    x = next(x for x in (0, -1, 1) if straight(turn(s, x, 0)[0]))
    y = next(y for y in (0, 1, -1) if straight(turn(s, 0, y)[1]))
    return x, y


def _places(layer: tuple, base: int) -> tuple:
    """For a square layer: which edge and which corner lies at each of the four places (0 to 3 when it belongs in this layer, 4 to 7 when not)."""
    home = lambda u: (u % 12) // 3 + (0 if u // 12 == base else 4)
    return tuple(home(layer[3 * i]) for i in range(4)), tuple(home(layer[3 * i + 1]) for i in range(4))


def _ways(t: tuple) -> list[tuple]:
    return [t[k:] + t[:k] for k in range(4)]


def _spun(t: tuple) -> tuple:
    return min(_ways(t))


def _relative(e: tuple, c: tuple) -> tuple:
    """How the edges lie as seen from the corners, whichever way the layer is turned."""
    out = []
    for k in range(4):
        e2, c2 = _ways(e)[k], _ways(c)[k]
        out.append(tuple((x - c2[0]) % 4 for x in e2))
    return min(out)


def key(s: tuple) -> tuple | None:
    """(set, which case) of the next step; None when only turns of the layers and the middle are left."""
    at = _square(s)
    if at is None:
        return "cs", (_round(sq1.shape(s[0])), _round(sq1.shape(s[1])))
    s = turn(s, *at)
    (te, tc), (be, bc) = _places(s[0], 0), _places(s[1], 1)
    wrong = lambda p: _spun(tuple(int(x > 3) for x in p))
    if any(x > 3 for x in tc):
        return "co", (wrong(tc), wrong(bc))
    if any(x > 3 for x in te):
        return "eo", (wrong(te), wrong(be))
    order = lambda c: min(tuple((x - j) % 4 for x in w) for w in _ways(c) for j in range(4))
    if (order(tc), order(bc)) != ((0, 1, 2, 3),) * 2:
        # only which of three: solved, two next to each other trade, two across trade
        return "cp", (_swap(tc), _swap(bc))
    t, b = _relative(te, tc), _relative(be, bc)
    if (t, b) == ((0, 1, 2, 3),) * 2:
        return None
    return ("ep" if _odd(t) == _odd(b) else "par"), (t, b)


def _round(word: str) -> str:
    return min(word[k:] + word[:k] for k in range(len(word)))


def _odd(p: tuple) -> bool:
    return sum(p[i] > p[j] for i in range(4) for j in range(i)) % 2 == 1


def _swap(c: tuple) -> str:
    pairs = sum((c[(i + 1) % 4] - c[i]) % 4 == 1 for i in range(4))
    return {4: "Solved", 1: "Adj", 0: "Opp"}[pairs]


def _shapes() -> set[tuple]:
    """Every pair of layer shapes: eight corners and eight edges, twelve twelfths a layer."""
    by = defaultdict(set)
    for n in range(2, 7):
        for at in combinations(range(12 - n), n):
            by[n].add(_round("".join("c" if i in at else "e" for i in range(12 - n))))
    return {(a, b) for n in by for a in by[n] for b in by.get(8 - n, ())}


def _all() -> dict[tuple, int]:
    """Every case but the parities, with how many positions of its step show it. The shapes are counted elsewhere."""
    square = _round("cececece")
    count = Counter({("cs", p): 0 for p in _shapes() if p != (square, square)})
    for name in ("co", "eo"):
        for top in combinations(range(8), 4):
            bits = [int(i not in top) for i in range(4)], [int(i + 4 in top) for i in range(4)]
            count[name, tuple(_spun(tuple(x)) for x in bits)] += 1
    for a, b in product(permutations(range(4)), repeat=2):
        count["cp", (_swap(a), _swap(b))] += 1
        k = _relative(a, (0, 1, 2, 3)), _relative(b, (0, 1, 2, 3))
        count["ep" if _odd(k[0]) == _odd(k[1]) else "par", k] += 1
    done = (0, 1, 2, 3)
    for k in (("co", ((0,) * 4,) * 2), ("eo", ((0,) * 4,) * 2), ("cp", ("Solved",) * 2), ("ep", (done, done))):
        del count[k]
    return dict(count)


TOTAL = {"co": 70, "eo": 70, "cp": 576, "ep": 576, "par": 576}


# ---------------- the search ----------------
def _core(moves: list) -> list:
    while moves and moves[0] != "/":
        moves = moves[1:]
    while moves and moves[-1] != "/":
        moves = moves[:-1]
    return moves


def _shape_ways() -> dict[tuple, int]:
    """The fewest slices to the square shape for every pair of shapes: a search from there backwards."""
    far, front = {key_shape(SOLVED): 0}, {key_shape(SOLVED): SOLVED}
    while front:
        new = {}
        for k, s in front.items():
            for m in turns(s):
                n = cut(turn(s, *m))
                kn = key_shape(n)
                if kn not in far:
                    far[kn] = far[k] + 1
                    new[kn] = n
        front = new
    return far


def key_shape(s: tuple) -> tuple:
    return _round(sq1.shape(s[0])), _round(sq1.shape(s[1]))


def _down(s: tuple, far: dict, most: int = 60) -> list[list]:
    """Shortest ways from this position to a square shape, each step getting one slice closer."""
    out = []

    def go(s, moves):
        if len(out) >= most:
            return
        k = key_shape(s)
        if far[k] == 0:
            out.append(moves)
            return
        for m in turns(s):
            n = cut(turn(s, *m))
            if far[key_shape(n)] == far[k] - 1:
                go(n, moves + [m, "/"])

    go(s, [])
    return out


def cost(alg: str) -> float:
    """How we sort the algs: few slices first, then turns of one layer, then short turns. Our own judgement."""
    t = [m for m in sq1.parse(alg) if m != "/"]
    return round(slices(alg) + sum(.35 * (x != 0 and y != 0) + .05 * (max(abs(x), abs(y)) > 3) for x, y in t) + .001 * sum(abs(x) + abs(y) for x, y in t), 3)


def _label(name: str) -> list[str]:
    """What a step can tell apart: 24 marks for the 24 twelfths."""
    def of(u):
        c, top, half = u % 3 > 0, u < 12, u % 3
        if c:
            return (("Cc" if top else "Dd")[half - 1] if name in ("co", "eo") else chr(105 + 2 * (PIECE[u] // 2) + half))
        return "e" if name == "co" else "u" if top else "v"
    return [of(u) for u in range(24)]


def _norm(layer: tuple, marks: list) -> str:
    w = "".join(marks[u] for u in layer)
    return min(w[k:] + w[:k] for k in range(12))


def _reach(s: tuple, marks: list, depth: int, most: int = 0) -> list[dict]:
    """Level by level: the positions as many slices away, each with one or more ways there."""
    see = lambda s: (_norm(s[0], marks), _norm(s[1], marks))
    levels, known = [{see(s): [(s, [])]}], {see(s)}
    for d in range(depth):
        new: dict = {}
        for ways in levels[-1].values():
            s0, moves = ways[0]
            for m in turns(s0):
                n = cut(turn(s0, *m))
                k = see(n)
                if k in known:
                    continue
                got = new.setdefault(k, [])
                if len(got) < 3:
                    got.append((n, moves + [m, "/"]))
        known |= set(new)
        levels.append(new)
    return levels


def _meet(name: str, s: tuple, ends: list[dict], marks: list, depth: int) -> set[str]:
    """Ways from this position to the end of its step, without the first and the last turn's bookkeeping."""
    out = set()
    for level in _reach(s, marks, depth):
        for k, ways in level.items():
            for end in ends:
                for e, back in end.get(k, ()):
                    for f, moves in ways:
                        for x in range(12):                               # the turn in the middle that makes the two agree
                            if [marks[u] for u in turn(f, x, 0)[0]] != [marks[u] for u in e[0]]:
                                continue
                            for y in range(12):
                                if [marks[u] for u in turn(f, 0, y)[1]] == [marks[u] for u in e[1]]:
                                    whole = moves + [(x, y)] + [m if m == "/" else (-m[0], -m[1]) for m in reversed(back)]
                                    out.add(write(_core(sq1.parse(write(whole)))))
                                    break
                            break
    return {a for a in out if a}


# The last edges need a longer search. All of these cases differ only in which edge is which, so one tree from the solved
# puzzle serves them all: with the edges renamed, it is the tree from the case. Corners get the low codes, so that the
# smallest code of a layer is a corner and shows how the layer is turned, whatever the edges are called.
_CODE = bytes((u // 3 * 2 + u % 3 - 1) if u % 3 else 16 + u // 3 for u in range(24))
_CUT = {_CODE[u]: _CODE[u + (1 if u % 3 == 1 else -1)] for u in range(24) if u % 3}          # the other half of a corner


def _free(w: bytes) -> list[int]:
    """The turns of a layer after which no corner lies across the cut."""
    whole = [_CUT.get(w[i - 1]) != w[i] for i in range(12)]
    return [i for i in range(12) if whole[i] and whole[(i + 6) % 12]]


def _tidy(w: bytes) -> bytes:
    i = w.index(min(w))
    return w[i:] + w[:i]


def _tree() -> list[dict[bytes, tuple]]:
    """Level by level: every position up to DEEP slices from solved, each with the way there as (turn, turn) by places."""
    top, bottom = _CODE[:12], _CODE[12:]
    levels, known = [{_tidy(top) + _tidy(bottom): ()}], {_tidy(top) + _tidy(bottom)}
    for _ in range(DEEP):
        new = {}
        for w, way in levels[-1].items():
            t, b = w[:12], w[12:]
            tops, bottoms = [t[i:] + t[:i] for i in _free(t)], [b[i:] + b[:i] for i in _free(b)]
            for x in tops:
                for y in bottoms:
                    n = _tidy(y[5::-1] + x[6:]) + _tidy(x[5::-1] + y[6:])
                    if n not in known:
                        known.add(n)
                        new[n] = way + ((x, y),)
        levels.append(new)
    return levels


def _path(s: tuple, way: tuple) -> tuple[tuple, list]:
    """The moves of a way in the tree, started from a position whose edges may have other names."""
    moves: list = []
    for x, y in way:
        at = lambda layer, w: next(i for i in range(12) if all((c >= 16 and u % 3 == 0) or _CODE[u] == c for u, c in zip(layer[i:] + layer[:i], w)))
        m = (sq1.small(at(s[0], x)), sq1.small(-at(s[1], y)))
        s = cut(turn(s, *m))
        moves += [m, "/"]
    return s, moves


def _edges(cases: dict[tuple, tuple]) -> dict[tuple, set[str]]:
    """The shortest algs for the cases of the last edges, all that are found when DEEP slices from both ends are enough."""
    levels, out = _tree(), {}
    for k, s in cases.items():
        table = bytearray(range(256))
        for i in range(24):
            if i % 3 == 0:
                table[_CODE[i]] = _CODE[(s[0] + s[1])[i]]
        names, got = bytes(table), []
        for total in range(1, 2 * DEEP + 1):
            far, near = levels[total - total // 2], levels[total // 2]
            for w, way in far.items():
                other = near.get(w.translate(names))
                if other is not None:
                    got.append((way, other))
            if got:
                break
        found = set()
        for way, other in got[:400]:
            a, moves = _path(s, way)
            b, back = _path(SOLVED, other)
            m = next(((x, y) for x in range(12) if turn(a, x, 0)[0] == b[0] for y in range(12) if turn(a, 0, y)[1] == b[1]))
            found.add(write(_core(sq1.parse(write([*moves, m, *(z if z == "/" else (-z[0], -z[1]) for z in reversed(back))])))))
        out[k] = found
    return out


# ---------------- algs on a case ----------------
_RANK = {n: i for i, n in enumerate(SETS)}


def done(name: str, s: tuple) -> bool:
    """The step is done; what comes later may be open."""
    k = key(s)
    if name in ("ep", "par", "layer"):                # the last step of all: a parity that is left is not done
        return k is None
    if name == "ori":                                 # sq1_packs.py: both orientations in one
        return k is None or _RANK[k[0]] >= _RANK["cp"]
    return k is None or _RANK[k[0]] > _RANK[name]


def _ready(s: tuple) -> list[tuple]:
    """For a square position: the turns that keep it square to the front (threes) with the two small steps that free the cut."""
    return [((x, y), (dx, dy)) for x, y in AUF for dx in (0, 1) for dy in (0, -1)]


def fits(name: str, s: tuple, core: str, start: tuple | None = None) -> dict | None:
    """How to do this alg from here (moves counts its slices): the turn that lines it up, the alg with its first and last small turn, and what it does to
    the middle. None when it does not do the case. `start` is the first turn to try before the others."""
    core = write(_core(sq1.parse(core)))
    first = _ready(s) if name != "cs" else [((0, 0), m) for m in sorted(turns(s), key=lambda m: abs(m[0]) + abs(m[1]))]
    if start is not None:
        first = sorted(first, key=lambda f: any((f[0][i] + f[1][i] - start[i]) % 12 for i in (0, 1)))
    for auf, small in first:
        begin = (auf[0] + small[0], auf[1] + small[1])
        try:
            t = play(core, turn(s, *begin))
        except ValueError:
            continue
        if not done(name, t):
            continue
        last = _last(name, t)
        return {"alg": write([small, *sq1.parse(core), last]), "turn": write([auf]), "last": "", "moves": slices(core), "flips": slices(core) % 2 == 1}
    return None


def _last(name: str, t: tuple) -> tuple:
    """The turn that ends a step: square to the front, and in the last steps everything where it belongs."""
    if name in ("ep", "par", "layer"):
        return next((sq1.small(x), sq1.small(y)) for x in range(12) for y in range(12) if turn(t, x, 0)[0] == TOP and turn(t, 0, y)[1] == BOTTOM)
    return _square(t)


# ---------------- words ----------------
def _list(words: list[str]) -> str:
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


_N = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight"}


def _runs(word: str) -> str:
    """A shape in words: its runs of corners and edges, clockwise, from the longest run of edges on."""
    ring = word
    k = next((k for k in range(len(ring)) if ring[k] != ring[k - 1]), 0)
    ring = ring[k:] + ring[:k]
    runs = []
    for x in ring:
        if runs and runs[-1][0] == x:
            runs[-1][1] += 1
        else:
            runs.append([x, 1])
    best = max(range(len(runs)), key=lambda i: (runs[i][0] == "e", runs[i][1], [r[1] for r in runs[i:] + runs[:i]]))
    say = lambda x, n: f"{_N[n] + ' ' if n > 1 else ''}{'corner' if x == 'c' else 'edge'}{'s' if n > 1 else ''}"
    return _list([say(*r) for r in runs[best:] + runs[:best]])


_SHORT_AT = ("front", "right", "back", "left")


def _trade(p: tuple) -> str:
    """Where the edges of a layer whose corners are home have to go. p[i]: the place where the edge at place i belongs."""
    if p == (0, 1, 2, 3):
        return "everything is home."
    for step, way in ((-1, "clockwise"), (1, "anticlockwise")):              # front, right, back, left runs anticlockwise from above
        if all(p[i] == (i + step) % 4 for i in range(4)):
            return f"every edge belongs one place further {way}."
    rings, seen = [], set()
    for i in range(4):
        if i in seen or p[i] == i:
            continue
        ring = [i]
        while p[ring[-1]] != i:
            ring.append(p[ring[-1]])
        seen |= set(ring)
        rings.append([_SHORT_AT[x] for x in ring])
    if all(len(r) == 2 for r in rings):
        return "edges " + ", and ".join(f"{a} and {b}" for a, b in rings) + " trade places."
    r = rings[0]
    if len(r) == 4:                                                          # each to the next place named, the last to the first
        return f"all four edges go round: {', '.join(r)}."
    return "edges go " + _list([f"{a} to {b}" for a, b in zip(r, r[1:] + r[:1])]) + "."


def _layers(top: str, bottom: str) -> str:
    """One sentence a layer, or one for both when they say the same."""
    if top == bottom:
        return f"In both layers {top}"
    return f"Top: {top} Bottom: {bottom}"


def _matching(c: tuple) -> str:
    """The corners of one layer, by the side colours in front and on the right. A match on the back or the left shows
    as two opposite colours on the side across from it."""
    # the sides, between corner i and the next: right, back, left, front
    same = [i for i in range(4) if (c[(i + 1) % 4] - c[i]) % 4 == 1]
    if len(same) == 4:
        return "every side has matching corners."
    if not same:
        return "front and right both show opposite colours."
    return {3: "the front corners match.", 0: "the right corners match.",
            1: "front shows opposite colours, right neighbouring colours.",
            2: "front shows neighbouring colours, right opposite colours."}[same[0]]


def clue(name: str, s: tuple) -> str:
    """What the two layers show, the top seen from above. The bottom is told as it lies, under the same front."""
    if name == "cs":
        # clockwise as you look at the layer: the top runs against our count, the bottom with it
        top, bottom = _runs(sq1.shape(s[0])[::-1]), _runs(sq1.shape(s[1]))
        return f"Both layers, clockwise: {top}." if top == bottom else f"Top, clockwise: {top}. Bottom, clockwise: {bottom}."
    (te, tc), (be, bc) = _places(s[0], 0), _places(s[1], 1)
    if name in ("co", "eo"):
        at, what, a, b = (C_AT, "corner", tc, bc) if name == "co" else (E_AT, "edge", te, be)

        def say(p, colour, other):
            ok = [at[i] for i in range(4) if p[i] < 4]
            if not ok:
                return f"all four {what}s are {other}."
            return f"{colour} {what}{'s' if len(ok) != 1 else ''} {_list([ok[0], *(x.removeprefix('at the ') for x in ok[1:])]) if what == 'corner' else _list(ok)}."

        return f"Top: {say(a, 'yellow', 'white')} Bottom: {say(b, 'white', 'yellow')}"
    if name == "cp":
        return _layers(_matching(tc), _matching(bc))
    return _layers(_trade(tuple((x - tc[0]) % 4 for x in te)), _trade(tuple((x - bc[0]) % 4 for x in be)))


def write_clues(cases: list[dict]) -> None:
    """Every clue from the setup of its case."""
    for c in cases:
        c["clue"] = clue(c["set"], play(c["setup"]))


# a layer's shape, clockwise as you look at that layer. Left and right were mixed up in the lists we read, so this is our own rule.
SHAPE = {"cceeeeeeee": "8", "ceceeeeeee": "7-1", "ceeceeeeee": "6-2", "ceeeceeeee": "5-3", "ceeeeceeee": "4-4", "ccceeeeee": "6",
         "cceceeeee": "Left 5-1", "cceeeeece": "Right 5-1", "cceeceeee": "Left 4-2", "cceeeecee": "Right 4-2", "cceeeceee": "3-3",
         "cececeeee": "4-1-1", "ceceeceee": "3-1-2", "ceceeecee": "3-2-1", "ceeceecee": "2-2-2", "cccceeee": "Scallop", "ccceceee": "Left paw",
         "ccceeece": "Right paw", "ccceecee": "Shield", "ccecceee": "Muffin", "ccececee": "Left fist", "cceecece": "Right fist", "cceceece": "Kite",
         "cceeccee": "Barrel", "cececece": "Square", "cccccee": "Pair", "ccccece": "Perpendicular edges", "cccecce": "Parallel edges", "cccccc": "Star"}
WRONG = {(0, 0, 0, 1): "One", (0, 0, 1, 1): "Two neighbours", (0, 1, 0, 1): "Two across", (0, 1, 1, 1): "Three", (1, 1, 1, 1): "All four"}
# the edges of the top as seen from above; the bottom is seen from below, so its rounds run the other way
EDGES = {(0, 1, 2, 3): "Solved", (0, 1, 3, 2): "Adj", (0, 3, 2, 1): "Opp", (3, 0, 1, 2): "O+", (1, 2, 3, 0): "O-", (1, 3, 0, 2): "W",
         (0, 2, 3, 1): "Ua", (0, 3, 1, 2): "Ub", (2, 3, 0, 1): "H", (1, 0, 3, 2): "Z"}
BELOW = {"O+": "O-", "O-": "O+", "Ua": "Ub", "Ub": "Ua"}


def layers(k: tuple) -> tuple[str, str]:
    """What the two layers of a case are called."""
    name, (a, b) = k
    if name == "cs":
        return SHAPE[_round(a[::-1])], SHAPE[b]
    if name == "cp":
        return a, b
    if name in ("co", "eo"):
        return WRONG[a], WRONG[b]
    return EDGES[a], BELOW.get(EDGES[b], EDGES[b])


def title(k: tuple) -> str:
    a, b = layers(k)
    if k[0] == "par":
        return f"{a} parity"
    return a if k[0] in ("co", "eo") and a == b else f"{a} / {b}"


def _listed(raw: Path) -> dict:
    """The algs of SpeedCubeDB by the case they do. What does no case is named and left out."""
    algs, left = defaultdict(dict), []
    for page, want in (("SQ1CS", "cs"), ("SQ1CO", "co"), ("SQ1EO", "eo"), ("SQ1CP", "cp"), ("SQ1EP", "ep"), ("SQ1Parity", "par")):
        for case in parse_page((raw / f"sq_{page}.html").read_text("utf-8")):
            for text in dict.fromkeys(a for some in case.algs.values() for a in some):
                k = None
                try:
                    core = _core(sq1.parse(text))
                    # as it is written first, then with any last turn that frees the cut
                    for whole, m in [(text, (0, 0)), *((write(core), m) for m in turns(SOLVED))]:
                        try:
                            k = key(play(undo(whole), turn(SOLVED, *m)))
                        except ValueError:
                            continue
                        if k and k[0] == want:
                            break
                        k = None
                except ValueError as e:
                    left.append(f"{page} {case.name}: {e}")
                    continue
                if k:
                    algs[k][write(core)] = None
                else:
                    left.append(f"{page} {case.name}: {text} does not do a case of this step")
    print(sum(map(len, algs.values())), "listed algs for", len(algs), "cases; left out:", *left, sep="\n  ", file=sys.stderr)
    return algs


def _state(name: str, k: tuple, sample: dict) -> tuple:
    """A square position that shows this case, everything else as solved as it can be."""
    if name in ("co", "eo"):
        out = [list(TOP), list(BOTTOM)]
        a, b = ([i for i in range(4) if bits[i]] for bits in k)
        for i, j in zip(a, b):
            for o in ((1, 2) if name == "co" else (0,)):
                x, y = 3 * i + o, 3 * j + (3 - o if name == "co" else 0)
                out[0][x], out[1][y] = 12 + y, x
        return tuple(out[0]), tuple(out[1]), 0
    return sample[name, k]


def _samples() -> dict:
    """A position for every corner and edge case, by putting the pieces there."""
    out = {}
    for a, b in product(permutations(range(4)), repeat=2):
        for name in ("cp", "ep"):
            t, u = list(TOP), list(BOTTOM)
            for i in range(4):
                for o in ((1, 2) if name == "cp" else (0,)):
                    t[3 * i + o], u[3 * i + o] = 3 * a[i] + o, 12 + 3 * b[i] + o
            s = (tuple(t), tuple(u), 0)
            k = key(s)
            if k and (k[0] == "cp") == (name == "cp"):                   # corners that are only turned as a whole are an edge case: left out here
                out.setdefault(k, s)
    return out


def _search(job: tuple) -> set[str]:
    name, s = job
    marks = _label(name)
    return _meet(name, s, _ends(name), marks, AHEAD[name])


@lru_cache(None)
def _ends(name: str) -> list[dict]:
    return _reach(SOLVED, _label(name), BACK)


def _setup(row: dict) -> str:
    return undo(write([*sq1.parse(row["turn"]), *sq1.parse(row["alg"])]))


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    began, want = time.time(), _all()
    want = {k: n for k, n in want.items() if k[0] != "par" or k[1][1] == (0, 1, 2, 3)}
    listed, sample, far, algs = _listed(raw), _samples(), _shape_ways(), {}
    jobs = {k: (k[0], _state(k[0], k[1], sample)) for k in want if k[0] in AHEAD}
    with ProcessPoolExecutor(4) as pool:
        for k, ways in zip(jobs, pool.map(_search, jobs.values(), chunksize=4)):
            algs[k] = ways
    algs |= _edges({k: _state("ep", k[1], sample) if k[0] == "ep" else sample[k] for k in want if k[0] in ("ep", "par")})
    print("searched", round(time.time() - began), "s", file=sys.stderr, flush=True)

    # a position with each pair of shapes, to look for ways from
    front, seen = [SOLVED], {key_shape(SOLVED): SOLVED}
    while front:
        front = [seen.setdefault(key_shape(n), n) for s in front for m in turns(s) if key_shape(n := cut(turn(s, *m))) not in seen]
    rows: dict = {}
    for k in want:
        name = k[0]
        ways = set(listed.get(k, ())) | algs.get(k, set())
        if name == "cs":
            ways |= {write(_core(w)) for w in _down(seen[k[1]], far)}
        first = sorted(ways, key=lambda a: (cost(a), a))
        assert first, k
        least = far[k[1]] if name == "cs" else min(map(slices, first))
        sure = name == "cs" or least <= (AHEAD[name] + BACK if name in AHEAD else 2 * DEEP) + 1
        # the picture is the position from which the first alg needs no turn
        s, out, kinds = None, [], Counter()
        for alg in first:
            own = alg not in listed.get(k, ())
            pattern = (slices(alg), tuple(m == "/" or (m[0] != 0, m[1] != 0) for m in sq1.parse(alg)))
            if len(out) >= KEEP or own and (kinds[pattern] or slices(alg) > least + 1):
                continue                                                  # one of a kind is enough, and nothing much longer than needed
            if s is None:
                s = _show(name, k, alg)
            got = fits(name, s, alg)
            if got is None:                                               # the same shapes from another side: a picture of its own would be needed
                continue
            kinds[pattern] += 1
            out.append({**got, "shortest": sure and slices(alg) == least, "from": "app" if own else "scdb"})
        rows[k] = s, out
    order = sorted(want, key=lambda k: (SETS.index(k[0]), _place(k, rows[k][1], far)))
    cases, number = [], Counter()
    for k in order:
        s, out = rows[k]
        number[k[0]] += 1
        a, b = layers(k)
        cases.append({"id": f"{k[0]}-{number[k[0]]}", "set": k[0], "group": _group(k, far), "name": title(k), "top": a, "bottom": b, "odds": [want[k], TOTAL.get(k[0], 0)],
                      "setup": _setup(out[0]), "clue": "", "algs": out})
    write_clues(cases)
    return {"source": "speedcubedb.com and app", "cases": cases}


def _show(name: str, k: tuple, alg: str) -> tuple:
    """The position this alg solves without a turn before it."""
    for m in [(0, 0), *turns(SOLVED)]:
        for middle in (0, 1):
            try:
                s = play(undo(alg), turn(SOLVED, *m))
            except ValueError:
                continue
            if key(s) == (name, k[1]) if name == "cs" else key(s) == k:
                at = _square(s) if name != "cs" else (0, 0)
                return turn(s, *at)
    raise AssertionError((k, alg))


def _group(k: tuple, far: dict) -> str:
    name, (a, b) = k
    if name == "cs":
        n = far[k[1]]
        return f"{_N[n].capitalize()} slice{'s' if n > 1 else ''}"
    if name == "ep":
        return "One layer" if (0, 1, 2, 3) in (a, b) else "Both layers, two trade or four go round" if _odd(a) else "Both layers"
    return {"co": "Corners", "eo": "Edges", "cp": "Corner places", "par": "Parity"}[name]


def _place(k: tuple, out: list, far: dict) -> tuple:
    group = ["One layer", "Both layers, two trade or four go round", "Both layers"].index(_group(k, far)) if k[0] == "ep" else 0
    return group, out[0]["moves"], cost(out[0]["alg"]), str(k[1])


# ---------------- what the app asks for ----------------
@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    read = lambda name: json.loads((bundle_root() / "data" / name).read_text("utf-8"))
    main, packs = read("sq_cases.json"), read("sq_packs.json")          # the extra sets and second algs of sq1_packs.py
    old = [{**c, "algs": c["algs"] + packs["more"].get(c["id"], [])} for c in main["cases"]]    # at the end: your choice is a place in the list
    return {**main, "cases": old + packs["cases"]}


@lru_cache(None)
def _fixed() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


def by_id() -> dict[str, dict]:
    """Every case of the library, and the ones you made yourself."""
    return own_puzzles.with_own("sq", _fixed())


@lru_cache(None)
def _keys() -> dict[tuple, str]:
    return {key(play(c["setup"])): c["id"] for c in load()["cases"] if c["set"] in SETS}


def which(s: tuple) -> str | None:
    """The case of the next step. A parity with more edges to move than the five of the library has none."""
    return _keys().get(key(s))


def check(cid: str, alg: str) -> dict | None:
    """What an alg of your own needs before it from the picture, or None when it does not do the case."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.check("sq", c, alg)
    typed = sq1.parse(alg)
    return fits(c["set"], play(c["setup"]), alg, typed[0] if typed and typed[0] != "/" else (0, 0))


def drill(cid: str, rng) -> dict:
    """A scramble that leaves this case, from a solved puzzle. What the next steps look at is mixed as well."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.drill("sq", c, rng)
    return {"case": cid, "scramble": scrambled(c, rng)}


def scrambled(c: dict, rng) -> str:
    """Moves from a solved puzzle to this case, with what the next steps look at mixed as well."""
    parts: list = []
    if c["set"] in LATER:
        other = rng.choice([x for x in load()["cases"] if x["set"] == LATER[c["set"]]])
        parts += [*sq1.parse(_setup(other["algs"][0])), rng.choice(AUF)]
    parts += sq1.parse(_setup(rng.choice(c["algs"])))
    if c["set"] != "cs":
        parts.append(rng.choice(AUF))
    return write(parts)


def task(cid: str, rng) -> dict:
    """A case to solve your own way, with the layers turned some way, and good ways from there."""
    c = by_id()[cid]
    setup = drill(cid, rng)["scramble"]
    s = play(setup)
    ways = []
    for a in c["algs"]:
        got = fits(c["set"], s, a["alg"])
        if got:
            ways.append({"alg": write([*sq1.parse(got["turn"]), *sq1.parse(got["alg"])]), "moves": got["moves"]})
    return {"case": cid, "setup": setup, "ways": ways}


def judge(name: str, setup: str, text: str) -> dict:
    """Is this step done after these moves? ValueError when a corner is in the way of a slice."""
    return {"ok": done(name, play(text, play(setup))), "moves": slices(text)}


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(Counter(c["set"] for c in data["cases"]), sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
