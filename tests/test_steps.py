"""Step times: what is stored with a solve, and what the statistics make of it."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main, steps
from tests.test_player import node, pytestmark  # noqa: F401

c = TestClient(main.app)


def row(kind, *splits, penalty=""):
    return {"time_ms": sum(splits), "penalty": penalty, "splits": list(splits), "kind": kind}


def by_name(rows):
    return {s["name"]: s for s in rows}


def test_usual_quick_slow_and_share():
    a = steps.analyse([row("cfop", 2000, 8000 + 1000 * i, 3000, 2000) for i in range(5)])
    f2l = by_name(a["steps"])["F2L"]
    assert (f2l["usual"], f2l["quick"], f2l["slow"], f2l["best"]) == (10000, 9000, 11000, 8000)
    assert sum(s["share"] for s in a["steps"]) == pytest.approx(1)
    assert a["count"] == 5 and a["best_total"] == 2000 + 8000 + 3000 + 2000


def test_a_step_pressed_away_is_a_skip_and_does_not_drag_the_times_down():
    a = steps.analyse([row("cfop", 2000, 8000, 3000, 2000)] * 4 + [row("cfop", 2000, 8000, 90, 2000)])
    oll = by_name(a["steps"])["OLL"]
    assert oll["usual"] == oll["best"] == 3000 and oll["skips"] == 1 and oll["n"] == 4


def test_every_pair_counts_towards_f2l_and_gets_its_own_rows():
    a = steps.analyse([row("pairs", 2000, 3000, 2500, 2000, 1500, 3000, 2000), row("cfop", 2000, 9000, 3000, 2000)])
    assert [s["name"] for s in a["steps"]] == ["Cross", "F2L", "OLL", "PLL"]
    assert by_name(a["steps"])["F2L"]["usual"] == 9000 and [p["usual"] for p in a["pairs"]] == [3000, 2500, 2000, 1500]
    assert a["usual"] == {"pairs": [2000, 3000, 2500, 2000, 1500, 3000, 2000], "cfop": [2000, 9000, 3000, 2000]}


def test_halves_are_used_only_when_nothing_finer_is_there():
    halves = row("halves", 11000, 5000)
    assert [s["name"] for s in steps.analyse([halves])["steps"]] == ["Cross and F2L", "Last layer"]
    assert [s["name"] for s in steps.analyse([halves, row("cfop", 2000, 9000, 3000, 2000)])["steps"]] == ["Cross", "F2L", "OLL", "PLL"]


def test_dnfs_and_plain_solves_are_left_out():
    a = steps.analyse([row("cfop", 1, 1, 1, 1, penalty="DNF"), {"time_ms": 9000, "penalty": "", "splits": [], "kind": None}])
    assert a["count"] == 0 and a["steps"] == []


def test_change_compares_the_last_twelve_with_the_twelve_before():
    old, new = [row("cfop", 3000, 9000, 3000, 2000)] * 12, [row("cfop", 2500, 9000, 3000, 2000)] * 12
    assert by_name(steps.analyse(old + new)["steps"])["Cross"]["change"] == -500
    assert by_name(steps.analyse(old + new[:5])["steps"])["Cross"]["change"] is None


def test_the_step_that_costs_most_when_it_goes_wrong_needs_twelve_solves():
    rows = [row("cfop", 2000, 8000 + 500 * (i % 5), 3000, 2000) for i in range(12)]
    assert steps.analyse(rows)["varies"] == "F2L" and steps.analyse(rows[:11])["varies"] is None
    assert steps.analyse([row("cfop", 2000, 8000, 3000, 2000)] * 12)["varies"] is None          # nothing varies


def add(session, **more):
    return c.post("/api/solves", json={"event": "3x3", "session": session, "scramble": "R U", "time_ms": 15000,
                                       "splits": [2000, 8000, 3000, 2000], "extra": {"steps": "cfop"}, **more})


def test_the_app_stores_steps_per_session_and_only_when_they_add_up():
    assert add("steps").status_code == 200
    assert c.get("/api/solves/steps", params={"event": "3x3", "session": "steps"}).json()["count"] == 1
    assert c.get("/api/solves/steps", params={"event": "3x3", "session": "other"}).json()["count"] == 0
    for bad in ({"splits": [2000, 8000]}, {"splits": [2000, 8000, 3000, 9000]}, {"splits": [-1000, 11000, 3000, 2000]},
                {"extra": {"steps": "nope"}}, {"splits": ["a", 1, 2, 3]}):
        assert add("steps", **bad).status_code == 422, bad


def test_wrong_steps_can_be_taken_off_without_touching_the_time_or_the_penalty():
    sid = add("fix", penalty="+2").json()["id"]
    assert c.patch(f"/api/solves/{sid}", json={"splits": []}).status_code == 200
    s = c.get("/api/solves", params={"event": "3x3", "session": "fix"}).json()["solves"][0]
    assert (s["splits"], s["penalty"], s["time_ms"]) == ([], "+2", 15000) and "steps" not in s["extra"]
    assert c.patch(f"/api/solves/{sid}", json={"splits": [1, 2]}).status_code == 422       # only taking them off
    assert c.patch(f"/api/solves/{sid}", json={"penalty": ""}).status_code == 200
    assert c.get("/api/solves", params={"event": "3x3", "session": "fix"}).json()["solves"][0]["penalty"] == ""


def test_the_page_and_the_server_mean_the_same_steps():
    kinds = node("const s = await import(web + '/steps.js'); console.log(JSON.stringify(s.STEPS))", None)
    assert {k: v["names"] for k, v in kinds.items()} == steps.KINDS
