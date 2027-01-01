"""Solves a 3x3 in two phases (the method of Herbert Kociemba, written here from the idea, as in web/solver3.js), so that any
position can be written as a scramble. First the pieces are turned right and the edges of the middle layer brought into it, then
only half turns of four sides are needed. `python -m pipeline.two_phase` writes the tables to data/scramble_tables.xz (about a minute);
the app only reads them, so nothing has to be made on the computer of the user."""
from __future__ import annotations

import lzma
import random
import time
from array import array
from pathlib import Path
from threading import Lock

from .cube import Cube

FILE = Path(__file__).resolve().parent.parent / "data" / "scramble_tables.xz"
FACES = "URFDLB"
TOKENS = [f + k for f in FACES for k in ("", "2", "'")]
CORNERS = ((8, 9, 20), (6, 18, 38), (0, 36, 47), (2, 45, 11), (29, 26, 15), (27, 44, 24), (33, 53, 42), (35, 17, 51))
EDGES = ((5, 10), (7, 19), (3, 37), (1, 46), (32, 16), (28, 25), (30, 43), (34, 52), (23, 12), (21, 41), (50, 39), (48, 14))
SECOND = [i for i, t in enumerate(TOKENS) if t[0] in "UD" or t[1:] == "2"]         # the moves of the second phase
MASKS = [m for m in range(4096) if bin(m).count("1") == 4]
MASK_NO = {m: i for i, m in enumerate(MASKS)}
HOME = MASK_NO[0b111100000000]
PARTS = [("twist", "H", 2187 * 18), ("flip", "H", 2048 * 18), ("slice", "H", 495 * 18), ("corner", "H", 40320 * 10), ("edge", "H", 40320 * 10),
         ("mid", "B", 24 * 10), ("one", "B", 495 * 2187), ("two", "B", 495 * 2048), ("both", "B", 2187 * 2048), ("three", "B", 40320 * 24), ("four", "B", 40320 * 24)]


