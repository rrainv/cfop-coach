"""The set exam: a whole set once, and what it does to the reviews."""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import exam_api, main
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        for t in ("case_state", "review_log", "milestones", "rounds"):
            main.con.execute(f"DELETE FROM {t}")
    exam_api._saved.clear()
    yield


def sit(results, exam="a", stage="pll", name="pll"):
    return c.post("/api/exam", json={"id": exam, "stage": stage, "set": name, "results": [{"case": k, "how": h, "ms": ms} for k, h, ms in results]})


def start(*cases, stage="pll", status="comfortable"):
    for k in cases:
        assert c.put(f"/api/state/{stage}/{k}", json={"status": status}).status_code == 200


def due(state):
    return datetime.fromisoformat(state["due"])


def test_one_handed_exams_are_kept_by_hand_and_old_ones_show_for_both():
    for exam, name in (("o1", "pll"), ("o2", "pll@left"), ("o3", "pll@right"), ("o4", "pll@right")):
        assert sit([("pll-t", "fine", 1000)], exam=exam, stage="oh", name=name).status_code == 200
    count = lambda name: len(c.get("/api/exam", params={"stage": "oh", "set": name}).json())
    assert (count("pll@left"), count("pll@right"), count("pll")) == (2, 3, 1)


def test_slow_and_wrong_cases_come_back_today_and_the_others_do_not():
    start("T", "Y", "Ja")
    out = sit([("T", "fine", 2000), ("Y", "slow", 5000), ("Ja", "wrong", 4000)]).json()
    now = datetime.now(timezone.utc)
    assert sorted(out["counted"]) == ["Ja", "T", "Y"]
    assert due(out["states"]["Y"]) <= now and due(out["states"]["Ja"]) <= now and due(out["states"]["T"]) >= now + timedelta(hours=23)
    assert [r["rating"] for r in main.con.execute("SELECT rating FROM review_log ORDER BY id")] == [3, 2, 1]
    assert out["states"]["T"]["telemetry"]["total_ms"] == [2000] and not out["states"]["Ja"]["telemetry"].get("total_ms")


def test_a_case_that_is_not_started_or_suspended_is_left_alone():
    start("T", status="suspended")
    out = sit([("T", "wrong", 2000), ("Y", "wrong", 3000)]).json()
    assert out["counted"] == [] and c.get("/api/state").json().get("pll:Y", {}).get("status", "unseen") == "unseen"
    assert main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"] == 0


def test_an_exam_sent_twice_counts_once_and_is_compared_with_the_one_before():
    start("T")
    first = sit([("T", "fine", 2000), ("Y", "wrong", 3000)])
    assert sit([("T", "fine", 2000), ("Y", "wrong", 3000)]).json() == first.json() and first.json()["last"] is None
    again = sit([("T", "fine", None)], "b").json()
    assert again["last"]["tries"] == 2 and again["last"]["wrong"] == 1 and again["last"]["ms"] == 5000
    rows = c.get("/api/exam", params={"stage": "pll", "set": "pll"}).json()
    assert [r["tries"] for r in rows] == [1, 2] and rows[0]["ms"] is None
    assert c.get("/api/exam", params={"stage": "pll", "set": "other"}).json() == []


def test_nothing_is_kept_of_an_exam_that_makes_no_sense():
    start("T")
    for bad in ([("T", "fine", 2000), ("Nope", "fine", 2000)], [("T", "fine", 2000), ("T", "wrong", 2000)], [("T", "great", 2000)], [("T", "fine", 0)], [("T", "fine", "x")], []):
        assert sit(bad, str(bad)[:60] or "e").status_code in (404, 422), bad
    assert main.con.execute("SELECT (SELECT COUNT(*) FROM rounds)+(SELECT COUNT(*) FROM review_log) n").fetchone()["n"] == 0


