"""A cube of any size, for the 4x4, 5x5, 6x6 and 7x7.

A position is a string of colours: the sides U, R, F, D, L, B one after the other, each read row by row as you look at it (U from
in front, D with the front side at the top). Yellow is up, green in front and orange on the right, as everywhere in this app.
Pieces that look the same cannot be told apart, and that is right: two yellow centres may swap places without anyone noticing.

Moves, as the WCA writes them: R turns one layer, Rw two, 3Rw three. 2R turns only the second layer, 3R only the third.
M, E and S turn every layer between the two outer ones on an even cube, and only the middle one on an odd cube.
"""
from __future__ import annotations

import re
from functools import lru_cache

SIDES = "URFDLB"
COLOUR = dict(zip(SIDES, "YOGWRB"))
WORD = {"Y": "yellow", "O": "orange", "G": "green", "W": "white", "R": "red", "B": "blue"}
_NORMAL = {"U": (0, 1, 0), "R": (1, 0, 0), "F": (0, 0, 1), "D": (0, -1, 0), "L": (-1, 0, 0), "B": (0, 0, -1)}
_AXIS = {"R": (0, 1, 1), "L": (0, -1, -1), "U": (1, 1, 1), "D": (1, -1, -1), "F": (2, 1, 1), "B": (2, -1, -1)}   # axis, side, direction
_SLICE = {"M": "L", "E": "D", "S": "F"}
_WHOLE = {"x": "R", "y": "U", "z": "F"}
_TOKEN = re.compile(r"(?:(\d{1,2})?([RLUDFB])(w)?|([rludfb])|([MES])|([xyz]))(2'|2|'|3)?")


class Problem(ValueError):
    """Moves that cannot be read, or colours that no cube can show."""


def _quarter(v, axis):
    x, y, z = v
    return (x, z, -y) if axis == 0 else (-z, y, x) if axis == 1 else (y, -x, z)


@lru_cache(None)
def places(n: int) -> tuple:
    """Where every sticker sits: (position, side it faces). Positions run from -(n-1) to n-1 in steps of two."""
    c, out = [2 * i - (n - 1) for i in range(n)], []
    e = n - 1
    for s in SIDES:
        for r in range(n):
            for k in range(n):
                out.append(({"U": (c[k], e, c[r]), "D": (c[k], -e, -c[r]), "F": (c[k], -c[r], e), "B": (-c[k], -c[r], -e),
                             "R": (e, -c[r], -c[k]), "L": (-e, -c[r], c[k])}[s], _NORMAL[s]))
    return tuple(out)


@lru_cache(None)
def _at(n: int) -> dict:
    return {p: i for i, p in enumerate(places(n))}


@lru_cache(None)
def table(n: int, side: str, first: int, last: int, times: int) -> tuple:
    """new[i] = old[table[i]] for the layers first to last, counted from this side."""
    axis, sign, way = _AXIS[side]
    turns = times if way == 1 else -times % 4
    out = list(range(6 * n * n))
    for i, (p, nrm) in enumerate(places(n)):
        if first <= (n - 1 - sign * p[axis]) // 2 + 1 <= last:
            a, b = p, nrm
            for _ in range(turns):
                a, b = _quarter(a, axis), _quarter(b, axis)
            out[_at(n)[a, b]] = i
    return tuple(out)


def parse(text: str, n: int) -> list[str]:
    """Moves in one way of writing: Rw for r, U2 for U2'. Raises Problem for anything it cannot read."""
    clean, out, end = re.sub(r"[()\[\],]", " ", str(text)).replace("’", "'"), [], 0
    for m in _TOKEN.finditer(clean):
        if clean[end:m.start()].strip():
            break
        end = m.end()
        num, side, wide, small, mid, whole, k = m.groups()
        k = {"2'": "2", "3": "'", None: ""}.get(k, k)
        if small:
            side, wide = small.upper(), "w"
        if side:
            layers = int(num or (2 if wide else 1))
            if not 1 <= layers < n + (0 if wide else 1):
                raise Problem(f"{m.group(0)} is not a move of this cube")
            out.append(("" if not wide and layers == 1 or wide and layers == 2 else str(layers)) + side + ("w" if wide and layers > 1 else "") + k)
        else:
            out.append((mid or whole) + k)
    if clean[end:].strip():
        raise Problem(f"The app cannot read this: {clean[end:].strip()[:20]}")
    return out


