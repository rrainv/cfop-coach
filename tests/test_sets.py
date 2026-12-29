"""The extra 3x3 sets: the loader and the checks on made up packs, the addresses, the lessons, and the real packs that exist."""
import json
import random
from itertools import permutations, product

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import sets_api
from pipeline import sets
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

SUNE = "R U R' U R U2 R'"


def case(cid, kind, group, setup, alg):
    return {"id": cid, "set": kind, "group": group, "name": cid, "setup": setup, "clue": "A clue.", "odds": [1, 27],
            "algs": [{"alg": alg, "turn": "", "last": "", "moves": len(alg.split()), "shortest": False, "from": "app"}]}


@pytest.fixture
def made_up(tmp_path, monkeypatch):
    coll = [case("coll-a", "coll", "Sune", "R U2 R' U' R U' R'", SUNE)]
    slot = [case("wv-a", "wv", "All", "R U R'", "R U' R'"), case("sv-a", "sv", "All", "R U' R'", "R U R'")]
    (tmp_path / "coll_cases.json").write_text(json.dumps({"source": "test", "cases": coll}))
    (tmp_path / "slot_cases.json").write_text(json.dumps({"source": "test", "cases": slot}))
    monkeypatch.setattr(sets, "FOLDER", tmp_path)
    sets.clear()
    yield
    sets.clear()


def test_loads_what_is_there(made_up):
    assert list(sets.packs()) == ["coll", "wv", "sv"] and set(sets.by_id()) == {"coll-a", "wv-a", "sv-a"}


def test_check_by_the_simulator(made_up):
    assert sets.check("coll-a", SUNE) == {"turn": "", "last": "", "moves": 7}
    assert sets.check("coll-a", "R U R'") is None and sets.check("coll-a", "y y'") is None
    assert sets.check("wv-a", "R U' R'") and sets.check("wv-a", "R U R'") is None
    assert sets.check("sv-a", "R U R'")["turn"] == ""


def test_drill_leaves_the_case(made_up):
    for cid, c in sets.by_id().items():
        for seed in range(12):
            state = sets.play(sets.drill(cid, random.Random(seed))["scramble"])
            assert sets.fits(sets.pack_of(c), state, c["algs"][0]["alg"]), (cid, seed)


def test_pictures_grey_what_does_not_count(made_up):
    for cid in sets.by_id():
        p = sets.picture(cid)
        assert len(p["view"]) == 27 and len(p["bl"]) == 6 and len(p["full"]) == 18
        assert "X" in p["view"] + p["bl"]


def test_addresses(made_up):
    app = FastAPI()
    app.include_router(sets_api.router)
    web = TestClient(app)
    got = web.get("/api/sets/packs").json()["packs"]
    assert [(p["id"], p["count"], p["known"]) for p in got] == [("coll", 1, 0), ("wv", 1, 0), ("sv", 1, 0)]
    cases = web.get("/api/sets/cases", params={"pack": "coll", "group": "Sune"}).json()["cases"]
    assert [c["id"] for c in cases] == ["coll-a"] and cases[0]["pic"]["view"]
    assert web.get("/api/sets/cases", params={"pack": "nothing"}).status_code == 404
    assert web.get("/api/sets/drill", params={"case": "wv-a"}).json()["scramble"]
    assert web.get("/api/sets/drill", params={"case": "x"}).status_code == 404
    assert web.get("/api/sets/states").status_code == 200
    names = web.get("/api/sets/names").json()["cases"]
    assert [c["id"] for c in names] == ["coll-a", "wv-a", "sv-a"] and names[0]["algs"] == [SUNE]
    some = web.post("/api/sets/cases", json={"pack": "coll", "ids": ["coll-a", "wv-a"]}).json()["cases"]
    assert [c["id"] for c in some] == ["coll-a"] and some[0]["set"] == "coll"
    assert web.post("/api/sets/cases", json={"pack": "coll", "ids": "coll-a"}).status_code == 422


