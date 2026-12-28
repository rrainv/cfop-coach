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


def test_every_step_with_a_result_reaches_it(text):
    for guide in text["GUIDES"]:
        for step in guide["steps"]:
            end = Cube.solved().apply(step.get("setup", "")).apply(step.get("alg", ""))
            if step.get("leaves") == "solved":
                assert any(end.apply(t).is_solved() for t in TURNS), step["t"]
            elif step.get("leaves") == "top":
                assert end.u_layer_solved_below(), step["t"]


def test_two_look_guide_uses_the_preset_cases(text):
    from app.presets import CROSS_ALGS
    assert [f"oll:{x['oll']}" for x in text["FIRST_LOOK"]] == CROSS_ALGS


def test_the_claims_in_the_first_guide():
    assert Cube.solved().apply("R U R' U' " * 6).is_solved() and not Cube.solved().apply("R U R' U' " * 3).is_solved()
