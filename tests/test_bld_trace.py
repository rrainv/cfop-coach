"""Old Pochmann as the solver does it: the classic buffers, twists and flips by shooting into them, and letter-by-letter
tracing that accepts any new cycle the solver chooses."""
import os
import random
import tempfile

import pytest

from pipeline.bld import CORNER_LOC, EDGE_LOC, LETTER, PRESETS, bld_cube, memo_for, trace
from pipeline.bld_moves import BUFFERS, Y_PERM, T_PERM, _moved, tables
from pipeline.cross import random_scramble

OP = BUFFERS["op"]


def letters_swapped(alg, kind):
    names = LETTER[kind]
    return {(names[a], names[b]) for a, b in _moved(alg).items() if a in names}


def test_the_classic_old_pochmann_swaps():
    assert OP == {"corner": "E", "edge": "B"} and PRESETS["op"]["corner"] == "E" and PRESETS["m2"]["corner"] == "E"
    assert not Y_PERM.startswith("F") and not Y_PERM.endswith("F'")
    assert ("E", "V") in letters_swapped(Y_PERM, "corner") and ("B", "D") in letters_swapped(T_PERM, "edge")
    assert tables("op")["corner"]["V"]["setup"] == "" and tables("op")["edge"]["D"]["setup"] == ""


@pytest.mark.parametrize("seed", range(30))
def test_each_flip_or_twist_becomes_two_letters_on_that_piece(seed):
    cube = bld_cube(random_scramble(random.Random(seed), 25))
    m = memo_for(cube, buffers=OP)
    for kind, fixes, reported, locs in (("corner", m.corner_fixes, m.corner_twists, CORNER_LOC),
                                        ("edge", m.edge_fixes, m.edge_flips, EDGE_LOC)):
        assert all(len(f) == 2 and locs[f[0]][0] == locs[f[1]][0] != locs[OP[kind]][0] for f in fixes)
        mine = [r for r in reported if not any(locs[x][0] == locs[OP[kind]][0] for x in r["cubie"])]
        assert len(fixes) == len(mine)


@pytest.mark.parametrize("kind", ["corner", "edge"])
@pytest.mark.parametrize("seed", range(20))
def test_any_choice_of_new_cycle_traces_to_the_end(kind, seed):
    rng = random.Random(seed)
    cube = bld_cube(random_scramble(rng, 25))
    letters = []
    for _ in range(60):
        r = trace(cube, kind, letters, OP)
        assert r["wrong"] is None
        if r["state"] == "done":
            break
        assert r["next"]
        letters.append(rng.choice(r["next"]))
    assert r["state"] == "done", letters


@pytest.mark.parametrize("seed", range(10))
def test_the_apps_own_memo_passes_the_tracer_and_leaves_nothing(seed):
    cube = bld_cube(random_scramble(random.Random(seed), 25))
    m = memo_for(cube, buffers=OP)
    for kind, memo, fixes in (("corner", m.corners, m.corner_fixes), ("edge", m.edges, m.edge_fixes)):
        r = trace(cube, kind, memo + [x for f in fixes for x in f], OP)
        assert r["wrong"] is None and r["state"] == "done"


def test_a_wrong_letter_is_pointed_at_and_the_right_one_named():
    cube = bld_cube(random_scramble(random.Random(3), 25))
    good = memo_for(cube, buffers=OP).edges
    bad = next(x for x in EDGE_LOC if x != good[1])
    r = trace(cube, "edge", [good[0], bad, good[2]], OP)
    assert r["wrong"] == 1 and good[1] in r["next"]


# ---- API ----
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))


def test_the_api_speaks_your_letters_and_accepts_a_memo_with_its_fixes():
    from fastapi.testclient import TestClient
    from app.main import app
    c = TestClient(app)
    for seed in range(40):
        scr = random_scramble(random.Random(seed), 25)
        memo = c.get("/api/bld/memo", params={"scramble": scr, "method": "op"}).json()
        if memo["corner_fixes"] and memo["edge_fixes"]:
            break
    flat = lambda k: memo[k + "s"] + [x for f in memo[k + "_fixes"] for x in f]
    body = {"scramble": scr, "method": "op", "corners": "".join(flat("corner")), "edges": "".join(flat("edge"))}
    assert c.post("/api/bld/check", json=body).json()["all_correct"]
    body = {**body, "corners": "".join(memo["corners"]), "edges": "".join(memo["edges"])}
    assert c.post("/api/bld/check", json=body).json()["all_correct"]           # listing twists apart is fine too
    start = c.post("/api/bld/trace", json={"scramble": scr, "method": "op", "kind": "corner", "letters": ""}).json()
    assert start["wrong"] is None and memo["corners"][0] in start["next"] and start["given"] == []
    wrong = c.post("/api/bld/trace", json={"scramble": scr, "method": "op", "kind": "corner", "letters": "?"}).json()
    assert wrong["given"] == [] and wrong["wrong"] is None
    assert c.post("/api/bld/trace", json={"scramble": scr, "kind": "wing", "letters": ""}).status_code == 422


def test_a_saved_old_preset_moves_to_the_new_corner_buffer_but_a_hand_picked_one_stays():
    from app import main
    keys = ("bld_method", "bld_corner_buffer")
    before = {k: main._settings()[k] for k in keys}
    for method, expect in (("op", "E"), ("m2", "E"), ("custom", "A")):
        main.put_settings({"bld_method": method, "bld_corner_buffer": "A"})
        main._move_to_classic_corner_buffer()
        assert main._settings()["bld_corner_buffer"] == expect, method
    main.put_settings(before)


def test_the_blindfolded_picture_is_held_the_way_you_memorise():
    from fastapi.testclient import TestClient
    from app.main import app
    c = TestClient(app)
    net = c.get("/api/tools/draw", params={"scramble": "z y R U F", "top": "BLD"}).json()
    assert net["U"][4] == "W" and net["F"][4] == "G"
