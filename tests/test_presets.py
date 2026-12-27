"""What the presets promise, checked on the cube."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from app import main
from app.presets import CROSS_ALGS, CROSS_CASES, TWO_LOOK_PLL, presets
from pipeline.cube import Cube

CASES = {k: v for k, v in main.CASES.items() if k.startswith(("oll:", "pll:"))}
TURNS = ("", "U", "U2", "U'")
OLL = {k: v for k, v in CASES.items() if k.startswith("oll:")}
alg = lambda key: CASES[key]["algs"][0]["alg"]


def edges(mask):
    return [mask[i] == "1" for i in (1, 5, 7, 3)]                      # back, right, front, left


def outcomes(cube, algs):
    """Every state one of ``algs`` can lead to, after any turn of the top."""
    return [cube.apply(t).apply(a) for t in TURNS for a in algs]


def settled(cube):
    return any(cube.apply(t).is_solved() for t in TURNS)


def test_every_preset_names_real_cases_once():
    for p in presets(CASES):
        assert p["cases"] and len(set(p["cases"])) == len(p["cases"]) and set(p["cases"]) <= set(CASES), p["id"]
        assert all(k.startswith(p["puzzle"]) for k in p["cases"])


def test_the_shape_presets_and_the_cross_cases_cover_oll_exactly_once():
    seen = [k for p in presets(CASES) if p["kind"] == "shape" for k in p["cases"]] + CROSS_CASES
    assert sorted(seen) == sorted(OLL)


def test_two_look_oll_solves_every_oll_in_two_algs():
    line, ell, dot = (alg(k) for k in CROSS_ALGS)
    for key, case in OLL.items():
        cube = Cube.solved().apply(case["fixed_setup"])
        up = edges(cube.u_layer_mask())
        if sum(up) < 4:
            first = dot if not any(up) else line if up[0] == up[2] else ell
            cubes = [x for x in outcomes(cube, [first]) if all(edges(x.u_layer_mask()))]
            assert cubes, (key, "no cross after the first look")
        else:
            cubes = [cube]
        done = [x.u_layer_solved_below() or any(y.u_layer_solved_below() for y in outcomes(x, [alg(k) for k in CROSS_CASES])) for x in cubes]
        assert all(done), key


def test_two_look_pll_solves_every_pll_in_two_algs():
    corners, sides = [alg(k) for k in TWO_LOOK_PLL[:2]], [alg(k) for k in TWO_LOOK_PLL[2:]]
    for key in (k for k in CASES if k.startswith("pll:")):
        cube = Cube.solved().apply(CASES[key]["fixed_setup"])
        firsts = [cube] + outcomes(cube, corners)
        assert any(settled(x) or any(settled(y) for y in outcomes(x, sides)) for x in firsts), key
