"""What the trainers for the start of a solve show: scrambles, the inspection task and the lesson on bad edges."""
from __future__ import annotations

import random

from . import cross, eo
from .cube import Cube, parse_moves

_FACE_WORD = {"Y": "yellow", "W": "white", "G": "green", "B": "blue", "R": "red", "O": "orange"}


def scramble(rng: random.Random) -> str:
    return cross.random_scramble(rng)


def hold(color: str) -> str:
    return "Scramble with white on top, green in front. " + (
        "Then turn it over with z2: white on the bottom, green in front." if color == "white" else
        "Solve as it is: yellow on the bottom, green in front.")


def place_name(p: tuple) -> str:
    x, y, z = p
    words = ["top" if y == 1 else "bottom" if y == -1 else "", "front" if z == 1 else "back" if z == -1 else "",
             "right" if x == 1 else "left" if x == -1 else ""]
    return " ".join(w for w in words if w)


CORNERS = [place_name((x, y, z)) for y in (1, -1) for z in (1, -1) for x in (1, -1)]
EDGES = [place_name(p) for p in eo._PLACES]


def _pieces(cube: Cube) -> dict:
    """Every piece by its colours: where it is."""
    at: dict = {}
    for p, _, c in cube.stickers:
        at.setdefault(p, []).append(c)
    return {frozenset(colours): p for p, colours in at.items()}


def inspection(rng: random.Random, color: str, n: int) -> dict:
    """A scramble whose cross takes ``n`` moves, one shortest way to do it, and where a corner and an edge end up."""
    for _ in range(100000):
        text = scramble(rng)
        cube = eo.held(text, color)
        start = eo.state(cube)[1:]
        if cross._table()[cross._index(start)] == n:
            break
    else:
        raise RuntimeError("no scramble found")
    solution = _cross_solution(start, rng)
    after = cube.apply(solution)
    down = "W" if color == "white" else "Y"
    pieces = _pieces(Cube.solved())                          # colours -> home, to sort corners from edges
    corner = rng.choice(sorted((k for k in pieces if len(k) == 3), key=sorted))
    edge = rng.choice(sorted((k for k in pieces if len(k) == 2 and down not in k), key=sorted))
    now, then = _pieces(cube), _pieces(after)
    name = lambda k: ", ".join(_FACE_WORD[c] for c in sorted(k, key="WYGBRO".index))
    piece = lambda k: {"colours": sorted(k, key="WYGBRO".index), "name": name(k), "from": place_name(now[k]), "at": place_name(then[k])}
    return {"scramble": text, "color": color, "length": n, "hold": hold(color), "solution": solution, "net": cube.net(),
            "setup": f"z2 {text} z2" if color == "white" else f"z2 {text}", "down": down,
            "corner": piece(corner), "edge": piece(edge), "corners": CORNERS, "edges": EDGES}


def _cross_solution(start: tuple, rng: random.Random) -> str:
    """One shortest cross from where its four stickers are."""
    dist, s, path = cross._table(), tuple(start), []
    while dist[cross._index(s)]:
        d = dist[cross._index(s)]
        m = rng.choice([m for m in cross.MOVES if dist[cross._index(cross._step(s, m))] == d - 1])
        path.append(m)
        s = cross._step(s, m)
    return " ".join(path)


# Numbered steps. setup and alg are moves from a solved cube held yellow up, green front; bad is the number of bad edges
# before and after the alg. tests/test_eo.py counts them on the simulator.
LESSON = [
    {"t": "What a bad edge is", "p": "Some edges can be put home with R, L, U and D turns, and with half turns of F and B. Those are good. The others are bad: no set of these turns solves them. This cube was mixed with only these turns, so all twelve edges are good.",
     "setup": "R U F2 L' D B2 R2 U'", "alg": "U R2 B2 D' L F2 U' R'", "bad": [0, 0]},
    {"t": "Read one sticker on each edge", "p": "Hold green in front. For an edge in the top or bottom layer, read the sticker that faces up or down. For an edge in the middle layer, read the sticker that faces front or back."},
    {"t": "White or yellow is good, red or orange is bad", "p": "If the sticker you read is white or yellow, the edge is good. If it is red or orange, the edge is bad."},
    {"t": "Green or blue: look at the other side", "p": "If the sticker you read is green or blue, look at the other sticker of that edge. White or yellow there: bad. Any other colour: good."},
    {"t": "A quarter turn of F or B turns four edges over", "p": "F turns over all four edges on the front: good becomes bad and bad becomes good. B does the same at the back. Here one F made four bad edges, and F' makes them good again.",
     "setup": "F", "alg": "F'", "bad": [4, 0]},
    {"t": "No other turn changes it", "p": "R, L, U, D, F2 and B2 move edges around but never turn one over. A bad edge stays bad wherever these turns take it.",
     "setup": "F", "alg": "R U L' D F2 B2", "bad": [4, 4]},
    {"t": "Fixing them", "p": "Bad edges always come in an even number. Bring bad ones to the front or back with the other turns, then turn F or B. With four bad edges on that face, all four become good. With three bad and one good, one bad edge is left in their place.",
     "setup": "F R", "alg": "R' F'", "bad": [4, 0]},
]
