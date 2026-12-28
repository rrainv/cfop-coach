"""A small set of triggers to start with, and more offered only when your own algs use them."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from fastapi.testclient import TestClient

from app import main, trigger_ideas
from pipeline.cube import parse_moves
from pipeline.triggers import default_triggers

c = TestClient(main.app)
has = lambda alg, t: any(alg[i:i + len(t)] == t for i in range(len(alg)))


def test_the_starting_set_is_small_and_plain():
    assert [t["name"] for t in default_triggers()] == ["Sexy", "Sledge", "Hedge", "Sune", "Anti-Sune", "F2L Insert", "F2L Insert"]


def test_ideas_come_from_your_own_algs_and_are_not_ones_you_have():
    algs = {"oll:1": "r U R' U' M", "oll:2": "F r U R' U' F'", "oll:3": "D R' D' R", "oll:4": "D R' D' R U", "oll:5": "F D R' D' R",
            "oll:6": "D R' D' R F", "oll:7": "R U R' U' F"}
    ideas = trigger_ideas.suggest(algs, [t["moves"] for t in default_triggers()])
    by = {i["moves"]: i for i in ideas}
    assert by["r U R' U'"]["name"] and set(by["r U R' U'"]["cases"]) == {"oll:1", "oll:2"}      # a known one, twice
    assert by["D R' D' R"]["name"] == "" and len(by["D R' D' R"]["cases"]) == 4                  # yours, so you name it
    assert "R U R' U'" not in by
    assert not [m for m in by if m != "D R' D' R" and m in "D R' D' R"]                          # no pieces of a better idea


def test_nothing_is_suggested_from_nothing():
    assert trigger_ideas.suggest({}, []) == []


def test_an_idea_you_turned_down_or_added_does_not_come_back():
    for k in range(1, 58):
        c.put(f"/api/state/oll/{k}", json={"status": "learning"})
    try:
        ideas = c.get("/api/trigger_ideas").json()
        assert len(ideas) > 1
        for i in ideas:
            assert all(has(parse_moves(main.CASES[k]["algs"][0]["alg"]), i["moves"].split()) for k in i["cases"] if k.startswith("oll:"))
        left = c.post("/api/trigger_ideas/no", json={"moves": ideas[0]["moves"]}).json()
        assert ideas[0]["moves"] not in {i["moves"] for i in left}
        c.put("/api/triggers", json=c.get("/api/triggers").json() + [{"name": "Mine", "moves": ideas[1]["moves"], "color": "#888888"}])
        assert ideas[1]["moves"] not in {i["moves"] for i in c.get("/api/trigger_ideas").json()}
    finally:
        c.delete("/api/triggers")
        for k in range(1, 58):
            c.put(f"/api/state/oll/{k}", json={"status": "unseen"})


def test_an_idea_never_cuts_through_triggers_you_already_have():
    algs = {f"oll:{i}": f"F R U R' U' R' F R F' {end}" for i, end in enumerate(("U", "U2", "M", "S", "R"), 1)}
    assert trigger_ideas.suggest(algs, [t["moves"] for t in default_triggers()]) == []      # only a Sexy and a Sledge in there
