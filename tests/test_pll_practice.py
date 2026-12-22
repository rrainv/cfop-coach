"""The browser rotates PLL pictures itself; check it against the simulator, and that two sides are enough to answer."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from pipeline.pll import _conj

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
        d = case["algs"][0]
        state = _conj(case["setup"], d["angle"]).apply(d["pre_auf"] or [])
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
