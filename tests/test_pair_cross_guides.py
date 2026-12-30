"""The guides "Your first pair" and "Planning a cross": the moves work, and what Atlas says about the pieces is true."""
import json
import re
from pathlib import Path

import pytest

from app import beginner
from pipeline.cross import cross_length, cross_solutions
from pipeline.cube import Cube

WEB = Path(__file__).resolve().parent.parent / "web"
PAIR, CROSS = ((WEB / f).read_text("utf-8") for f in ("first-pair.js", "plan-cross.js"))
SIDE = {(0, 1, 0): "U", (0, -1, 0): "D", (0, 0, 1): "F", (0, 0, -1): "B", (1, 0, 0): "R", (-1, 0, 0): "L"}
PAIRS = {k: re.findall(r'"([^"]+)"', v) for k, v in re.findall(r"(\w+): \[([^\]]+)\]", re.search(r"export const PAIRS = \{(.+)\};", PAIR).group(1))}


def undo(alg):
    return " ".join(m[:-1] if m.endswith("'") else m if m.endswith("2") else m + "'" for m in reversed(alg.split()))


def after(*algs):
    c = Cube.solved()
    for a in algs:
        c = c.apply(a) if a else c
    return c


def lies(cube, piece):
    """(place, {colour: side it looks to}), as in ("UFR", {"W": "R", ...})."""
    at = beginner._where(cube, piece)
    p = next(iter(at.values()))[0]
    names = [(0, p[1], 0), (0, 0, p[2]), (p[0], 0, 0)]
    return "".join(SIDE[n] for n in names if any(n)), {c: SIDE[n] for c, (_, n) in at.items()}


def joined(cube):
    """The green and orange sides of the corner and the edge lie next to each other and look the same way."""
    corner, edge = beginner._where(cube, "WGO"), beginner._where(cube, "GO")
    p, q = corner["G"][0], edge["G"][0]
    return sum(abs(a - b) for a, b in zip(p, q)) == 1 and all(corner[c][1] == edge[c][1] for c in "GO")


def begin(name, done=0):
    return after(undo(" ".join(PAIRS[name])), *PAIRS[name][:done])


@pytest.mark.parametrize("name", PAIRS)
def test_only_the_front_right_pair_is_missing(name):
    cube = begin(name)
    for piece in ("WG", "WO", "WB", "WR", "OB", "BR", "RG", "WOB", "WBR", "WRG"):
        assert beginner.at_home(cube, piece), piece
    assert not (beginner.at_home(cube, "WGO") and beginner.at_home(cube, "GO"))
    assert begin(name, len(PAIRS[name])).is_solved()


def test_the_hold():
    at = beginner._at(Cube.solved())
    assert [at[n, n] for n in ((0, 1, 0), (0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0))] == list("YGOBR")


def test_where_the_two_pieces_lie():
    corner, edge = (lambda n, d=0: lies(begin(n, d), "WGO")), (lambda n, d=0: lies(begin(n, d), "GO"))
    assert joined(begin("joined")) and edge("joined")[0] == "UR"
    for name in ("right", "front"):
        place, looks = corner(name)
        assert place == "UFR" and looks["W"] == name[0].upper() and not joined(begin(name))
        assert joined(after(undo(PAIRS[name][0]), PAIRS[name][0].split()[0]))                 # after the first of the three
    assert edge("right")[0] == "UB" and edge("front")[0] == "UL"
    assert corner("hide")[0] == "UFR" and corner("hide")[1]["W"] == "R" and edge("hide")[0] == "UR" and not joined(begin("hide"))
    assert corner("white")[1]["W"] == "U" and joined(begin("white", 1))
    assert corner("slot")[0] == "DFR" and corner("slot")[1]["W"] != "D" and edge("slot")[0][0] == "U"
    assert corner("slot", 1)[0][0] == "U"


def test_the_second_halves_are_cases_from_before():
    assert PAIRS["white"][1] == PAIRS["joined"][0]
    for name in ("hide", "slot"):                                   # one turn of the top, then the three moves
        turn, rest = PAIRS[name][1].split(" ", 1)
        assert turn[0] == "U" and rest == PAIRS["right"][0]
        cube = begin(name, 1).apply(turn)
        assert lies(cube, "WGO") == lies(begin("right"), "WGO") and lies(cube, "GO") == lies(begin("right"), "GO")


def test_the_planned_cross():
    setup, alg = re.search(r'SETUP = "([^"]+)", ALG = "([^"]+)"', CROSS).groups()
    cube = after(setup)
    assert cross_length(setup) == 4 and alg in cross_solutions(setup)
    assert {p: lies(cube, p)[0] for p in ("WO", "WG", "WB", "WR")} == {"WO": "DB", "WG": "FR", "WB": "FL", "WR": "UF"}
    assert lies(cube, "WO")[1]["W"] == "D" and lies(cube, "WR")[1]["W"] == "U"
    moves = alg.split()
    two = after(setup, " ".join(moves[:2]))
    assert [lies(two, p)[0] for p in ("WG", "WO", "WB")] == ["DR", "DB", "DL"] and all(lies(two, p)[1]["W"] == "D" for p in ("WG", "WO", "WB"))
    three = after(setup, " ".join(moves[:3]))
    assert lies(three, "WR") == ("DF", {"W": "D", "R": "F"}) and not any(beginner.at_home(three, p) for p in ("WO", "WG", "WB", "WR"))
    assert moves[3][0] == "D" and all(beginner.at_home(after(setup, alg), p) for p in ("WO", "WG", "WB", "WR"))


def test_the_words_are_plain():
    for text in (PAIR, CROSS):
        for s in re.findall(r"(?:say|title): [`'\"]((?:[^`'\"\\]|\\.)+)", text):
            assert "\u2013" not in s and "\u2014" not in s and "!" not in s, s
