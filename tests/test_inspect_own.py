"""The inspection trainer where you plan yourself: its tasks, and the judging of your own moves."""
import json
import random

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import eo, inspect_own
from pipeline.cube import Cube, parse_moves
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

c = TestClient(main.app)


def at_home(cube: Cube, colours) -> bool:
    """Every sticker of this piece has the colour of the centre on its side."""
    centre = {n: x for p, n, x in cube.stickers if sum(map(abs, p)) == 1}
    places = {}
    for p, n, x in cube.stickers:
        places.setdefault(p, {})[n] = x
    return any(set(s.values()) == set(colours) and len(s) == len(colours) and all(centre[n] == x for n, x in s.items()) for s in places.values())


@pytest.mark.parametrize("color", ["white", "yellow"])
@pytest.mark.parametrize("level", inspect_own.LEVELS)
def test_the_shortest_way_solves_what_was_asked_and_nothing_shorter_is_claimed(level, color):
    rng = random.Random(f"{level}{color}")
    for _ in range(6):
        t = inspect_own.task(rng, color, level, 4)
        edges, ask = [e["colours"] for e in t["edges"]], [a["colours"] for a in t["ask"]]
        assert len(edges) == {"one": 1, "two": 2}.get(level, 4) and len(ask) == {"corner": 1, "pair": 2}.get(level, 0)
        r = inspect_own.judge(t["scramble"], color, [], edges, ask, rng)
        cube = eo.held(t["scramble"], color)
        after = cube.apply(r["shortest"])
        assert all(at_home(after, e) for e in edges) and not all(at_home(cube, e) for e in edges)
        assert len(r["shortest"].split()) == r["length"] and [e["home"] for e in r["edges"]] == [at_home(cube, sorted(x["colours"])) for x in r["edges"]]
        assert all(a["at"] == a["from"] for a in r["ask"])
        if level == "one":                                      # tried out: no way with fewer moves
            from pipeline.cross import MOVES
            shorter = [[]] + [[m] for m in MOVES] if r["length"] > 1 else [[]]
            assert r["length"] >= 2 and not any(at_home(cube.apply(w), edges[0]) for w in shorter)


def test_your_own_moves_are_judged_and_not_ours():
    rng = random.Random(5)
    t = inspect_own.task(rng, "white", "pair", 5)
    body = {"scramble": t["scramble"], "color": "white", "edges": [e["colours"] for e in t["edges"]], "ask": [a["colours"] for a in t["ask"]]}
    best = c.post("/api/inspect/own", json={**body, "moves": ""}).json()["shortest"]
    r = c.post("/api/inspect/own", json={**body, "moves": best + " U"}).json()
    plain = c.post("/api/inspect/own", json={**body, "moves": best}).json()
    assert all(e["home"] for e in r["edges"]) and r["moves"] == len(parse_moves(best)) + 1
    turned = {"front right": "front left", "front left": "back left", "back left": "back right", "back right": "front right"}
    for a, b in zip(plain["ask"], r["ask"]):                    # U carries a piece of the top on, and leaves the others
        spot = a["at"].removeprefix("top ")
        assert b["at"] == (a["at"] if not a["at"].startswith("top") else "top " + (turned.get(spot) or {"front": "left", "left": "back", "back": "right", "right": "front"}[spot]))


def test_nonsense_is_refused():
    ok = {"scramble": "R U F", "color": "white", "moves": "R", "edges": [["W", "G"]], "ask": []}
    assert c.post("/api/inspect/own", json=ok).status_code == 200
    for bad in ({"moves": "M"}, {"edges": []}, {"edges": [["Y", "G"]]}, {"edges": "WG"}, {"edges": [[1]]}, {"ask": [["W", "Y"]]}, {"ask": [["W"]]}, {"color": "red"}, {"scramble": "x y"}):
        assert c.post("/api/inspect/own", json={**ok, **bad}).status_code == 422, bad
    assert c.get("/api/inspect/own?level=all").status_code == 422 and c.get("/api/inspect/own?n=9").status_code == 422


def test_the_next_level_is_named_only_when_this_one_goes_well():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const m = await import(web + '/inspect-own.js'), p = (s, l = 'one') => m.wordOn(l, { ...m.readPlans(''), [l]: s });
      console.log(JSON.stringify([p(''), p('1'), p('1111111100'), p('1111111000'), p('11111111'), p('1111111111', 'pair'), m.readPlans('{"one":"11x"}').one, m.readPlans('nonsense').two])); process.exit(0);""", None)
    assert got[0] == "" and got[1] == "1 of your last 1 plan right." and got[2].endswith("Ready for the next level: Two edges.")
    assert not any("Ready" in x for x in got[3:6]) and got[6:] == ["", ""]
