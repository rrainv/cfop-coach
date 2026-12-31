"""Colour neutrality: the colours around each cross, crosses on any colour, and what a choice of colour saves.

Every cube is scrambled with yellow on top and green in front, and solved with the cross colour turned to the bottom."""
from __future__ import annotations

import random

from .cross import cross_length, cross_solutions, random_scramble
from .cross_colours import COLOURS, NAME, _TURNS, frame, renamed
from .cube import Cube, typed_moves

ALL = tuple(COLOURS)
SIDE_ORDER = "FRBL"
#: typed exercises: which colours each asks for
CROSSES = {"yellow": ("yellow",), "greenblue": ("green", "blue"), "redorange": ("red", "orange")}
KINDS = ("around", *CROSSES, "compare")


def held(colour: str, front: str) -> dict:
    """The centres with `colour` at the bottom and `front` in front: {F, R, B, L: colour, U: colour, D: colour}."""
    for a in _TURNS:
        for b in ("", "y", "y2", "y'"):
            net = Cube.solved().apply(f"{a} {b}".strip()).net()
            if net["D"][4] == COLOURS[colour] and net["F"][4] == COLOURS[front]:
                return {f: NAME[net[f][4]] for f in "URFDLB"}
    raise ValueError("these two colours are opposite")


def ring(colour: str) -> list[str]:
    """The four side colours with `colour` at the bottom, going from the front to the right, the back and the left."""
    front = next(c for c in ("green", "blue", "white", "yellow") if c not in (colour, opposite(colour)))
    at = held(colour, front)
    return [at[f] for f in SIDE_ORDER]


def opposite(colour: str) -> str:
    net = Cube.solved().net()
    face = next(f for f in "URFDLB" if net[f][4] == COLOURS[colour])
    return NAME[net[dict(zip("URFDLB", "DLBURF"))[face]][4]]


def _solved_from(scramble: str, colour: str, held_: str = "Y"):
    f = frame(colour, held_)
    return f, renamed(scramble, f)


def length(scramble: str, colour: str) -> int:
    return cross_length(_solved_from(scramble, colour)[1])


def best(scramble: str, colours) -> tuple[str, int]:
    """The colour with the shortest cross; on a tie the first of `colours`."""
    return min(((c, length(scramble, c)) for c in colours), key=lambda x: x[1])


def solution(scramble: str, colour: str, limit: int = 3) -> dict:
    f, moves = _solved_from(scramble, colour)
    return {"colour": colour, "length": cross_length(moves), "solutions": cross_solutions(moves, "D", limit),
            "turn": f["turn"], "hold": f["hold"], "slots": f["slots"]}


def chosen(colours: str | None, least: int = 1) -> list[str]:
    """The colours in a text such as "white,yellow", in the order of the six; white and yellow when there are too few."""
    got = [c for c in ALL if c in (colours or "").split(",")]
    return got if len(got) >= least else ["white", "yellow"]


def scramble_for(rng: random.Random, colour: str, moves: int) -> str:
    """A scramble whose cross of this colour is exactly `moves` turns."""
    f = frame(colour, "Y")
    for _ in range(200000):
        s = random_scramble(rng)
        if cross_length(renamed(s, f)) == moves:
            return s
    raise ValueError("no such scramble")


def trainer(rng: random.Random, mode: str, colours: str | None, moves: int) -> dict:
    """One scramble of the cross trainer. `mode`: a colour, "any" (one of `colours`), or "best" (the best of `colours`)."""
    mine = chosen(colours)
    if mode == "best":
        s = random_scramble(rng)
        return {"scramble": s, **solution(s, best(s, rng.sample(mine, len(mine)))[0], 5)}
    if mode != "any" and mode not in ALL or not 0 <= moves <= 8:
        raise ValueError("no such colour or length")
    colour = rng.choice(mine) if mode == "any" else mode
    s = scramble_for(rng, colour, moves)
    return {"scramble": s, **solution(s, colour, 5)}


# ---- exercises
def _around(rng: random.Random) -> dict:
    colour = rng.choice(ALL); front = rng.choice(ring(colour)); at = held(colour, front)
    ask = rng.choice(("right", "left", "opposite"))
    of = rng.choice((colour, front)) if ask == "opposite" else front
    answer = opposite(of) if ask == "opposite" else at["R" if ask == "right" else "L"]
    return {"kind": "around", "cross": colour, "front": front, "ask": ask, "of": of, "answer": answer,
            "choices": [c for c in ALL if c != of and (ask == "opposite" or c not in (colour, opposite(colour)))],
            "net": {f: COLOURS[at[f]] * 9 for f in "URFDLB"}}


def make(kind: str, rng: random.Random, colours: str | None = None) -> dict:
    if kind == "around":
        return _around(rng)
    if kind in CROSSES:
        colour = rng.choice(CROSSES[kind]); setup = scramble_for(rng, colour, rng.choice((2, 3, 3, 4)))
        f = frame(colour, "Y")
        net = Cube.solved().apply(f["turn"]).net()
        return {"kind": kind, "colour": colour, "setup": setup, "turn": f["turn"], "front": NAME[net["F"][4]], "right": NAME[net["R"][4]]}
    if kind == "compare":
        two = rng.sample(chosen(colours, 2), 2)
        while True:
            setup = random_scramble(rng)
            if length(setup, two[0]) != length(setup, two[1]):
                break
        both = [solution(setup, c, 1) for c in two]
        return {"kind": "compare", "setup": setup, "both": both, "answer": min(both, key=lambda x: x["length"])["colour"],
                "net": Cube.solved().apply(setup).net()}
    raise ValueError("no such exercise")


def cross_done(cube: Cube, colour: str) -> bool:
    """Is the cross of this colour at the bottom, with every edge beside its centre?"""
    net = cube.net()
    return net["D"][4] == COLOURS[colour] and all(net["D"][i] == COLOURS[colour] for i in (1, 3, 5, 7)) and all(net[f][7] == net[f][4] for f in SIDE_ORDER)


def check(kind: str, colour: str, setup: str, text: str) -> dict:
    """Moves somebody typed, made with the cross colour turned to the bottom."""
    if len(text) > 300 or len(setup) > 200:
        raise ValueError("That is too long.")
    if kind not in CROSSES or colour not in CROSSES[kind]:
        raise ValueError("this exercise takes no moves")
    way = solution(setup, colour, 3); moves = typed_moves(text)
    if not moves:
        return {"ok": False, "best": way["solutions"], "short": way["length"]}
    ok = cross_done(Cube.solved().apply(setup).apply(way["turn"]).apply(moves), colour)
    return {"ok": ok, "moves": sum(t[0] not in "xyz" for t in moves.split()), "best": way["solutions"], "short": way["length"]}


# ---- what a choice saves
def averages(samples: int, seed: int = 1) -> dict:
    """The shortest cross in turns, on average over random scrambles: white only, white or yellow, any of the six."""
    rng = random.Random(seed); frames = [frame(c, "Y") for c in ALL]; sums = [0, 0, 0]
    for _ in range(samples):
        s = random_scramble(rng)
        n = [cross_length(renamed(s, f)) for f in frames]
        sums[0] += n[0]; sums[1] += min(n[0], n[1]); sums[2] += min(n)
    return dict(zip(("one", "two", "six"), (x / samples for x in sums)))


if __name__ == "__main__":
    print(averages(20000))
