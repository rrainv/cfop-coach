"""The exercises and the case finder of the 4x4 to 7x7."""
import os, random, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app.main import app
from pipeline import big_cases as bc
from pipeline import big_tasks as bt
from pipeline import nxn

c = TestClient(app)
KINDS = [(e, k) for e, ks in bt.KINDS.items() for k in ks]


@pytest.mark.parametrize("event,kind", KINDS)
def test_an_exercise_is_what_it_says(event, kind):
    n, rng = bc.EVENTS[event], random.Random(5)
    for _ in range(4):
        t = bt.make(event, kind, rng)
        s = nxn.play(t["setup"], n)
        if kind == "parity":
            assert nxn.reduced(s, n)
            if t["stage"] == "oll":
                f = nxn.faces(s)["U"]
                assert t["up"] == sum(f[i] == "Y" for i in (1, n, 2 * n - 1, n * n - 2))
                assert (t["up"] % 2 == 1) == (t["answer"] == "yes")
        elif kind == "edge":
            assert nxn.centres_done(s, n) and nxn.edges_done(s, n) < 12
        elif kind == "last":
            assert nxn.centres_done(s, n) and nxn.edges_done(s, n) == 8 and len(t["setup"].split()) <= 110
        else:
            assert not nxn.centres_done(s, n)


@pytest.mark.parametrize("event,kind", [x for x in KINDS if x[1] in bt.TYPED])
def test_short_ways_pass_the_check_and_nothing_is_no_answer(event, kind):
    n, rng = bc.EVENTS[event], random.Random(6)
    t = bt.make(event, kind, rng)
    best = bt.check(event, kind, t["setup"], "")["best"]
    for b in best:
        r = bt.check(event, kind, t["setup"], b["alg"])
        assert r["ok"] and r["moves"] == b["moves"], b
    assert best if kind == "last" else kind == "edge" or bool(best) == (n == 4)
    assert not bt.check(event, kind, t["setup"], "U U'")["ok"]


@pytest.mark.parametrize("event", list(bc.EVENTS))
def test_the_finder_solves_the_centres_you_tap(event):
    n, m, rng = bc.EVENTS[event], bc.EVENTS[event] - 2, random.Random(7)
    grid = lambda s, f, col: [r * m + k for r in range(m) for k in range(m) if nxn.faces(s)[f][(r + 1) * n + k + 1] == col]
    for case in [x for x in bc.load()[event] if x["set"] == "centres"]:
        s = nxn.play(case["setup"] + rng.choice(("", " U", " F2", " U' F")), n)
        r = bt.find_centres(n, grid(s, "F", "Y"), grid(s, "U", "G"))
        assert any(x["case"] == case["id"] for x in r["cases"]), case["id"]
        for x in [*r["cases"], *([r["way"]] if r["way"] else [])]:
            assert nxn.centres_done(nxn.play(f"{x.get('turn', '')} {x['alg']}".strip(), n, r["state"]), n)


def test_the_finder_never_leaves_the_two_centres_swapped():
    from itertools import combinations
    for k in range(1, 5):
        for a in combinations(range(4), k):
            for b in combinations(range(4), k):
                r = bt.find_centres(4, list(a), list(b))
                for x in [*r["cases"], r["way"]]:
                    f = nxn.faces(nxn.play(f"{x.get('turn', '')} {x['alg']}".strip(), 4, r["state"]))
                    assert {f["U"][i] for i in (5, 6, 9, 10)} == {"Y"} and {f["F"][i] for i in (5, 6, 9, 10)} == {"G"}, (a, b, x)


def test_strange_input_is_refused_quickly():
    import time
    start = time.time()
    for text in ("1" * 40000, "9" * 5000 + "R", "R " * 200000, "9" * 1500 + "R"):
        assert c.post("/api/four/task", json={"kind": "edge", "setup": "R", "text": text}).status_code == 422
        assert c.post("/api/custom_alg/four/centres-all-four", json={"alg": text}).status_code == 422
    raw = '{"what":"centres","front":[Infinity],"top":[1]}'
    assert c.post("/api/four/find", content=raw, headers={"content-type": "application/json"}).status_code == 422
    assert c.post("/api/four/known", json={"ids": 5}).status_code == 422
    assert time.time() - start < 3


@pytest.mark.parametrize("n", (5, 7))
def test_the_finder_solves_the_edges_you_tap(n):
    got = set()
    looks = ("YG", "GY", "YB", "BY")
    for a, b, d, e in ((a, b, d, e) for a in looks for b in looks for d in looks for e in looks):
        if sum("G" in x for x in (a, b, d, e)) != 2:
            continue
        side = lambda l, mid, r: [l, l, mid, r, r] if n == 7 else [l, mid, r]
        try:
            r = bt.find_edges(n, side(a, "YG", b), side(d, "YB", e))
        except nxn.Problem:
            continue
        for x in r["cases"]:
            got.add(x["case"])
            assert nxn.edges_done(nxn.play(f"{x['hold']} {x['turn']} {x['alg']}", n, r["state"]), n) == 12
        assert r["cases"] or r["done"]
    assert len(got) == 13


def test_the_finder_names_the_last_layer():
    row = lambda s: "".join(nxn.faces(s)[f][k] for f in "FRBL" for k in (0, 1, 3))
    for case in [x for x in bc.load()["four"] if x["set"] == "pll"]:
        for turn in ("", "U", "U'", "U2"):
            r = bt.find_top(4, row(nxn.play(f"{case['setup']} {turn}".strip(), 4)))
            assert r["case"] == case["id"]
            a = case["algs"][0]
            end = nxn.play(f"{case['setup']} {turn} {r['turn']} {a['alg']}", 4)
            assert any(nxn.is_solved(nxn.play(u, 4, end) if u else end) for u in ("", "U", "U'", "U2")), (case["id"], turn)
    r = bt.find_top(4, row(nxn.play("R U R' U' R' F R2 U' R' U' R U R' F'", 4)))
    assert r["case"] is None and r["name"] == "T" and bt.find_top(4, row(nxn.play("U", 4))) is None


@pytest.mark.parametrize("event,n", list(bc.EVENTS.items()))
def test_the_pages_get_what_they_need(event, n):
    cases = c.get(f"/api/{event}/cases").json()
    assert len(cases["cases"] if isinstance(cases, dict) else cases) == len(bc.load()[event])
    assert c.get(f"/api/{event}/states").status_code == 200
    r = c.get(f"/api/scramble?event={n}x{n}").json()
    assert r["random_moves"] and len(r["scramble"].split()) == nxn.MOVES[n]
    first = bc.load()[event][0]["id"]
    assert c.get(f"/api/{event}/drill?case={first}").status_code == 200 and c.get(f"/api/{event}/drill?case=nothing").status_code == 404
    assert c.post("/api/review", json={"stage": event, "case_id": first, "rating": 3}).status_code == 200
    assert c.get(f"/api/{event}/states").json()[first]["status"] != "unseen"
    assert c.post(f"/api/{event}/known", json={"ids": [first]}).json()[first]["status"]
    assert c.post(f"/api/{event}/task", json={"kind": "first", "setup": "R", "text": "nonsense"}).status_code == 422
    assert c.post(f"/api/{event}/find", json={"what": "centres", "front": [0], "top": []}).status_code == 422
    solve = c.post("/api/solves", json={"event": f"{n}x{n}", "session": "main", "scramble": r["scramble"], "time_ms": 60000, "penalty": "", "splits": [], "extra": {}})
    assert solve.status_code == 200, solve.text
