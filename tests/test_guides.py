"""Everything the guides promise is tried on the cube."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest

from app import main
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401

TURNS = ("", "U", "U2", "U'")
DATA = main.DATA["stages"]


@pytest.fixture(scope="module")
def text():
    return node("const g = await import(web + '/guide-text.js'); console.log(JSON.stringify(g))", None)


def setups(stage):
    return {c["id"]: Cube.solved().apply(c["fixed_setup"]) for c in DATA[stage]}


def stickers(cube):
    return {(p, n): c for p, n, c in cube.held().stickers}


def test_every_step_with_a_result_reaches_it(text):
    for guide in text["GUIDES"]:
        for step in guide["steps"]:
            end = Cube.solved().apply(step.get("setup", "")).apply(step.get("alg", ""))
            if step.get("leaves") == "solved":
                assert any(end.apply(t).is_solved() for t in TURNS), step["t"]
            elif step.get("leaves") == "top":
                assert end.u_layer_solved_below(), step["t"]


def test_a_white_corner_above_its_place_goes_in_within_five(text):
    for n in range(1, 6, 2):                                      # the three ways it can sit there
        cube = Cube.solved().apply("U R U' R' " * n)
        assert any((cube := cube.apply(text["INSERT"])).is_solved() for _ in range(5)), n


def test_a_middle_edge_goes_the_way_its_top_colour_says(text):
    for alg, side in ((text["TO_RIGHT"], (1, 0, 0)), (text["TO_LEFT"], (-1, 0, 0))):
        from pipeline.algs import _inv
        cube = Cube.solved().apply(" ".join(_inv(t) for t in reversed(alg.split())))
        at = stickers(cube)
        assert at[(0, 1, 1), (0, 0, 1)] == at[(0, 0, 1), (0, 0, 1)]           # side colour matches the front centre
        assert at[(0, 1, 1), (0, 1, 0)] == at[side, side]                       # top colour belongs on that side


def test_the_yellow_cross_takes_at_most_three(text):
    up = lambda cube: {s for s, i in zip("BRFL", (1, 5, 7, 3)) if cube.u_layer_mask()[i] == "1"}
    for key, cube in setups("oll").items():
        done = 0
        while len(up(cube)) < 4:
            done += 1
            assert done <= 3, key
            shape = [t for t in TURNS if up(cube.apply(t)) in ({"L", "R"}, {"B", "L"}, set())]
            cube = cube.apply(shape[0]).apply(text["CROSS"])


def test_the_sune_makes_the_top_yellow_within_three(text):
    for key, cube in setups("oll").items():
        if not 21 <= int(key) <= 27:
            continue
        done = 0
        while not cube.u_layer_solved_below():
            done += 1
            assert done <= 3, key
            n = sum(stickers(cube)[(x, 1, z), (0, 1, 0)] == "Y" for x in (-1, 1) for z in (-1, 1))
            side = {1: (0, 1, 0), 0: (-1, 0, 0), 2: (0, 0, 1)}[n]
            for t in (t for t in TURNS if stickers(cube.apply(t))[(-1, 1, 1), side] == "Y"):
                after = cube.apply(t).apply(text["SUNE"])               # any hold that fits the words must work
                one = sum(stickers(after)[(x, 1, z), (0, 1, 0)] == "Y" for x in (-1, 1) for z in (-1, 1))
                assert n == 1 or one == 1, (key, t)
            cube = after


def test_the_t_perm_and_the_last_edges_finish_any_cube(text):
    row = lambda cube, n: [stickers(cube)[(n[0] or i, 1, n[2] or i), n] for i in (-1, 0, 1)]
    left, back, sides = (-1, 0, 0), (0, 0, -1), [(-1, 0, 0), (1, 0, 0), (0, 0, 1), (0, 0, -1)]
    for key, cube in setups("pll").items():
        pairs = lambda c: sum(row(c, n)[0] == row(c, n)[2] for n in sides)
        done = 0
        while pairs(cube) < 4:
            done += 1
            assert done <= 2, key
            hold = [t for t in TURNS if row(cube.apply(t), left)[0] == row(cube.apply(t), left)[2]] or [""]
            cube = cube.apply(hold[0]).apply(text["TPERM"])
        done = 0
        while not any(cube.apply(t).is_solved() for t in TURNS):
            done += 1
            assert done <= 4, key
            hold = [t for t in TURNS if len(set(row(cube.apply(t), back))) == 1] or [""]
            cube = cube.apply(hold[0]).apply(text["EDGES"])


def test_two_look_guide_uses_the_preset_cases(text):
    from app.presets import CROSS_ALGS
    assert [f"oll:{x['oll']}" for x in text["FIRST_LOOK"]] == CROSS_ALGS


def test_the_claims_in_the_first_guide():
    assert Cube.solved().apply("R U R' U' " * 6).is_solved() and not Cube.solved().apply("R U R' U' " * 3).is_solved()