def test_an_exam_is_stored_whole_or_not_at_all(monkeypatch):
    """A failure half way must not leave reviews behind, which the next try would count again."""
    start("T", "Y", "Ja")
    real, calls = main.review, []

    def failing(body):
        calls.append(body)
        if len(calls) == 3:
            raise RuntimeError("disk full")
        return real(body)
    monkeypatch.setattr(main, "review", failing)
    three = [("T", "fine", 2000), ("Y", "slow", 5000), ("Ja", "wrong", 4000)]
    with pytest.raises(RuntimeError):
        sit(three)
    assert main.con.execute("SELECT (SELECT COUNT(*) FROM rounds)+(SELECT COUNT(*) FROM review_log) n").fetchone()["n"] == 0
    monkeypatch.setattr(main, "review", real)
    assert len(sit(three).json()["counted"]) == 3
    assert main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"] == 3
    c.put("/api/state/pll/T", json={"status": "learning"})          # other writes are stored as before
    assert c.get("/api/state").json()["pll:T"]["status"] == "learning"


def test_a_second_save_says_what_was_stored():
    start("T")
    sit([("T", "wrong", 2000)])
    assert sit([("T", "fine", 2000)]).json()["how"] == {"T": "wrong"}
    assert c.post("/api/exam", json={"id": "z", "stage": "pll", "set": "pll", "results": [{"case": "T", "how": ["fine"]}]}).status_code == 422


@pytest.mark.parametrize("stage", ["oll", "f2l", "oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto", "sets"])
def test_every_event_with_cases_can_have_one(stage):
    if stage in ("oll", "f2l"):
        case = "1"
    else:
        r = c.get(f"/api/{stage}/cases", params={"pack": "coll"} if stage == "sets" else {})
        case = r.json()["cases"][0]["id"]
    start(case, stage=stage)
    assert sit([(case, "wrong", 2000)], stage=stage, name="x").json()["counted"] == [case]


@needs_node
def test_the_rules():
    out = node("""const { deal, judge, wholeTime, MOST } = await import(web + '/exam-rules.js');
      const all = Array.from({ length: 400 }, (_, i) => i), t = (ms, moves = 10, wrong = false) => ({ ms, moves, wrong });
      console.log(JSON.stringify([deal(all.slice(0, 21)).sort((a, b) => a - b), new Set(deal(all, 20)).size, deal(all).length === MOST, deal(all.slice(0, 5), 20).length,
        judge([t(2000), t(2100), t(1900), t(2000), t(3500), t(9000, 10, true), t(null)]), judge([t(3000, 14), t(2400, 10), t(2400, 10), t(2300, 9), t(3300, 16), t(2700, 12)]),
        judge([t(1000), t(9000)]), wholeTime([t(1000), t(500)]), wholeTime([t(1000), t(null)]), wholeTime([])]));""", 0)
    assert out[0] == list(range(21)) and out[1:4] == [20, True, 5]
    assert out[4] == ["fine"] * 4 + ["slow", "wrong", "fine"]
    assert out[5] == ["fine"] * 6                     # a long alg is not a slow one
    assert out[6] == ["fine", "fine"]                 # two cases have no usual pace
    assert out[7:] == [1500, None, None]


def test_every_practice_page_opens_it():
    from pathlib import Path
    web = Path(__file__).parents[1] / "web"
    for f in ("two", "oh", "pyra", "skewb", "mega", "sq", "fto", "sets", "big"):
        text = (web / f"{f}.js").read_text(encoding="utf-8")
        assert "['exam', 'Set exam']" in text and "mode === 'exam' ? renderExam(" in text, f
    assert "switchTab('exam')" in (web / "practice-page.js").read_text(encoding="utf-8")


def test_every_set_fits_into_one_exam():
    from collections import Counter
    for stage in ("oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto"):
        assert max(Counter(x["set"] for x in c.get(f"/api/{stage}/cases").json()["cases"]).values()) <= exam_api.MOST, stage
