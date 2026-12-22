import os, random, tempfile
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))
import pytest
from fastapi.testclient import TestClient

from app.main import app
from pipeline import randstate
from pipeline.bld import bld_cube, memo_for
from pipeline.bld_scramble import WHITE_TOP, conditioned, matches, measure
from pipeline.cross import random_scramble
from pipeline.cube import Cube

c = TestClient(app)


def test_from_facelets_reads_the_same_memo_as_the_scramble():
    for seed in range(20):
        s = random_scramble(random.Random(seed), 25)
        cube = Cube.from_facelets(Cube.solved().apply(s).facelets(), WHITE_TOP)
        assert memo_for(cube).to_dict() == memo_for(bld_cube(s)).to_dict(), s


def test_drawing_uses_the_stated_hold():
    white = c.get("/api/tools/draw", params={"scramble": "R", "top": "W"}).json()
    assert white["U"][4] == "W" and white["F"][4] == "G" and len(white) == 6 and all(len(v) == 9 for v in white.values())
    assert c.get("/api/tools/draw", params={"scramble": "R", "top": "Y"}).json()["U"][4] == "Y"
    assert c.get("/api/tools/draw", params={"scramble": "drop table"}).status_code == 422


@pytest.mark.parametrize("color,letter", [("white", "W"), ("yellow", "Y")])
def test_cross_solutions_really_solve_the_named_colour_on_the_bottom(color, letter):
    scr = random_scramble(random.Random(3), 20)
    r = c.get("/api/tools/cross", params={"scramble": scr, "color": color}).json()
    cube = Cube.solved().apply("z2").apply(scr)          # as scrambled: white up, green front
    if color == "white":
        cube = cube.apply("z2")
    net = cube.apply(r["solutions"][0]).net()
    assert [net["D"][i] for i in (1, 3, 5, 7)] == [letter] * 4
    assert all(net[f][7] == net[f][4] for f in "FRBL")


def _need_tables():
    return pytest.mark.skipif(not (randstate._TABLES / "phase2_edgemerge").exists(), reason="two-phase tables not built")


@pytest.mark.parametrize("want", [{"parity": "yes"}, {"parity": "no", "edge_breaks_max": 0}, {"corner_targets_max": 4},
                                  {"flips_min": 1}, {"edge_breaks_min": 2}])
def test_conditioned_scrambles_meet_their_conditions(want):
    r = conditioned(want, seconds=30, rng=random.Random(1))
    assert matches(measure(memo_for(bld_cube(r["scramble"]))), want), (want, r)


@_need_tables()
@pytest.mark.parametrize("pieces,solved", [("corners", "edges"), ("edges", "corners")])
def test_one_piece_type_only(pieces, solved, monkeypatch):
    monkeypatch.setattr(randstate, "ready", lambda: True)
    r = conditioned({"pieces": pieces}, seconds=30)
    m = memo_for(bld_cube(r["scramble"]))
    assert (m.edges == [] and m.edge_flips == []) if solved == "edges" else (m.corners == [] and m.corner_twists == [])


def test_impossible_conditions_say_so():
    res = c.get("/api/bld/scramble?twists_min=20")
    assert res.status_code == 422 and "Loosen" in res.json()["detail"]


def test_preferences_persist_and_merge():
    c.put("/api/prefs", json={"theme": "light", "views": '{"pll":"3d"}'})
    c.put("/api/prefs", json={"theme": "dark", "bpm": "120"})
    assert c.get("/api/prefs").json() == {"theme": "dark", "views": '{"pll":"3d"}', "bpm": "120"}
    c.put("/api/prefs", json={"bpm": None})
    assert "bpm" not in c.get("/api/prefs").json()
    assert c.put("/api/prefs", json={"x": 5}).status_code == 422


def test_bld_table_and_solution_follow_the_saved_buffers():
    for method in ("op", "m2"):
        t = c.get("/api/bld/table", params={"method": method}).json()
        assert len(t["corner"]) == 21 and len(t["edge"]) == 22 and t["parity"]
    scr = random_scramble(random.Random(9), 25)
    r = c.get("/api/bld/solution", params={"scramble": scr})
    assert r.status_code == 200 and r.json()["method"] == "op" and r.json()["steps"]
    c.put("/api/settings", json={"bld_edge_buffer": "C"})
    assert c.get("/api/bld/solution", params={"scramble": scr}).status_code == 409
    c.put("/api/settings", json={"bld_edge_buffer": "B"})


def test_f2l_slots_cover_all_four_and_their_algs_solve_them():
    import json
    from pathlib import Path
    cases = json.loads((Path(__file__).parent.parent / "data/cfop_dataset.json").read_text("utf-8"))["stages"]["f2l"]
    turns = ["", "U", "U2", "U'"]
    from pipeline.pll import _conj
    for case in cases:
        assert set(case["slots"]) == {"FR", "FL", "BL", "BR"}, case["id"]
        for name, slot in case["slots"].items():
            base = turns.index(case["algs"][slot["algs"][0]]["pre_auf"])
            state = _conj(case["setup"], slot["k"]).apply(turns[base] or [])
            assert state.without_last_layer().view27() == slot["view"]
            for i in slot["algs"]:
                done = state.apply(slot["turn"][str(i)] or []).apply(case["algs"][i]["alg"])
                assert done.f2l_solved(), (case["id"], name, case["algs"][i]["alg"])
