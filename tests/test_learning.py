"""When a case counts as known, and when a set of lookalikes comes back. Rounds never touch the review schedule."""
import os, tempfile
from datetime import date, datetime, timedelta, timezone

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main, queue
from app.db import connect
from app.lookalikes import comes_back, ordered
from tests.test_player import node, pytestmark  # noqa: F401

c = TestClient(main.app)
NOON = datetime.now().astimezone().replace(hour=12, minute=0, second=0, microsecond=0)


@pytest.fixture(autouse=True)
def own(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "con", connect(tmp_path / "learning.db"))


@pytest.fixture
def on(monkeypatch):
    def day(n, hours=0):
        at = (NOON + timedelta(days=n, hours=hours)).astimezone(timezone.utc)
        monkeypatch.setattr(main, "_now", lambda: at)
    return day


def review(rating, stage="oll", cid="7", **more):
    return c.post("/api/review", json={"stage": stage, "case_id": cid, "rating": rating, **more}).json()


held = lambda st: len(st["telemetry"]["held"]["days"])


# ---------- known ----------
def test_three_days_right_on_the_first_try(on):
    on(0); assert held(review(3)) == 1 and held(review(4)) == 1
    on(1); assert held(review(3)) == 2
    on(4); st = review(3)
    assert held(st) == 3
    for d in (12, 25):
        on(d); st = review(3)
    assert st["status"] == "comfortable"


def test_a_miss_starts_the_count_again_and_the_same_day_cannot_repair_it(on):
    on(0); review(3); on(2); review(3)
    on(9); assert held(review(1)) == 0 and held(review(3)) == 0
    on(10); assert held(review(3)) == 1


def test_hard_neither_counts_nor_costs(on):
    on(0); review(3); on(2); assert held(review(2)) == 1 and held(review(3)) == 1
    on(4); assert held(review(3)) == 2


def test_a_missed_known_case_has_to_hold_again(on):
    on(0); review(4); on(3); review(4); on(12); assert review(4)["status"] == "comfortable"
    on(60); assert review(1)["status"] == "shaky"
    on(61); assert review(4)["status"] == "shaky"
    on(64); assert review(4)["status"] == "shaky"


def test_saying_you_do_not_know_it_starts_again_but_a_known_case_is_left_alone(on):
    c.put("/api/state/oll/7", json={"status": "comfortable"})
    on(0); assert review(3)["status"] == "comfortable"
    on(1); review(3)
    assert held(c.put("/api/state/oll/7", json={"status": "learning"}).json()) == 0
    assert held(review(3)) == 0                                          # already tried today


def test_the_quiz_is_no_try_of_the_alg(on):
    on(0); review(3); on(1)
    assert held(review(3, quiz=True, recog_ms=900)) == 1
    assert held(review(3)) == 2


def test_reviews_from_before_count_without_the_names_of_the_quiz(on):
    on(0); review(3); on(2); review(3)
    main.con.execute("UPDATE case_state SET telemetry='{}' WHERE stage='oll' AND case_id='7'")
    main._log_review({"stage": "oll", "case_id": "7", "recog_ms": 700}, 3)
    on(3); main._log_review({"stage": "oll", "case_id": "7", "recog_ms": 700}, 4)      # a name in the quiz, as older versions logged it
    on(5); assert held(review(3)) == 3


def test_old_reviews_of_a_case_set_back_to_unseen_do_not_count(on):
    for d in (0, 3, 9):
        on(d); review(4)
    main.con.execute("UPDATE case_state SET telemetry='{}',fsrs_json=NULL,status='unseen' WHERE stage='oll' AND case_id='7'")      # as an older version left it
    on(40); st = review(4)
    assert st["status"] == "learning" and held(st) == 1


def test_a_wrong_name_on_older_data_costs_a_case_you_are_learning_nothing(on):
    on(0); review(3); on(2); review(3)
    main.con.execute("UPDATE case_state SET telemetry='{}' WHERE stage='oll' AND case_id='7'")
    on(4); review(1, quiz=True, recog_ms=900)
    assert held(review(3)) == 3


def test_setting_a_known_case_aside_does_not_keep_its_days(on):
    on(0); review(4); on(3); review(4); on(12); assert review(4)["status"] == "comfortable"
    for s in ("suspended", "learning"):
        c.put("/api/state/oll/7", json={"status": s})
    on(30); assert review(3)["status"] == "learning"


def test_other_events_follow_the_same_rule(on):
    cid = next(iter(main.two_cases.by_id()))
    for d in range(3):
        on(0, d); st = review(4, "two", cid)
    assert st["status"] == "learning" and held(st) == 1
    on(5); review(4, "two", cid); on(20)
    assert review(4, "two", cid)["status"] == "comfortable"


# ---------- lookalikes ----------
D = date(2026, 12, 1)
r = lambda day, wrong=0: {"stage": "oll", "ids": ["33", "45"], "tries": 12, "wrong": wrong, "ms": 900, "day": D + timedelta(days=day), "ts": f"{D + timedelta(days=day)}T12:00"}


@pytest.mark.parametrize("rounds, back", [
    ([], None), ([r(0)], 1), ([r(0, 1)], 1), ([r(0, 5)], 1),
    ([r(0), r(0)], 1),                                 # twice in one day is one step
    ([r(0), r(1)], 5), ([r(0), r(3)], 7),              # late is fine: counted from the day it was done
    ([r(0), r(1), r(2)], 5),                           # too early changes nothing
    ([r(0), r(1), r(5)], 19), ([r(0), r(1), r(5), r(19)], None),
    ([r(0), r(1), r(5, 2)], 6),                        # mixed up again: from the start
    ([r(0), r(1), r(5), r(19), r(40)], None), ([r(0), r(1), r(5), r(19), r(40, 3)], 41)])
