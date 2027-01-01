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


def test_the_competition_page_keeps_to_the_regulations(text):
    """Read in the WCA Regulations of 2 January 2027: A3a1, A3b3, A3b4, A4d1, A4d2, A6c, A6e, 10e, 10f1, A1a1, 9f8, 9f9, 5b, 2i2a, 3a4."""
    page = next(g for g in text["GUIDES"] if g["id"] == "competition")
    costs = dict(page["steps"][2]["p"]["table"][1:])
    assert costs["You start after 15 seconds of looking"] == "+2 seconds" and costs["You start after 17 seconds"] == "DNF"
    assert costs["You stop the timer before you have let go"] == costs["You touch the cube before the judge has looked"] == "+2 seconds"
    assert costs["More than one side is off"] == costs["You turn it before the judge has looked"] == "DNF"
    assert "as of 2 January 2027" in page["about"]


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


def test_the_numbers_in_the_lesson_on_standing_still(text):
    import random
    import statistics
    from app.stats import ao
    page = next(g for g in text["GUIDES"] if g["id"] == "stuck")
    said = {int(n): float(t.split()[0]) for n, t in page["steps"][0]["p"][2]["table"][1:]}
    rnd = random.Random(5)
    for n, seconds in said.items():
        moves = statistics.pstdev(ao([rnd.gauss(20, 2) for _ in range(n)]) for _ in range(3000))
        assert abs(moves - seconds) < .1, (n, moves)
    assert set(said) == {5, 12, 100}
    turning = 60 / 5
    assert turning == 12 and 25 - turning == 13 and round(turning - turning / 1.1) == 1 and 4 < 13 / 3 < 5


def test_a_table_between_steps_is_drawn_as_a_table():
    html = node("""globalThis.document = { addEventListener() {}, querySelector: () => null };
      const m = await import(web + '/lesson-parts.js'), t = { table: [['A'], ['1']] };
      console.log(JSON.stringify([m.textHtml([['one', t, 'two']]), m.mapText([['one', t]], x => x + '!'), m.partsHtml({ slips: ['x'], slipsName: 'Own name' })]))""", None)
    assert html[0].count("<li>") == 2 and "<td>1</td>" in html[0] and "[object" not in html[0]
    assert html[1] == [["one!", {"table": [["A!"], ["1!"]]}]] and "Own name" in html[2]
