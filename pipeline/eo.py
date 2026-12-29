"""Edge orientation for the start of a solve: which edges are bad, and the shortest EOLine and EOCross.

Held with yellow or white on top and green in front, an edge is bad when it cannot be solved with R, L, U, D, F2 and B2
alone. :func:`is_bad` is the rule the lesson teaches, read from the two stickers; tests/test_eo.py holds it against the
simulator for every edge in every place.

The line (all edges good, DF and DB solved) has 270,336 positions, so its distances are built whole. The cross (all edges
good, four cross edges solved) has 24 million, so it is searched, cut short by exact distances for parts of it."""
from __future__ import annotations

import threading
import time
from functools import lru_cache

from . import cross
from .cube import Cube, parse_moves
from .paths import user_dir

MOVES = cross.MOVES
_UD, _LR = set("YW"), set("RO")
# the 12 edge places, each with the sticker you read first: up or down in the top and bottom layers, else front or back
_PLACES = sorted({p for p, _ in cross._EDGE_LOCS}, key=lambda p: (-p[1], -p[2], p[0]))
_PIDX = {p: i for i, p in enumerate(_PLACES)}
_KEY = [(0, p[1], 0) if p[1] else (0, 0, p[2]) for p in _PLACES]
_OTHER = [next(n for q, n in cross._EDGE_LOCS if q == p and n != k) for p, k in zip(_PLACES, _KEY)]
_POS = [_PIDX[p] for p, _ in cross._EDGE_LOCS]           # sticker place (24) -> edge place (12)

# per move: where the edge in each place goes, and whether it turns over on the way
_PERM, _FLIP = [], []
for _m in MOVES:
    _to = [cross._move_loc((p, k), _m) for p, k in zip(_PLACES, _KEY)]
    _PERM.append([_PIDX[p] for p, _ in _to])
    _FLIP.append([int(n != _KEY[_PIDX[p]]) for p, n in _to])

_INV = {"": "'", "'": "", "2": "2"}
_DOWN = (0, -1, 0)
# cross stickers in the order of cross._SOLVED: DF, DR, DB, DL
_LINE, _SIDE = (0, 2), (1, 3)
# after a move: never the same face again, and of two opposite faces only one order
_FACE = [m[0] for m in MOVES]
_SKIP = {("D", "U"), ("R", "L"), ("B", "F")}
_NEXT = {last: [i for i, f in enumerate(_FACE) if f != last and (last, f) not in _SKIP] for last in [""] + list("UDLRFB")}


def is_bad(key: str, other: str) -> bool:
    """The taught rule. ``key`` is the colour of the sticker you read first, ``other`` the colour on the edge's other side."""
    if key in _LR:
        return True
    if key in _UD:
        return False
    return other in _UD


def held(scramble: str, color: str = "white") -> Cube:
    """A normal scramble (white up, green front), then turned so that the cross colour is at the bottom."""
    moves = parse_moves(scramble)
    if any(t[0] not in cross.FACES for t in moves):
        raise ValueError("A scramble here is face turns only.")
    cube = Cube.solved().apply("z2").apply(moves)
    return cube.apply("z2") if color == "white" else cube


def _at(cube: Cube) -> dict:
    at: dict = {}
    for p, n, c in cube.stickers:
        at.setdefault(p, {})[n] = c
    return at


def bad_places(cube: Cube) -> list[int]:
    at = _at(cube)
    return [i for i, p in enumerate(_PLACES) if is_bad(at[p][_KEY[i]], at[p][_OTHER[i]])]


def squares(places: list[int]) -> list[str]:
    """Both stickers of each place as squares of ``Cube.net()``, such as U7 and F1."""
    mark = Cube.solved()
    names = {chr(256 + i): (p, n) for i, (p, n, _) in enumerate(mark.stickers)}
    net = Cube([(p, n, chr(256 + i)) for i, (p, n, _) in enumerate(mark.stickers)]).net()
    square = {names[c]: f"{f}{i}" for f, row in net.items() for i, c in enumerate(row)}
    return [square[_PLACES[i], n] for i in places for n in (_KEY[i], _OTHER[i])]


def state(cube: Cube) -> tuple:
    """(edge orientation 0..2047, then where the bottom-colour sticker of DF, DR, DB and DL is now, 0..23)."""
    at = _at(cube)
    eo = sum(1 << i for i in bad_places(cube) if i < 11)
    down = at[_DOWN][_DOWN]
    where = []
    for centre in ((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0)):
        colours = {down, at[centre][centre]}
        p = next(p for p in _PLACES if set(at[p].values()) == colours)
        where.append(cross._IDX[p, next(n for n, c in at[p].items() if c == down)])
    return (eo, *where)


