"""The summary of some weeks of practice on Statistics, and the sentences made of it."""
import json
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import main
from tests.test_player import node, pytestmark as needs_node  # noqa: F401

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        for t in ("solves", "review_log", "rounds", "drills", "tries", "milestones"):
            main.con.execute(f"DELETE FROM {t}")
    yield


def ago(days):
    return (main._now() - timedelta(days=days)).isoformat()


def solve(ms, days, event="3x3", session="main", penalty="", splits=(), extra=None):
    with main.con:
        main.con.execute("INSERT INTO solves(event,session,time_ms,penalty,splits,extra,ts) VALUES(?,?,?,?,?,?,?)",
                         (event, session, ms, penalty, json.dumps(list(splits)), json.dumps(extra or {}), ago(days)))


def get(weeks=4):
    r = c.get("/api/summary", params={"weeks": weeks})
    assert r.status_code == 200
    return r.json()


def test_only_real_practice_of_the_chosen_weeks_counts():
    for ms in (20000, 21000, 22000, 23000, 24000):
        solve(ms, 3)
    solve(30000, 2, penalty="DNF")
    solve(5000, 2, session="warm-up")
    solve(5000, 2, session="on-screen cube")
    for ms in (30000, 31000, 32000, 33000, 34000):
        solve(ms, 40)
    solve(9000, 200)
    x = get()
    assert [e["event"] for e in x["events"]] == ["3x3"]
    e = x["events"][0]
    assert (e["solves"], e["done"], e["median"], e["best"], e["ao5"], e["before"]) == (6, 5, 22000, 20000, 22000, 32000)
    assert x["of"] == 28 and x["days"] == 2
    assert get(1)["events"][0]["before"] is None and get(12)["events"][0]["solves"] == 11


def test_an_average_never_mixes_two_sessions():
    for i in range(6):
        solve(10000 + i, 1, session="a" if i % 2 else "b")
    e = get()["events"][0]
    assert e["ao5"] is None and e["median"] is not None


def test_few_solves_say_nothing_and_points_are_no_times():
    solve(20000, 1)
    solve(3_000_000, 1, event="mbld")
    events = {e["event"]: e for e in get()["events"]}
    assert events["3x3"]["median"] is None and events["3x3"]["best"] == 20000
    assert events["mbld"]["solves"] == 1 and "best" not in events["mbld"]


def test_cases_learned_and_missed():
    with main.con:
        for stage, i, days in (("oll", "27", 2), ("two", "cll-u-2", 3), ("pll", "T", 50)):
            main.con.execute("INSERT INTO milestones(stage,case_id,ts) VALUES(?,?,?)", (stage, i, ago(days)))
        for i, rating in (("33", 1), ("33", 1), ("45", 1), ("21", 3)):
            main.con.execute("INSERT INTO review_log(stage,case_id,rating,ts) VALUES('oll',?,?,?)", (i, rating, ago(1)))
    x = get()
    assert x["learned"] == ["oll:27"] and x["elsewhere"] == {"two": 1}
    assert x["missed"] == [["oll:33", 2], ["oll:45", 1]] and x["reviews"] == 4


def test_the_steps_of_the_3x3():
    for i in range(6):
        solve(20000, 1, splits=[3000, 10000, 3000, 4000], extra={"steps": "cfop"})
    assert [(s["name"], s["usual"]) for s in get()["steps"]] == [("Cross", 3000), ("F2L", 10000), ("OLL", 3000), ("PLL", 4000)]


def test_the_steps_use_every_solve_of_the_weeks():
    for _ in range(150):
        solve(20000, 60, splits=[8000, 6000, 3000, 3000], extra={"steps": "cfop"})
    for _ in range(100):
        solve(12000, 1, splits=[2000, 5000, 2000, 3000], extra={"steps": "cfop"})
    assert get(12)["steps"][0]["usual"] == 8000 and get(4)["steps"][0]["usual"] == 2000


def test_different_relays_are_only_counted():
    for i in range(6):
        solve(25000, 1, event="relay", session="2x2 + 3x3")
        solve(400000, 1, event="relay", session="2x2 to 7x7")
    e = get()["events"][0]
    assert e["solves"] == 12 and "median" not in e and e["before"] is None


def test_a_case_of_another_event_counts_as_learned_when_you_learn_it():
    case = next(iter(main.two_cases.by_id()))
    with main.con:
        main.con.execute("DELETE FROM case_state WHERE stage='two'")
    for status in ("learning", "comfortable"):
        assert c.put(f"/api/state/two/{case}", json={"status": status}).status_code == 200
    assert get()["elsewhere"] == {"two": 1} and c.get("/api/progress").json()["week"]["elsewhere"] == {"two": 1}
    assert c.get("/api/progress").json()["pace"] is None                       # the pace is that of the 3x3


@pytest.mark.parametrize("weeks", [0, 2, 53, "x"])
def test_other_spans_are_refused(weeks):
    assert c.get("/api/summary", params={"weeks": weeks}).status_code == 422


def test_nothing_done():
    x = get()
    assert x["days"] == 0 and x["events"] == [] and x["learned"] == []


@needs_node
def test_the_sentences():
    x = {"days": 3, "of": 28, "minutes": 150, "reviews": 1, "steps": [{"name": "Cross", "usual": 3000}], "learned": ["oll:27"], "elsewhere": {"two": 2}, "missed": [["pll:ja", 2]],
         "events": [{"event": "3x3", "solves": 6, "done": 5, "median": 22000, "best": 20000, "ao5": 21000, "before": 23000}, {"event": "fmc", "solves": 1, "before": None}]}
    got = node("const { sentences } = await import(`${web}/summary-rules.js`); const sec = ms => (ms / 1000).toFixed(2);"
               "const w = { fmt: sec, single: sec, timed: e => e === 'fmc' ? 'Fewest moves' : e, event: e => e === 'two' ? '2x2' : null, key: k => k.toUpperCase().replace(':', ' ') };"
               "console.log(JSON.stringify([sentences(data, w), sentences({ ...data, days: 0 }, w)]))", x)
    text = [" ".join(p) for p in got[0]]
    assert text[0] == "Practised on 3 days of 28, about 3 hours. 1 review of cases."
    assert text[1] == "3x3: 6 solves. 1 DNF. Usual time: 22.00. In the 4 weeks before: 23.00. Best single: 20.00. Best average of 5: 21.00."
    assert text[2] == "Fewest moves: 1 solve." and "Cross: 3.00." in text[3] and text[4] == "Learned on the 3x3: OLL 27."
    assert text[5:] == ["Learned, 2x2: 2 cases.", "Missed most often: PLL JA (2)."]
    assert got[1] == [["Nothing logged in this time."]]
