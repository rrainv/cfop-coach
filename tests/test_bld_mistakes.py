"""Reading a failed blindfolded solve backwards: which slip leaves exactly these pieces wrong?"""
import os
import random
import tempfile

import pytest

from pipeline import bld_mistakes as find
from pipeline.bld import EDGE_LOC, bld_cube, memo_for, mismatches
from pipeline.bld_moves import BUFFERS, plan, steps, tables
from pipeline.cross import random_scramble

flat = lambda fixes: [x for f in fixes for x in f]


def memo(seed, method):
    scr = random_scramble(random.Random(seed), 25)
    m = memo_for(bld_cube(scr), buffers=BUFFERS[method])
    return scr, m.edges + flat(m.edge_fixes), m.corners + flat(m.corner_fixes), m


@pytest.mark.parametrize("method", ["op", "m2"])
def test_a_plan_from_plain_letters_is_the_same_as_from_the_memo(method):
    for seed in range(20):
        _, e, c, m = memo(seed, method)
        key = lambda s: (s["kind"], s["letter"], s["as"], s["alg"])
        assert [key(s) for s in plan(e, c, method)] == [key(s) for s in steps(m, method)]


@pytest.mark.parametrize("method", ["op", "m2"])
def test_a_clean_solve_leaves_nothing_wrong(method):
    for seed in range(20):
        scr, e, c, _ = memo(seed, method)
        assert find.leftover(bld_cube(scr), plan(e, c, method)) == frozenset()


@pytest.mark.parametrize("method", ["op", "m2"])
def test_the_quick_replay_agrees_with_turning_the_real_cube(method):
    """The finder composes whole algs; the simulator turns every face. Skipping a letter must look the same in both."""
    for seed in range(6):
        scr, e, c, _ = memo(seed, method)
        short = plan(e, c, method)
        del short[len(c) and -1]                                           # the last corner is forgotten
        cube = bld_cube(scr)
        for s in short:
            cube = cube.apply(s["alg"])
        assert find.leftover(bld_cube(scr), short) == frozenset(mismatches({(p, n): x for p, n, x in cube.stickers}))


@pytest.mark.parametrize("method", ["op", "m2"])
def test_every_slip_is_found_again_from_the_pieces_it_leaves_wrong(method):
    for seed in range(5):
        scr, e, c, _ = memo(seed, method)
        cube = bld_cube(scr)
        tried = find.slips(cube, e, c, method)
        for slip in tried:
            if slip["wrong"]:
                r = find.match(tried, slip["wrong"], limit=None)
                assert r["exact"] and any((w["kind"], w["part"], w["at"], w["did"]) == (slip["kind"], slip["part"], slip["at"], slip["did"]) for w in r["ways"])


def test_the_slips_people_make_are_all_tried():
    scr, e, c, _ = memo(3, "op")
    kinds = {s["kind"] for s in find.slips(bld_cube(scr), e, c, "op")}
    assert {"skip", "sticker", "order", "undo", "undoway", "parity"} <= kinds
    for seed in range(40):                                                 # a UF or DB letter in second place
        scr, e, c, _ = memo(seed, "m2")
        if any(EDGE_LOC[x][0] in {EDGE_LOC["C"][0], EDGE_LOC["W"][0]} for x in e[1::2]):
            assert "switch" in {s["kind"] for s in find.slips(bld_cube(scr), e, c, "m2")}
            return
    pytest.fail("no such memo")


def test_a_wrong_memo_done_with_right_moves_is_named_as_such():
    scr, e, c, _ = memo(5, "op")
    bad = e[:-1]
    cube = bld_cube(scr)
    wrong = find.leftover(cube, plan(bad, c, "op"))
    assert wrong and find.search(cube, bad, c, "op", wrong)["ways"][0]["kind"] == "memo"


def test_one_piece_tapped_too_few_still_gives_an_idea():
    scr, e, c, _ = memo(7, "op")
    cube = bld_cube(scr)
    slip = next(s for s in find.slips(cube, e, c, "op") if s["kind"] == "skip")
    r = find.search(cube, e, c, "op", frozenset(sorted(slip["wrong"])[1:]), limit=None)
    assert r["ways"] and (r["exact"] or any(w["kind"] == "skip" and w["at"] == slip["at"] for w in r["ways"]))


