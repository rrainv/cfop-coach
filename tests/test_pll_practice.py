"""The browser rotates PLL pictures itself; check it against the simulator, and that two sides are enough to answer."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from pipeline.cube import Cube

ROOT = Path(__file__).parent.parent
PLL = json.loads((ROOT / "data/cfop_dataset.json").read_text("utf-8"))["stages"]["pll"]


def turned_in_browser():
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    cases = [[c["view"], c["bl"]] for c in PLL]
    script = (f"import {{ turnFace }} from '{(ROOT / 'web/practice.js').as_uri()}';"
              f"const cases = {json.dumps(cases)};"
              "console.log(JSON.stringify(cases.map(([v, b]) => [0,1,2,3].map(k => [0,1,2,3].map(y => turnFace(v, b, k, y))))));")
    out = subprocess.run([node, "--input-type=module", "-e", script], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def test_turning_the_picture_matches_really_turning_the_cube():
    got = turned_in_browser()
    for case, per_case in zip(PLL, got):
        state = Cube.solved().apply(case["fixed_setup"]).held()          # the cube as pictured
        for k, turn in enumerate(["", "U", "U2", "U'"]):
            cube = state.apply(turn or [])
            assert per_case[k][0] == {"view": cube.view27(), "bl": cube.back_left()}, (case["id"], turn)


def test_front_and_right_alone_never_point_to_two_different_cases():
    """'Two sides only' is a fair question: the two visible faces determine the case at every angle and colour."""
    seen = {}
    for case, per_case in zip(PLL, turned_in_browser()):
        for k in range(4):
            for y in range(4):
                view = per_case[k][y]["view"]
                key = view[9:27]
                assert seen.setdefault(key, case["id"]) == case["id"], f"{case['id']} and {seen[key]} look identical"


@pytest.mark.parametrize("stage", ["oll", "pll"])
def test_the_turn_named_before_an_alg_makes_it_work(stage):
    """What a drill says to turn first, for every alg at every angle: then the alg solves its case but for a last turn of the top."""
    from tests.test_player import node
    cases = json.loads((ROOT / "data/cfop_dataset.json").read_text("utf-8"))["stages"][stage]
    got = node("const p = await import(web + '/practice.js'); console.log(JSON.stringify(data.map(c => c.algs.map(a => [0, 1, 2, 3].map(r => p.firstTurn(c.stage, c, a, (p.startAngle(c.stage, a) + r) % 4)))))) ",
               [{**c, "stage": stage} for c in cases])
    turns, later = ["", "U", "U2", "U'"], 0
    for c, per_alg in zip(cases, got):
        for a, firsts in zip(c["algs"], per_alg):
            assert firsts[0] == ""                                                  # the angle a new case is shown at
            later += bool(a.get("pre_auf"))
            for r, first in enumerate(firsts):
                cube = Cube.solved().apply(c["fixed_setup"])
                cube = cube.apply(a["pre_auf"]) if a.get("pre_auf") else cube       # where the alg starts
                for move in (turns[r], first, a["alg"]):
                    cube = cube.apply(move) if move else cube
                view = cube.held().view27() + cube.held().back_left()
                top = view[:9]
                assert len(set(top)) == 1, (c["id"], a["alg"], r, first)
                if stage == "pll":
                    sides = [view[9:12], view[18:21], view[27:30], view[30:33]]
                    assert all(len(set(x)) == 1 for x in sides), (c["id"], a["alg"], r, first)
    assert later > 20