def test_when_a_set_comes_back(rounds, back):
    assert comes_back(rounds) == (None if back is None else D + timedelta(days=back))


def test_only_a_set_you_once_mixed_up_comes_back():
    row = lambda conf, rounds, day: next(s for s in ordered([], conf, {}, rounds, D + timedelta(days=day)) if s["ids"] == ["33", "45"])
    quiz = [{"stage": "oll", "a": "33", "b": "45", "count": 1}]
    assert row([], [r(0)], 5)["back"] is None
    assert row(quiz, [r(0)], 0)["why"] == "mixed" and row(quiz, [r(0)], 1)["why"] == "back"
    assert row([], [r(0, 2), r(1)], 5)["why"] == "back"


def play(wrong, ids=("45", "33")):
    for i in range(12):
        shown = "33" if i % 2 else "45"
        c.post("/api/lookalikes", json={"stage": "oll", "shown": shown, "said": shown if i >= wrong else ("45" if i % 2 else "33"), "ms": 800})
    return c.post("/api/rounds", json={"kind": "look", "stage": "oll", "ids": list(ids), "tries": 12, "wrong": wrong, "ms": 800}).json()


def test_a_mixed_up_set_returns_on_today(on):
    ids = lambda: [x["id"] for x in c.get("/api/suggest").json()["choices"]]
    on(0); assert play(4)["last"] is None and "mix:oll:33-45" in ids()
    first = play(0)
    assert first["back"] == (NOON.date() + timedelta(days=1)).isoformat() and first["last"]["wrong"] == 4
    assert not [i for i in ids() if "33-45" in i]
    on(1)
    got = next(x for x in c.get("/api/suggest").json()["choices"] if x["id"] == "back:oll:33-45")
    assert got["title"] == "Still apart? OLL 33 and OLL 45" and got["why"][0].endswith("1 day ago.")
    assert play(1)["back"] == (NOON.date() + timedelta(days=5)).isoformat() and "back:oll:33-45" not in ids()


def test_a_set_mixed_up_before_rounds_were_kept_comes_back(on):
    on(0); play(5); play(0)
    main.con.execute("DELETE FROM rounds")
    row = lambda: next(s for s in c.get("/api/lookalikes").json() if s["ids"] == ["33", "45"])
    assert row()["back"] == (NOON.date() + timedelta(days=1)).isoformat() and row()["why"] == "rest"
    on(3); assert row()["why"] == "back"


def look(said, shown="33"):
    c.post("/api/lookalikes", json={"stage": "oll", "shown": shown, "said": said, "ms": 800})


def test_mix_ups_outside_a_finished_round_start_it_again(on):
    row = lambda: next(s for s in c.get("/api/lookalikes").json() if s["ids"] == ["33", "45"])
    after = lambda n: (NOON.date() + timedelta(days=n)).isoformat()
    on(0); play(2)
    for d in (1, 2, 6):
        on(d); back = play(0)["back"]
    assert back == after(20)
    on(8); [look("45") for _ in range(4)]                    # broken off
    assert row()["back"] == after(9)
    assert play(0)["back"] == after(9)                       # a clean round the same day does not hide it
    for d in (9, 10, 14):
        on(d); play(0)
    on(28); assert play(0)["back"] is None
    on(40); c.post("/api/review", json={"stage": "oll", "case_id": "33", "rating": 1, "quiz": True, "confused_with": "45"})
    assert row()["back"] == after(41)


# ---------- rounds ----------
def test_a_speed_round_is_kept_apart(on):
    on(0); review(3); before = c.get("/api/state").json()["oll:7"]
    send = lambda **kw: c.post("/api/rounds", json={"kind": "speed", "stage": "oll", "ids": ["7"], "tries": 4, "wrong": 1, "ms": 1500, **kw})
    assert send().json() == {"last": None}
    assert send(ms=None, wrong=4).json()["last"]["ms"] == 1500
    assert c.get("/api/state").json()["oll:7"] == before
    assert c.get("/api/export").json()["rounds"][0]["ids"] == "7"


@pytest.mark.parametrize("bad, code", [({"kind": "x"}, 422), ({"ids": []}, 422), ({"ids": ["99"]}, 404), ({"wrong": 5}, 422), ({"tries": 0, "wrong": 0}, 422), ({"ms": -1}, 422), ({"stage": 3}, 422)])
def test_bad_rounds_are_refused(bad, code):
    assert c.post("/api/rounds", json={"kind": "speed", "stage": "oll", "ids": ["7"], "tries": 4, "wrong": 1, "ms": 1500, **bad}).status_code == code


def test_a_backup_brings_the_rounds_back_and_an_older_one_lacks_them(on):
    on(0); play(2); b = c.get("/api/export").json()
    main.con.execute("DELETE FROM rounds")
    assert c.post("/api/import/backup", json=b).status_code == 200 and len(main._rounds("look")) == 1
    del b["rounds"]
    assert c.post("/api/import/backup", json=b).status_code == 200


def test_what_the_page_says_about_the_days():
    st = lambda n, status="learning": {"status": status, "telemetry": {"held": {"days": ["d"] * n}}}
    out = node("const m = await import(web + '/event-data.js'); console.log(JSON.stringify(data.map(m.heldText)))", [st(0), st(2), st(3, "shaky"), st(3, "comfortable"), {"status": "learning"}])
    assert out[0] == out[3] == out[4] == "" and "2 of the 3 days" in out[1] and "a week apart" in out[2]
