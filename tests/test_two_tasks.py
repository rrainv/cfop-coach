"""2x2: the clue from every side, the last turn, and the exercises."""
import os, random, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import two, two_cases as tc, two_tasks as tasks
from pipeline.cube import Cube

c = TestClient(main.app)
BOTH = [x for x in tc.load()["cases"] if x["set"] in tc.SETS]                   # TCLL has its own tests


def test_every_clue_from_another_side_belongs_to_one_case_only():
    for x in BOTH:
        assert [a["turn"] for a in x["angles"]] == ["y", "y2", "y'"]
        others = [o for o in BOTH if o["set"] == x["set"] and o["shape"] == x["shape"] and o is not x]
        for a in x["angles"]:
            assert a["net"] == two._faces(two.play(x["net"], a["turn"]))
            if x["set"] == "cll":                                    # turning the top shows the same as walking around the cube
                assert tc.relations(two.net(f"{x['setup']} {a['turn'].replace('y', 'U')}")) == tc.relations(a["net"])
            assert a["clue"] == tc.clue(a["net"], [n for o in others for n in tc._twins(a["net"], o["net"])])
            said = a["clue"].count(".")
            true = {tc._say(r) for r in tc.relations(a["net"]).items() if r[1] != "next"}
            parts = [p.strip() + "." for p in a["clue"].split(".") if p.strip()]
            assert said == len(parts) and set(parts) <= true
            for o in others:                                         # no other kind of this shape fits the same words
                for n in tc._twins(a["net"], o["net"]):
                    assert not set(parts) <= {tc._say(r) for r in tc.relations(n).items() if r[1] != "next"}


def test_the_last_turn_and_the_corner_that_tells_it():
    rng, seen = random.Random(2), set()
    names = {v: k for k, v in tc.CORNER.items()}
    for x in [x for x in BOTH if x["set"] == "cll"]:
        for _ in range(3):
            t = tc.last_turn(x["id"], "", rng)
            assert two.solved(Cube.solved().apply(tc.join(t["setup"], t["alg"], t["last"])))
            assert tc.simple(t["alg"])
            seen.add(t["last"])
            piece = lambda n, at: frozenset(n[f][two._ROWS[f].index(at)] for f in at)
            start, end = two.net(t["setup"]), two.net(tc.join(t["setup"], t["alg"]))
            done = two.net(tc.join(t["setup"], t["alg"], t["last"]))
            who = piece(start, names[t["from"]])
            assert piece(end, names[t["to"]]) == who and piece(done, names[t["home"]]) == who
    assert seen == {"", "U", "U2", "U'"}


def test_your_own_alg_is_used_for_the_last_turn_when_it_fits():
    x = next(x for x in BOTH if x["set"] == "cll" and sum(tc.simple(a["alg"]) for a in x["algs"]) > 1)
    mine = [a["alg"] for a in x["algs"] if tc.simple(a["alg"])][1]
    assert tc.last_turn(x["id"], mine, random.Random(1))["alg"] == mine
    assert tc.simple(tc.last_turn(x["id"], "L U L'", random.Random(1))["alg"])


@pytest.mark.parametrize("kind", ["side", "layer"])
def test_the_shortest_ways_are_accepted_and_nothing_is_shorter(kind):
    rng = random.Random(5)
    for _ in range(4):
        t = tasks.make(kind, rng)
        best = tasks.check(kind, t["scramble"], "")["best"]
        assert best and best == sorted(best, key=lambda b: b["moves"])
        for b in best:
            r = tasks.check(kind, t["scramble"], b["alg"])
            assert r["ok"] and r["moves"] == b["moves"]
            end = two.net(f"z2 {t['scramble']} {b['alg']} {b['over']}")
            assert set(end["D"]) == {b["colour"]} and (kind == "side" or len(two.bars(end, 1)) == 4)
    assert best[0]["moves"] <= (4 if kind == "side" else 7)


def test_a_side_is_not_a_layer():
    t = "R2 U' F2 U2 R2 U' F2"
    assert tasks.check("side", t, "U")["ok"] and not tasks.check("layer", t, "U")["ok"]
    assert "around" in tasks.check("layer", t, "U")["why"] and tasks.check("side", "R U F", "U")["why"].startswith("No side")


