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


FILES = {"two": ("two_cases", "two_packs"), "pyra": ("pyra_cases", "pyra_packs"), "skewb": ("skewb_cases", "skewb_packs"), "mega": ("mega_cases", "mega_packs"), "fto": ("fto_cases", "fto_packs"), "sq": ("sq_cases", "sq_packs"), "four": ("big_cases",)}


def algs_in(x):
    if isinstance(x, dict) and "algs" in x and "setup" in x:
        yield from (a["alg"] for a in x["algs"] if isinstance(a, dict))
    elif isinstance(x, (dict, list)):
        for v in (x.values() if isinstance(x, dict) else x):
            yield from algs_in(v)


def test_every_other_event_gets_fair_questions():
    """No option is the right turn in another spelling, and every option is a turn of that puzzle."""
    rows = [[e, a] for e, files in FILES.items() for f in files for a in algs_in(json.loads((ROOT / "data" / f"{f}.json").read_text("utf-8")))]
    got = node("const m = await import(web + '/thread-rules.js'); console.log(JSON.stringify(data.map(([e, a]) => [0, .5, .999].map(r => m.askIn(e, a, () => r)))))", rows)
    asked = {e: 0 for e in FILES}
    order = {"mega": 5, "pyra": 3, "skewb": 3, "fto": 3}

    def does(event, m):
        if "," in m:
            return tuple(int(x) % 12 for x in m.split(","))
        base = m.rstrip("'").rstrip("2")
        return base, ((2 if "2" in m[len(base):] else 1) * (-1 if m.endswith("'") else 1)) % order.get(event, 4)
    for (event, alg), three in zip(rows, got):
        for q in filter(None, three):
            asked[event] += 1
            assert q["moves"] == alg.split() and q["moves"][q["at"]] == q["next"] and q["next"] in q["options"]
            assert 2 <= len(q["options"]) <= 4 and len({does(event, m) for m in q["options"]}) == len(q["options"]), (event, alg, q)
            assert not any(m == "/" or m[0] in "xyz" or m == "0,0" for m in q["options"]), (event, alg, q)
    assert min(asked.values()) > 200, asked


def test_spellings_of_one_turn():
    got = node("const m = await import(web + '/thread-rules.js'); console.log(JSON.stringify(data.map(([e, a, b]) => m.meaning(a, e) === m.meaning(b, e))))",
               [["four", "R2", "R2'"], ["mega", "R2", "R2'"], ["pyra", "R2", "R'"], ["sq", "6,0", "-6,0"], ["four", "Rw", "R"], ["five", "3Rw2", "3Rw2'"]])
    assert got == [True, False, True, True, False, True]


def test_a_move_that_may_come_first_as_well_is_no_wrong_answer():
    """After Lw, Lw' U' has Rw next to it: turns around one axis may be done in either order."""
    got = node("""const { askIn, ask, eitherOrder } = await import(web + '/thread-rules.js'), out = [];
      for (let i = 0; i < 40; i++) { const q = askIn('four', "Lw' U' Lw Rw U' Rw'", () => (i % 10) / 10); if (q.at === 2) out.push(q.options); }
      for (let i = 0; i < 40; i++) { const q = ask('', "R U L R' U' L'", () => (i % 10) / 10); if (q.at === 2) out.push(q.options); }
      console.log(JSON.stringify([out, eitherOrder(['U', 'R', 'x', 'L'], 1), eitherOrder(['3Rw', "L'", 'R2', 'U'], 0)]))""", None)
    assert got[0] and not any("Rw" in o for o in got[0]) and not any("R'" in o and "L" in o for o in got[0])
    assert got[1] == [] and got[2] == ["L'", "R2"]
