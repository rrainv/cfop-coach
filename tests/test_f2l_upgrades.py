"""Better F2L: algs are only recommended over solving by hand when the simulator can show what they save."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from fastapi.testclient import TestClient

from app import main, upgrades
from pipeline import byhand
from pipeline.cube import Cube, parse_moves

F2L = main.DATA["stages"]["f2l"]
c = TestClient(main.app)


def rows(data):
    return [r for g in data["groups"] for r in g["cases"]]


def solves(case, moves):
    return Cube.solved().apply(case["slots"]["FR"]["setup"]).apply(moves).normalised().f2l_solved()


def test_solving_by_hand_works_for_every_case_and_uses_only_takeouts_and_inserts():
    for case in F2L:
        h = byhand.solve(case["slots"]["FR"]["setup"])
        assert solves(case, h["alg"]), (case["id"], h)
        toks = parse_moves(h["alg"])
        assert {t[0] for t in toks} <= set("RUy") and h["moves"] + h["rotations"] == len(toks)
        assert h["steps"] <= 3, case["id"]


def test_every_recommended_alg_solves_the_picture_and_saves_something():
    data = c.get("/api/f2l/upgrades").json()
    assert rows(data) and {r["case_id"] for r in rows(data)}.isdisjoint(h["case_id"] for h in data["by_hand"])
    assert len(rows(data)) + len(data["by_hand"]) == 41
    for r in rows(data):
        case = main.CASES["f2l:" + r["case_id"]]
        assert solves(case, f"{r['turn']} {r['alg']}".strip()), r
        assert r["saves"]["turns"] > 0 or r["saves"]["moves"] > 0, r
    # the one everybody solves by pulling the edge out, although a sledgehammer does it without turning the cube
    r = next(r for r in rows(data) if r["case_id"] == "31")
    assert r["alg"] == "U' R' F R F' R U' R'" and r["saves"]["turns"] == 1


def test_moves_you_avoid_are_not_recommended():
    c.put("/api/prefs", json={"f2lWide": "0", "f2lSlices": "0"})
    try:
        data = c.get("/api/f2l/upgrades").json()
        assert rows(data) and not any(t[0] in "rlfbudMSE" for r in rows(data) for t in r["alg"].split())
        assert len(rows(data)) + len(data["by_hand"]) == 41
    finally:
        c.put("/api/prefs", json={"f2lWide": None, "f2lSlices": None})


def test_what_you_know_moves_out_of_the_way_and_slow_cases_come_first():
    group = max(c.get("/api/f2l/upgrades").json()["groups"], key=lambda g: len(g["cases"]))
    first, last = group["cases"][0]["case_id"], group["cases"][-1]["case_id"]
    c.post("/api/coach/attempt", json={"skill": "f2l", "case_id": last, "time_ms": 9000, "ok": True, "source": "lesson"})
    c.put(f"/api/state/f2l/{first}", json={"status": "comfortable"})
    try:
        now = next(g for g in c.get("/api/f2l/upgrades").json()["groups"] if g["id"] == group["id"])
        assert now["cases"][0]["case_id"] == last and now["cases"][0]["seconds"] == 9.0
        assert now["cases"][-1]["case_id"] == first and now["known"] == 1
    finally:
        c.put(f"/api/state/f2l/{first}", json={"status": "unseen"})


def test_the_alg_you_chose_is_the_one_shown_when_you_practise():
    mine = "R U' R' U y' R' U R"                                   # F2L 31, another alg than the usual one
    assert mine in {a["alg"] for a in main.CASES["f2l:31"]["algs"]}
    c.put("/api/prefs", json={"f2lAlg:31:FR": mine})
    try:
        item = next(i for i in c.get("/api/lessons/edge-in/practice").json() if i["case_id"] == "31")
        step = next(s for s in c.get("/api/lessons/edge-in").json()["steps"] if s["case_id"] == "31")
        assert item["alg"] == mine and step["alg"] == mine
    finally:
        c.put("/api/prefs", json={"f2lAlg:31:FR": None})


def test_a_technique_can_be_practised_on_the_cube_with_its_own_algs():
    items = c.get("/api/f2l/upgrades/sledge/practice").json()
    want = {r["case_id"]: r["alg"] for g in c.get("/api/f2l/upgrades").json()["groups"] if g["id"] == "sledge" for r in g["cases"]}
    assert {i["case_id"]: i["alg"] for i in items} == want and all(i["scramble"] and i["skill"] == "f2l" for i in items)
    assert c.get("/api/f2l/upgrades/nope/practice").status_code == 404