def test_a_middle_layer_left_as_it_is_does_not_hide_the_slip():
    """Some put the middle layer back before they mark the pieces, some do not. Both must lead to the letter."""
    from pipeline.bld import oriented
    from pipeline.bld_moves import check_setup, invert, parse_moves
    scr = "x y2 F2 U2 L' D2 R D2 F2 L D2 R2 U' B' D' L D2 U F' D' B2 F U"
    cube, m = bld_cube(scr), memo_for(bld_cube(scr), buffers=BUFFERS["op"])
    e, c = m.edges + flat(m.edge_fixes), m.corners + flat(m.corner_fixes)
    done = plan(e, c, "op")
    at = next(i for i, s in enumerate(done) if s["kind"] == "edge" and "M" in s["setup"])
    held = cube
    for i, s in enumerate(done):
        moves = parse_moves(s["alg"])
        held = held.apply(moves[:-len(parse_moves(s["setup"]))] if i == at else moves)
    seen = [frozenset(mismatches({(p, n): x for p, n, x in oriented(held.apply(put)).stickers})) for put in ([], ["M2"], ["M"], ["M'"])]
    assert len(seen[0]) != min(map(len, seen))                              # it does look different
    for wrong in (seen[0], min(seen, key=len)):
        assert any(w["kind"] == "undo" and w["at"] == at for w in find.search(cube, e, c, "op", wrong)["ways"])


def test_your_own_setups_are_the_ones_that_are_replayed():
    t = tables("op")["edge"]
    scr, e, c, _ = memo(3, "op")
    letter = next(x for x in e if t[x]["setup"])
    mine = {("edge", letter): {"setup": "MINE", "alg": t[letter]["alg"]}}
    assert any(s["setup"] == "MINE" for s in plan(e, c, "op", mine))


@pytest.fixture(scope="module")
def client():
    os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
    from fastapi.testclient import TestClient
    import app.main as m
    return TestClient(m.app)


def test_the_endpoint_speaks_your_letters(client):
    before = client.get("/api/bld/methods").json()["setup"]
    client.put("/api/settings", json={"bld_edge_buffer": "B", "bld_corner_buffer": "E"})
    try:
        scr, e, c, _ = memo(3, "op")
        slip = next(s for s in find.slips(bld_cube(scr), e, c, "op") if s["kind"] == "skip" and s["part"] == "edge")
        wrong = [f"{'corner' if all(p) else 'edge'}:{find.letter_at(p)}" for p in slip["wrong"]]
        body = {"scramble": scr, "edges": "".join(e), "corners": "".join(c), "wrong": wrong}
        r = client.post("/api/bld/wrong", json=body)
        assert r.status_code == 200 and r.json()["exact"]
        assert any(w["kind"] == "skip" and w["letter"] == slip["letter"] for w in r.json()["ways"])
        assert client.post("/api/bld/wrong", json={**body, "wrong": []}).status_code == 422
        assert client.post("/api/bld/wrong", json={**body, "edges": "B"}).status_code == 422       # the buffer is no target
        assert client.post("/api/bld/wrong", json={**body, "wrong": ["edge:?"]}).status_code == 422
        client.put("/api/settings", json={"bld_edge_buffer": "C"})
        assert client.post("/api/bld/wrong", json=body).status_code == 409
    finally:
        client.put("/api/settings", json={k: before[k] for k in ("bld_edge_buffer", "bld_corner_buffer")})


def test_the_lesson_about_mistakes_says_what_is_really_left():
    """Lesson "What went wrong?" and its round name a mistake for a picture. Each of them, on many scrambles."""
    shape = lambda ps: (sum(sum(map(bool, p)) == 2 for p in ps), sum(all(p) for p in ps))
    for method in ("op", "m2"):
        seen = {}
        for seed in range(25):
            scr, e, c, _ = memo(seed, method)
            for s in find.slips(bld_cube(scr), e, c, method):
                off = s["left"] != s["wrong"]                        # a middle layer has to be turned back first
                seen.setdefault((s["kind"], s["part"]), set()).add((*shape(s["wrong"]), off))
        for part in ("edge", "corner"):
            three, two = ((3, 0), (2, 0)) if part == "edge" else ((0, 3), (0, 2))
            assert (*three, False) in seen["order", part] and {(*two, False)} == seen["sticker", part]
        assert seen["skip", "corner"] == {(2, 2, False)}
        assert (4, 4, False) in seen["undo", "corner"] and seen["undoway", "corner"] == {(4, 4, False)}
        if method == "op":
            assert seen["skip", "edge"] == seen["parity", "parity"] == {(2, 2, False)}
        else:
            assert seen["parity", "parity"] == {(3, 0, True)}
            assert len({x[0] for x in seen["skip", "edge"]}) > 3             # three edges too, but mostly another number
            assert all(off and not corners for edges, corners, off in seen["skip", "edge"])
