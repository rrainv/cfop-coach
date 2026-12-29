"""The Skewb: the puzzle, every position solved, scrambles, and reading a real one.

It is held with white on top, green in front and red on the right (yellow below, blue behind, orange left). Six centres
and eight corners, five stickers a side. Every turn moves half of the puzzle, the half around one corner, a third of
the way round, clockwise as you look at that corner. Cube rotations x y z turn the whole puzzle like R, U and F on a cube.

Two ways of writing moves are understood, and they are not the same letters:
  "wca"  scrambles (WCA regulation 12h2): R U L B turn the corner farthest from the top front right corner:
         R the bottom right one (back), U the top one (back), L the bottom left one (front), B the hidden back one.
         The top front right corner is in none of those halves and never moves.
  "scdb" SpeedCubeDB algs: R top back right, r bottom back right, B top back left, b bottom back left,
         L top front left, l bottom front left, F top front right, f bottom front right, and two triggers,
         S = L' F L F' and H = F L' F' L. S' and H' are their reverses, S2 is S twice.
         The letters were worked out from their listed algs: each leads to the same case as the other algs listed
         for it. f appears in none, so its corner is taken from the pattern. About 34 of their S and H algs
         (nearly all with x in the middle) fit no reading. The WCA letters R U L B are r B l b here.

A position without whole-cube rotations is 360 arrangements of the centres x 8748 of the corners = 3,149,280."""
from __future__ import annotations

import random
import re
import threading
import zlib
from functools import lru_cache

from .paths import user_dir

FACES = "UFRBLD"
_N = {"U": (0, 1, 0), "F": (0, 0, 1), "R": (1, 0, 0), "B": (0, 0, -1), "L": (-1, 0, 0), "D": (0, -1, 0)}
# for each side, which way is right and which way is down on the unfolded cube
_SEEN = {"U": ((1, 0, 0), (0, 0, 1)), "F": ((1, 0, 0), (0, -1, 0)), "R": ((0, 0, -1), (0, -1, 0)),
         "B": ((-1, 0, 0), (0, -1, 0)), "L": ((0, 0, 1), (0, -1, 0)), "D": ((1, 0, 0), (0, 0, -1))}
COLOUR = {"U": "W", "F": "G", "R": "R", "B": "B", "L": "O", "D": "Y"}
WORD = {"W": "white", "Y": "yellow", "G": "green", "B": "blue", "R": "red", "O": "orange"}
SIDE = {"U": "top", "F": "front", "R": "right", "B": "back", "L": "left", "D": "bottom"}
_AT = {(0, 1): 0, (1, 1): 1, (0, 0): 2, (1, -1): 4}


def _add(*v: tuple) -> tuple:
    return tuple(map(sum, zip(*v)))


def _times(v: tuple, k: int) -> tuple:
    return tuple(k * x for x in v)


# every sticker as (where its piece is, which way it faces): top left, top right, centre, bottom left, bottom right
KEYS = []
for _f in FACES:
    _r, _d = _SEEN[_f]
    for _h, _v in ((-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)):
        KEYS.append((_add(_N[_f], _times(_r, _h), _times(_d, _v)), _N[_f]))
_IX = {k: i for i, k in enumerate(KEYS)}
CENTRE = {f: 5 * i + 2 for i, f in enumerate(FACES)}
_START = tuple(COLOUR[f] for f in FACES for _ in range(5))


def corner(name: str) -> tuple:
    """Where a corner is, from its three sides, as in "UFR"."""
    return _add(*(_N[f] for f in name))


CORNERS = ["UFR", "UFL", "UBL", "UBR", "DFR", "DFL", "DBL", "DBR"]
PLACE = {c: " ".join(SIDE[f] for f in c) for c in CORNERS}


class Problem(ValueError):
    """What is wrong with the colours that were entered."""


