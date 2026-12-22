"""The pair solver: shortest ways to finish the cross and one pair, checked against the simulator and brute force."""
import random

import pytest

from pipeline import xcross
from pipeline.cross import MOVES, cross_length, random_scramble
from pipeline.cube import Cube, parse_moves

SLOTS = ("FR", "FL", "BL", "BR")
SIDES = {"FR": ((0, 0, 1), (1, 0, 0)), "FL": ((0, 0, 1), (-1, 0, 0)), "BL": ((0, 0, -1), (-1, 0, 0)), "BR": ((0, 0, -1), (1, 0, 0))}


def done(cube: Cube, slot: str) -> bool:
    """White cross on the bottom matching the centres, and the slot's corner and edge home."""
    c = cube.normalised()
    at = {(p, n): col for p, n, col in c.stickers}
    centre = {n: col for (p, n), col in at.items() if p == n}
    down = (0, -1, 0)
    a, b = SIDES[slot]
    add = lambda *v: tuple(map(sum, zip(*v)))
    want = [(add(down, f), n) for f in ((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0)) for n in (down, f)]
    want += [(add(down, a, b), n) for n in (down, a, b)] + [(add(a, b), n) for n in (a, b)]
    return all(at[k] == centre[k[1]] for k in want)


@pytest.mark.parametrize("seed", range(6))
def test_short_answers_are_really_the_shortest(seed):
    rng = random.Random(seed)
    scr = random_scramble(rng, 4)
    start = Cube.solved().apply(scr)
    frontier, depth = [start], 0
    while not any(done(c, "FR") for c in frontier):
        frontier = [c.apply([m]) for c in frontier for m in MOVES]
        depth += 1
    r = xcross.solve(start, "FR")
    assert r["length"] == depth, scr


@pytest.mark.parametrize("slot", SLOTS)
def test_every_solution_finishes_the_cross_and_that_pair(slot):
    rng = random.Random(SLOTS.index(slot))
    for _ in range(2):
        start = Cube.solved().apply(random_scramble(rng, 7))
        r = xcross.solve(start, slot, limit=3)
        assert r["solutions"] and r["length"] <= 7
        for s in r["solutions"]:
            assert len(parse_moves(s)) == r["length"]
            assert done(start.apply(s), slot), (slot, s)


def test_it_is_never_shorter_than_the_cross_alone():
    scr = random_scramble(random.Random(9), 7)
    assert xcross.solve(Cube.solved().apply(scr), "FR")["length"] >= cross_length(scr)


def test_solved_needs_nothing_and_rotations_in_the_scramble_are_fine():
    assert xcross.solve(Cube.solved(), "FR") == {"slot": "FR", "length": 0, "solutions": [""]}
    start = Cube.solved().apply("y R U R' M' U M")
    for s in xcross.solve(start, "FL", limit=2)["solutions"]:
        held = start.normalised()
        held = held.apply({(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}[held._centre_normal("G")])
        assert done(held.apply(s), "FL")


def test_yellow_cross_is_solved_on_the_bottom_after_turning_the_cube_over():
    start = Cube.solved().apply("R U F' D2")
    r = xcross.solve(start, "FR", face="U", limit=1)
    end = start.apply("z2").apply(r["solutions"][0])
    at = {(p, n): c for p, n, c in end.stickers}
    centre = {n: c for (p, n), c in at.items() if p == n}
    assert centre[(0, -1, 0)] == "Y" and all(at[((f[0], -1, f[2]), (0, -1, 0))] == "Y"
                                              for f in ((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0)))


def test_it_gives_up_rather_than_search_forever():
    start = Cube.solved().apply(random_scramble(random.Random(1), 25))
    r = xcross.solve(start, "FR", max_length=3)
    assert r["length"] is None and r["solutions"] == []


def test_the_app_offers_it_for_timer_and_drill_scrambles():
    import os
    import tempfile
    os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
    os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))
    from fastapi.testclient import TestClient
    from app.main import app
    c = TestClient(app)
    drill = c.get("/api/tools/pairs", params={"scramble": "R U R' F D2", "held": "Y", "color": "white", "slot": "FR"}).json()
    assert [r["slot"] for r in drill["slots"]] == ["FR"] and done(Cube.solved().apply("R U R' F D2").apply(drill["slots"][0]["solutions"][0]), "FR")
    timer = c.get("/api/tools/pairs", params={"scramble": "R U R' F D2", "color": "white"}).json()
    assert sorted(r["slot"] for r in timer["slots"]) == sorted(SLOTS)
    assert timer["slots"] == sorted(timer["slots"], key=lambda r: r["length"]) and "z2" in timer["hold"]
    held = Cube.solved().apply("z2").apply("R U R' F D2").apply("z2")
    assert done(held.apply(timer["slots"][0]["solutions"][0]), timer["slots"][0]["slot"])
    assert c.get("/api/tools/pairs", params={"scramble": "nonsense"}).status_code == 422
