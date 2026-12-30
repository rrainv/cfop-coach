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


def test_both_ways_to_do_the_l_make_the_cross_from_the_side_they_name():
    import json, re
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    ways = re.findall(r'\["([^"]+)", \'Hold the L at the (back left|front right)', (root / "web/guide-text.js").read_text(encoding="utf-8"))
    algs = {a["alg"]: a for c in json.loads((root / "data/cfop_dataset.json").read_text(encoding="utf-8"))["stages"]["oll"] if str(c["id"]) == "44" for a in c["algs"]}
    assert len(ways) == 2
    for alg, where in ways:
        inverse = " ".join(m[:-1] if m.endswith("'") else m if m.endswith("2") else m + "'" for m in reversed(alg.split()))
        mask = Cube.solved().apply(inverse).u_layer_mask()
        assert [i for i in (1, 3, 5, 7) if mask[i] == "1"] == ([1, 3] if where == "back left" else [5, 7])
        assert [algs[alg]["exec_mask"][i] for i in (1, 3, 5, 7)] == [mask[i] for i in (1, 3, 5, 7)]


def test_the_claims_in_the_first_guide():
    assert Cube.solved().apply("R U R' U' " * 6).is_solved() and not Cube.solved().apply("R U R' U' " * 3).is_solved()
