"""The exercise of the one-handed cross, and the Square-1 question about the last slice."""
import random

import pytest
from fastapi.testclient import TestClient

from app.main import app
from pipeline import oh_cross, sq1
from pipeline.cross import cross_length
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)



@pytest.mark.parametrize("hand", ["left", "right"])
def test_the_ways_are_crosses_and_the_cheapest_comes_first(hand):
    rng = random.Random(5)
    for _ in range(12):
        s = oh_cross.make(rng)["setup"]
        best = oh_cross.ways(s, hand)
        assert best and [w["cost"] for w in best] == sorted(w["cost"] for w in best)
        for w in best:
            r = oh_cross.judge(hand, s, w["alg"])
            assert r["ok"] and r["cost"] == w["cost"] and r["moves"] == w["moves"] <= cross_length(s) + 1


def test_a_cross_that_is_not_done_is_told_and_a_turn_of_the_cube_is_free():
    assert not oh_cross.judge("left", "R", "")["ok"] and not oh_cross.judge("left", "R", "R")["ok"]
    a, b = oh_cross.judge("left", "R", "R'"), oh_cross.judge("left", "R", "y F'")
    assert a["ok"] and b["ok"] and a["moves"] == b["moves"] == 1 and a["cost"] < b["cost"]
    assert a["best"][0]["alg"] == "R'"


def test_the_exercise_over_the_api():
    client = TestClient(app)
    t = client.get("/api/oh/task", params={"kind": "cross", "hand": "right"}).json()
    assert t["hand"] == "right" and "case" not in t
    r = client.post("/api/oh/task", json={"kind": "cross", "hand": "right", "setup": t["setup"], "text": ""}).json()
    assert client.post("/api/oh/task", json={"kind": "cross", "hand": "right", "setup": t["setup"], "text": r["best"][0]["alg"]}).json()["ok"]
    assert client.post("/api/oh/task", json={"kind": "cross", "hand": "right", "setup": "", "text": "R"}).status_code == 422


def test_what_stays_and_what_changes_in_a_slice():
    """The lesson: the wrong corners on top after a slice are the white ones on the left of the top and on the right of the bottom."""
    rng = random.Random(4)
    for _ in range(200):
        s = sq1.play(sq1.scramble(rng))
        turned = [t for t in sq1.turns(s)]
        s = sq1.turn(s, *rng.choice(turned)) if turned else s
        white = lambda part: sum(1 for u in part if u > 11 and u % 3 == 1)
        assert white(sq1.cut(s)[0]) == white(s[0][6:]) + white(s[1][:6])


def test_the_question_about_the_last_slice():
    got = node("""const t = await import(web + '/sq-parity-count.js'); const out = [];
      for (let i = 0; i < 300; i++) { const q = t.lastSlice(); out.push([q.wrong, q.before]); } console.log(JSON.stringify(out))""", None)
    assert {r for r, _ in got} == {0, 1, 2, 3, 4}
    for right, before in got:
        s = (tuple(before["t"]), tuple(before["b"]), 0)
        assert sq1.square(sq1.cut(s)[0]) and sq1.square(sq1.cut(s)[1])
        assert right == sum(1 for u in sq1.cut(s)[0] if u > 11 and u % 3 == 1)


def test_no_way_has_a_turn_it_does_not_need():
    from pipeline.cube import Cube
    rng = random.Random(8)
    for _ in range(12):
        setup = oh_cross.make(rng)["setup"]
        for w in oh_cross.ways(setup):
            hold = [m for m in w["alg"].split() if m[0] in "xyz"]
            alg = [m for m in w["alg"].split() if m[0] not in "xyz"]
            for i in range(len(alg)):
                assert not oh_cross.done(Cube.solved().apply(" ".join([setup, *hold, *alg[:i], *alg[i + 1:]]))), (setup, w)
