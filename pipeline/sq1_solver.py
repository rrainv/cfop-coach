"""Random-state scrambles for the Square-1, with our own two-phase solver. The puzzle and the notation are in sq1.py.

What is uniform. random_state picks evenly among all positions (top, bottom, middle) whose layers, as they lie, let the
right half turn over. Turned layers count as different positions, as they are different tuples. Such a position is:
  - a layout: for each layer, which of its twelve places are taken by corners and which by edges, with a border between
    pieces at both ends of the cut. Each half of a layer is six places filled with ones and twos (13 ways), so a layer has
    13 x 13 layouts, and the two layers must hold eight corners together;
  - the eight corners in the eight corner places (8! ways), the eight edges in the eight edge places (8!), and the middle (2).
Every layout takes the same 8! x 8! x 2 fillings (a piece has no twist of its own: the layer it is in fixes which way round
it lies), so picking a layout evenly, then the pieces, then the middle, is exactly uniform. Shapes are not weighted by
hand: a shape with more ways to be turned simply has more layouts.

All of these positions can be reached. Every layout leads to the square shape (the shape table is checked for that). With
both layers square, the moves that keep them square never change the sum of: corner parity, edge parity, and for each layer
whether a corner or an edge stands first at the cut. So only half of the square positions can be solved without leaving the
square shape, and the first phase must end in that half; other ways through other shapes change the sum. The tests solve
random positions of all kinds.

The search. Phase 1 makes both layers square: it picks ways by chance through a table of distances between layouts, and
keeps the ends with the right sum. Only as many slices are taken there as leave an even number for the middle afterwards.
Phase 2 stays square: there every "turns, then /" moves the four places of each layer round and swaps two pairs. It searches
forward a few slices until it meets a table of every square position that is at most BACK slices from solved.
The tables are built in memory on first use, in a few seconds. Answers are short, not the shortest."""
from __future__ import annotations

import random
import threading
from itertools import permutations

from . import sq1
from .sq1 import PIECE, cut, turn

BACK = 3              # slices held in the table round the solved puzzle
FORWARD = 3           # slices searched forward from each end of phase 1
ENDS = 100            # ends of phase 1 searched before allowing one more slice
TRIES = 4000          # and ways through phase 1 picked to find them
SQUARE = 6            # slices kept for the square positions while phase 1 is given more


# ---------------- layouts: bit i says that place i is the second half of a corner ----------------
def _rotate(mask: int, k: int) -> int:
    return (mask >> k | mask << (12 - k)) & 0xFFF


def _cuttable(mask: int) -> bool:
    return not mask & (1 | 1 << 6)


def _halves() -> list[int]:
    return [h for h in range(64) if not h & 1 and not h & h >> 1]


LAYERS = [a | b << 6 for a in _halves() for b in _halves()]
LAYOUTS = [(t, b) for t in LAYERS for b in LAYERS if bin(t).count("1") + bin(b).count("1") == 8]
_TURNS = {m: [(k, _rotate(m, k)) for k in range(12) if _cuttable(_rotate(m, k))] for m in LAYERS}
_MIRROR = {h: sum(1 << (6 - i) for i in range(1, 6) if h >> i & 1) for h in _halves()}
_SQUARE = (0b100100100100, 0b010010010010)           # an edge first at the cut, a corner first


def layout(s: tuple) -> tuple[int, int]:
    return tuple(sum(1 << i for i in range(12) if PIECE[l[i]] == PIECE[l[i - 1]]) for l in s[:2])


def _slice(t: int, b: int) -> tuple[int, int]:
    return t & 0xFC0 | _MIRROR[b & 63], b & 0xFC0 | _MIRROR[t & 63]


