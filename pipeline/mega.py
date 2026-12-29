"""The Megaminx: the puzzle, its moves, and scrambles.

It is held with U on top and F in front. In the pictures U is grey, the side across from white, because white is solved first. Around the top, seen from above and against the clock, the sides are F R BR BL L.
Below them sit DR (between F and R), DBR (R, BR), DB (BR, BL), DBL (BL, L) and DL (L, F), and D is the bottom.
A turn is a fifth of the way round, clockwise as you look at the side: R, R2, R2' and R'. y turns the whole puzzle like U.

WCA scrambles are written differently: R++ holds the layer of the L side still and turns all the rest two fifths,
clockwise as seen from the right. D++ does the same with everything below the top layer, seen from below.

Nothing here needs coordinates. A piece is the set of sides it touches, and a sticker is a piece and one of those sides."""
from __future__ import annotations

import random
import re

RING = ["F", "R", "BR", "BL", "L"]                                        # around the top, against the clock from above
LOW = ["DR", "DBR", "DB", "DBL", "DL"]                                    # LOW[i] lies under RING[i] and RING[i + 1]
FACES = ["U", *RING, *LOW, "D"]
OPPOSITE = {"U": "D", **{f: LOW[(i + 2) % 5] for i, f in enumerate(RING)}}
OPPOSITE |= {b: a for a, b in OPPOSITE.items()}


def _around(f: str) -> list[str]:
    """The five sides next to this one, clockwise as you look at it."""
    if f == "U":
        return RING[::-1]
    if f == "D":
        return LOW[:]
    if f in RING:
        i = RING.index(f)
        return ["U", RING[(i + 1) % 5], LOW[i], LOW[i - 1], RING[i - 1]]
    i = LOW.index(f)
    return ["D", LOW[i - 1], RING[i], RING[(i + 1) % 5], LOW[(i + 1) % 5]]


AROUND = {f: _around(f) for f in FACES}
EDGES = sorted({frozenset((f, g)) for f in FACES for g in AROUND[f]}, key=sorted)
CORNERS = sorted({frozenset((f, AROUND[f][i], AROUND[f][i - 1])) for f in FACES for i in range(5)}, key=sorted)
# the stickers of a side: its centre, then the edges clockwise, then the corners clockwise (corner i lies between edge i and i + 1)
KEYS = [(p, f) for f in FACES for p in (frozenset((f,)), *(frozenset((f, g)) for g in AROUND[f]),
                                        *(frozenset((f, AROUND[f][i], AROUND[f][(i + 1) % 5])) for i in range(5)))]
IX = {k: i for i, k in enumerate(KEYS)}
SOLVED = tuple(f for _, f in KEYS)


def _spin(f: str) -> dict[str, str]:
    """Where every side goes when the whole puzzle turns a fifth, clockwise around this side."""
    a, b = AROUND[f], AROUND[OPPOSITE[f]]
    out = {f: f, OPPOSITE[f]: OPPOSITE[f]}
    out |= {a[i]: a[(i + 1) % 5] for i in range(5)}
    return out | {b[i]: b[i - 1] for i in range(5)}


def _perm(f: str, moves) -> tuple:
    """Where each sticker goes when the pieces picked by `moves` turn around this side."""
    to = _spin(f)
    return tuple(IX[frozenset(to[x] for x in p), to[s]] if moves(p) else i for i, (p, s) in enumerate(KEYS))


def _times(p: tuple, n: int) -> tuple:
    out = tuple(range(len(p)))
    for _ in range(n):
        out = tuple(p[i] for i in out)
    return out


POWER = {"": 1, "2": 2, "2'": 3, "'": 4}
SUFFIX = {n: s for s, n in POWER.items()}
_GO = {}
for _f in FACES:
    _one = _perm(_f, lambda p, f=_f: f in p)
    _GO |= {_f + s: _times(_one, n) for s, n in POWER.items()}
_GO |= {"y" + s: _times(_perm("U", lambda p: True), n) for s, n in POWER.items()}
# the big turns of a scramble: everything except one layer, around the side opposite to it
for _name, _still in (("R", "L"), ("D", "U")):
    _one = _perm(OPPOSITE[_still], lambda p, s=_still: s not in p)
    _GO |= {_name + "++": _times(_one, 2), _name + "--": _times(_one, 3)}

_TOKEN = re.compile(r"(DBR|DBL|DR|DB|DL|BR|BL|[URFLDy])(2'|2|'|\+\+|--)?$")


def parse(text: str) -> list[str]:
    """The moves one by one. ValueError names the first one that is not a move."""
    out = []
    for word in re.sub(r"[()\[\],]", " ", str(text)).replace("\u2019", "'").replace("'2", "2'").split():
        if not _TOKEN.match(word) or word not in _GO:
            raise ValueError(f"{word} is not a move on the Megaminx")
        out.append(word)
    return out


def play(alg: str, s: tuple = SOLVED) -> tuple:
    for m in parse(alg):
        go, new = _GO[m], [""] * len(s)
        for i, j in enumerate(go):
            new[j] = s[i]
        s = tuple(new)
    return s


def split(move: str) -> tuple[str, str]:
    return _TOKEN.match(move).groups(default="")


def undo(alg: str) -> str:
    back = {"": "'", "'": "", "2": "2'", "2'": "2", "++": "--", "--": "++"}
    return " ".join(f + back[s] for f, s in map(split, reversed(parse(alg))))


def length(alg: str) -> int:
    return sum(m[0] != "y" for m in parse(alg))


def solved(s: tuple) -> bool:
    """Every side in one colour, however it is held."""
    return all(len(set(s[11 * i:11 * i + 11])) == 1 for i in range(12))


def below_done(s: tuple) -> bool:
    """Everything except the last layer is solved."""
    return all(c == f for (p, f), c in zip(KEYS, s) if "U" not in p)


def scramble(rng: random.Random | None = None) -> str:
    """Seven lines of R and D turns, each ending with a turn of the top, as in WCA scrambles."""
    rng, lines = rng or random.Random(), []
    for _ in range(7):
        row = [("R", "D")[i % 2] + rng.choice(("++", "--")) for i in range(10)]
        lines.append(" ".join([*row, "U" if row[-1] == "D++" else "U'"]))
    return "\n".join(lines)
