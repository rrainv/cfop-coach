"""The weekly look back and the goal pace, from what was really logged."""
import os, tempfile
from datetime import datetime, timedelta, timezone

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main

c = TestClient(main.app)
TABLES = ("case_state", "settings", "review_log", "solves", "drills", "milestones")


@pytest.fixture(autouse=True)
def clean():
    before = {t: [tuple(r) for r in main.con.execute(f"SELECT * FROM {t}")] for t in TABLES}
    with main.con:
        for t in TABLES:
            main.con.execute(f"DELETE FROM {t}")
    yield
    with main.con:
        for t, rows in before.items():
            main.con.execute(f"DELETE FROM {t}")
            for row in rows:
                main.con.execute(f"INSERT INTO {t} VALUES({','.join('?' * len(row))})", row)


def ago(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def test_only_cases_you_learned_here_count_as_learned():
    c.put("/api/state/oll/45", json={"status": "comfortable"})                 # known before: a baseline, not progress
    c.put("/api/state/oll/44", json={"status": "learning"})
    c.put("/api/state/oll/44", json={"status": "comfortable"})
    c.put("/api/state/oll/44", json={"status": "mastered"})                     # still the same case
    c.post("/api/program", json={"known": ["oll:44", "oll:45", "oll:2"], "prefs": {}})
    assert c.get("/api/progress").json()["week"]["learned"] == ["oll:44"]


def test_a_case_that_graduates_in_review_counts(monkeypatch):
    real = main._now
    for back in (12, 9, 0):
        monkeypatch.setattr(main, "_now", lambda: real() - timedelta(days=back))
        s = c.post("/api/review", json={"stage": "pll", "case_id": "T", "rating": 4}).json()
    assert s["status"] == "comfortable" and c.get("/api/progress").json()["week"]["learned"] == ["pll:T"]


def test_the_week_counts_days_slips_and_times_only_from_enough_solves():
    c.post("/api/review", json={"stage": "pll", "case_id": "Y", "rating": 1})
    with main.con:
        for d, ms in [(1, 20000)] * 5 + [(10, 24000)] * 5:
            main.con.execute("INSERT INTO solves(event,time_ms,ts) VALUES('3x3',?,?)", (ms, ago(d)))
        main.con.execute("INSERT INTO solves(event,time_ms,penalty,ts) VALUES('3x3',90000,'DNF',?)", (ago(1),))
    w = c.get("/api/progress").json()["week"]
    assert w["days"] == 2 and w["reviews"] == 1 and w["slipped"] == ["pll:Y"]
    assert w["solve"] == {"now": 20.0, "before": 24.0}
    with main.con:
        main.con.execute("DELETE FROM solves WHERE ts<?", (ago(5),))
    assert c.get("/api/progress").json()["week"]["solve"] is None


def test_the_pace_is_your_own_and_says_since_when():
    assert c.get("/api/progress").json()["pace"] is None                          # nothing learned here yet: no guess
    with main.con:
        for i, d in enumerate((1, 8, 20, 40)):
            main.con.execute("INSERT INTO milestones(stage,case_id,ts) VALUES('oll',?,?)", (str(i + 1), ago(d)))
    p = c.get("/api/progress").json()["pace"]
    assert p["per_week"] == 0.75 and p["weeks"] == 4
    with main.con:
        main.con.execute("DELETE FROM milestones WHERE ts<?", (ago(10),))
    assert c.get("/api/progress").json()["pace"] == {"per_week": 1.0, "weeks": 2}


# just enough of a page for modules that listen for events when they load
PAGE = "const page = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : page, apply: () => page, set: () => true }); globalThis.window ??= page; globalThis.document ??= page; globalThis.matchMedia ??= page; "


def test_a_goal_says_what_it_asks_and_never_guesses():
    from tests.test_player import node
    got = node(PAGE + "const { goalText } = await import(web + '/goal.js'); console.log(JSON.stringify(data.map(a => goalText(...a))))",
               [[0, 10, None], [5, 0, None], [12, 28, None], [12, 28, {"per_week": 4, "weeks": 4}], [12, 28, {"per_week": 1, "weeks": 4}], [12, 28, {"per_week": 0, "weeks": 4}]])
    assert got[0].startswith("You know every case") and "5 cases left" in got[1]
    assert "about 3 a week" in got[2] and "Your own pace shows here" in got[2]
    assert "the date fits" in got[3] and "about 12 weeks" in got[4] and "weeks." in got[5] and "fits" not in got[5]


def test_the_quick_check_asks_every_case_once_and_two_look_first():
    from app.presets import presets
    from tests.test_player import node
    order = node("const { checkOrder } = await import(web + '/check-order.js'); console.log(JSON.stringify(checkOrder(data)))", presets(main.CASES))
    asked = [k for group in order for k in group]
    assert len(asked) == len(set(asked)) == 78 and len(order[0]) == 10 and len(order[1]) == 6