def test_the_top_that_follows():
    rng = random.Random(6)
    for _ in range(8):
        t = tasks.make("next", rng)
        end = two.net(f"z2 {t['scramble']} {t['alg']} {t['over']}")
        assert set(end["D"]) == {t["colour"]} and two.shape(end) == t["top"] and 2 <= t["moves"] <= 4


def test_the_top_alg_leaves_the_bottom_layer_as_it_is():
    rng, seen = random.Random(8), set()
    for _ in range(60):
        t = tasks.make("flow", rng)
        before, after = two.net(t["setup"]), two.net(f"{t['setup']} {t['alg']}")
        assert two.shape(before) == t["top"] and len(set(after["U"])) == len(set(after["D"])) == 1
        assert two.bars(before, 1) == two.bars(after, 1) and two.layer(before, 1) == t["bottom"]      # the same sides, not only as many
        assert two.layers_of(two.layer(after, 0), two.layer(after, 1)) == t["end"]
        seen.add((t["bottom"], t["end"]))
    assert len({b for b, _ in seen}) == 3 and len({e for _, e in seen}) == 5


def test_cancelling_into_the_alg():
    assert tasks.merged("R U2 R' R U R' U R U2 R'") == "R U' R' U R U2 R'" and tasks.merged("R U U' R'") == ""
    rng = random.Random(9)
    for _ in range(25):
        t = tasks.make("cancel", rng)
        whole, r = f"{t['first']} {t['alg']}", tasks.check("cancel", t["setup"], "")
        start = two.net(t["setup"])
        assert tc.which(two.net(f"{t['setup']} {t['first']}")) == t["case"]
        assert r["best"][0]["moves"] < t["moves"] == len(whole.split())
        assert not tasks.check("cancel", t["setup"], whole)["ok"] and tasks.check("cancel", t["setup"], r["best"][0]["alg"])["ok"]
        assert "does not solve" in tasks.check("cancel", t["setup"], "R")["why"]
        assert len(set(start["D"])) > 1


def test_over_the_api():
    t = c.get("/api/two/task", params={"kind": "cancel"}).json()
    r = c.post("/api/two/task", json={"kind": "cancel", "scramble": t["setup"], "text": ""}).json()
    assert c.post("/api/two/task", json={"kind": "cancel", "scramble": t["setup"], "text": r["best"][0]["alg"]}).json()["ok"]
    t = c.get("/api/two/task", params={"kind": "side"}).json()
    r = c.post("/api/two/task", json={**t, "text": ""}).json()
    assert c.post("/api/two/task", json={**t, "text": r["best"][0]["alg"]}).json()["ok"]
    assert c.get("/api/two/task", params={"kind": "next"}).json()["top"]
    assert c.get("/api/two/task", params={"kind": "turn", "case": "cll-sune-1"}).json()["from"]
    assert c.get("/api/two/task", params={"kind": "turn", "case": "eg1-sune-1"}).status_code == 404
    assert c.get("/api/two/task", params={"kind": "x"}).status_code == 422
    assert c.post("/api/two/task", json={"kind": "side", "scramble": "M U", "text": ""}).status_code == 422
    assert c.post("/api/two/task", json={"kind": "side", "scramble": "R U", "text": "Rw"}).status_code == 422
    r = c.post("/api/two/task", json={"kind": "side", "scramble": "R U", "text": "hello"})
    assert r.status_code == 422 and "cannot read" in r.json()["detail"]


def test_the_page_does_not_write_over_what_a_task_brings():
    """`over` is the turn of the whole cube that a "Which top comes" task needs; the page once put its allowance there."""
    import re
    from pathlib import Path
    from pipeline import skewb_tasks
    web = Path(__file__).parent.parent / "web"
    for event, kinds in (("two", tasks.KINDS), ("skewb", skewb_tasks.KINDS)):
        code = (web / f"{event}-tasks.js").read_text("utf-8")
        added = set(re.findall(r"\{ \.\.\.t, (\w+) \}", code))
        assert added, event
        for kind in kinds:
            r = c.get(f"/api/{event}/task", params={"kind": kind})
            assert r.status_code == 200 or kind == "turn", (event, kind)          # "turn" needs a case you know
            assert r.status_code != 200 or not added & set(r.json()), (event, kind)