@lru_cache(None)
def move(n: int, token: str) -> tuple:
    m = _TOKEN.fullmatch(token)
    num, side, wide, _, mid, whole, k = m.groups()
    times = {None: 1, "2": 2, "'": 3}[k]
    if whole:
        return table(n, _WHOLE[whole], 1, n, times)
    if mid:
        return table(n, _SLICE[mid], *((2, n - 1) if n % 2 == 0 else (n // 2 + 1,) * 2), times)
    layers = int(num or (2 if wide else 1))
    return table(n, side, 1 if wide else layers, layers, times)


def solved(n: int) -> str:
    return "".join(COLOUR[s] * (n * n) for s in SIDES)


def play(alg, n: int, state: str | None = None) -> str:
    s = state if state is not None else solved(n)
    for t in parse(alg, n) if isinstance(alg, str) else alg:
        s = "".join(map(s.__getitem__, move(n, t)))
    return s


def invert(alg, n: int) -> str:
    return " ".join(t if t.endswith("2") else t[:-1] if t.endswith("'") else t + "'" for t in reversed(parse(alg, n) if isinstance(alg, str) else alg))


def length(alg: str, n: int) -> int:
    """Turning any block of outer layers counts one, turning only inner layers counts one, turning the whole cube nothing."""
    return sum(t[0] not in "xyz" for t in parse(alg, n))


def faces(state: str) -> dict:
    k = len(state) // 6
    return {s: state[i * k:(i + 1) * k] for i, s in enumerate(SIDES)}


def size(state: str) -> int:
    return round((len(state) / 6) ** .5)


@lru_cache(None)
def pieces(n: int) -> dict:
    """The stickers of each kind: corners in threes, wings and middle edges in twos, centres one by one."""
    by: dict = {}
    for i, (p, _) in enumerate(places(n)):
        by.setdefault(p, []).append(i)
    kind = {3: "corner", 2: "edge", 1: "centre"}
    out: dict = {"corner": [], "edge": [], "centre": []}
    for p, ids in by.items():
        out[kind[len(ids)]].append(tuple(ids))
    return out


@lru_cache(None)
def edge_groups(n: int) -> tuple:
    """The twelve edges: for each one the stickers on its two sides, in the same order along the edge."""
    groups: dict = {}
    for ids in pieces(n)["edge"]:
        a, b = sorted(ids)
        groups.setdefault((a // (n * n), b // (n * n)), []).append((a, b))
    e = n - 1
    along = lambda pair: next(v for v in places(n)[pair[0]][0] if abs(v) != e)
    return tuple(tuple(sorted(g, key=along)) for g in groups.values())


@lru_cache(None)
def _around() -> frozenset:
    """The colours of the six centres, for every way to hold a finished cube."""
    return frozenset(play(r, 3)[4::9] for r in rotations())


def centres_done(state: str, n: int) -> bool:
    """Every centre in one colour, and the colours around the cube in the right order. On an even cube two finished centres
    can have changed places, and such a cube cannot be solved."""
    k = n * n
    return state[n + 1::k] in _around() and all(len({state[f * k + r * n + c] for r in range(1, n - 1) for c in range(1, n - 1)}) == 1 for f in range(6))


def edges_done(state: str, n: int) -> int:
    """How many of the twelve edges are in one piece."""
    return sum(len({(state[a], state[b]) for a, b in g}) == 1 for g in edge_groups(n))


def reduced(state: str, n: int) -> bool:
    return centres_done(state, n) and edges_done(state, n) == 12


def is_solved(state: str) -> bool:
    k = len(state) // 6
    return all(len(set(state[i:i + k])) == 1 for i in range(0, len(state), k))


def as_three(state: str, n: int) -> str:
    """The 3x3 that a reduced cube is."""
    keep = (0, n // 2 if n % 2 else 1, n - 1)
    return "".join(state[f * n * n + r * n + c] for f in range(6) for r in keep for c in keep)


@lru_cache(None)
def rotations() -> tuple:
    """The 24 ways to hold a cube, as moves."""
    seen, out = set(), []
    for a in ("", "x", "x2", "x'", "z", "z'"):
        for b in ("", "y", "y2", "y'"):
            t = f"{a} {b}".strip()
            s = play(t, 3)
            if s not in seen:
                seen.add(s)
                out.append(t)
    return tuple(out)


MOVES = {4: 40, 5: 60, 6: 80, 7: 100}


def scramble(n: int, rng) -> str:
    """Random moves, as competitions use for the 5x5 and up, from white on top and green in front.
    For the 4x4 they use a random position instead; 40 random moves mix it just as thoroughly for practice."""
    out, last = [], []
    names = [(s, w) for s in SIDES for w in range(1, n // 2 + 1)]
    if n % 2 == 0:
        names = [(s, w) for s, w in names if not (w == n // 2 and s in "LDB")]      # the same turn as from the other side
    axis = {"R": 0, "L": 0, "U": 1, "D": 1, "F": 2, "B": 2}
    while len(out) < MOVES[n]:
        s, w = rng.choice(names)
        if last and axis[last[0][0]] != axis[s]:
            last = []
        if (s, w) in last:
            continue
        last.append((s, w))
        out.append(("" if w < 3 else str(w)) + s + ("w" if w > 1 else "") + rng.choice(["", "2", "'"]))
    return " ".join(out)