def done(cube: Cube, kind: str) -> dict:
    """What is true of this cube: how many edges are bad, and which of the cross edges the step needs are in place."""
    s = state(cube)
    wanted = _LINE if kind == "line" else (0, 1, 2, 3)
    placed = sum(s[1 + i] == cross._SOLVED[i] for i in wanted)
    bad = len(bad_places(cube))
    return {"bad": bad, "placed": placed, "wanted": len(wanted), "done": not bad and placed == len(wanted)}


# ---------- tables ----------
@lru_cache(maxsize=1)
def _eo_moves() -> list[list[int]]:
    """For every orientation, what each of the 18 moves makes of it."""
    out = []
    for eo in range(2048):
        bits = [eo >> i & 1 for i in range(11)]
        bits.append(sum(bits) & 1)
        out.append([sum((bits[i] ^ flip[i]) << perm[i] for i in range(12)) & 2047 for perm, flip in zip(_PERM, _FLIP)])
    return out


def _bfs(a: int, b: int) -> bytes:
    """Exact distances for orientation together with two cross edges: index orientation * 144 + place * 12 + place."""
    eo_moves = _eo_moves()
    pair = [[perm[i] * 12 + perm[j] for perm in _PERM] for i in range(12) for j in range(12)]
    dist = bytearray([255]) * (2048 * 144)
    start = _POS[cross._SOLVED[a]] * 12 + _POS[cross._SOLVED[b]]
    dist[start] = 0
    front, depth = [(0, start)], 0
    while front:
        depth += 1
        after = []
        for eo, at in front:
            for e, p in zip(eo_moves[eo], pair[at]):
                k = e * 144 + p
                if dist[k] == 255:
                    dist[k] = depth
                    after.append((e, p))
        front = after
    return bytes(dist)


_BUILDING = threading.Lock()           # the warm-up and a first request must not both build the same table


def _table(name: str) -> bytes:
    with _BUILDING:
        return _built(name)


@lru_cache(maxsize=None)
def _built(name: str) -> bytes:
    cache = user_dir() / f"eo_{name}.bin"
    try:
        raw = cache.read_bytes()
        if len(raw) == 2048 * 144:
            return raw
    except OSError:
        pass
    dist = _bfs(*{"line": _LINE, "side": _SIDE}[name])
    try:
        cache.write_bytes(dist)
    except OSError:
        pass
    return dist


# ---------- solving ----------
def _words(path: list[int]) -> str:
    return " ".join(MOVES[i] for i in path)


def solve_line(cube: Cube, limit: int = 4) -> dict:
    table, eo_moves = _table("line"), _eo_moves()
    eo, df, _, db, _ = state(cube)
    index = lambda e, x, y: e * 144 + _POS[x] * 12 + _POS[y]
    found: list[list[int]] = []

    def walk(e, x, y, left, last, path):
        if not left:
            found.append(path[:])
            return
        for i in _NEXT[last]:
            t = cross._T[MOVES[i]]
            ne, nx, ny = eo_moves[e][i], t[x], t[y]
            if table[index(ne, nx, ny)] == left - 1:
                path.append(i)
                walk(ne, nx, ny, left - 1, _FACE[i], path)
                path.pop()
                if len(found) >= limit:
                    return

    length = table[index(eo, df, db)]
    walk(eo, df, db, length, "", [])
    return {"length": length, "solutions": [_words(p) for p in found]}


def solve_cross(cube: Cube, limit: int = 3, seconds: float = 20.0) -> dict:
    """``length`` is None when the time ran out first."""
    line, side, eo_moves = _table("line"), _table("side"), _eo_moves()
    with _BUILDING:
        crosses = cross._table()
    turn = [cross._T[m] for m in MOVES]
    start = state(cube)
    deadline, ticks = time.monotonic() + seconds, 0
    found: list[list[int]] = []

    def bound(e, a, b, c, d):
        k = e * 144
        return max(crosses[a * 13824 + b * 576 + c * 24 + d], line[k + _POS[a] * 12 + _POS[c]], side[k + _POS[b] * 12 + _POS[d]])

    def search(e, a, b, c, d, left, last, path) -> bool:
        nonlocal ticks
        for i in _NEXT[last]:
            t, ne = turn[i], eo_moves[e][i]
            na, nb, nc, nd = t[a], t[b], t[c], t[d]
            if bound(ne, na, nb, nc, nd) > left - 1:
                continue
            path.append(i)
            if left == 1:
                found.append(path[:])
            elif search(ne, na, nb, nc, nd, left - 1, _FACE[i], path):
                return True
            path.pop()
            if len(found) >= limit:
                return True
        ticks += 1
        return not ticks % 500 and time.monotonic() > deadline

    length = bound(*start)
    if not length:
        return {"length": 0, "solutions": [""]}
    while not found and time.monotonic() <= deadline:
        search(*start, length, "", [])
        if not found:
            length += 1
    return {"length": length if found else None, "solutions": [_words(p) for p in found]}


def warm() -> None:
    with _BUILDING:
        cross._table()
    for name in ("line", "side"):
        _table(name)
