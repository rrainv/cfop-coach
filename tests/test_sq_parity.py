"""Parity in the cube shape of the Square-1: the count, the marks and both ways of every shape."""
import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pipeline import sq1, sq1_cases, sq1_parity, sq1_solver
from pipeline.sq1 import cut, play, turn

ROOT = Path(__file__).resolve().parent.parent
DATA = sq1_parity.load()
CASES = {c["id"]: c for c in sq1_cases.load()["cases"] if c["set"] == "cs"}
MIXED = 150            # random positions of every shape


def mixed(hold, rng):
    """Another position with the same places for corners and edges."""
    corners, edges = rng.sample(range(8), 8), rng.sample(range(8), 8)
    return sq1_solver._build(*sq1_solver.layout(hold), corners, edges, rng.randrange(2))


def inversions(order):
    return sum(a > b for i, a in enumerate(order) for b in order[i + 1:]) % 2


def test_the_three_numbers_are_the_parity_of_the_order_met():
    """Catches a wrong shortcut: yellow at odd places plus the two lots of swaps must be the sign of the whole order."""
    rng = random.Random(1)
    for _ in range(3000):
        s = mixed(play(DATA["shapes"][rng.randrange(169)]["setup"]), rng)
        sign = 0
        for corner in (True, False):
            units = [u for u in sq1_parity.read(s) if sq1.is_corner(u) == corner]
            assert len(units) == 8
            sign += inversions([u // 12 * 4 + u % 12 // 3 for u in units])
        assert sq1_parity.count(s)["total"] % 2 == sign % 2


def test_the_count_starts_at_the_front_of_the_cut_and_goes_clockwise():
    """Catches a change of the reading order or of the colour names: solved, top from place 11 down, bottom from 0 up."""
    seen = sq1_parity.read(sq1.SOLVED)
    assert [sq1.PIECES[sq1.PIECE[u]] for u in seen[:8]] == ["UFL", "UL", "UBL", "UB", "UBR", "UR", "UFR", "UF"]
    assert [sq1.PIECES[sq1.PIECE[u]] for u in seen[8:11]] == ["DF", "DFR", "DR"]
    # one swap of two edges turns the count over
    swapped = list(sq1.TOP)
    swapped[0], swapped[3] = swapped[3], swapped[0]
    assert sq1_parity.count((tuple(swapped), sq1.BOTTOM, 0))["total"] % 2 != sq1_parity.count(sq1.SOLVED)["total"] % 2


def test_cube_shape_parity_is_the_solvers():
    """Catches a wrong meaning of "parity": square moves never change it, and the solved puzzle has none."""
    rng, s = random.Random(2), sq1.SOLVED
    assert sq1_parity.odd(s) == 0
    for _ in range(300):
        moves = [m for m in sq1.turns(s) if sq1.square(cut(turn(s, *m))[0]) and sq1.square(cut(turn(s, *m))[1])]
        s = cut(turn(s, *rng.choice(moves)))
        assert sq1_parity.odd(s) == 0


def test_every_shape_is_there_once():
    assert [r["id"] for r in DATA["shapes"]] == list(CASES) and len(CASES) == 169
    assert DATA["layouts"] == len(sq1_solver.LAYOUTS)
    assert sum(r["mark"] for r in DATA["shapes"]) == 73


@pytest.mark.parametrize("part", range(4))
def test_the_count_and_the_mark_say_how_both_ways_end(part):
    """The proof by the simulator: over many random positions of every shape, the listed way ends in parity exactly when
    count + mark is odd, the other way exactly when it is even, and both end in the cube shape."""
    rng = random.Random(100 + part)
    for row in DATA["shapes"][part::4]:
        hold, ways = play(row["setup"]), (sq1.parse(row["first"]), sq1.parse(row["other"]))
        results = set()
        for n in range(MIXED):
            s = mixed(hold, rng)
            said = (sq1_parity.count(s)["total"] + row["mark"]) % 2
            results.add(said)
            for alg, end in zip(ways, (said, 1 - said)):
                got = play(alg, s)
                assert sq1.square(got[0]) and sq1.square(got[1]) and sq1_cases._square(got) == (0, 0), row["id"]
                assert sq1_parity.odd(got) == end, (row["id"], s, alg)
        assert results == {0, 1}


def test_the_listed_way_and_the_turn_are_those_of_the_library():
    """Catches data built from another library: setup gives the picture turned by the first turn of the first alg, the
    listed way is the rest of it, and no alg of the library does the other parity in fewer slices than the other way."""
    for row in DATA["shapes"]:
        case = CASES[row["id"]]
        listed = sq1.parse(sq1.write([*sq1.parse(case["algs"][0]["turn"]), *sq1.parse(case["algs"][0]["alg"])]))
        lead = listed[0] if listed[0] != "/" else (0, 0)
        picture, hold = play(case["setup"]), play(row["setup"])
        assert hold == turn(picture, *lead), row["id"]
        assert sq1.write(listed) == sq1.write([lead, *sq1.parse(row["first"])]), row["id"]
        assert row["first"].startswith("/") and row["slices"] == [sq1.slices(row["first"]), sq1.slices(row["other"])]
        assert row["slices"][0] <= row["slices"][1] <= 7, row["id"]
        for a in case["algs"]:
            got = play(sq1.write([*sq1.parse(a["turn"]), *sq1.parse(a["alg"])]), picture)
            if sq1_parity.odd(got) != sq1_parity.odd(play(row["first"], hold)):
                assert a["moves"] >= row["slices"][1], (row["id"], a)


def test_the_page_gets_the_data_and_the_exe_has_it():
    from app.main import app
    with TestClient(app) as client:
        assert client.get("/api/sq/parity").json() == DATA
    assert "data\\sq_parity.json" in (ROOT / "build_desktop.ps1").read_text() and "data/sq_parity.json" in (ROOT / "CFOPCoach.spec").read_text()


@pytest.mark.skipif(not shutil.which("node"), reason="Node is not here")
def test_the_count_on_the_page_is_the_same(tmp_path):
    """Catches the page counting another way than the proof: same numbers as Python, and its mixes keep the shape."""
    rng = random.Random(3)
    holds = [play(r["setup"]) for r in DATA["shapes"]]
    states = [mixed(h, rng) for h in holds]
    script = tmp_path / "count.mjs"
    script.write_text(f"""const m = await import({json.dumps((ROOT / 'web' / 'sq-parity-count.js').as_uri())});
      const data = {json.dumps([[list(t), list(b)] for t, b, _ in states + holds])};
      const states = data.map(([t, b]) => ({{ t, b, m: 0 }}));
      console.log(JSON.stringify([states.map(s => {{ const c = m.countOf(s), k = x => [x.odd, x.yellowSwaps.length, x.whiteSwaps.length]; return [k(c.corners), k(c.edges), c.total]; }}),
        states.slice({len(states)}).map(s => {{ const x = m.mix(s); return [x.t, x.b]; }})]));""", "utf-8")
    counts, mixes = json.loads(subprocess.run(["node", str(script)], capture_output=True, text=True, check=True).stdout)
    for s, got in zip(states + holds, counts):
        want = sq1_parity.count(s)
        assert got == [list(want["corners"]), list(want["edges"]), want["total"]]
    for hold, (t, b) in zip(holds, mixes):
        got = (tuple(t), tuple(b), 0)
        assert sorted(t + b) == list(range(24)) and sq1_solver.layout(got) == sq1_solver.layout(hold)
        for layer, row in enumerate(got[:2]):                 # corners the right way round
            for i in range(11):
                if sq1.PIECE[row[i]] == sq1.PIECE[row[i + 1]]:
                    assert row[i + 1] - row[i] == (1 if row[i] // 12 == layer else -1)
