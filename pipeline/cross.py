"""Exact optimal cross solver. The whole cross space is 190,080 states, so we BFS it once
(distances 0..8) and read optimal solutions straight off the table."""
from __future__ import annotations

import random
from collections import deque
from functools import lru_cache

from .cube import _MOVES, parse_moves
from .paths import user_dir

FACES = "UDLRFB"
MOVES = [f + m for f in FACES for m in ("", "2", "'")]
# the four D-face stickers of the cross edges
_TARGETS = [((0, -1, 1), (0, -1, 0)), ((1, -1, 0), (0, -1, 0)), ((0, -1, -1), (0, -1, 0)), ((-1, -1, 0), (0, -1, 0))]
_EDGE_LOCS: list[tuple] = []
for _p in [(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if sorted(map(abs, (x, y, z))) == [0, 1, 1]]:
    for _n in [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]:
        if sum(a * b for a, b in zip(_p, _n)) == 1 and sum(abs(c) for c in _n) == 1:
            _EDGE_LOCS.append((_p, _n))
_IDX = {loc: i for i, loc in enumerate(_EDGE_LOCS)}
assert len(_EDGE_LOCS) == 24


def _move_loc(loc, tok):
    base, mod = tok[0], tok[1:]
    pred, fn = _MOVES[base]
    p, n = loc
    for _ in range({"": 1, "2": 2, "'": 3}[mod]):
        if pred(p):
            p, n = fn(p), fn(n)
    return (p, n)


_T = {m: [_IDX[_move_loc(loc, m)] for loc in _EDGE_LOCS] for m in MOVES}
_SOLVED = tuple(_IDX[t] for t in _TARGETS)
_INV = {"": "'", "'": "", "2": "2"}


def _step(state: tuple, m: str) -> tuple:
    t = _T[m]
    return (t[state[0]], t[state[1]], t[state[2]], t[state[3]])


# One byte per way four stickers can be placed (24**4), holding the distance, 255 where impossible. As a dict of tuples
# the same 190,080 entries cost the running app about 26 MB; this is a third of a megabyte and loads instantly.
_SIZE, _UNSEEN = 24 ** 4, 255


def _index(s: tuple) -> int:
    return s[0] * 13824 + s[1] * 576 + s[2] * 24 + s[3]


@lru_cache(maxsize=1)
def _table() -> bytes:
    """The BFS takes a few seconds in pure Python, so keep the result on disk after the first run."""
    cache = user_dir() / "cross_distances.bin"
    try:
        raw = cache.read_bytes()
        if len(raw) == _SIZE:
            return raw
    except OSError:
        pass
    dist = _bfs()
    try:
        cache.write_bytes(dist)
        (user_dir() / "cross_table.bin").unlink(missing_ok=True)     # the larger file older versions wrote
    except OSError:
        pass
    return dist


def _bfs() -> bytes:
    dist = bytearray([_UNSEEN]) * _SIZE
    dist[_index(_SOLVED)] = 0
    q = deque([_SOLVED])
    while q:
        s = q.popleft()
        d = dist[_index(s)]
        for m in MOVES:
            n = _step(s, m)
            i = _index(n)
            if dist[i] == _UNSEEN:
                dist[i] = d + 1
                q.append(n)
    return bytes(dist)


# rotation conjugation x2 (yellow cross): swap U/D and F/B, turn directions unchanged
_X2 = {"U": "D", "D": "U", "F": "B", "B": "F", "R": "R", "L": "L"}


def _to_state(scramble: str, face: str) -> tuple:
    toks = parse_moves(scramble)
    if any(t[0] not in FACES for t in toks):
        raise ValueError("cross solver takes face turns only")
    if face == "U":
        toks = [_X2[t[0]] + t[1:] for t in toks]
    s = _SOLVED
    for t in toks:
        s = _step(s, t)
    return s


def cross_length(scramble: str, face: str = "D") -> int:
    """Optimal move count to solve the cross on D (or U with face='U')."""
    return _table()[_index(_to_state(scramble, face))]


def _inv_tok(t: str) -> str:
    return t[0] + _INV[t[1:]]


def cross_solutions(scramble: str, face: str = "D", limit: int = 5) -> list[str]:
    """Up to ``limit`` optimal solutions. Solutions are in the frame of the scramble."""
    dist = _table()
    start = _to_state(scramble, face)
    # table distance is from solved by applying moves, i.e. the scramble's inverse solves it;
    # a solution is the sequence reducing the distance to 0 using inverse-of-step moves.
    out: list[list[str]] = []

    def dfs(state, path):
        if len(out) >= limit:
            return
        d = dist[_index(state)]
        if d == 0:
            out.append(path[:])
            return
        for m in MOVES:
            if path and path[-1][0] == m[0]:
                continue
            nxt = _step(state, m)
            if dist[_index(nxt)] == d - 1:
                path.append(m)
                dfs(nxt, path)
                path.pop()

    dfs(start, [])
    sols = []
    for p in out:
        toks = [_X2[t[0]] + t[1:] for t in p] if face == "U" else p
        sols.append(" ".join(toks))
    return sols


def random_scramble(rng: random.Random, n: int = 25) -> str:
    out, last = [], ""
    while len(out) < n:
        f = rng.choice(FACES)
        if f == last or (out and {f, last} <= set("UD") | set("LR") | set("FB") and f != last and
                         len(out) > 1 and out[-2][0] == f):
            continue
        out.append(f + rng.choice(["", "2", "'"]))
        last = f
    return " ".join(out)


def easy_cross(n: int, face: str = "D", seed: int | None = None) -> dict:
    """A full-cube scramble whose cross is exactly n moves from solved (3 <= n <= 8)."""
    if not 0 <= n <= 8:
        raise ValueError("n must be 0..8")
    rng = random.Random(seed)
    for _ in range(200000):
        s = random_scramble(rng)
        if cross_length(s, face) == n:
            return {"scramble": s, "length": n, "face": face, "solutions": cross_solutions(s, face, 5)}
    raise RuntimeError("no scramble found")
