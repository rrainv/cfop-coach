"""Shortest ways to finish the cross and one pair (an "XCross"; with the cross already solved, the shortest insertion).

The search space is over 100 million states, so it is searched with iterative deepening, cutting every branch that
cannot finish in time. The cuts come from exact distances for parts of the problem: the cross alone, and the pair
together with two of the cross edges. Those two tables are built once (a few seconds) and kept on disk.
"""
from __future__ import annotations

import time
from collections import deque
from functools import lru_cache

from . import cross
from .cube import _MOVES, Cube, parse_moves
from .paths import user_dir

MOVES = cross.MOVES
_CORNER_LOCS = [((x, y, z), n) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1) for n in ((x, 0, 0), (0, y, 0), (0, 0, z))]
_CIDX = {loc: i for i, loc in enumerate(_CORNER_LOCS)}
_E = [cross._T[m] for m in MOVES]
_C = [[_CIDX[cross._move_loc(loc, m)] for loc in _CORNER_LOCS] for m in MOVES]

# the front-right problem; every other slot is turned into it
_DOWN = (0, -1, 0)
_HOME_CORNER = _CIDX[((1, -1, 1), _DOWN)]
_HOME_EDGE = cross._IDX[((1, 0, 1), (0, 0, 1))]
_HOME_CROSS = cross._SOLVED                      # down stickers of DF, DR, DB, DL
_PAIRS = {"near": (0, 1), "far": (2, 3)}         # which two cross edges each table follows
_TURN = {"FR": "", "FL": "y'", "BL": "y2", "BR": "y"}      # the rotation that brings the slot to the front-right

# after a move of face f: never the same face again, and of two opposite faces only one order
_FACE = [MOVES[i][0] for i in range(len(MOVES))]
_SKIP = {("D", "U"), ("R", "L"), ("B", "F")}
_NEXT = {last: [i for i, f in enumerate(_FACE) if f != last and (last, f) not in _SKIP] for last in [""] + list("UDLRFB")}


def _bfs(a: int, b: int) -> bytes:
    """Exact distances for (corner, pair edge, two cross edges), 255 where impossible."""
    dist = bytearray([255]) * 24 ** 4
    start = (_HOME_CORNER, _HOME_EDGE, _HOME_CROSS[a], _HOME_CROSS[b])
    dist[start[0] * 13824 + start[1] * 576 + start[2] * 24 + start[3]] = 0
    queue = deque([start])
    tables = list(zip(_C, _E))
    while queue:
        c, e, x, y = queue.popleft()
        d = dist[c * 13824 + e * 576 + x * 24 + y] + 1
        for ct, et in tables:
            n = (ct[c], et[e], et[x], et[y])
            i = n[0] * 13824 + n[1] * 576 + n[2] * 24 + n[3]
            if dist[i] == 255:
                dist[i] = d
                queue.append(n)
    return bytes(dist)


@lru_cache(maxsize=None)
def _table(name: str) -> bytes:
    cache = user_dir() / f"xcross_{name}.bin"
    try:
        raw = cache.read_bytes()
        if len(raw) == 24 ** 4:
            return raw
    except OSError:
        pass
    dist = _bfs(*_PAIRS[name])
    try:
        cache.write_bytes(dist)
    except OSError:
        pass
    return dist


def warm() -> None:
    cross._table()
    for name in _PAIRS:
        _table(name)


def _locate(cube: Cube) -> tuple:
    """Where the front-right pair and the four cross edges are, read against the centres of this cube."""
    at: dict = {}
    for p, n, c in cube.stickers:
        at.setdefault(p, {})[n] = c
    centre = {n: c for n, c in ((p, m[p]) for p, m in at.items() if sum(map(abs, p)) == 1)}
    down, front, right = centre[_DOWN], centre[(0, 0, 1)], centre[(1, 0, 0)]

    def sticker(colours: set, colour: str) -> tuple:
        p, m = next((p, m) for p, m in at.items() if sum(map(abs, p)) > 1 and set(m.values()) == colours)
        return p, next(n for n, c in m.items() if c == colour)

    corner = _CIDX[sticker({down, front, right}, down)]
    edge = cross._IDX[sticker({front, right}, front)]
    edges = tuple(cross._IDX[sticker({down, centre[f]}, down)] for f in ((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0)))
    return corner, edge, edges


def _relabel(frame: list[str]) -> dict[str, str]:
    """For moves found after turning the cube with ``frame``: which face of the cube as held each one means."""
    cube = Cube.solved().apply(frame)
    normal = {"U": (0, 1, 0), "D": (0, -1, 0), "F": (0, 0, 1), "B": (0, 0, -1), "R": (1, 0, 0), "L": (-1, 0, 0)}
    colour = lambda c: {n: col for p, n, col in c.stickers if p == n}
    before, after = colour(Cube.solved()), colour(cube)
    held = {before[n]: f for f, n in normal.items()}
    return {f: held[after[n]] for f, n in normal.items()}


def solve(state: Cube, slot: str = "FR", face: str = "D", limit: int = 3, max_length: int = 11,
          seconds: float = 20.0) -> dict:
    """Up to ``limit`` shortest solutions, as moves for the cube held with the cross on the bottom and green in front:
    yellow on top for the white cross, or (``face`` U) turned over with z2 for the yellow cross.
    ``length`` is None if nothing is found within ``max_length`` moves or ``seconds``."""
    frame = parse_moves(_TURN[slot])
    held = state.normalised()
    held = held.apply({(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}[held._centre_normal("G")])
    if face == "U":
        held = held.apply("z2")
    names = _relabel(frame)
    corner, edge, edges = _locate(held.apply(frame) if frame else held)
    cross_d, near, far = cross._table(), _table("near"), _table("far")
    found: list[list[int]] = []
    deadline, ticks = time.monotonic() + seconds, 0

    def bound(c, e, x0, x1, x2, x3) -> int:
        k = c * 13824 + e * 576
        return max(cross_d[x0 * 13824 + x1 * 576 + x2 * 24 + x3], near[k + x0 * 24 + x1], far[k + x2 * 24 + x3])

    def search(c, e, x0, x1, x2, x3, left, last, path) -> bool:
        nonlocal ticks
        for i in _NEXT[last]:
            ct, et = _C[i], _E[i]
            nc, ne, a, b, d, f = ct[c], et[e], et[x0], et[x1], et[x2], et[x3]
            if bound(nc, ne, a, b, d, f) > left - 1:
                continue
            path.append(i)
            if left == 1:
                found.append(path[:])
            elif search(nc, ne, a, b, d, f, left - 1, _FACE[i], path):
                return True
            path.pop()
            if len(found) >= limit:
                return True
        ticks += 1
        return ticks % 2000 == 0 and time.monotonic() > deadline

    length = bound(corner, edge, *edges)
    if length == 0:
        return {"slot": slot, "length": 0, "solutions": [""]}
    while length <= max_length and not found and time.monotonic() <= deadline:
        search(corner, edge, *edges, length, "", [])
        if not found:
            length += 1
    words = [" ".join(names[MOVES[i][0]] + MOVES[i][1:] for i in path[-length:]) for path in found[:limit]]
    return {"slot": slot, "length": length if found else None, "solutions": words}
