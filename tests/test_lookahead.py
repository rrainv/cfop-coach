"""Look-ahead drills: the positions are real, and every answer the app calls right is right on the simulator."""
import os, random, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import lookahead, main
from pipeline import f2l_finder as ff
from pipeline.cube import Cube

c = TestClient(main.app)
ROUNDS = {d: lookahead.rounds(d, 60, random.Random(4)) for d in lookahead.DRILLS}
RUFL = set("RUFL")


def cube(r):
    return Cube.solved().apply(r["setup"])


def same_case(a, b, slot):
    return ff.position(b, slot) in {ff.position(a.apply(u), slot) for u in ("U U'", "U", "U2", "U'")}


@pytest.mark.parametrize("drill", lookahead.DRILLS)
def test_positions_have_a_cross_and_only_the_named_pairs_open(drill):
    for r in ROUNDS[drill]:
        q = cube(r)
        assert ff.cross_done(q) and set(ff.SLOTS) - ff.finished(q) == set(r["open"]) and len(r["open"]) >= 2, r
        assert len(r["setup"].split()) <= 28, r
    assert len({r["setup"] for r in ROUNDS[drill]}) > 50


def test_follow_shows_a_pair_going_in_and_knows_where_the_next_one_lands():
    for r in ROUNDS["follow"]:
        before, first, nxt = cube(r), r["first"], r["next"]
        after = before.apply(first["alg"])
        assert first["slot"] in ff.finished(after) and ff.cross_done(after) and {m[0] for m in first["alg"].split()} <= RUFL
        corner, edge = ff.position(after, nxt["slot"]).split(".")
        assert (nxt["corner"], nxt["edge"]) == (corner.split("-")[0], edge.split("-")[0])
        assert corner[0] == edge[0] == "U"                              # so you can point at both on top
        assert ff.position(before, nxt["slot"]) != ff.position(after, nxt["slot"])
        done = after.apply(nxt["alg"])
        assert {first["slot"], nxt["slot"]} <= ff.finished(done) and ff.cross_done(done), r


def test_stays_is_true_exactly_for_the_pairs_that_are_still_the_same_case():
    for r in ROUNDS["stays"]:
        before = cube(r); after = before.apply(r["first"]["alg"])
        assert {p["slot"] for p in r["pairs"]} == set(r["open"]) - {r["first"]["slot"]}
        for p in r["pairs"]:
            assert p["stays"] == same_case(before, after, p["slot"]), r
        assert {p["stays"] for p in r["pairs"]} == {True, False}        # always something to find


def test_easiest_is_clearly_the_shortest_and_every_solution_works():
    for r in ROUNDS["easiest"]:
        assert len(r["pairs"]) >= 3
        for p in r["pairs"]:
            q = cube(r).apply(p["alg"])
            assert p["slot"] in ff.finished(q) and ff.finished(cube(r)) <= ff.finished(q) and ff.cross_done(q), (r, p)
            assert p["moves"] == len(p["alg"].split())
        a, b = sorted(p["moves"] for p in r["pairs"])[:2]
        assert b - a >= 2 and next(p for p in r["pairs"] if p["slot"] == r["best"])["moves"] == a
    assert len({r["best"] for r in ROUNDS["easiest"]}) == 4


def test_the_app_deals_rounds_keeps_a_record_and_leaves_the_schedule_alone():
    assert len(c.get("/api/f2l/lookahead/follow").json()) == 10
    assert c.get("/api/f2l/lookahead/nope").status_code == 404
    before, plan = c.get("/api/state").json(), c.get("/api/coach/next")
    for ok, ms in ((True, 4000), (False, 9000), (True, 6000)):
        assert c.post("/api/f2l/lookahead", json={"drill": "easiest", "ok": ok, "ms": ms}).status_code == 200
    assert c.get("/api/f2l/lookahead").json()["easiest"] == {"tries": 3, "right": 2, "ms": 5000.0}
    assert c.get("/api/state").json() == before and c.get("/api/coach/next").status_code == plan.status_code
    for bad in ({"drill": "nope", "ok": True, "ms": 5}, {"drill": "stays", "ok": True, "ms": "x"}, {"drill": "stays", "ok": True, "ms": -1}):
        assert c.post("/api/f2l/lookahead", json=bad).status_code == 422
    assert c.get("/api/stats").status_code == 200


def test_the_moves_shown_are_the_ones_the_case_finder_suggests():
    for r in ROUNDS["follow"] + ROUNDS["stays"]:
        entry = lookahead._finder()[r["first"]["slot"]][ff.position(cube(r), r["first"]["slot"])]
        assert r["first"]["alg"] == next(s["alg"] for s in entry["solutions"] if {m[0] for m in s["alg"].split()} <= RUFL)
