"""The one-handed algs: every one is checked again here on the simulator, apart from the builder."""
import random

import pytest
from fastapi.testclient import TestClient

from app.main import app
from pipeline import oh_cases as oh
from pipeline.algs import mirror_alg
from pipeline.cube import Cube, parse_moves

client = TestClient(app)
ALL = [(cid, hand) for cid in oh.load() for hand in oh.HANDS]


def test_every_case_of_the_3x3_is_there():
    sets = [c["set"] for c in oh.load().values()]
    assert {s: sets.count(s) for s in oh.SETS} == {"f2l": 41, "oll": 57, "pll": 21}


@pytest.mark.parametrize("hand", oh.HANDS)
def test_every_alg_does_its_case(hand):
    for cid, c in oh.load().items():
        start = Cube.solved().apply(c[hand]["setup"])
        assert c[hand]["algs"][0]["turn"] == "", cid                      # the picture shows how the first alg starts
        assert len({a["alg"] for a in c[hand]["algs"]}) == len(c[hand]["algs"]), cid
        for a in c[hand]["algs"]:
            end = start.apply(f"{a['turn']} {a['alg']} {a['last']}").held()         # exactly the moves the player shows
            assert end.f2l_solved(), (cid, a)
            assert c["set"] == "f2l" or end.u_layer_solved_below(), (cid, a)
            assert c["set"] != "pll" or end.is_solved(), (cid, a)
            assert a["moves"] == sum(t[0] not in "xyz" for t in parse_moves(a["alg"])) and a["cost"] == oh.cost(a["alg"], hand)
            t = parse_moves(a["alg"])
            assert all(x[0] != y[0] for x, y in zip(t, t[1:])), (cid, a)


def test_the_case_is_the_one_of_the_3x3():
    from pipeline.scrambles import case_of
    for cid, c in oh.load().items():
        old = case_of(c["set"], c["ref"])
        for hand in oh.HANDS:
            algs = [a["alg"] for a in old["algs"]]
            state = oh.play(c[hand]["setup"])
            if c["set"] == "f2l":
                algs = [algs[i] for i in old["slots"][oh.slot(hand)]["algs"]]
            assert any(oh.fits(state, a, c["set"]) for a in algs), (cid, hand)


def test_the_cheapest_alg_comes_first_and_mirrors_cost_the_same():
    assert oh.cost("R U R' U'") < oh.cost("F U F' U'") < oh.cost("B U B' U'")
    for cid, hand in ALL:
        algs = oh.load()[cid][hand]["algs"]
        rank = [a["cost"] for a in algs]
        assert rank == sorted(rank), (cid, hand)
        assert all(oh.cost(a["alg"], hand) == oh.cost(mirror_alg(a["alg"]), "right" if hand == "left" else "left") for a in algs)


def test_words_come_from_the_3x3_and_fit_the_hand():
    for c in oh.library():
        for hand in oh.HANDS:
            assert c[hand]["clue"] and c[hand]["hold"] and (c[hand]["check"] or c["set"] == "oll"), c["id"]
            assert not set("\u2013\u2014") & set(c[hand]["clue"] + c[hand]["check"] + c[hand]["hold"])
        assert [a["hand"] for a in c["algs"]] == sorted(a["hand"] for a in c["algs"])


def test_what_is_held_is_what_the_picture_shows():
    """The clue of a PLL says what is in front and on the right, so it has to fit the stickers there."""
    from pipeline.recognition import pll_side
    from pipeline.scrambles import case_of
    from pipeline.recognition import _PLL_SAID
    for c in oh.library():
        if c["set"] != "pll" or "same from every side" in c["left"]["hold"]:
            continue
        for hand in oh.HANDS:
            view = c[hand]["pic"]["view"]
            assert c[hand]["hold"] == f"Start with {_PLL_SAID[pll_side(view[9:12])]} in front and {_PLL_SAID[pll_side(view[18:21])]} on the right.", (c["id"], hand, view)


def test_a_drill_scramble_brings_the_case():
    for cid, hand in ALL:
        for seed in (1, 2):
            state = oh.play(oh.drill(cid, hand, random.Random(seed))["scramble"])
            assert oh.fits(state, oh.load()[cid][hand]["algs"][0]["alg"], oh.load()[cid]["set"]), (cid, hand)


