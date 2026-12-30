"""Pick up the thread: the cube in the middle of an alg, and the moves that are offered."""
import json
from pathlib import Path

from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

ROOT = Path(__file__).resolve().parent.parent
STAGES = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]


def cases(stage):
    s = STAGES[stage]
    return s["cases"] if "cases" in s else s


def view(cube):
    at = {(p, n): c for p, n, c in cube.stickers}
    r, down = (-1, 0, 1), (1, 0, -1)
    return "".join([at[(x, 1, z), (0, 1, 0)] for z in r for x in r] + [at[(x, y, 1), (0, 0, 1)] for y in down for x in r]
                   + [at[(1, y, z), (1, 0, 0)] for y in down for z in down])


def test_the_picture_is_the_one_of_the_library():
    got = node("const m = await import(web + '/thread-rules.js'), q = await import(web + '/cube3d.js');"
               "console.log(JSON.stringify(data.map(s => m.viewOf(q.apply(q.solved(), s)))))", [c["fixed_setup"] for c in cases("pll")])
    assert got == [c["view"] for c in cases("pll")]


def test_every_alg_gives_a_fair_question():
    rows = [[f"{c['fixed_setup']} {a['pre_auf']}".strip(), a["alg"]] for s in ("oll", "pll") for c in cases(s) for a in c["algs"]]
    got = node("const m = await import(web + '/thread-rules.js'); console.log(JSON.stringify(data.map(([s, a]) => [0, .5, .999].map(r => m.ask(s, a, () => r)))))", rows)
    asked = 0
    for (setup, alg), three in zip(rows, got):
        for q in filter(None, three):
            asked += 1
            assert q["moves"][q["at"]] == q["next"] and 2 <= q["at"] <= len(q["moves"]) - 2
            assert len(q["options"]) == 4 == len(set(q["options"])) and q["next"] in q["options"], alg
            assert not any(m[0] in "xyz" for m in q["options"])
            assert q["view"] == view(Cube.solved().apply(" ".join([setup, *q["moves"][:q["at"]]]).strip())), alg
    assert asked > 900