def test_the_parts_of_a_large_pack():
    assert sets.pack_of({"set": "zbll-as"}) == "zbll" and sets.part_of({"set": "zbll-as"}) == "Anti-Sune"
    assert sets.part_of({"set": "coll", "group": "T"}) == "T"


def test_the_vls_parts_say_which_edges_are_yellow():
    sets.clear()
    said: dict = {}
    for c in sets.packs().get("vls", []):
        said.setdefault(c["set"], set()).add(sets.part_of(c))
    assert all(len(v) == 1 for v in said.values()), said
    assert len({next(iter(v)) for v in said.values()}) == len(said), said


def lessons():
    return node("const g = await import(web + '/sets-text.js'); console.log(JSON.stringify(g.PACKS))", None)


def test_every_example_does_what_it_says():
    for pack, info in lessons().items():
        assert info["examples"] and info["steps"] and info["order"]
        for c in info["examples"]:
            start = Cube.solved().apply(c["setup"]) if c["setup"] else Cube.solved()
            end = start.apply(c["alg"])
            if c["ends"] == "solved":
                assert end.is_solved(), pack
            elif c["ends"] == "yellow":
                assert end.u_layer_solved_below(), pack
                assert start.f2l_solved() is False or not start.is_solved(), pack
            elif c["ends"] == "corners":
                assert not start.u_layer_solved_below() and sets.GOALS["ollcp"](sets.play(f"{c['setup']} {c['alg']}")), pack
            elif c["ends"] == "edges":                           # ZBLS: the pair goes in and the top edges turn yellow
                assert not sets.GOALS["zbls"](sets.play(c["setup"])) and sets.GOALS["zbls"](sets.play(f"{c['setup']} {c['alg']}")), pack
            elif c["ends"] == "pair":                             # SBLS: the last pair of the second block
                assert not sets.GOALS["sbls"](sets.play(c["setup"])) and sets.GOALS["sbls"](sets.play(f"{c['setup']} {c['alg']}")), pack
            elif c["ends"] == "eo":
                state = sets.play(c["setup"])
                assert not sets.GOALS["eo4a"](state) and sets.fits("eo4a", state, c["alg"]), pack
            else:
                assert sets._home(sets.play(c["alg"]), sets._blocks()), pack


def test_the_numbers_in_the_text():
    # one in 8: the flips of the four top edges come in even numbers, and one of those patterns has none
    assert sum(1 for f in product((0, 1), repeat=4) if sum(f) % 2 == 0) == 8
    # once in 162: the corners all yellow (1 of 27 ways) and in order up to a turn of the top (4 of 24)
    twists = sum(1 for t in product(range(3), repeat=4) if sum(t) % 3 == 0)
    assert twists * len(list(permutations(range(4)))) // 4 == 162
    words = lessons()
    assert "one solve in 8" in words["coll"]["often"] and "162" in words["ell"]["often"] and "27 cases" in words["wv"]["idea"][1]


def test_words_have_no_long_dashes():
    said = json.dumps(lessons(), ensure_ascii=False)
    assert chr(0x2013) not in said and chr(0x2014) not in said


def test_the_real_packs():
    """Every case of the packs that are there: its first alg does it, and the drill scramble brings it."""
    sets.clear()
    rng = random.Random(3)
    for n, (cid, c) in enumerate(sets.by_id().items()):
        if c["set"] == "1lll" and n % 41:                      # thousands of cases; tests/test_lll.py has all of them
            continue
        assert sets.check(cid, c["algs"][0]["alg"]), cid
        assert sets.fits(sets.pack_of(c), sets.play(sets.drill(cid, rng)["scramble"]), c["algs"][0]["alg"]), cid
        assert len(sets.picture(cid)["view"]) == 27
    assert set(sets.packs()) <= set(sets.ORDER)
    if "wv" in sets.packs():
        assert len(sets.packs()["wv"]) == 27
    if "cls" in sets.packs():
        assert len(sets.packs()["cls"]) == 97
