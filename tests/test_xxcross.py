"""The cross with two pairs, and its search limit."""
import os, random, tempfile
from itertools import product

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from fastapi.testclient import TestClient

from app import main
from pipeline import cross, xcross, xxcross
from pipeline.cube import Cube

c = TestClient(main.app)
SLOT = {"FR": (1, 1), "FL": (-1, 1), "BL": (-1, -1), "BR": (1, -1)}


def solved_parts(cube, slots):
    """Cross and the pairs of ``slots`` match the centres. ``cube`` is held with the cross at the bottom."""
    m = {(p, n): colour for p, n, colour in cube.stickers}
    centre = lambda n: m[n, n]
    places = [(0, -1, 1), (1, -1, 0), (0, -1, -1), (-1, -1, 0)]
    for x, z in (SLOT[s] for s in slots):
        places += [(x, -1, z), (x, 0, z)]
    return all(colour == centre(n) for p, n, colour in cube.stickers if p in places)


def test_the_solutions_solve_the_cross_and_the_two_pairs_named():
    """Would catch a wrong slot name, a move put back into the wrong frame and the yellow hold."""
    rng = random.Random(4)
    for face in ("D", "U", "D", "U"):
        state = Cube.solved().apply(cross.random_scramble(rng))
        r = xxcross.solve(state, face, seconds=60)
        assert r["length"] and r["solutions"]
        upright = state.apply("z2") if face == "U" else state
        for s in r["solutions"]:
            assert len(s["moves"].split()) == r["length"] and solved_parts(upright.apply(s["moves"]), s["slots"])
        one = min(xcross.solve(state, slot, face, limit=1)["length"] for slot in xxcross.SLOTS)
        assert r["length"] >= one                                  # two pairs are never quicker than the cheapest one


def test_nothing_shorter_exists_for_a_short_scramble():
    rng = random.Random(11)
    for _ in range(3):
        state = Cube.solved().apply([rng.choice(cross.MOVES) for _ in range(5)])
        r = xxcross.solve(state, "D", seconds=60)
        assert r["length"] <= 5
        for n in range(min(r["length"], 4)):
            for seq in product(cross.MOVES, repeat=n):
                after = state.apply(list(seq))
                assert not any(solved_parts(after, pair) for pair in xxcross.CHOICES), seq


def test_it_says_so_when_the_time_runs_out_and_a_newer_search_ends_an_older_one():
    state = Cube.solved().apply("R U F D L B R2 U' F' D2 L' B2 R' F U L2 D B' R F2")
    r = xxcross.solve(state, seconds=-1)
    assert r["length"] is None and not r["solutions"] and r["searched"] >= 0
    full = xxcross.solve(state, seconds=60)
    assert full["length"] > r["searched"]
    assert xxcross.solve(state, seconds=60, stop=lambda: True)["stopped"] is True


def test_the_address_answers_for_both_holds():
    for held, color in product("WY", ("white", "yellow")):
        r = c.get("/api/tools/xxcross", params={"scramble": "R U F' L2 D B", "held": held, "color": color}).json()
        cube = (Cube.solved().apply("z2") if held == "W" else Cube.solved()).apply("R U F' L2 D B")
        upright = xxcross._upright(cube, "D" if color == "white" else "U")
        for s in r["solutions"]:
            assert solved_parts(upright.apply(s["moves"]), s["slots"]) and r["hold"]
    assert c.get("/api/tools/xxcross", params={"scramble": "R", "seconds": 600}).status_code == 422
    assert c.get("/api/tools/xxcross", params={"scramble": "x y"}).status_code == 422
