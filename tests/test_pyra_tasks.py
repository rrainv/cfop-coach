"""Pyraminx exercises, and everything the app serves for the event."""
import random

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import main
from pipeline import pyra
from pipeline import pyra_cases as pc
from pipeline import pyra_tasks as pt

c = TestClient(main.app)


def test_short_starts_are_checked():
    rng = random.Random(1)
    for kind in pt.FIND:
        t = pt.make(kind, rng)
        best = pt.check(kind, t["scramble"], "")["best"]
        assert best and best == sorted(best, key=lambda b: b["moves"]) and all(b["colour"] in "GRBY" for b in best)
        for b in best:
            r = pt.check(kind, t["scramble"], b["alg"] or "U U'")
            assert r["ok"]
        bad = pt.check(kind, "R U' L B' R' U L' B", "U")
        assert not bad["ok"] and bad["why"]


def test_where_the_last_edge_goes():
    rng = random.Random(2)
    seen = set()
    for _ in range(25):
        t = pt.make("next", rng)
        end = pyra.after(t["net"], t["alg"])
        assert pyra.has(end, "v") and t["answer"] in ("done", "flipped", "top")
        assert (t["answer"] == "done") == any(True for x in pyra.done(end, "layer")) or t["answer"] != "done"
        assert len(t["edge"].split(" and ")) == 2
        seen.add(t["answer"])
    assert "top" in seen


def test_no_start_ends_with_a_turn_that_adds_nothing():
    for i in range(12):
        n = pyra.net(pyra.scramble(random.Random(i)))
        for kind in ("v", "top"):
            for w in pyra.starts(n, kind):
                before = pyra.after(n, " ".join(w["alg"].split()[:-1]))
                assert not w["alg"] or w["corner"] not in [c for c, _ in pyra.done(before, kind)], w


def test_the_top_corner_tells_the_last_turn():
    rng = random.Random(3)
    n = {"": 0, "U": 1, "U'": 2}
    for case in pc.load()["cases"]:
        if case["set"] in ("l3e", "l4e"):
            for a in case["algs"][:3]:
                t = pt.last_turn(case["id"], a["alg"], rng)
                assert (n[t["off"]] + n[t["sum"]] + n[t["last"]]) % 3 == 0, t
                assert pyra.solved(pyra.play(pc.join(t["setup"], t["alg"], t["last"])))


def test_the_library_and_the_states():
    lib = c.get("/api/pyra/cases").json()
    assert len(lib["cases"]) == 83 + 94 + 144
    r = c.put("/api/state/pyra/l4e-sledge", json={"status": "learning"})
    assert r.status_code == 200 and c.get("/api/pyra/states").json()["l4e-sledge"]["status"] == "learning"
    assert c.post("/api/pyra/known", json={"ids": ["l3e-sune", "l4e-hedge"]}).json()["l3e-sune"]["status"] == "comfortable"
    assert c.post("/api/pyra/known", json={"ids": ["nothing"]}).status_code == 404
    assert c.post("/api/review", json={"stage": "pyra", "case_id": "l4e-sledge", "rating": 3}).json()["reps"] >= 1


def test_own_algs():
    url = "/api/custom_alg/pyra/l4e-sledge"
    r = c.post(url, json={"alg": "(R' L R L')"})
    assert r.status_code == 200 and r.json()["alg"] == "R' L R L'"
    st = c.get("/api/pyra/states").json()["l4e-sledge"]
    assert st["custom_info"][0]["moves"] == 4
    assert c.post(url, json={"alg": "R U R'"}).status_code == 422 and c.post(url, json={"alg": "F R"}).status_code == 422
    r = c.request("DELETE", url, json={"alg": "R' L R L'"})
    assert r.status_code == 200 and r.json()["custom_algs"] == []


def test_drill_task_solve_and_scramble():
    assert c.get("/api/pyra/drill?case=l4e-sledge").json()["scramble"] and c.get("/api/pyra/drill?case=x").status_code == 404
    for k in pt.KINDS:
        assert c.get(f"/api/pyra/task?kind={k}&case=l4e-sledge").status_code == 200
    assert c.get("/api/pyra/task?kind=x").status_code == 422 and c.get("/api/pyra/task?kind=turn&case=turn-1").status_code == 404
    s = c.get("/api/scramble?event=pyra").json()
    assert s["random_state"] and len([m for m in s["scramble"].split() if m[0].isupper()]) == 11
    r = c.post("/api/pyra/solve", json={"scramble": s["scramble"]}).json()
    assert r["solutions"] and pyra.solved(pyra.play(f"{s['scramble']} {r['solutions'][0]} {r['tips']}")) and set(r["ways"]) == {"v", "layer", "top"}
    again = c.post("/api/pyra/solve", json={"faces": r["net"]}).json()
    assert again["moves"] == r["moves"] and again["start"]
    assert c.post("/api/pyra/solve", json={"scramble": "R F"}).status_code == 422 and c.post("/api/pyra/solve", json={}).status_code == 422
    n = pyra.net("R U")
    assert c.post("/api/pyra/solve", json={"faces": {**n, "F": "Y" * 9}}).status_code == 422
    end = c.post("/api/pyra/solve", json={"scramble": pc.by_id()["l4e-sledge"]["setup"]}).json()
    assert end["cases"][0]["case"] == "l4e-sledge" and end["cases"][0]["bottom"] == "yellow" and end["cases"][0]["front"] == "green"
    assert c.post("/api/pyra/task", json={"kind": "v", "scramble": "R U' L", "text": ""}).json()["best"]


def test_overview_and_times():
    assert "pyra" in [e["event"] for e in c.get("/api/events/overview").json()]
    from app.cstimer import SCR_EVENT
    assert SCR_EVENT["pyrso"] == "pyra"


def test_the_starts_name_the_case_they_leave():
    """Together, a V and the alg of the case it names solve the puzzle."""
    rng, named = random.Random(8), 0
    for _ in range(6):
        net = pyra.net(" ".join(m for m in pyra.scramble(rng).split() if m[0].isupper()))
        for kind, sets in {"v": ("l4e", "l3e"), "layer": ("l3e",), "top": ("turn", "base")}.items():
            for w in pt.ways(net)[kind]:
                assert w["case"] is None or pc.by_id()[w["case"]]["set"] in sets
                named += w["case"] is not None
                if kind == "v" and w["case"]:
                    end = pyra.after(net, w["alg"])
                    c = next(x for x in pc.which(end) if x["case"] == w["case"])
                    held = pc.held(end, c["corner"], next(e for k, e in pyra.done(end, "v") if k == c["corner"]))
                    assert pyra.solved(pyra.play(" ".join(filter(None, (c["turn"], c["alg"], c["last"]))), pyra.state(held)))
    assert named > 40
