"""The Square-1: the puzzle, its moves, and scrambles.

It is held with yellow on top and red in front, and the smaller part of the middle layer at the front is on the left. The cut
that the right half turns along then runs just left of the front edge.

A layer is twelve twelfths of a circle: an edge takes one, a corner two. A position is (top, bottom, middle). top[i] and
bottom[i] name what lies at place i, counted from the cut at the front over the right to the back and round the left, so
places 0 to 5 are the right half of both layers. The names are those of the places on a solved puzzle: 0 to 11 for the top,
12 to 23 for the bottom. middle is 1 while the right part of the middle layer is turned over.

Moves are written like a WCA scramble: x,y turns the top x twelfths and the bottom y twelfths, each clockwise as you look at
that layer, and / turns the right half over. A / is only possible when no corner lies across the cut."""
from __future__ import annotations

import random
import re

TOP, BOTTOM = tuple(range(12)), tuple(range(12, 24))
SOLVED = (TOP, BOTTOM, 0)
PIECES = ["UF", "UFR", "UR", "UBR", "UB", "UBL", "UL", "UFL", "DF", "DFR", "DR", "DBR", "DB", "DBL", "DL", "DFL"]
PIECE = [8 * (u // 12) + 2 * (u % 12 // 3) + (u % 3 > 0) for u in range(24)]       # which piece each twelfth belongs to
SIDE = [("F", "F", "R", "R", "R", "B", "B", "B", "L", "L", "L", "F")[u % 12] for u in range(24)]   # the colour on its outside
COLOUR = {"U": "Y", "D": "W", "F": "R", "R": "G", "B": "O", "L": "B"}


def is_corner(u: int) -> bool:
    return u % 3 > 0


def parse(text: str) -> list:
    """The moves one by one: "/" or a pair of turns. ValueError names the first thing that is not a move."""
    text = re.sub(r"[()\[\]]", " ", str(text)).replace("\u2212", "-").replace("\u2013", "-")
    text = re.sub(r"\s+", " ", text)                          # first: looking for a comma in a long run of spaces took very long
    text = re.sub(r" ?, ?", ",", text.replace("\\", "/")).replace("/", " / ")
    out = []
    for word in text.split():
        if word == "/":
            out.append("/")
        elif m := re.fullmatch(r"([+-]?\d{1,2}),([+-]?\d{1,2})", word):
            x, y = int(m[1]), int(m[2])
            if max(abs(x), abs(y)) > 11:
                raise ValueError(f"{word} turns a layer more than once around")
            out.append((x, y))
        else:
            raise ValueError(f"{word} is not a move on the Square-1")
    return out


def small(x: int) -> int:
    """The same turn as -5 to 6."""
    x %= 12
    return x - 12 if x > 6 else x


def write(moves: list) -> str:
    """Moves in the app's own form: turns between two slices are added up, and a turn of nothing is left out."""
    out: list = []
    for m in moves:
        if m == "/":
            if out and out[-1] == "/":
                out.pop()                                                 # there and back
            else:
                out.append("/")
        else:
            if out and out[-1] != "/":
                m = (out[-1][0] + m[0], out[-1][1] + m[1])
                out.pop()
            m = (small(m[0]), small(m[1]))
            if m != (0, 0):
                out.append(m)
    return " ".join(m if m == "/" else f"{m[0]},{m[1]}" for m in out)


def clean(text: str) -> str:
    return write(parse(text))


def fits_cut(layer: tuple) -> bool:
    """No corner lies across the cut."""
    return PIECE[layer[11]] != PIECE[layer[0]] and PIECE[layer[5]] != PIECE[layer[6]]


def turn(s: tuple, x: int, y: int) -> tuple:
    t, b, m = s
    x, y = x % 12, -y % 12
    return t[x:] + t[:x], b[y:] + b[:y], m


def cut(s: tuple) -> tuple:
    """The right half turned over."""
    t, b, m = s
    if not (fits_cut(t) and fits_cut(b)):
        raise ValueError("A corner is in the way of the cut")
    return b[5::-1] + t[6:], t[5::-1] + b[6:], 1 - m


def play(alg, s: tuple = SOLVED) -> tuple:
    for m in parse(alg) if isinstance(alg, str) else alg:
        s = cut(s) if m == "/" else turn(s, *m)
    return s


def undo(alg: str) -> str:
    return write([m if m == "/" else (-m[0], -m[1]) for m in reversed(parse(alg))])


def slices(alg: str) -> int:
    return parse(alg).count("/")


def turns(s: tuple) -> list[tuple]:
    """Every pair of turns after which the right half can turn over."""
    t, b, _ = s
    ok = lambda l, i: PIECE[l[i - 1]] != PIECE[l[i]] and PIECE[l[(i + 5) % 12]] != PIECE[l[(i + 6) % 12]]
    return [(small(x), small(-y)) for x in range(12) if ok(t, x) for y in range(12) if ok(b, y)]


def shape(layer: tuple) -> str:
    """A layer as a word of c and e, read from its first piece on."""
    i = next(i for i in range(12) if PIECE[layer[i - 1]] != PIECE[layer[i]])
    out, layer = "", layer[i:] + layer[:i]
    for j, u in enumerate(layer):
        if j == 0 or PIECE[u] != PIECE[layer[j - 1]]:
            out += "c" if is_corner(u) else "e"
    return out


def square(layer: tuple) -> bool:
    return shape(layer) in ("cececece", "ecececec")


def scramble(rng: random.Random | None = None, n: int = 30) -> str:
    """Random turns with n slices between them. Not a random position like the WCA's, but mixed well: with 15 slices parity came up in only 4 of 10."""
    rng = rng or random.Random()
    s, out = SOLVED, []
    for _ in range(n):
        m = rng.choice([m for m in turns(s) if m != (0, 0) or not out])
        s = cut(turn(s, *m))
        out += [m, "/"]
    out.append((rng.randrange(-5, 7), rng.randrange(-5, 7)))
    return write(out)
