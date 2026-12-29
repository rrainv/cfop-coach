"""One alg in two spellings.

Turns about the same axis that stand next to each other can change places (R with r, R with L), so one alg can be written in
many orders and with filler: R r R' U2 is r U2. ``key`` tells whether two texts turn the cube the same way, turn for turn;
``clean`` takes the filler out. Both work from the moves alone and know nothing about cases, so what they give is checked on
the simulator by the builder that uses it."""
from __future__ import annotations

from itertools import groupby

from .cube import parse_moves

_AXIS = {**dict.fromkeys("RLMrlx", 0), **dict.fromkeys("UDEudy", 1), **dict.fromkeys("FBSfbz", 2)}
# what a move turns: the far layer (L, D, B), the middle one and the near one (R, U, F), in quarter turns the near way,
# and then the whole cube. So M is r' R and l L' too, but a turn of the cube in the hands is never the same as a wide turn.
_PARTS = {"R": (0, 0, 1), "L": (-1, 0, 0), "M": (0, -1, 0), "r": (0, 1, 1), "l": (-1, -1, 0),
          "U": (0, 0, 1), "D": (-1, 0, 0), "E": (0, -1, 0), "u": (0, 1, 1), "d": (-1, -1, 0),
          "F": (0, 0, 1), "B": (-1, 0, 0), "S": (0, 1, 0), "f": (0, 1, 1), "b": (-1, -1, 0)}
_QUARTERS = {"": 1, "2": 2, "'": 3}


def key(alg: str) -> tuple:
    """The same for two algs that do the same thing run by run, whatever the order and spelling inside a run."""
    out: list = []
    for token in parse_moves(alg):
        axis, n = _AXIS[token[0]], _QUARTERS[token[1:]]
        turned = (0, 0, 0, n) if token[0] in "xyz" else (*(x * n for x in _PARTS[token[0]]), 0)
        if out and out[-1][0] == axis:
            turned = tuple(a + b for a, b in zip(turned, out.pop()[1]))
        turned = tuple(x % 4 for x in turned)
        if any(turned):
            out.append((axis, turned))
    return tuple(out)


def clean(alg: str) -> str:
    """The alg with every run that turns one letter twice added up, letter by letter. An alg without one is left as it is."""
    moves, changed = parse_moves(alg), False
    while True:                                  # a run that comes to nothing lets its two neighbours meet
        out: list[str] = []
        again = False
        for _, run in groupby(moves, key=lambda t: _AXIS[t[0]]):
            run = list(run)
            letters = [t[0] for t in run]
            if len(set(letters)) == len(letters):
                out += run
                continue
            again = changed = True
            for letter in sorted(set(letters)):
                n = sum(_QUARTERS[t[1:]] for t in run if t[0] == letter) % 4
                if n:
                    out.append(letter + ("", "", "2", "'")[n])
        moves = out
        if not again:
            return " ".join(moves) if changed else alg


def cleaned(algs: dict, finish) -> dict:
    """{alg: where it is from} with the filler taken out; ``finish`` trims what is left. An alg that had to be rewritten is
    no longer one "taken as it is" ("data")."""
    out, later = {}, []
    for alg, source in algs.items():
        plain = clean(alg)
        if plain == alg:
            out[alg] = source
        else:
            later.append((finish(plain), "app" if source == "data" else source))
    for alg, source in later:
        if alg:
            out.setdefault(alg, source)
    return out
