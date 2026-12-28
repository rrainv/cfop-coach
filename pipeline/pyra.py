"""The Pyraminx: the puzzle, every position solved, scrambles, and the shortest ways to start.

It is held with green in front and yellow at the bottom: red is on the left, blue on the right. A letter turns a corner
with the layer below it (U top, L left, R right, B back), a small letter only the tip. The four corners never move
against each other, so a position is 360 arrangements of the edges x 32 ways to flip them x 81 ways to turn the
corners = 933,120. The tips come on top of that and can be turned right at any time."""
from __future__ import annotations

import random
import re
import threading
import zlib
from functools import lru_cache
from itertools import permutations, product

from .paths import user_dir

CORNERS = "ULRB"
_V = {"U": (1, 1, 1), "L": (1, -1, -1), "R": (-1, 1, -1), "B": (-1, -1, 1)}
OPPOSITE = {"F": "B", "L": "R", "R": "L", "D": "U"}                          # the corner that is not on this side
COLOUR = {"F": "G", "L": "R", "R": "B", "D": "Y"}
EDGES = ["UL", "UR", "UB", "LR", "LB", "RB"]
# the nine stickers of a side, row by row, with one corner up: small letter = tip, big letter = the corner below it
_SEEN = {"F": "ULR", "L": "UBL", "R": "URB", "D": "BRL"}
SIDE = {"F": "front", "L": "left", "R": "right", "D": "bottom"}
PLACE = {"U": "top", "L": "left", "R": "right", "B": "back"}


def _edge(a: str, b: str) -> str:
    return a + b if a + b in EDGES else b + a


FACES = {f: [a.lower(), _edge(a, b), a, _edge(a, c), b.lower(), b, _edge(b, c), c, c.lower()] for f, (a, b, c) in _SEEN.items()}
AT = {c: _V[c] for c in CORNERS} | {c.lower(): tuple(3 * x for x in _V[c]) for c in CORNERS} | \
     {e: tuple(x + y for x, y in zip(_V[e[0]], _V[e[1]])) for e in EDGES}
NAME = {p: n for n, p in AT.items()}
_N = {f: tuple(-x for x in _V[o]) for f, o in OPPOSITE.items()}
_F = {n: f for f, n in _N.items()}
KEYS = [(AT[n], _N[f]) for f in "FLRD" for n in FACES[f]]


class Problem(ValueError):
    """What is wrong with the colours that were entered."""


# ---------------- moves ----------------
def parse(text: str) -> list[str]:
    """Moves as this module writes them. A turn by two is a turn by one the other way."""
    out = []
    for word in re.sub(r"[()\[\],]", " ", str(text)).replace("’", "'").split():
        if not re.fullmatch(r"(?:[ULRBulrby](?:2'|2|')?)+", word):
            raise ValueError(f"{word} is not a move of the Pyraminx")
        for m, k in re.findall(r"([ULRBulrby])(2'|2|')?", word):
            out.append(m + ("'" if k in ("2", "'") else ""))
    return out


def undo(text: str) -> str:
    return " ".join(m[0] if m[1:] else m + "'" for m in reversed(parse(text)))


def length(text: str) -> int:
    return sum(m[0].isupper() for m in parse(text))


