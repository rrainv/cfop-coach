"""Relays in the timer, and warm-up solves that count in no average or record."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main, skills_api
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        main.con.execute("DELETE FROM solves")


def add(event, session, time_ms, **more):
    r = c.post("/api/solves", json={"event": event, "session": session, "time_ms": time_ms, "scramble": "R U", **more})
    assert r.status_code == 200, r.text
    return r.json()


def test_a_relay_is_saved_with_its_puzzles_and_splits():
    add("relay", "2x2 to 4x4", 90000, splits=[10000, 20000, 60000], extra={"relay": ["2x2", "3x3", "4x4"]})
    x = c.get("/api/solves", params={"event": "relay", "session": "2x2 to 4x4"}).json()["solves"][0]
    assert x["splits"] == [10000, 20000, 60000] and x["extra"]["relay"] == ["2x2", "3x3", "4x4"]
    assert main._left_off()[-1]["event"] == "relay"


def test_warm_up_solves_count_in_no_total():
    for _ in range(5):
        add("3x3", "main", 20000)
        add("3x3", "warm-up", 5000)
    assert main._solve_times() == [20000] * 5
    left = main._left_off()[-1]
    assert (left["event"], left["session"]) == ("3x3", "main")
    across = c.get("/api/solve-list/across", params={"event": "3x3", "under": 10000}).json()
    assert across["all"]["count"] == 5 and across["all"]["best"] == 20000 and across["all"]["under"] == 0
    assert {x["name"]: x["count"] for x in across["sessions"]} == {"main": 5, "warm-up": 5}
    assert sum(x["count"] for x in across["months"]) == 5
    week = c.get("/api/progress").json()["week"]["solve"]
    assert week is None                                          # nothing earlier to compare with
    assert c.get("/api/solves", params={"event": "3x3", "session": "warm-up"}).json()["stats"]["count"] == 5


def test_warm_up_is_left_out_of_the_numbers_of_lessons():
    for i in range(6):
        add("3bld", "warm-up", 1000 + i, splits=[500, 500 + i])
    r = c.get("/api/skills/numbers", params={"event": "bld"}).json()
    assert r["lately"] is None and r["steps"] is None
    assert skills_api.step_times("3bld") is None


@needs_node
def test_the_names_of_mixes_and_what_is_kept():
    out = node("""
      const { READY, mixName, mixOf, readMix, cleanMix, scrambleText, usualOf } = await import(web + '/relay.js');
      const long = ['2x2','3x3','4x4','5x5','6x6','7x7','3x3-oh','pyra','skewb','megaminx','square1','fto'];
      const some = ['2x2','pyra','skewb'];
      const two = ['2x2', '3x3'];
      const rows = n => Array.from({ length: n }, (_, i) => ({ id: i + 1, time_ms: 100 + i, penalty: '', splits: [10 + i, 90], extra: { relay: two } }));
      console.log(JSON.stringify({
        ready: READY.every(([n, ids]) => mixName(ids) === n && mixOf(n).join() === ids.join()),
        some: [mixName(some), mixOf(mixName(some))],
        long: [mixName(long).length, mixOf(mixName(long)).join() === long.join()],
        bad: [null, 'x', '{}', '["2x2"]', '["2x2","nope"]'].map(t => readMix(t).join()),
        twice: cleanMix(['2x2', '2x2', '3x3']), none: [mixOf('main'), mixOf('warm-up'), mixOf('2x2, 2x2')],
        text: scrambleText(['2x2', 'megaminx'], ['R U', 'a\\nb']),
        few: usualOf(rows(4), two), five: usualOf(rows(7), two, 6), other: usualOf(rows(7), ['pyra', 'skewb']), dnf: usualOf(rows(5).map((r, i) => i ? r : { ...r, penalty: 'DNF' }), two),
      }));
    """, None)
    assert out["ready"] and out["some"] == ["2x2, Pyraminx, Skewb", ["2x2", "pyra", "skewb"]]
    assert out["long"][0] <= 40 and out["long"][1]
    assert out["bad"] == ["2x2,3x3,4x4"] * 5 and out["twice"] == ["2x2", "3x3"] and out["none"] == [None, None, None]
    assert out["text"] == "2x2: R U\nMegaminx:\na\nb"
    assert out["few"] is None and out["other"] is None and out["dnf"] is None and out["five"] == {"each": [12, 90], "total": 102}
