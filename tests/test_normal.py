"""One alg in two spellings is one alg: the helper, and every list of algs in the 3x3 data."""
import json
from itertools import groupby
from pathlib import Path

import pytest

from pipeline import normal
from pipeline.cube import Cube, parse_moves

DATA = Path(__file__).resolve().parent.parent / "data"
PACKS = ("cfop_dataset", "coll_cases", "zbll_cases", "slot_cases", "vls_cases", "ell_cases", "roux_cases", "ollcp_cases", "cls_cases", "oh_cases")


@pytest.mark.parametrize("a,b", [("R r R' U2", "r U2"), ("R U U2 R'", "R U' R'"), ("L' R U", "R L' U"), ("M U", "r' R U"),
                                 ("l L' F", "M F"), ("f F' U", "S U"), ("R U U' R' F", "F"), ("R U' R' y U", "R U' R' U y")])
def test_two_spellings_of_one_alg(a, b):
    assert normal.key(a) == normal.key(b)
    assert sorted(Cube.solved().apply(a).stickers) == sorted(Cube.solved().apply(b).stickers)


def test_a_turn_of_the_cube_is_not_a_wide_turn_and_order_across_axes_counts():
    assert normal.key("d R") != normal.key("y U' R") and normal.key("R U") != normal.key("U R")


def test_filler_is_taken_out_and_nothing_else_is_touched():
    assert normal.clean("R r R' U2") == "r U2"
    assert normal.clean("F R L R' F'") == "F L F'"
    assert normal.clean("R U R R' U' R'") == ""                          # what is left meets and goes as well
    for alg in ("r' R2 U R'", "(R U R' U') R' F R F'"):
        assert normal.clean(alg) == alg


def algs_of(name):
    data = json.loads((DATA / f"{name}.json").read_text("utf-8"))
    if name == "cfop_dataset":
        return [(f"{stage}:{c['id']}", [a["alg"] for a in c["algs"]]) for stage, cases in data["stages"].items() for c in cases]
    if name == "oh_cases":
        return [(f"{cid} {hand}", [a["alg"] for a in c[hand]["algs"]]) for cid, c in data.items() for hand in ("left", "right")]
    return [(c["id"], [a["alg"] for a in c["algs"]]) for c in data["cases"]]


@pytest.mark.parametrize("name", PACKS)
def test_no_case_lists_one_alg_twice(name):
    twice = [(cid, a, b) for cid, algs in algs_of(name) for i, a in enumerate(algs) for b in algs[i + 1:] if normal.key(a) == normal.key(b)]
    assert not twice, (len(twice), twice[:3])


@pytest.mark.parametrize("name", PACKS)
def test_no_alg_turns_one_letter_twice_in_a_row_of_turns_about_one_axis(name):
    def filler(alg):
        runs = [[t[0] for t in run] for _, run in groupby(parse_moves(alg), key=lambda t: normal._AXIS[t[0]])]
        return any(len(set(run)) < len(run) for run in runs)
    bad = [(cid, a) for cid, algs in algs_of(name) for a in algs if filler(a)]
    assert not bad, (len(bad), bad[:3])