# ---------------- the random position ----------------
def _build(t: int, b: int, corners: list, edges: list, middle: int) -> tuple:
    """The position with this layout; corners and edges name the pieces (0 to 3 at home on top) in the order of the places."""
    c, e, out = iter(corners), iter(edges), []
    for layer, mask in enumerate((t, b)):
        row = [0] * 12
        for i in range(12):
            if mask >> i & 1:
                continue
            j = (i + 1) % 12
            if mask >> j & 1:
                p = next(c)
                a = 12 * (p // 4) + 3 * (p % 4) + 1
                row[i], row[j] = (a, a + 1) if p // 4 == layer else (a + 1, a)
            else:
                p = next(e)
                row[i] = 12 * (p // 4) + 3 * (p % 4)
        out.append(tuple(row))
    return out[0], out[1], middle


def random_state(rng: random.Random | None = None) -> tuple:
    """Evenly among all positions where the right half can turn over (see above)."""
    rng = rng or random.Random()
    t, b = rng.choice(LAYOUTS)
    corners, edges = list(range(8)), list(range(8))
    rng.shuffle(corners)
    rng.shuffle(edges)
    return _build(t, b, corners, edges, rng.randrange(2))


# ---------------- the tables ----------------
# Square positions. The places of one kind are 0 to 3 on top and 4 to 7 below, by quarter; a perm says which piece is at each.
# A layer's state o is 0 with an edge first at the cut and 1 with a corner first. A move turns the layers so that the top
# has state a and the bottom 1 - a, shifting the edges by (i, j) quarters and the corners by (i + a - at, j + 1 - a - ab),
# then turns the right half over, which swaps places 0 and 5, and 1 and 4.
_SWAP = (5, 4, 2, 3, 1, 0, 6, 7)


def _shift(i: int, j: int) -> tuple:
    """new[place] = old[_shift[place]] for layers shifted i and j quarters."""
    return tuple((q - i) % 4 for q in range(4)) + tuple(4 + (q - j) % 4 for q in range(4))


class _Tables:
    def __init__(self):
        # phase 1
        front = [(t, b) for t in _SQUARE for b in _SQUARE]
        self.far = {k: 0 for k in front}
        d = 0
        while front:                       # turning costs nothing, so a layout and all its turns are equally far
            d, new = d + 1, []
            for t, b in front:
                n = _slice(t, b)
                if n not in self.far:
                    for _, x in _TURNS[n[0]]:
                        for _, y in _TURNS[n[1]]:
                            self.far[x, y] = d
                            new.append((x, y))
            front = new
        # phase 2: a perm is named by its number in this list; odd says whether it takes an odd number of swaps
        perms = list(permutations(range(8)))
        self.index = index = {p: n for n, p in enumerate(perms)}
        self.odd = bytes(sum(p[i] > p[j] for j in range(8) for i in range(j)) & 1 for p in perms)
        # after[r][p] is perm p shifted by r = 4i + j and then sliced; before[r][p] is p sliced and then shifted back
        self.after, self.before = [], []
        for r in range(16):
            sh = _shift(r // 4, r % 4)
            a0, a1, a2, a3, a4, a5, a6, a7 = (sh[_SWAP[k]] for k in range(8))
            forth = [index[p[a0], p[a1], p[a2], p[a3], p[a4], p[a5], p[a6], p[a7]] for p in perms]
            back = [0] * len(perms)
            for p, n in enumerate(forth):
                back[n] = p
            self.after.append(forth)
            self.before.append(back)
        # the shifts that end a solve: perm index -> the shift that sorts it
        self.home = {index[tuple(_shift(-(r // 4), -(r % 4)))]: r for r in range(16)}
        # fewest slices for one kind of piece alone, by perm * 2 + middle
        self.one = bytearray([255]) * (2 * len(perms))
        front = [2 * p for p in self.home]
        for k in front:
            self.one[k] = 0
        d = 0
        while front:
            d, new = d + 1, []
            for k in front:
                p, m = k >> 1, k & 1 ^ 1
                for back in self.before:
                    n = 2 * back[p] + m
                    if self.one[n] == 255:
                        self.one[n] = d
                        new.append(n)
            front = new
        # every square position near solved -> the next move towards it, as (i, j, a); -1 for the ends themselves
        self.near: dict[int, int] = {}
        front = []
        for a in (0, 1):
            for p, r in self.home.items():
                i, j = r // 4, r % 4
                c = index[tuple(_shift(-(i - a) % 4, -(j - 1 + a) % 4))]
                self.near[_key(c, p, a, 0)] = -1
                front.append((c, p, a, 0))
        # the moves backwards: the edge table, then for each top state before and after, the corner table and what is noted
        undo = [(back, [[(a, self.before[(r // 4 + a2 - a) % 4 * 4 + (r % 4 - a2 + a) % 4], r * 2 + a2) for a in (0, 1)]
                        for a2 in (0, 1)]) for r, back in enumerate(self.before)]
        near = self.near
        for _ in range(BACK):
            new = []
            for c, e, a2, m in front:
                m ^= 1
                for back, ways in undo:
                    e1 = back[e]
                    for a, corners, note in ways[a2]:
                        c1 = corners[c]
                        k = ((c1 * 40320 + e1) * 2 + a) * 2 + m
                        if k not in near:
                            near[k] = note
                            new.append((c1, e1, a, m))
            front = new


def _key(c: int, e: int, a: int, middle: int) -> int:
    return ((c * 40320 + e) * 2 + a) * 2 + middle


_tables: _Tables | None = None
_lock = threading.Lock()


def ready() -> bool:
    return _tables is not None


def tables() -> _Tables:
    global _tables
    with _lock:
        if _tables is None:
            _tables = _Tables()
    return _tables


# ---------------- the search ----------------
def _square_of(T: _Tables, s: tuple) -> tuple[int, int, int, int]:
    """(corner perm, edge perm, top state, bottom state) of a position with square layers."""
    corners, edges, states = [], [], []
    for layer in s[:2]:
        o = int(sq1.is_corner(layer[0]))
        states.append(o)
        corners += [PIECE[layer[3 * q + 1 - o]] // 2 for q in range(4)]
        edges += [PIECE[layer[3 * q + 2 * o]] // 2 for q in range(4)]
    return T.index[tuple(corners)], T.index[tuple(edges)], states[0], states[1]


def _move(r: int, a: int, at: int, ab: int) -> tuple[int, int]:
    """The turns x,y that take layer states (at, ab) to (a, 1 - a) with the edges shifted by r."""
    k = (2 * at - 2 * a - 3 * (r // 4)) % 12
    l = (2 * ab - 2 * (1 - a) - 3 * (r % 4)) % 12
    return sq1.small(k), sq1.small(-l)


def _finish(T: _Tables, c: int, e: int, at: int, ab: int) -> list | None:
    """The last turn, when turning alone solves it."""
    r = T.home.get(e)
    if r is None or c != T.index[_shift(-(r // 4 - at) % 4, -(r % 4 - ab) % 4)]:
        return None
    k = (2 * at - 3 * (r // 4)) % 12
    l = (2 * ab - 3 * (r % 4)) % 12
    return [(sq1.small(k), sq1.small(-l))]


def _tail(T: _Tables, c: int, e: int, a: int, middle: int) -> list:
    """The way home from a position in the near table."""
    moves = []
    while (v := T.near[_key(c, e, a, middle)]) >= 0:
        r, a2 = v >> 1, v & 1
        d = a2 - a
        moves += [_move(r, a2, a, 1 - a), "/"]
        c = T.after[(r // 4 + d) % 4 * 4 + (r % 4 - d) % 4][c]
        e = T.after[r][e]
        a, middle = a2, middle ^ 1
    return moves + _finish(T, c, e, a, 1 - a)


def _moves(at: int, ab: int) -> list:
    """(edge shift, top state after, corner shift) of every move from these layer states that turns something."""
    out = []
    for r in range(16):
        for a in (0, 1):
            corners = (r // 4 + a - at) % 4 * 4 + (r % 4 + 1 - a - ab) % 4
            if r or corners or a != at or ab != 1 - a:                   # no turn at all would only take back the last slice
                out.append((r, a, corners))
    return out


_MOVES = {(at, ab): _moves(at, ab) for at in (0, 1) for ab in (0, 1)}


def _phase2(T: _Tables, c: int, e: int, at: int, ab: int, middle: int, depth: int) -> list | None:
    """Moves that solve a square position with at most depth slices before the near table takes over."""
    if not middle and (end := _finish(T, c, e, at, ab)) is not None:
        return end
    if at != ab and _key(c, e, at, middle) in T.near:
        return _tail(T, c, e, at, middle)
    if depth <= 0:
        return None
    most = depth - 1 + BACK
    after, one, near, m = T.after, T.one, T.near, middle ^ 1
    for r, a, corners in _MOVES[at, ab]:
        e2 = after[r][e]
        if one[2 * e2 + m] > most:
            continue
        c2 = after[corners][c]
        if one[2 * c2 + m] > most:
            continue
        if depth == 1:
            if ((c2 * 40320 + e2) * 2 + a) * 2 + m in near:
                return [_move(r, a, at, ab), "/", *_tail(T, c2, e2, a, m)]
        elif (rest := _phase2(T, c2, e2, a, 1 - a, m, depth - 1)) is not None:
            return [_move(r, a, at, ab), "/", *rest]
    return None


def _phase1(T: _Tables, s: tuple, t: int, b: int, slices: int, rng: random.Random) -> tuple:
    """One way picked by chance to the square shape in exactly this many slices: (position, moves)."""
    moves: list = []
    for left in range(slices, 0, -1):
        ways = [(x, y, n) for x, t2 in _TURNS[t] for y, b2 in _TURNS[b]
                if (x or y or not moves) and T.far[n := _slice(t2, b2)] < left]
        x, y, (t, b) = rng.choice(ways)
        m = (sq1.small(x), sq1.small(-y))
        s = cut(turn(s, *m))
        moves += [m, "/"]
    return s, moves


def solve(state: tuple, limit: int = 13) -> str:
    """Moves that solve this position (the layers must let the right half turn over), with at most `limit` slices.
    When the search finds nothing that short, it takes one slice more, and so on, so there is always an answer.
    The same position always gets the same answer."""
    T = tables()
    t, b = layout(state)
    if (t, b) not in T.far:
        raise ValueError("A corner is in the way of the cut")
    far, rng = T.far[t, b], random.Random(repr(state))
    for most in range(limit, limit + 30):
        # the middle must come out right after an even number of square slices: odd ways there are one slice shorter
        # than the search can go, and are found ten times less often
        lengths = [d for d in range(far, max(far + 1, most - SQUARE) + 1) if (state[2] + d) % 2 == 0]
        seen = set()
        for n in range(TRIES):
            d1 = lengths[n % len(lengths)]
            square, moves = _phase1(T, state, t, b, d1, rng)
            c, e, at, ab = _square_of(T, square)
            middle = square[2]
            forward = max(0, min(FORWARD, most - d1 - BACK))
            if (T.odd[c] ^ T.odd[e] ^ at ^ ab or (c, e, at, ab) in seen
                    or max(T.one[2 * c + middle], T.one[2 * e + middle]) > min(most - d1, forward + BACK)):
                continue
            seen.add((c, e, at, ab))
            rest = _phase2(T, c, e, at, ab, middle, forward)
            if rest is not None and (moves + rest).count("/") <= most:
                return sq1.write(moves + rest)
            if len(seen) >= ENDS:
                break
    raise RuntimeError("no solution found")


def scramble(rng: random.Random | None = None) -> str:
    """A scramble to the position that random_state(rng) gives."""
    state = random_state(rng)
    return sq1.undo(solve(state))
