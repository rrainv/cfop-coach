"""The fewest moves library, its lookups, and the exercises."""
import os, random, tempfile
from collections import Counter

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import fmc as f, fmc_library as lib, fmc_tasks as tasks
from pipeline.cube import Cube

c = TestClient(main.app)
OF = {k: [x for x in lib.cases() if x["set"] == k] for k in lib.SETS}
state = lambda moves: f._cubies(f.plain(moves.split()))


def test_ids_are_unique_and_every_case_can_be_read():
    assert len(lib.by_id()) == len(lib.cases()) == 465
    for x in lib.cases():
        assert x["name"] and x["clue"].endswith(".") and x["group"] and 1 <= len(x["algs"]) <= 24
        assert "/" not in x["id"] and "'" not in x["id"] and len({a["alg"] for a in x["algs"]}) == len(x["algs"])


@pytest.mark.parametrize("kind", lib.SETS)
def test_every_alg_reaches_the_goal_of_its_case(kind):
    for x in OF[kind]:
        for a in x["algs"]:
            assert lib.is_done(kind, f._cubies([*x["setup"].split(), *a["alg"].split()])), (x["id"], a)
            assert a["length"] == len(f.cancel(a["alg"].split()))


def test_three_pieces_cover_every_cycle():
    """Turned and mirrored, the cases give all ways three pieces can change places without turning on the way round."""
    for kind, all_of_them in (("corner", 8 * 7 * 6 // 3 * 9), ("edge", 12 * 11 * 10 // 3 * 4)):
        found = {f._effect(y) for x in OF[kind] for s in lib.ALL48 for a in [lib.look(x["algs"][0]["alg"].split(), s)] for y in (a, f.undo(a))}
        assert all_of_them - len(found) == {"corner": 0, "edge": 488}[kind], len(found)


def test_every_set_of_bad_edges_is_there():
    total = set()
    for x in OF["eo"]:
        for s in lib.KEEP_FB:
            total.add(f._eo(f._cubies(lib.look(x["setup"].split(), s))[3]))
    assert len(total) == 2047
    assert all(x["moves"] == f._eo_far()[f._eo(state(x["setup"])[3])] for x in OF["eo"])
    assert Counter(len(x["marks"]) for x in OF["eo"]) == {2: 9, 4: 45, 6: 76, 8: 45, 10: 9, 12: 1}


def test_domino_and_half_turn_cases_are_all_the_near_ones():
    far, n = f._dr_far(), set()
    for x in OF["dr"]:
        s = state(x["setup"])
        assert x["moves"] == far[f._co(s[1]) * 495 + f._sl(s[2])] <= 4 and not any(s[3])
        n |= {f._co(t[1]) * 495 + f._sl(t[2]) for y in lib.KEEP_BOTH for t in [f._cubies(lib.look(x["setup"].split(), y))]}
    assert len(n) == sum(0 < d <= 4 for d in far)
    keys = set()
    for x in OF["htr"]:
        assert x["moves"] == f._htr_far()[lib._htr_key(state(x["setup"]))] <= 5
        keys |= {lib._htr_key(f._cubies(lib.look(x["setup"].split(), y))) for y in lib.KEEP_UD}
    assert len(keys) == sum(0 < d <= 5 for d in f._htr_far().values())


def test_the_last_quarter_turn_can_go_either_way():
    for kind in ("eo", "dr", "htr"):
        for x in OF[kind]:
            a = x["algs"][0]["alg"].split()
            if a[-1][1:] != "2":
                other = [*a[:-1], a[-1][0] + ("" if a[-1][1:] else "'")]
                assert lib.is_done(kind, f._cubies([*x["setup"].split(), *other])), x["id"]


def test_the_picture_shows_the_marks_where_the_pieces_are():
    net = Cube.solved().apply("z2").apply("R U F' D").net()
    at = {lib.cell((p, n)): k for p, n, k in Cube.solved().apply("z2").apply("R U F' D").stickers}
    assert all(at[face + str(i)] == k for face, row in net.items() for i, k in enumerate(row))
    for x in OF["corner"] + OF["edge"]:                             # 1 goes to 2, 2 to 3, 3 to 1
        ids = [lib.sticker(n) for n in x["cycle"]]
        for a in x["algs"]:
            e = f._effect(a["alg"].split())
            assert [e[i] for i in ids] == [ids[1], ids[2], ids[0]]


def test_looking_up_bad_edges_and_three_pieces():
    assert lib.for_edges(["UF", "RU"])[0] == {"alg": "F R' F", "length": 3} and lib.for_edges([]) == []
    for x in random.Random(1).sample(OF["eo"], 12):
        assert [a["alg"] for a in lib.for_edges(x["bad"])] == [a["alg"] for a in x["algs"]]
    for bad in (["UF"], ["UF", "UF"], ["UF", "XX"]):
        with pytest.raises(ValueError):
            lib.for_edges(bad)
    r = lib.for_cycle(["UFR", "UFL", "RDF"])
    ids = [lib.sticker(x) for x in ("UFR", "UFL", "RDF")]
    assert r[0]["length"] == 8 and f._effect(r[0]["alg"].split())[ids[2]] == ids[0]
    for wrong in (["UFR", "UFL"], ["UFR", "FUR", "UBL"], ["UFR", "UF", "UBL"], ["UFR", "UFL", "ABC"]):
        with pytest.raises(ValueError):
            lib.for_cycle(wrong)


def test_over_the_api():
    r = c.get("/api/fmc/library").json()
    assert len(r["cases"]) == 465 and r["cases"][0]["net"]["U"]
    assert c.get("/api/fmc/edges", params={"bad": "UF UR"}).json()["algs"][0]["alg"] == "F R' F"
    assert c.get("/api/fmc/edges", params={"bad": "UF"}).status_code == 422
    assert c.get("/api/fmc/cycle", params={"places": "UFR UFL RDF"}).json()["algs"][0]["length"] == 8
    assert c.get("/api/fmc/cycle", params={"places": "UFR"}).status_code == 422
    x = next(x for x in r["cases"] if x["id"] == "eo-FRiF")
    assert c.put("/api/state/fmcalg/eo-FRiF", json={"status": "learning"}).json()["status"] == "learning"
    assert c.put("/api/state/fmcalg/eo-nope", json={"status": "learning"}).status_code == 404
    assert c.post("/api/custom_alg/fmcalg/eo-FRiF", json={"alg": x["algs"][1]["alg"]}).status_code == 409
    assert c.post("/api/custom_alg/fmcalg/eo-FRiF", json={"alg": "R"}).json()["detail"] == "Some edges are still bad after that."
    assert c.post("/api/custom_alg/fmcalg/eo-FRiF", json={"alg": "R Q"}).status_code == 422
    assert c.post("/api/custom_alg/fmcalg/eo-FRiF", json={"alg": "U2 D2 F R' F"}).status_code == 422       # that moves other edges to the front
    good = "D2 F R' F L2"
    assert c.post("/api/custom_alg/fmcalg/eo-FRiF", json={"alg": good}).status_code == 200
    assert c.get("/api/fmc/states").json()["eo-FRiF"]["custom_info"][0]["alg"] == good
    assert c.request("DELETE", "/api/custom_alg/fmcalg/eo-FRiF", json={"alg": good}).json()["custom_algs"] == []
    assert c.post("/api/review", json={"stage": "fmcalg", "case_id": "dr-R", "rating": 3}).status_code == 200
    assert c.post("/api/fmc/known", json={"ids": ["dr-UR"]}).json()["dr-UR"]["status"] == "comfortable"
    assert not any(k.startswith("fmcalg") for k in c.get("/api/state").json())


# ---- exercises
@pytest.mark.parametrize("kind", tasks.KINDS)
def test_exercises_can_be_solved_and_the_best_way_is_accepted(kind):
    rng = random.Random(7)
    for _ in range(1 if kind in ("see", "groups") else 4):
        t = tasks.make(kind, rng)
        if kind == "count":
            assert len(t["bad"]) == f.describe(t["scramble"].split())["eo"]["FB"] and len(t["cells"]) == 12
            continue
        if kind in tasks.LOOKS:
            continue                                                  # see test_what_there_is_to_see
        shown = tasks.check(kind, t["scramble"], "", t)
        assert shown["best"] and not shown["ok"] and shown["moves"] is None
        for b in shown["best"]:
            r = tasks.check(kind, t["scramble"], b["alg"], t)
            assert r["ok"] and r["moves"] == b["moves"], (t, b, r)
        bad = tasks.check(kind, t["scramble"], "U U'", t)
        assert not bad["ok"] and bad["why"] and bad["best"] is None
        assert "not a move" in tasks.check(kind, t["scramble"], "Q", t)["why"]


@pytest.mark.parametrize("kind,goal", [("see", "dr"), ("groups", "htr")])
def test_what_there_is_to_see(kind, goal, monkeypatch):
    """The numbers are counted here once more, from the colours of the cube alone."""
    monkeypatch.setattr(tasks, "_hide", lambda moves, tables: " ".join(moves))        # another scramble for the same cube takes seconds
    rng, seen = random.Random(5), set()
    for _ in range(30 if kind == "groups" else 16):
        t = tasks.make(kind, rng)
        moves, right = t["scramble"].split(), t["right"]
        at = {(p, n): c for p, n, c in Cube.solved().apply(moves).stickers}
        home = {(p, n): c for p, n, c in Cube.solved().stickers}
        top, bottom = home[(0, 1, 0), (0, 1, 0)], home[(0, -1, 0), (0, -1, 0)]
        colours = lambda p: {n: c for (q, n), c in at.items() if q == p}
        corners = [p for p, n in at if sum(map(abs, p)) == 3 and n[1]]
        edges = [p for p, n in at if sum(map(abs, p)) == 2 and p[1] and n[1]]
        belongs = {frozenset(c for (q, _), c in home.items() if q == p): p for p, _ in home}
        whence = lambda p: belongs[frozenset(colours(p).values())]
        state = f.describe(moves)
        if kind == "see":
            assert state["eo"]["FB"] == 0 and not state["dr"]
            assert right["corners"] == sum(colours(p)[0, p[1], 0] not in (top, bottom) for p in corners)
            assert right["edges"] == sum(not {top, bottom} & set(colours(p).values()) for p in edges)
        else:
            assert state["dr"] and (right["enough"] == "yes") == state["htr"] == (not t["best"])
            odd = lambda p: p[0] * p[1] * p[2] > 0
            assert right["corners"] == sum(odd(whence(p)) != odd(p) for p in corners)
            assert right["edges"] == sum((whence(p)[0] == 0) != (p[0] == 0) for p in edges)
            seen.add((right["corners"] + right["edges"] > 0, right["enough"]))
        assert len(set(t["marks"])) == len(t["marks"]) == right["corners"] + right["edges"]
        assert all(right[k] in t["options"][k] for k in right)
        for b in t["best"]:
            assert f.describe([*moves, *b["alg"].split()])[goal] and len(b["alg"].split()) == b["moves"]
    if kind == "groups":
        assert seen == {(True, "no"), (False, "no"), (False, "yes")}                       # also the one that looks done and is not


def test_the_answers_to_the_looks_are_spread(monkeypatch):
    monkeypatch.setattr(tasks, "_hide", lambda moves, tables: "")
    rng = random.Random(9)
    for kind, n in (("see", 120), ("groups", 60)):
        got = [tasks.make(kind, rng)["right"] for _ in range(n)]
        most = Counter((x["corners"], x["edges"]) for x in got if x["corners"] + x["edges"]).most_common(1)[0][1]
        assert most <= .3 * n
        assert {x["corners"] for x in got} >= ({2, 3, 4, 5, 6, 7, 8} if kind == "see" else {0, 2, 4, 6})


def test_exercises_say_what_they_need():
    rng = random.Random(3)
    t = tasks.make("dr", rng)
    assert f.describe(t["scramble"].split())["eo"]["FB"] == 0
    assert f.describe(tasks.make("htr", rng)["scramble"].split())["dr"]
    t = tasks.make("three", rng)
    assert f.describe(t["scramble"].split())["left"] == "Left: 3 corners in a cycle"
    e = f._effect(tasks.check("three", t["scramble"], "", t)["best"][0]["alg"].split())
    ids = [lib.sticker(x) for x in t["places"]]
    assert e[ids[0]] == ids[1] and e[ids[1]] == ids[2]
    t = tasks.make("insert", rng)
    assert f.describe([*t["scramble"].split(), *t["skeleton"].split()])["left"] == "Left: 3 corners in a cycle"
    t = tasks.make("write", rng)
    assert f.draft(t["scramble"], t["lines"])["solution"] == t["answer"] and f.draft(t["scramble"], t["lines"])["lines"][-1]["solved"]


def test_exercises_over_the_api():
    t = c.get("/api/fmc/task", params={"kind": "insert"}).json()
    r = c.post("/api/fmc/task", json={**t, "text": ""}).json()
    assert c.post("/api/fmc/task", json={**t, "text": r["best"][0]["alg"]}).json()["ok"]
    look = c.get("/api/fmc/task", params={"kind": "see"}).json()
    assert set(look["right"]) == {"corners", "edges"} and c.post("/api/fmc/task", json={**look, "text": ""}).status_code == 422
    assert c.get("/api/fmc/task", params={"kind": "x"}).status_code == 422
    assert c.post("/api/fmc/task", json={"kind": "eo", "scramble": "hello", "text": ""}).status_code == 422
    assert c.post("/api/fmc/task", json={"kind": "insert", "scramble": "R U F", "skeleton": "Q", "text": ""}).status_code == 422