def _spin(c: str, p: tuple) -> tuple:
    """A third of a turn, clockwise as you look at this corner."""
    v = _V[c]
    dot, cross = sum(a * b for a, b in zip(v, p)), (v[1] * p[2] - v[2] * p[1], v[2] * p[0] - v[0] * p[2], v[0] * p[1] - v[1] * p[0])
    return tuple((-p[i] + dot * v[i] - cross[i]) // 2 for i in range(3))


def _turned(m: str) -> dict:
    corner = "U" if m == "y" else m.upper()
    if m == "y":
        parts = set(AT)
    elif m.islower():
        parts = {m}
    else:
        parts = {m, m.lower()} | {e for e in EDGES if m in e}
    return {(p, n): (_spin(corner, p), _spin(corner, n)) if NAME[p] in parts else (p, n) for p, n in KEYS}


_GO = {}
for _m in "ULRBulrby":
    _one = _turned(_m)
    _GO[_m] = _one
    _GO[_m + "'"] = {b: a for a, b in _one.items()}
_START = {(AT[n], _N[f]): COLOUR[f] for f in FACES for n in FACES[f]}


def play(moves: str, start: dict | None = None) -> dict:
    s = start or _START
    for m in parse(moves):
        go = _GO[m]
        s = {go[k]: c for k, c in s.items()}
    return {k: s[k] for k in KEYS}


def faces(state: dict) -> dict[str, str]:
    return {f: "".join(state[AT[n], _N[f]] for n in FACES[f]) for f in FACES}


def state(net: dict[str, str]) -> dict:
    return {(AT[n], _N[f]): net[f][i] for f in FACES for i, n in enumerate(FACES[f])}


def net(moves: str) -> dict[str, str]:
    """The four sides after these moves, nine letters each."""
    return faces(play(moves))


def after(sides: dict[str, str], moves: str) -> dict[str, str]:
    return faces(play(moves, state(sides)))


def solved(s: dict) -> bool:
    return all(len(set(v)) == 1 for v in faces(s).values())


# ---------------- reading one ----------------
def _slots(piece: str) -> list[tuple]:
    """The stickers of a piece. For corners and tips clockwise as you look at them."""
    if len(piece) == 2:
        return [(AT[piece], _N[f]) for f in "FLRD" if piece in FACES[f]]
    c = piece.upper()
    first = (AT[piece], _N[next(f for f in "FLRD" if piece in FACES[f])])
    second = (first[0], _spin(c, first[1]))
    return [first, second, (first[0], _spin(c, second[1]))]


SLOTS = {p: _slots(p) for p in AT}
_HOME = {p: [_START[k] for k in SLOTS[p]] for p in AT}
_NUMBER = {frozenset(_HOME[e]): i for i, e in enumerate(EDGES)}


def _between(e: str) -> str:
    return " and ".join(SIDE[_F[n]] for _, n in SLOTS[e])


def _plain(sides: dict) -> dict:
    """The same position in the colours of one held with green in front, or a Problem in plain words."""
    if set(sides) != set(FACES) or any(len(v) != 9 or set(v) - set("GRBY") for v in sides.values()):
        raise Problem("Some stickers have no colour yet.")
    s, word = state(sides), {"G": "green", "R": "red", "B": "blue", "Y": "yellow"}
    text = "".join(sides.values())
    for c, w in word.items():
        if text.count(c) != 9:
            raise Problem(f"There are {text.count(c)} {w} stickers. Each colour has nine.")
    # each corner lacks the colour of the side across from it, which tells how the puzzle is held
    lacks = {}
    for c in CORNERS:
        got = {s[k] for k in SLOTS[c]}
        if len(got) != 3:
            raise Problem(f"The {PLACE[c]} corner has the same colour twice. Its three stickers all differ.")
        lacks[c] = (set("GRBY") - got).pop()
    if len(set(lacks.values())) != 4:
        a, b = next((a, b) for a in CORNERS for b in CORNERS if a < b and lacks[a] == lacks[b])
        raise Problem(f"The {PLACE[a]} and the {PLACE[b]} corner have the same three colours.")
    to = {lacks[OPPOSITE[f]]: COLOUR[f] for f in FACES}
    s = {k: to[c] for k, c in s.items()}
    for c in CORNERS:
        if [s[k] for k in SLOTS[c]] not in [_HOME[c][i:] + _HOME[c][:i] for i in range(3)]:
            raise Problem("The colours of the corners go around the wrong way. Check whether two colours are swapped.")
    return s


def _read(s: dict) -> tuple[int, int, list[int]]:
    """The numbers of the edges and of the corners, and how far each tip is turned against its corner."""
    perm, flip = [], []
    for e in EDGES:
        got = [s[k] for k in SLOTS[e]]
        if frozenset(got) not in _NUMBER or got[0] == got[1]:
            raise Problem(f"The edge between {_between(e)} has the same colour twice.")
        i = _NUMBER[frozenset(got)]
        perm.append(i)
        flip.append(int(got[0] != _HOME[EDGES[i]][0]))
    if len(set(perm)) < 6:
        a, b = next((a, b) for a in range(6) for b in range(a) if perm[a] == perm[b])
        raise Problem(f"Two edges have the same two colours: between {_between(EDGES[b])}, and between {_between(EDGES[a])}.")
    if tuple(perm) not in _PNO:
        raise Problem("Two edges are swapped, which no turn can do. Check the colours of the edges.")
    if sum(flip) % 2:
        raise Problem("One edge is flipped in its place, which no turn can do. Check the colours, or whether it was put together wrong.")
    at = {}
    for c in list(CORNERS) + [x.lower() for x in CORNERS]:
        got = [s[k] for k in SLOTS[c]]
        turns = [i for i in range(3) if got == _HOME[c][-i:] + _HOME[c][:-i]]
        if not turns:
            raise Problem(f"The {PLACE[c.upper()]} tip does not have the colours of its corner.")
        at[c] = turns[0]
    a = 0
    for c in CORNERS:
        a = a * 3 + at[c]
    return _PNO[tuple(perm)] * 32 + int("".join(map(str, flip[:5])), 2), a, [(at[c.lower()] - at[c]) % 3 for c in CORNERS]


# ---------------- every position ----------------
def _even(p) -> bool:
    return sum(p[i] > p[j] for i in range(6) for j in range(i + 1, 6)) % 2 == 0


_PERMS = [p for p in permutations(range(6)) if _even(p)]
_PNO = {p: i for i, p in enumerate(_PERMS)}
TURNS = [c + k for c in CORNERS for k in ("", "'")]
SIZE = 360 * 32 * 81


@lru_cache(None)
def _tables() -> tuple[list, list]:
    """For every turn: where each arrangement of the edges goes, and where each turning of the corners goes."""
    edges, corners = [], []
    flips = [tuple(int(x) for x in f"{n:05b}") for n in range(32)]
    flips = [f + (sum(f) % 2,) for f in flips]
    for t, m in enumerate(TURNS):
        s = play(m)
        perm = [_NUMBER[frozenset(s[k] for k in SLOTS[e])] for e in EDGES]
        flip = [int(s[SLOTS[e][0]] != _HOME[EDGES[perm[i]]][0]) for i, e in enumerate(EDGES)]
        fgo = [[int("".join(str(f[perm[i]] ^ flip[i]) for i in range(5)), 2)] for f in flips]
        row = []
        for p in _PERMS:
            q = _PNO[tuple(p[i] for i in perm)] * 32
            row += [q + f[0] for f in fgo]
        edges.append(row)
        place, by = 3 ** (3 - t // 2), 1 + t % 2
        corners.append([a + ((a // place + by) % 3 - a // place % 3) * place for a in range(81)])
    return edges, corners


_building = threading.Lock()


def _far() -> bytes:
    with _building:                                                         # two pages asking at once must not both build it
        return _table()


@lru_cache(None)
def _table() -> bytes:
    """How many moves each position needs, one byte each. Worked out once and kept with the user's data."""
    path = user_dir() / "pyra_distances.bin"
    if path.exists():
        try:
            raw = zlib.decompress(path.read_bytes())
            if len(raw) == SIZE:
                return raw
        except zlib.error:
            pass
    edges, corners = _tables()
    far, front, depth = bytearray([255]) * SIZE, [0], 0
    far[0] = 0
    both = list(zip(edges, corners))
    while front:
        depth += 1
        new = []
        for n in front:
            e, a = divmod(n, 81)
            for eg, ag in both:
                m = eg[e] * 81 + ag[a]
                if far[m] == 255:
                    far[m] = depth
                    new.append(m)
        front = new
    raw = bytes(far)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(zlib.compress(raw, 6))
    tmp.replace(path)
    return raw


def counts() -> list[int]:
    raw = _far()
    return [raw.count(bytes([d])) for d in range(max(raw) + 1)]


def _ways(at: tuple[int, int], moves: int, most: int, rng: random.Random | None = None) -> list[list[str]]:
    """Ways to solve a position in exactly this many moves, never the same corner twice in a row."""
    far, (edges, corners), out = _far(), _tables(), []

    def go(e, a, left, last, path):
        if not left:
            out.append(path)
            return
        order = list(range(8))
        if rng:
            rng.shuffle(order)
        for t in order:
            if len(out) >= most:
                return
            if t // 2 != last:
                x, y = edges[t][e], corners[t][a]
                if far[x * 81 + y] < left:
                    go(x, y, left - 1, t // 2, path + [TURNS[t]])

    if far[at[0] * 81 + at[1]] <= moves:
        go(*at, moves, -1, [])
    return out


def _tips(turned: list[int]) -> str:
    return " ".join(c.lower() + ("'" if t == 1 else "") for c, t in zip(CORNERS, turned) if t)


def solve(sides: dict[str, str], most: int = 12) -> dict:
    """The shortest solutions for one held as the colours were given, and what its tips need."""
    e, a, tips = _read(_plain(sides))
    n = _far()[e * 81 + a]
    return {"moves": n, "solutions": [" ".join(w) for w in _ways((e, a), n, most)], "tips": _tips(tips)}


def written(sides: dict[str, str], rng: random.Random | None = None, long: int = 0) -> str:
    """Moves that make this position from a solved one, without its tips."""
    at = _read(_plain(sides))[:2]
    return undo(" ".join(_ways(at, max(long, _far()[at[0] * 81 + at[1]]), 1, rng)[0]))


def scramble(rng: random.Random, least: int = 6) -> str:
    """A random position that needs at least six moves, always written in eleven, and then the tips."""
    while True:
        at = rng.randrange(360 * 32), rng.randrange(81)
        if _far()[at[0] * 81 + at[1]] < least:
            continue
        way = _ways(at, 11, 1, rng)
        if way:
            tips = [c + rng.choice(["", "'"]) for c in "lrbu" if rng.randrange(3)]
            return " ".join([undo(" ".join(way[0])), *tips])


# ---------------- starts ----------------
KINDS = ("corners", "v", "layer", "top")


@lru_cache(None)
def _goals() -> dict:
    """For every start and every corner c: which edges have to be home, and which corners have to be turned right.
    A layer lies opposite its corner c. The corner c itself may still be turned, because that moves nothing of the layer."""
    e = lambda c, there: [x for x in EDGES if (c in x) == there]
    return {"corners": {c: [((), [x for x in CORNERS if x != c])] for c in CORNERS},
            "v": {c: [(tuple(x for x in e(c, False) if x != out), [x for x in CORNERS if x != c]) for out in e(c, False)] for c in CORNERS},
            "layer": {c: [(tuple(e(c, False)), [x for x in CORNERS if x != c])] for c in CORNERS},
            "top": {c: [(tuple(e(c, True)), [c])] for c in CORNERS}}


@lru_cache(None)
def _good(kind: str) -> dict:
    """(corner c, which edge is open) -> the edge numbers and the corner numbers that count as done."""
    out, corners = {}, list(product(range(3), repeat=4))
    spin = _tables()[0][0:8]
    for c, ways in _goals()[kind].items():
        for edges, right in ways:
            idx = [EDGES.index(x) for x in edges]
            fits = lambda n: all(_PERMS[n // 32][i] == i and not (_FLIPS[n % 32][i]) for i in idx)
            es = {n for n in range(360 * 32) if fits(n)}
            open_edge = next((x for x in EDGES if kind == "v" and c not in x and x not in edges), "")
            if kind == "top":                                                # the top may be turned as a whole: edges and corner together
                t = CORNERS.index(c) * 2
                sets = [(es, 0), ({spin[t][n] for n in es}, 1), ({spin[t + 1][n] for n in es}, 2)]
                for group, by in sets:
                    out.setdefault((c, open_edge), []).append((group, {i for i, a in enumerate(corners) if a[t // 2] == by}))
            else:
                aset = {i for i, a in enumerate(corners) if all(a[CORNERS.index(x)] == 0 for x in right)}
                out[c, open_edge] = [(es, aset)]
    return out


_FLIPS = [tuple(int(x) for x in f"{n:05b}") + (bin(n).count("1") % 2,) for n in range(32)]


@lru_cache(None)
def _ends(kind: str) -> dict:
    """The same the other way round: for each number of the edges, what is done and with which corners. Most have nothing."""
    out = {}
    for k, sets in _good(kind).items():
        for es, as_ in sets:
            for e in es:
                out.setdefault(e, []).append((k, as_))
    return out


def _done(e: int, a: int, kind: str) -> list[tuple[str, str]]:
    got = _ends(kind).get(e)
    return [k for k, as_ in got if a in as_] if got else []


def has(sides: dict[str, str], kind: str) -> bool:
    e, a, _ = _read(_plain(sides))
    return bool(_done(e, a, kind))


def done(sides: dict[str, str], kind: str) -> list[tuple[str, str]]:
    e, a, _ = _read(_plain(sides))
    return _done(e, a, kind)


def starts(sides: dict[str, str], kind: str, more: int = 1) -> list[dict]:
    """The shortest ways to a start: a V, a whole layer, three corners or a top. `corner` is the one across from it.
    Every one within `more` moves of the shortest, each position once."""
    e, a, _ = _read(_plain(sides))
    edges, corners = _tables()
    front, seen, had, out, depth = {(e, a): ()}, {(e, a)}, set(), [], 0
    until = 99
    while depth <= until and depth <= 9:
        ends = _ends(kind)
        for (x, y), path in front.items():
            if x not in ends:
                continue
            for corner, open_edge in _done(x, y, kind):
                if (path[:-1], corner) in had:                                  # it was there a move ago already
                    continue
                had.add((path, corner))
                out.append({"alg": " ".join(TURNS[t] for t in path), "moves": depth, "corner": corner, "open": open_edge})
                until = min(until, depth + more)
        new = {}
        if depth < until:
            for (x, y), path in front.items():
                for t in range(8):
                    if path and path[-1] // 2 == t // 2:
                        continue
                    at = edges[t][x], corners[t][y]
                    if at not in seen:
                        seen.add(at)
                        new[at] = path + (t,)
        front, depth = new, depth + 1
        if not front:
            break
    return out