def test_a_drill_says_how_to_turn_the_top_first():
    for cid, c in oh.load().items():
        for hand in oh.HANDS if c["set"] == "f2l" else ():
            for seed in (1, 2, 3):
                r = oh.drill(cid, hand, random.Random(seed))
                for a in c[hand]["algs"]:
                    assert oh.pair_done(oh.play(f"{r['first']} {a['alg']}".strip(), oh.play(r["scramble"]))), (cid, hand, r, a["alg"])


def test_the_exercises():
    rng = random.Random(3)
    for hand in oh.HANDS:
        for kind in oh.KINDS:
            t = oh.make(kind, hand, rng)
            best = oh.judge(kind, hand, t["case"], "")["best"]
            assert best and oh.judge(kind, hand, t["case"], best[0]["alg"])["ok"]
            assert not oh.judge(kind, hand, t["case"], "U")["ok"]
    assert "only" in oh.judge("two", "left", "f2l-21", "F U F'")["why"]


def test_no_listed_way_is_easier_than_the_one_named():
    for cid, c in oh.load().items():
        for hand in oh.HANDS:
            for kind in oh.KINDS if c["set"] == "f2l" else ():
                best = oh.judge(kind, hand, cid, "")["best"]
                assert not best or best[0]["cost"] == min(b["cost"] for b in best), cid


def test_addresses():
    cases = client.get("/api/oh/cases").json()["cases"]
    assert len(cases) == 119
    assert client.get("/api/oh/drill?case=oll-21&hand=right").json()["scramble"]
    assert client.get("/api/oh/drill?case=nothing").status_code == 404
    assert client.get("/api/oh/drill?case=oll-21&hand=both").status_code == 422
    assert client.get("/api/oh/task?kind=pair&hand=right").json()["case"].startswith("f2l-")
    assert client.get("/api/oh/task?kind=other").status_code == 422
    ok = client.post("/api/oh/task", json={"kind": "pair", "hand": "left", "case": "f2l-21", "text": "R U' R' U2 R U R'"}).json()
    assert ok["ok"] and ok["moves"] == 7
    for bad in ({"kind": "pair", "hand": "left", "case": "oll-21"}, {"kind": "pair", "case": "f2l-21"}, {"kind": "pair", "hand": "left", "case": "f2l-21", "text": "R" * 600}, {}):
        assert client.post("/api/oh/task", json=bad).status_code == 422
    assert client.post("/api/oh/known", json={"ids": ["oll-21"]}).json()["oll-21"]["status"] == "comfortable"


def test_your_own_alg():
    assert client.post("/api/custom_alg/oh/oll-27", json={"alg": "R U R' U R U2 R' U"}).status_code == 200
    assert client.post("/api/custom_alg/oh/oll-27", json={"alg": "R U R'"}).status_code == 422
    assert client.post("/api/custom_alg/oh/oll-27", json={"alg": ""}).status_code == 422
    st = client.get("/api/oh/states").json()["oll-27"]
    assert st["custom_algs"] == ["R U R' U R U2 R' U"] and set(st["custom_info"][0]) == {"left", "right"}
    pair = {"alg": "R U' R' U2 R U R'"}
    assert client.post("/api/custom_alg/oh/f2l-21", json={**pair, "hand": "right"}).status_code == 422
    assert client.post("/api/custom_alg/oh/f2l-21", json={**pair, "hand": "left"}).status_code == 200
    assert set(client.get("/api/oh/states").json()["f2l-21"]["custom_info"][0]) == {"left"}                  # it fills the slot on the right
    client.put("/api/state/oh/oll-27", json={"active_alg": 10})
    r = client.request("DELETE", "/api/custom_alg/oh/oll-27", json={"alg": "R U R' U R U2 R' U"}).json()
    assert r["custom_algs"] == [] and r["active_alg"] == 0


def test_times_and_reviews():
    assert client.get("/api/scramble?event=3x3-oh").json()["scramble"]
    assert client.post("/api/review", json={"stage": "oh", "case_id": "pll-t", "rating": 3}).status_code == 200
    assert client.get("/api/oh/states").json()["pll-t"]["reps"] == 1
