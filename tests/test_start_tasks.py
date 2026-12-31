"""The exercises of the 3x3 lessons: what they ask can be solved, and they judge moves the way the cube does."""
import random

import pytest

from pipeline import start_tasks as st
from pipeline.cross import cross_length
from pipeline.cube import Cube

RNG = random.Random(7)


@pytest.mark.parametrize("kind", [k for k in st.KINDS if k in st.EDGES or k.startswith("pair-")])
def test_the_ways_shown_are_right_and_nothing_else_is(kind):
    for _ in range(12):
        t = st.make(kind, RNG); want = t.get("want", "")
        r = st.check(kind, t["setup"], "", want)
        assert not r["ok"] and r["best"]
        for b in r["best"]:
            got = st.check(kind, t["setup"], b["alg"], want)
            assert got["ok"] and got["moves"] == b["moves"], (t, b, got)
        assert r["best"][0]["moves"] >= st.check(kind, t["setup"], r["best"][0]["alg"], want)["short"]
        assert not st.check(kind, t["setup"], "U", want)["ok"] or kind in st.EDGES
        if kind not in ("edge", "edges"):                       # one more turn may leave a single edge alone
            assert not st.check(kind, t["setup"], r["best"][0]["alg"] + " R", want)["ok"]


def test_edges_come_home_as_the_cube_shows():
    """The table of places and the sticker cube are two different programs. They have to agree."""
    home = Cube.solved()
    for _ in range(30):
        t = st.make("edges", RNG); alg = st.check("edges", t["setup"], "", t["want"])["best"][0]["alg"]
        cube = Cube.solved().apply(f"{t['setup']} {alg}")
        for c in t["want"]:
            assert st.edge_at(cube, "W" + c) == st.edge_at(home, "W" + c), (t, alg)


def test_the_right_order_counts_without_the_last_turn():
    for _ in range(20):
        t = st.make("order", RNG); alg = st.check("order", t["setup"], "", t["want"])["best"][0]["alg"]
        r = st.check("order", t["setup"], alg + " D", t["want"])
        assert r["ok"] and r["say"]
        assert not st.check("cross", t["setup"], alg + " D", t["want"])["ok"]
        assert cross_length(t["setup"]) in (3, 4)


def test_good_and_bad_edges_are_what_the_moves_say():
    """An edge is good when it comes home without a quarter turn of the front or back. Searched, not read off the rule."""
    turns = [f + m for f in "RLUD" for m in ("", "'", "2")] + ["F2", "B2"]
    ends = {}                                                   # every place a white edge can reach from home without F and B
    for c in st.SIDES:
        seen, todo = set(), [Cube.solved()]
        key = lambda cube, c=c: (lambda e: (e["at"], tuple(sorted(e["stickers"].items()))))(st.edge_at(cube, "W" + c))
        while todo:
            cube = todo.pop()
            if key(cube) in seen:
                continue
            seen.add(key(cube)); todo += [cube.apply(t) for t in turns]
        assert len(seen) == 12
        ends[c] = seen, key
    answers = set()
    for _ in range(60):
        t = st.make("eo", RNG); seen, key = ends[t["edge"][1]]
        assert (key(Cube.solved().apply(t["setup"])) in seen) == (t["answer"] == "good"), t
        assert t["why"].endswith(t["answer"] + "."); answers.add(t["answer"])
    assert answers == {"good", "bad"}


def test_a_corner_is_followed_to_where_it_goes():
    for _ in range(20):
        t = st.make("follow", RNG); cube = Cube.solved().apply(t["setup"])
        assert st.PLACES[st.corner_at(cube, t["corner"])] == t["from"]
        assert st.PLACES[st.corner_at(cube.apply(t["alg"]), t["corner"])] == t["answer"]
        assert t["answer"] in t["choices"] and len(set(t["choices"])) == 4


def test_a_piece_of_the_next_pair_is_followed_while_the_first_goes_in():
    stays = set()
    for n in range(60):
        t = st.make("next-corner" if n % 2 else "next-edge", RNG); cube = Cube.solved().apply(t["setup"]); after = cube.apply(t["alg"])
        at = (lambda k: st.PLACES[st.corner_at(k, t["piece"])]) if n % 2 else (lambda k: st.EDGE_PLACES[st.edge_at(k, t["piece"])["at"]])
        assert at(cube) == t["from"] and at(after) == t["answer"] and len(set(t["choices"])) == 4 and t["answer"] in t["choices"]
        assert st.corner_at(after, "WGO") == (1, -1, 1) and st.edge_at(after, "GO") == st.edge_at(Cube.solved(), "GO")
        stays.add(t["from"] == t["answer"])
    assert stays == {True, False}


def test_each_pair_lesson_has_its_own_positions():
    for kind, list_ in st.pairs().items():
        assert len(list_) >= 8, kind
        assert all(not Cube.solved().apply(s).f2l_solved() and st._pair_ways(c, s) for c, s in list_), kind
    for _ in range(20):
        t = st.make("colours", RNG)
        assert (t["corner"] == t["edge"]) == (t["answer"] == "same")


def test_the_addresses():
    from fastapi.testclient import TestClient
    from app import main
    with TestClient(main.app) as c:
        t = c.get("/api/start/task?kind=edge").json()
        assert c.post("/api/start/task", json={**t, "text": "x y"}).status_code == 422
        assert c.post("/api/start/task", json={**t, "want": "Q", "text": "R"}).status_code == 422
        assert c.post("/api/start/task", json={**t, "want": "GG", "text": "R"}).status_code == 422 and c.post("/api/start/task", json={**t, "want": "GORBGORB", "text": "R"}).status_code == 422
        assert c.post("/api/start/task", json={"kind": "pair-same", "setup": "R U", "text": "R"}).status_code == 422
        assert c.post("/api/start/task", json={"kind": "eo", "setup": "R", "text": "R"}).status_code == 422
        assert c.get("/api/start/task?kind=nothing").status_code == 404