# ---------------- a position as pieces ----------------
def _name(slot) -> str:
    return "".join(FACES[i // 9] for i in slot)


def _read(text: str, slots) -> tuple[list[int], list[int]]:
    names, at, way, n = [_name(s) for s in slots], [], [], len(slots[0])
    for s in slots:
        seen = "".join(text[i] for i in s)
        for k in range(n):
            if (turned := seen[k:] + seen[:k]) in names:
                at.append(names.index(turned))
                way.append(k)
                break
        else:
            raise ValueError("no cube looks like that")
    return at, way


def parity(p) -> int:
    return sum(p[i] > p[j] for i in range(len(p)) for j in range(i + 1, len(p))) % 2


def from_facelets(text: str) -> tuple:
    """54 letters in the order U R F D L B to (corners, their turn, edges, their turn)."""
    cp, co = _read(text, CORNERS)
    ep, eo = _read(text, EDGES)
    if len(set(cp)) < 8 or len(set(ep)) < 12 or sum(co) % 3 or sum(eo) % 2 or parity(cp) != parity(ep):
        raise ValueError("this cube cannot be solved")
    return cp, co, ep, eo


def to_facelets(state) -> str:
    out = [FACES[i // 9] for i in range(54)]
    for slots, at, way in ((CORNERS, state[0], state[1]), (EDGES, state[2], state[3])):
        for s, q, k in zip(slots, at, way):
            for j, letter in enumerate(_name(slots[q])):
                out[s[(j + k) % len(s)]] = letter
    return "".join(out)


def random_position(pieces: str = "all", rng: random.Random | None = None) -> str:
    """Any position, each as likely as the next. With "corners" or "edges" only those are mixed."""
    rng = rng or random.SystemRandom()
    cp, ep, co, eo = list(range(8)), list(range(12)), [0] * 8, [0] * 12
    if pieces != "edges":
        rng.shuffle(cp)
        co = [rng.randrange(3) for _ in range(7)]
        co.append(-sum(co) % 3)
    if pieces != "corners":
        rng.shuffle(ep)
        eo = [rng.randrange(2) for _ in range(11)]
        eo.append(sum(eo) % 2)
    if parity(cp) != parity(ep):                                             # two pieces change places, so that it can be solved
        p = cp if pieces == "corners" else ep
        p[0], p[1] = p[1], p[0]
    return to_facelets((cp, co, ep, eo))


# ---------------- numbers for the parts of a position ----------------
def _digits(xs, base: int) -> int:
    v = 0
    for x in xs[:-1]:
        v = v * base + x
    return v


def _spread(v: int, base: int, n: int) -> list[int]:
    out = [0] * n
    for i in range(n - 2, -1, -1):
        v, out[i] = divmod(v, base)
    out[-1] = -sum(out) % base
    return out


def _rank(p) -> int:
    v, n = 0, len(p)
    for i, x in enumerate(p):
        v = v * (n - i) + sum(y < x for y in p[i + 1:])
    return v


def _mask(ep) -> int:
    return MASK_NO[sum(1 << p for p, e in enumerate(ep) if e > 7)]


# ---------------- the tables ----------------
def _far(a, na: int, b, nb: int, width: int, start: int) -> bytearray:
    """How many moves every pair of numbers is from the goal."""
    d = bytearray(b"\xff") * (na * nb)
    d[start] = 0
    now, depth = [start], 0
    while now:
        depth += 1
        after = []
        for x in now:
            p, q = divmod(x, nb)
            for i, j in zip(a[p * width:p * width + width], b[q * width:q * width + width]):
                y = i * nb + j
                if d[y] == 255:
                    d[y] = depth
                    after.append(y)
        now = after
    return d


def build() -> dict:
    from itertools import permutations
    moves = [from_facelets(Cube.solved().apply(t).facelets()) for t in TOKENS]
    t = {n: array(kind, bytes(size * (2 if kind == "H" else 1))) for n, kind, size in PARTS[:6]}
    for v in range(2187):
        co = _spread(v, 3, 8)
        for k, (cp, turn, _, _) in enumerate(moves):
            t["twist"][v * 18 + k] = _digits([(co[q] + x) % 3 for q, x in zip(cp, turn)], 3)
    for v in range(2048):
        eo = _spread(v, 2, 12)
        for k, (_, _, ep, turn) in enumerate(moves):
            t["flip"][v * 18 + k] = _digits([eo[q] ^ x for q, x in zip(ep, turn)], 2)
    for v, m in enumerate(MASKS):
        for k, (_, _, ep, _) in enumerate(moves):
            t["slice"][v * 18 + k] = MASK_NO[sum(1 << p for p, q in enumerate(ep) if m >> q & 1)]
    orders = list(permutations(range(8)))                                   # in the order of _rank
    number = {p: i for i, p in enumerate(orders)}
    for j, k in enumerate(SECOND):
        cp, _, ep, _ = moves[k]
        for v, p in enumerate(orders):
            t["corner"][v * 10 + j] = number[tuple(p[q] for q in cp)]
            t["edge"][v * 10 + j] = number[tuple(p[q] for q in ep[:8])]
        for v, p in enumerate(permutations(range(4))):
            t["mid"][v * 10 + j] = _rank([p[q - 8] for q in ep[8:]])
    t["one"] = _far(t["slice"], 495, t["twist"], 2187, 18, HOME * 2187)
    t["two"] = _far(t["slice"], 495, t["flip"], 2048, 18, HOME * 2048)
    t["both"] = _far(t["twist"], 2187, t["flip"], 2048, 18, 0)
    t["three"] = _far(t["corner"], 40320, t["mid"], 24, 10, 0)
    t["four"] = _far(t["edge"], 40320, t["mid"], 24, 10, 0)
    return t


_tables, _lock = None, Lock()


def tables() -> dict:
    global _tables
    with _lock:
        if _tables is None:
            raw, at, out = lzma.decompress(FILE.read_bytes()), 0, {}
            for name, kind, size in PARTS:
                n = size * (2 if kind == "H" else 1)
                out[name] = array("H", raw[at:at + n]) if kind == "H" else raw[at:at + n]
                at += n
            _tables = out
        return _tables


# ---------------- the search ----------------
_ROUND = str.maketrans("URFDLB", "RFULBD")                                  # a turn of the whole cube around its URF corner
_BACK = [str.maketrans("", ""), str.maketrans("RFULBD", "URFDLB"), str.maketrans("FURBDL", "URFDLB")]


def _round_places() -> list[int]:
    to = [0] * 54
    for f in range(6):
        to[f * 9 + 4] = FACES.index(FACES[f].translate(_ROUND)) * 9 + 4
    for slots in (CORNERS, EDGES):
        where = {(frozenset(_name(s)), FACES[i // 9]): i for s in slots for i in s}
        for s in slots:
            for i in s:
                to[i] = where[frozenset(_name(s).translate(_ROUND)), FACES[i // 9].translate(_ROUND)]
    return to


_TO = _round_places()


def _rounded(text: str) -> str:
    out = [""] * 54
    for i, x in enumerate(text):
        out[_TO[i]] = x.translate(_ROUND)
    return "".join(out)


def _inverse(s) -> tuple:
    cp, co, ep, eo = [0] * 8, [0] * 8, [0] * 12, [0] * 12
    for p, q in enumerate(s[0]):
        cp[q], co[q] = p, -s[1][p] % 3
    for p, q in enumerate(s[2]):
        ep[q], eo[q] = p, s[3][p]
    return cp, co, ep, eo


def undo(moves: list[str]) -> list[str]:
    return [m if m[1:] == "2" else m[0] if m[1:] else m + "'" for m in reversed(moves)]


_NEXT = {last: [(k, k // 3) for k in range(18) if last < 0 or not (k // 3 == last or (k // 3 == last - 3))] for last in range(-1, 6)}
_NEXT2 = {last: [(j, SECOND[j] // 3) for j in range(10) if last < 0 or not (SECOND[j] // 3 == last or (SECOND[j] // 3 == last - 3))] for last in range(-1, 6)}
_IS_SECOND = set(SECOND)


class _Way:
    """The search from one side: the cube as it is, turned around its corner, or backwards."""

    def __init__(self, state, moves):
        self.state, self.moves, self.path = state, moves, []
        self.start = _digits(state[1], 3), _digits(state[3], 2), _mask(state[2])


def solve(text: str, most: int = 22, seconds: float = 2.0, avoid: int | None = None) -> list[str]:
    """Moves that solve this position: the first way with at most `most` moves, or the shortest found in this time.
    `avoid` is a pair of sides the first move must not turn: 0 U and D, 1 R and L, 2 F and B."""
    t, stop = tables(), time.monotonic() + seconds
    twist, flip, slic, corner, edge, mid = (t[k] for k in ("twist", "flip", "slice", "corner", "edge", "mid"))
    one, two, both, three, four = (t[k] for k in ("one", "two", "both", "three", "four"))
    if from_facelets(text) == from_facelets(_SOLVED):
        return []
    from_moves = _piece_moves()
    ways, seen = [], text
    for r in range(3):
        s = from_facelets(seen)
        ways += [_Way(s, (r, False)), _Way(_inverse(s), (r, True))]
        seen = _rounded(seen)
    best: list = [None, None]                                                # the moves and the way they belong to

    def starts_wrong(way, k) -> bool:
        return avoid is not None and FACES.index(TOKENS[k].translate(_BACK[way.moves[0]])[0]) % 3 == avoid

    def second(c, e, m, left, last, tail):
        if not left:
            return c == 0 and e == 0 and m == 0
        for j, f in _NEXT2[last]:
            c1, m1 = corner[c * 10 + j], mid[m * 10 + j]
            if three[c1 * 24 + m1] >= left:
                continue
            e1 = edge[e * 10 + j]
            if four[e1 * 24 + m1] >= left:
                continue
            tail.append(SECOND[j])
            if second(c1, e1, m1, left - 1, f, tail):
                return True
            tail.pop()
        return False

    def reached(way, last) -> bool:
        path = way.path
        if path and path[-1] in _IS_SECOND:                                   # found with a shorter first part
            return False
        cp, ep = way.state[0], way.state[2]
        for k in path:
            a, b = from_moves[k]
            cp, ep = [cp[q] for q in a], [ep[q] for q in b]
        c, e, m = _rank(cp), _rank(ep[:8]), _rank(ep[8:])
        limit = min((len(best[0]) - 1 if best[0] else 30) - len(path), 10 if best[0] else 18)
        for left in range(max(three[c * 24 + m], four[e * 24 + m]), limit + 1):
            tail: list[int] = []
            if second(c, e, m, left, last, tail):
                if (whole := [*path, *tail]) and starts_wrong(way, whole[-1] if way.moves[1] else whole[0]):
                    continue
                best[:] = whole, way.moves
                return len(best[0]) <= most
        return False

    def first(way, tw, fl, sl, left, last) -> bool:
        if not left:
            return tw == 0 and fl == 0 and sl == HOME and reached(way, last)
        if left > 3 and best[0] and time.monotonic() > stop + 2 * seconds * (len(best[0]) > most + 2):
            return True
        tw0, fl0, sl0, path = tw * 18, fl * 18, sl * 18, way.path
        for k, f in _NEXT[last]:
            if last < 0 and not way.moves[1] and starts_wrong(way, k):
                continue
            tw1, fl1 = twist[tw0 + k], flip[fl0 + k]
            if both[tw1 * 2048 + fl1] >= left:
                continue
            sl1 = slic[sl0 + k]
            if one[sl1 * 2187 + tw1] >= left or two[sl1 * 2048 + fl1] >= left:
                continue
            path.append(k)
            if first(way, tw1, fl1, sl1, left - 1, f):
                return True
            path.pop()
        return False

    for depth in range(21):
        if best[0] and depth >= len(best[0]):
            break
        if any(first(w, *w.start, depth, -1) for w in ways):
            break
    r, back = best[1]
    moves = [TOKENS[k].translate(_BACK[r]) for k in best[0]]
    return undo(moves) if back else moves


_SOLVED = "".join(f * 9 for f in FACES)
_pieces = None


def _piece_moves():
    global _pieces
    if _pieces is None:
        _pieces = [(s[0], s[2]) for s in (from_facelets(Cube.solved().apply(t).facelets()) for t in TOKENS)]
    return _pieces


if __name__ == "__main__":
    made = build()
    FILE.write_bytes(lzma.compress(b"".join(bytes(made[n]) for n, _, _ in PARTS), preset=9))
    print(f"{FILE.name}: {FILE.stat().st_size // 1024} KB")
