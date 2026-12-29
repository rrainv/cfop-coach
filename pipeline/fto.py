"""The FTO (face turning octahedron): the puzzle, its moves, and scrambles.

Held with one corner pointing straight at you and the four corners around it pointing diagonally, the way FTO
scrambles are held. The four faces in front are U (top), R (right), F (bottom) and L (left). Behind them are B
(behind U), BR (behind R), D (behind F) and BL (behind L). Opposite pairs are U/D, F/B, R/BL and L/BR.
White is U and green is F.

A turn is a third of the way round, clockwise as you look at the face: R and R'. It moves the layer of that face,
including the strips on the faces next to it. Rw is a wide turn: everything except the layer of the opposite face.
There are no agreed letters for turning the whole puzzle, so none are read.

Coordinates: the six corners lie on the axes p (top right), q (top left) and z (front). A face is the three signs of
its octant, and a sticker is its middle point, scaled so that the three absolute values add up to 9. A corner sticker
is then 7,1,1 in some order, an edge sticker 4,4,1 and a centre triangle 5,2,2. A turn is a rotation of those points."""
from __future__ import annotations

import random
import re
from itertools import permutations, product

FACES = ["U", "F", "R", "L", "B", "D", "BR", "BL"]
NORMALS = {"U": (1, 1, 1), "F": (-1, -1, 1), "R": (1, -1, 1), "L": (-1, 1, 1),
           "B": (1, 1, -1), "D": (-1, -1, -1), "BR": (1, -1, -1), "BL": (-1, 1, -1)}
_NAMED = {n: f for f, n in NORMALS.items()}
OPPOSITE = {f: _NAMED[tuple(-x for x in n)] for f, n in NORMALS.items()}
# the nine stickers of a face: three at its corners, three in the middle of its edges, three centre triangles
_SPOTS = [(7, 1, 1), (1, 7, 1), (1, 1, 7), (1, 4, 4), (4, 1, 4), (4, 4, 1), (5, 2, 2), (2, 5, 2), (2, 2, 5)]
_AT = [tuple(a * b for a, b in zip(NORMALS[f], w)) for f in FACES for w in _SPOTS]
_IX = {p: i for i, p in enumerate(_AT)}


def _face(p: tuple) -> str:
    return _NAMED[tuple(1 if x > 0 else -1 for x in p)]


def _corner(axis: int, sign: int) -> frozenset:
    """The four faces around a corner."""
    return frozenset(f for f, n in NORMALS.items() if n[axis] == sign)


def _piece(p: tuple) -> tuple:
    """("corner", its four faces), ("edge", its two faces) or ("centre", its face, the corner it sits next to)."""
    size = [abs(x) for x in p]
    if max(size) == 7:
        a = size.index(7)
        return "corner", _corner(a, 1 if p[a] > 0 else -1)
    if max(size) == 4:
        a = size.index(1)
        return "edge", frozenset((_face(p), _face(tuple(-x if i == a else x for i, x in enumerate(p)))))
    a = size.index(5)
    return "centre", _face(p), _corner(a, 1 if p[a] > 0 else -1)


KEYS = [(_piece(p), _face(p)) for p in _AT]
SOLVED = tuple(f for _, f in KEYS)                   # a colour is named after the face it belongs on


def _dot(a: tuple, b: tuple) -> int:
    return sum(x * y for x, y in zip(a, b))


def _spin(n: tuple, p: tuple) -> tuple:
    """A third of a turn, clockwise as you look at the face with the signs n."""
    cross = (n[1] * p[2] - n[2] * p[1], n[2] * p[0] - n[0] * p[2], n[0] * p[1] - n[1] * p[0])
    d = _dot(n, p)
    return tuple((-p[i] + d * n[i] - cross[i]) // 2 for i in range(3))


def _perm(f, moves) -> tuple:
    """Where each sticker goes."""
    return tuple(_IX[f(p)] if moves(p) else i for i, p in enumerate(_AT))


def _twice(p: tuple) -> tuple:
    return tuple(p[i] for i in p)


_GO = {}
for _f, _n in NORMALS.items():
    # the face is at 9 along its normal and the opposite face at -9, so the two cuts are at 3 and -3
    for _name, _cut in ((_f, 3), (_f + "w", -3)):
        _one = _perm(lambda p, n=_n: _spin(n, p), lambda p, n=_n, c=_cut: _dot(n, p) > c)
        _GO[_name], _GO[_name + "'"] = _one, _twice(_one)


def _rotations() -> list[tuple]:
    """The 24 ways to hold the puzzle, each as where the stickers go."""
    out = []
    for order in permutations(range(3)):
        parity = 1 if order in ((0, 1, 2), (1, 2, 0), (2, 0, 1)) else -1
        for signs in product((1, -1), repeat=3):
            if parity * signs[0] * signs[1] * signs[2] == 1:
                out.append(tuple(_IX[tuple(signs[i] * p[order[i]] for i in range(3))] for p in _AT))
    return out


def _moved(go: tuple, s: tuple) -> tuple:
    new = [""] * len(s)
    for i, j in enumerate(go):
        new[j] = s[i]
    return tuple(new)


_SOLVED_HELD = frozenset(_moved(r, SOLVED) for r in _rotations())
_TOKEN = re.compile(r"(BR|BL|[UFRLBD])(w?)('?)")


def parse(text: str) -> list[str]:
    """The moves one by one. ValueError names the first one that is not a move."""
    out = []
    for word in re.sub(r"[()\[\],]", " ", str(text)).replace("\u2019", "'").split():
        if not _TOKEN.fullmatch(word):
            raise ValueError(f"{word} is not a move on the FTO")
        out.append(word)
    return out


def write(moves: list[str]) -> str:
    return " ".join(moves)


def clean(text: str) -> str:
    """The same moves, written the plain way."""
    return write(parse(text))


def undo(alg: str) -> str:
    return write([m[:-1] if m.endswith("'") else m + "'" for m in reversed(parse(alg))])


def length(alg: str) -> int:
    return len(parse(alg))


def play(alg: str, s: tuple = SOLVED) -> tuple:
    """The colours of the 72 stickers after these moves."""
    for m in parse(alg):
        s = _moved(_GO[m], s)
    return s


def solved(s: tuple) -> bool:
    """Every face in one colour and in the right order, however the puzzle is held."""
    return tuple(s) in _SOLVED_HELD


def scramble(rng: random.Random | None = None, n: int = 30) -> str:
    """Random face turns. No face twice in a row, also not with only the opposite face (which commutes) between."""
    rng, out = rng or random.Random(), []
    while len(out) < n:
        f = rng.choice(FACES)
        last = [m.rstrip("'") for m in out[-2:]]
        if (last and f == last[-1]) or (len(last) == 2 and f == last[0] and last[1] == OPPOSITE[f]):
            continue
        out.append(f + rng.choice(("", "'")))
    return write(out)
