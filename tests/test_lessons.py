"""F2L lessons: every grouping and every "make the pair / insert it" split is checked against the simulator."""
import pytest

from pipeline import lessons
from pipeline.cube import Cube, parse_moves
from pipeline.scrambles import dataset

F2L = {c["id"]: c for c in dataset()["stages"]["f2l"]}


def test_every_case_belongs_to_exactly_one_lesson():
    ids = [i for l in lessons.LESSONS for i in lessons.cases_of(l["id"])]
    assert sorted(ids, key=int) == sorted(map(str, F2L), key=int)
    assert len(lessons.LESSONS) == 7


@pytest.mark.parametrize("lesson,corner_layer,edge_layer,white", [
    ("basic", "top", "top", "side"), ("side-apart", "top", "top", "side"), ("side-touching", "top", "top", "side"),
    ("white-up", "top", "top", "up"), ("corner-in", "slot", "top", None), ("edge-in", "top", "slot", None),
    ("both-in", "slot", "slot", None)])
def test_each_lesson_describes_what_its_cases_really_look_like(lesson, corner_layer, edge_layer, white):
    for i in lessons.cases_of(lesson):
        s = lessons.situation(F2L[int(i)]["setup"] if int(i) in F2L else F2L[i]["setup"])
        assert (s["corner"], s["edge"]) == (corner_layer, edge_layer), i
        if white:
            assert s["white"] == white, i


def test_touching_lessons_really_touch():
    assert all(lessons.situation(F2L[int(i)]["setup"])["touching"] for i in lessons.cases_of("side-touching"))
    assert not any(lessons.situation(F2L[int(i)]["setup"])["touching"] for i in lessons.cases_of("side-apart"))


def test_split_puts_the_join_where_the_simulator_finds_it():
    case = F2L[4]                                       # R U R': the first R already brings the pieces together; U R' puts them away
    assert lessons.split(case["setup"], "R U R'") == {"pair": "R", "insert": "U R'"}


@pytest.mark.parametrize("cid", list(F2L))
def test_every_catalogue_alg_splits_into_two_parts_that_add_up(cid):
    case = F2L[cid]
    for a in case["algs"]:
        if a["slot_rot"] != 0:
            continue
        parts = lessons.split(case["setup"], a["alg"], a.get("pre_auf", ""))
        assert parse_moves(f"{parts['pair']} {parts['insert']}") == parse_moves(a["alg"])
        assert parts["insert"], (cid, a["alg"])


def test_an_alg_that_does_not_solve_the_case_has_no_split():
    assert lessons.split(F2L[1]["setup"], "R U2") is None


# ---- API ----
import os
import tempfile

os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))


def client():
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


def test_the_algorithm_shown_after_a_pair_attempt_really_solves_that_scramble():
    c = client()
    for item in c.get("/api/lessons/side-apart/practice").json() * 3:
        done = lessons.split(item["scramble"], item["alg"]) is not None or any(
            lessons.split(item["scramble"], item["alg"], u) is not None for u in ("U", "U2", "U'"))
        assert done, (item["case_id"], item["scramble"], item["alg"])


def test_lesson_progress_follows_the_latest_attempt():
    c = client()
    say = lambda cid, ok, ms: c.post("/api/coach/attempt", json={"skill": "f2l", "case_id": cid, "time_ms": ms, "ok": ok, "source": "lesson"})
    say("1", False, 2000), say("2", True, 60000), say("3", True, 500)
    l = c.get("/api/lessons/basic").json()
    assert l["cases"] == {"1": "missed", "2": "done", "3": "fast", "4": "new"} and l["done"] == 2 and l["total"] == 4
    assert [s["case_id"] for s in l["steps"]] == ["1", "2", "3", "4"] and all(s["insert"] for s in l["steps"])
    assert [i["case_id"] for i in c.get("/api/lessons/basic/practice").json()] == ["1", "4", "2", "3"]
    assert c.get("/api/lessons").json()["next"] == "basic"
    assert c.get("/api/lessons/nope").status_code == 404 and c.get("/api/lessons/nope/practice").status_code == 404