# ---------------- moves ----------------
def _spin(v: tuple, p: tuple) -> tuple:
    """A third of a turn, clockwise as you look at the corner v."""
    dot = sum(a * b for a, b in zip(v, p))
    cross = (v[1] * p[2] - v[2] * p[1], v[2] * p[0] - v[0] * p[2], v[0] * p[1] - v[1] * p[0])
    return tuple((-p[i] + dot * v[i] - cross[i]) // 2 for i in range(3))


def _perm(f, moves) -> tuple:
    """Where each sticker goes."""
    return tuple(_IX[f(p), f(n)] if moves(p) else i for i, (p, n) in enumerate(KEYS))


def _then(a: tuple, b: tuple) -> tuple:
    return tuple(b[i] for i in a)


def _half(name: str) -> tuple:
    v = corner(name)
    return _perm(lambda p: _spin(v, p), lambda p: sum(a * b for a, b in zip(v, p)) > 0)


_ROTATE = {"x": lambda p: (p[0], p[2], -p[1]), "y": lambda p: (-p[2], p[1], p[0]), "z": lambda p: (p[1], -p[0], p[2])}
NOTATIONS = {"wca": {"R": "DBR", "U": "UBL", "L": "DFL", "B": "DBL"},
             "scdb": {"R": "UBR", "r": "DBR", "B": "UBL", "b": "DBL", "L": "UFL", "l": "DFL", "F": "UFR", "f": "DFR"}}
MACRO = {"S": "L' F L F'", "H": "F L' F' L"}
_ROT = {}
for _m, _f2 in _ROTATE.items():
    _one = _perm(_f2, lambda p: True)
    _ROT |= {_m: _one, _m + "2": _then(_one, _one), _m + "'": _then(_one, _then(_one, _one))}
_GO = {}
for _kind, _letters in NOTATIONS.items():
    _GO[_kind] = dict(_ROT)
    for _m, _c in _letters.items():
        _one = _half(_c)
        _GO[_kind] |= {_m: _one, _m + "'": _then(_one, _one)}


def _flip(m: str) -> str:
    if m[1:] == "2":
        return m
    return m[0] if m[1:] else m + "'"


def parse(text: str, notation: str = "wca") -> list[str]:
    """The moves one by one, as this module writes them. S and H stay as they are."""
    letters = "".join(NOTATIONS[notation]) + ("".join(MACRO) if notation == "scdb" else "")
    out = []
    for word in re.sub(r"[()\[\],]", " ", str(text)).replace("\u2019", "'").split():
        if not re.fullmatch(rf"(?:[{letters}xyz](?:2'|2|')?)+", word):
            raise ValueError(f"{word} is not a move of the Skewb that is understood here")
        for m, k in re.findall(rf"([{letters}xyz])(2'|2|')?", word):
            if m in "xyz":
                out.append(m + ("2" if "2" in k else k))
            elif m in MACRO:                                       # a trigger twice is two of them, not one backwards
                out += [m + ("'" if "'" in k else "")] * (2 if "2" in k else 1)
            else:                                                  # a turn by two is a turn by one the other way
                out.append(m + ("'" if k in ("2", "'") else ""))
    return out


def turns(text: str, notation: str = "wca") -> list[str]:
    """As parse, with S and H written out."""
    out = []
    for m in parse(text, notation):
        if m[0] in MACRO:
            moves = MACRO[m[0]].split()
            out += moves if m[1:] == "" else [_flip(x) for x in reversed(moves)]
        else:
            out.append(m)
    return out


def undo(text: str, notation: str = "wca") -> str:
    return " ".join(_flip(m) for m in reversed(turns(text, notation)))


def length(text: str, notation: str = "wca") -> int:
    """How many turns, without the rotations. S and H are four each."""
    return sum(m[0] not in "xyz" for m in turns(text, notation))


def play(moves: str, start: tuple | None = None, notation: str = "wca") -> tuple:
    """The colours of the thirty stickers after these moves."""
    s = start or _START
    for m in turns(moves, notation):
        new = [""] * 30
        for i, j in enumerate(_GO[notation][m]):
            new[j] = s[i]
        s = tuple(new)
    return s


def faces(state: tuple) -> dict[str, str]:
    return {f: "".join(state[5 * i:5 * i + 5]) for i, f in enumerate(FACES)}


def state(net: dict[str, str]) -> tuple:
    return tuple("".join(net[f] for f in FACES))


def net(moves: str, notation: str = "wca") -> dict[str, str]:
    """The six sides after these moves, five letters each."""
    return faces(play(moves, notation=notation))


def after(sides: dict[str, str], moves: str, notation: str = "wca") -> dict[str, str]:
    return faces(play(moves, state(sides), notation))


def solved(s: tuple) -> bool:
    return all(len(set(v)) == 1 for v in faces(s).values())


# ---------------- reading one ----------------
def _slots(name: str) -> list[int]:
    """The three stickers of a corner, the top or bottom one first, then clockwise."""
    at = corner(name)
    first = (at, _N[name[0]])
    second = (at, _spin(at, first[1]))
    return [_IX[first], _IX[second], _IX[at, _spin(at, second[1])]]


SLOTS = {c: _slots(c) for c in CORNERS}
_HOME = {c: [_START[i] for i in SLOTS[c]] for c in CORNERS}
_PIECE = {tuple(_HOME[c][(i - t) % 3] for i in range(3)): p * 3 + t for p, c in enumerate(CORNERS) for t in range(3)}


@lru_cache(None)
def rotations() -> list[tuple[str, tuple]]:
    """The 24 ways to hold the puzzle, each as rotations and as where the stickers go."""
    out, seen = [("", tuple(range(30)))], {tuple(range(30))}
    for words, p in out:
        for r in ("y", "y'", "y2", "x", "x'", "x2", "z", "z'", "z2"):
            q = _then(p, _ROT[r])
            if q not in seen:
                seen.add(q)
                out.append((f"{words} {r}".strip(), q))
    return out


def _plain(sides: dict) -> tuple:
    """The same position in the colours of the puzzle whose top front right corner is at home, or a Problem."""
    if set(sides) != set(FACES) or any(len(v) != 5 or set(v) - set(WORD) for v in sides.values()):
        raise Problem("Some stickers have no colour yet.")
    s = state(sides)
    for c, w in WORD.items():
        if s.count(c) != 5:
            raise Problem(f"There are {s.count(c)} {w} stickers. Each colour has five.")
    middles = [s[CENTRE[f]] for f in FACES]
    for c in middles:
        if middles.count(c) > 1:
            raise Problem(f"Two centres are {WORD[c]}. The six centres have six colours.")
    # the corner at the top front right never moves in a scramble, so its colours say how the puzzle is held
    got = [s[i] for i in SLOTS["UFR"]]
    for _, rot in rotations():
        turned = [""] * 30
        for i, j in enumerate(rot):
            turned[j] = _START[i]
        if [turned[i] for i in SLOTS["UFR"]] == got:
            to = {turned[CENTRE[f]]: COLOUR[f] for f in FACES}
            return tuple(to[c] for c in s)
    raise Problem("The corner at the top front right has colours that no corner of the Skewb has in that order. Check its three stickers.")


def _corners_of(s: tuple) -> tuple:
    """For every place, which corner is there and how it is turned."""
    out = []
    for c in CORNERS:
        got = tuple(s[i] for i in SLOTS[c])
        if got not in _PIECE:
            raise Problem(f"The corner at the {PLACE[c]} has colours that no corner has in that order. Check its three stickers.")
        out.append(_PIECE[got])
    return tuple(out)


def _read(s: tuple) -> int:
    """The number of a position in standard colours."""
    cs = _corners_of(s)
    pieces = [p // 3 for p in cs]
    for p in pieces:
        if pieces.count(p) > 1:
            a, b = (PLACE[CORNERS[i]] for i, q in enumerate(pieces) if q == p)
            raise Problem(f"The corners at the {a} and at the {b} have the same three colours.")
    corners, centres, _, _ = _tables()
    if cs not in corners:
        raise Problem("No turns can put the corners like this: one is twisted or two are swapped. Check the colours of the corners.")
    z = tuple(s[CENTRE[f]] for f in FACES)
    if z not in centres:
        raise Problem("Two centres are swapped, which no turn can do. Check the colours of the centres.")
    return corners[cs] * 360 + centres[z]


# ---------------- every position ----------------
TURNS = [c + k for c in "RULB" for k in ("", "'")]
SIZE = 8748 * 360


@lru_cache(None)
def _tables() -> tuple[dict, dict, list, list]:
    """The numbers of all arrangements of the corners and of the centres, and where each turn takes them."""
    def walk(start: tuple, turned) -> tuple[dict, list]:
        found, order, go = {start: 0}, [start], [[] for _ in TURNS]
        for s in order:
            for t in range(len(TURNS)):
                new = turned(t, s)
                if new not in found:
                    found[new] = len(order)
                    order.append(new)
                go[t].append(found[new])
        return found, go

    # what one turn does to a solved Skewb says which place each corner comes from and how much it twists on the way
    twisted = [[p // 3 * 3 + (p + k) % 3 for p in range(24)] for k in range(3)]
    after = [play(m) for m in TURNS]
    corner = [[(p // 3, twisted[p % 3]) for p in _corners_of(s)] for s in after]
    centre = [tuple(_START[2::5].index(c) for c in s[2::5]) for s in after]
    corners, cgo = walk(_corners_of(_START), lambda t, s: tuple([k[s[p]] for p, k in corner[t]]))
    centres, zgo = walk(_START[2::5], lambda t, s: tuple([s[i] for i in centre[t]]))
    return corners, centres, cgo, zgo


_building = threading.Lock()


def _far() -> bytes:
    with _building:                                                         # two pages asking at once must not both build it
        return _table()


def _spread(start: list[int]) -> bytearray:
    """Moves from the nearest of these positions to every position."""
    _, _, cgo, zgo = _tables()
    both = [([x * 360 for x in c], z) for c, z in zip(cgo, zgo)]
    far, front, depth = bytearray([255]) * SIZE, list(start), 0
    for n in front:
        far[n] = 0
    while front:
        depth += 1
        new = []
        add = new.append
        for n in front:
            c, z = divmod(n, 360)
            for cg, zg in both:
                m = cg[c] + zg[z]
                if far[m] == 255:
                    far[m] = depth
                    add(m)
        front = new
    return far


@lru_cache(None)
def _table() -> bytes:
    """How many moves each position needs, one byte each. Worked out once and kept with the user's data."""
    path = user_dir() / "skewb_distances.bin"
    if path.exists():
        try:
            raw = zlib.decompress(path.read_bytes())
            if len(raw) == SIZE:
                return raw
        except zlib.error:
            pass
    raw = bytes(_spread([0]))
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(zlib.compress(raw, 6))
    tmp.replace(path)
    return raw


def counts() -> list[int]:
    raw = _far()
    return [raw.count(bytes([d])) for d in range(max(raw) + 1)]


def _ways(at: int, moves: int, most: int, rng: random.Random | None = None) -> list[list[str]]:
    """Ways to solve a position in exactly this many moves, never the same corner twice in a row."""
    far, (_, _, cgo, zgo), out = _far(), _tables(), []

    def go(c, z, left, last, path):
        if not left:
            if not c and not z:
                out.append(path)
            return
        order = list(range(8))
        if rng:
            rng.shuffle(order)
        for t in order:
            if len(out) >= most:
                return
            if t // 2 != last:
                x, y = cgo[t][c], zgo[t][z]
                if far[x * 360 + y] < left:
                    go(x, y, left - 1, t // 2, path + [TURNS[t]])

    if far[at] <= moves:
        go(*divmod(at, 360), moves, -1, [])
    return out


def solve(sides: dict[str, str], most: int = 100000) -> dict:
    """The shortest solutions, in WCA notation, for a Skewb held as the colours were given."""
    n = _read(_plain(sides))
    d = _far()[n]
    return {"moves": d, "solutions": [" ".join(w) for w in _ways(n, d, most)]}


def written(sides: dict[str, str], rng: random.Random | None = None, long: int = 0) -> str:
    """Moves in WCA notation that make this position from a solved one, up to how the whole puzzle is held."""
    at = _read(_plain(sides))
    for more in range(max(long, _far()[at]), max(long, _far()[at]) + 3):
        way = _ways(at, more, 1, rng)
        if way:
            return undo(" ".join(way[0]))
    raise ValueError("no way of that length")


def scramble(rng: random.Random, least: int = 7) -> str:
    """A random position that needs at least seven moves (WCA regulation 4b3), always written in eleven."""
    while True:
        at = rng.randrange(SIZE)
        if _far()[at] < least:
            continue
        way = _ways(at, 11, 1, rng)
        if way:
            return undo(" ".join(way[0]))
