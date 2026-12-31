"""Floating: a cycle that is left over starts from one of its own pieces and takes two letters less."""
import os
import random
import tempfile

import pytest

from pipeline import bld, bld_library as lib, openings, three_style as ts

RNG = random.Random(11)
SCRAMBLES = [openings.scramble(RNG) for _ in range(120)]
OTHERS = {k: [b for b in ts.buffers_of(k) if bld.LOCS[k][b][0] != bld.LOCS[k][ts.BUFFERS[k]][0]] for k in ("corner", "edge")}


def solved_kind(cube, kind):
    return {p for p in bld.mismatches({(p, n): c for p, n, c in cube.stickers}) if (bool(all(p)) == (kind == "corner"))}


def test_the_floated_pairs_solve_the_cycle_and_nothing_else():
    seen = {"corner": 0, "edge": 0}
    for scr in SCRAMBLES:
        cube = bld.bld_cube(scr)
        for f in bld.floats(cube, ts.BUFFERS, OTHERS):
            kind, letters = f["kind"], f["letters"]
            seen[kind] += 1
            assert len(letters) == len(f["instead"]) - 2 and not len(letters) % 2
            assert f["instead"][0] == f["instead"][-1] and f["buffer"] in OTHERS[kind]
            place = {x: loc[0] for x, loc in bld.LOCS[kind].items()}
            cycle = {place[x] for x in f["instead"]}
            assert cycle == {place[x] for x in [f["buffer"], *letters]} and place[ts.BUFFERS[kind]] not in cycle
            after = cube
            for a, b in zip(letters[::2], letters[1::2]):
                case = next(c for c in lib.cycles(kind, f["buffer"]) if (c["first"], c["second"]) == (a, b))
                after = after.apply(case["algs"][0]["alg"])
            for k in ("corner", "edge"):
                gone = cycle if k == kind else set()
                assert solved_kind(after, k) == solved_kind(cube, k) - gone
    assert min(seen.values()) > 3


def test_a_cycle_that_would_leave_a_letter_or_a_twist_over_stays():
    for scr in SCRAMBLES:
        memo = bld.memo_for(bld.bld_cube(scr), buffers=ts.BUFFERS)
        floated = {(f["kind"], *f["instead"]) for f in bld.floats(bld.bld_cube(scr), ts.BUFFERS, OTHERS)}
        for kind, cycles in (("corner", memo.corner_cycles), ("edge", memo.edge_cycles)):
            for c in cycles[1:]:
                if len(c) % 2 or len(c) < 4 or c[0] != c[-1]:
                    assert (kind, *c) not in floated


def test_what_the_lesson_says_about_how_often():
    rng, hits, n = random.Random(3), 0, 600
    for _ in range(n):
        hits += bool(bld.floats(bld.bld_cube(openings.scramble(rng)), ts.BUFFERS, OTHERS))
    assert 1 / 6 < hits / n < 1 / 3                                   # "about one solve out of four or five"


@pytest.fixture(scope="module")
def client():
    os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
    from fastapi.testclient import TestClient
    import app.main as m
    keys = ("bld_method", "bld_corner_scheme", "bld_edge_scheme", "bld_corner_buffer", "bld_edge_buffer")
    before = {k: m._settings()[k] for k in keys}
    yield TestClient(m.app)
    m.put_settings(before)


def test_the_pairs_from_another_place_come_in_your_letters(client):
    own = "BCDEFGHIJKLMNOPQRSTUVWXA"
    client.put("/api/settings", json={"bld_edge_scheme": own, "bld_edge_buffer": "C"})
    page = client.get("/api/bld/library").json()
    assert [o["spot"] for o in page["others"]["edge"]] == ["UF", "UB", "UL", "DF", "DR", "DL", "DB", "FR", "FL", "BR", "BL"] and [o["letter"] for o in page["others"]["edge"]] == ["D", "B", "E", "V", "W", "A", "X", "K", "M", "U", "S"]
    cases = client.get("/api/bld/pairs-from?kind=edge&buffer=D").json()["cases"]
    assert len(cases) == 440 and {c["buffer"] for c in cases} == {"D"} and all(c["id"].startswith("edge-C") for c in cases)
    c = cases[0]
    assert client.put(f"/api/state/bldalg/{c['id']}", json={"status": "mastered"}).status_code == 200
    assert client.get("/api/bld/states").json()[c["id"]]["status"] == "mastered"
    assert client.get("/api/bld/pairs-from?kind=edge&buffer=1").status_code == 422
    assert client.get("/api/bld/pairs-from?kind=centre&buffer=D").status_code == 422


@pytest.mark.parametrize("kind", ["edge", "corner"])
def test_the_exercise_fits_the_memo_of_its_cube(client, kind):
    for _ in range(3):
        r = client.get(f"/api/bld/float-exercise?kind={kind}").json()
        memo = client.get("/api/bld/memo", params={"scramble": r["scramble"]}).json()
        assert r["instead"] in memo[f"{kind}_cycles"][1:]
        assert {k: r[k] for k in ("kind", "buffer", "spot", "letters", "instead")} in memo["floats"]
    assert client.get("/api/bld/float-exercise?kind=x").status_code == 422
