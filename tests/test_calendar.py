"""The practice calendar, the weeks behind the forecast, and the arithmetic of the forecast and of comparing two sessions."""
from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import main
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)
TABLES = ("solves", "review_log", "rounds", "drills", "tries")


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        for t in TABLES:
            main.con.execute(f"DELETE FROM {t}")
    yield


def at(day=15, hour=12, month=3, second=0):
    """An instant at a local time of 2026, written in UTC as the app writes it."""
    return datetime(2026, month, day, hour, 0, second).astimezone().astimezone(timezone.utc).isoformat()


def put(table, **row):
    with main.con:
        main.con.execute(f"INSERT INTO {table}({','.join(row)}) VALUES({','.join('?' * len(row))})", list(row.values()))


def solve(ms, ts, event="3x3", session="main", penalty=""):
    put("solves", event=event, session=session, time_ms=ms, penalty=penalty, ts=ts)


def month(m="2026-03"):
    return c.get("/api/calendar", params={"month": m}).json()


def test_a_day_adds_up_what_was_done_and_counts_nothing_twice():
    solve(60_000, at()), solve(50 * 60_000, at()), solve(30 * 60_000, at(), event="3bld")          # capped at 10, not capped
    put("review_log", stage="pll", case_id="T", total_ms=60_000, ts=at(hour=13))
    put("drills", skill="pll", case_id="T", time_ms=60_000, ok=1, ts=at(hour=13, second=1))        # the same work as that review
    put("drills", skill="cross", case_id="1", time_ms=60_000, ok=1, ts=at(hour=13))
    put("review_log", stage="oll", case_id="1", exec_ms=20_000, recog_ms=40_000, ts=at(hour=14))
    put("review_log", stage="oll", case_id="2", ts=at(hour=14))                                    # from a real solve: no time
    put("rounds", kind="exam", stage="oll", ids="oll", tries=3, wrong=1, ms=180_000, ts=at(hour=14, second=1))
    put("rounds", kind="look", stage="oll", ids="1 2", tries=30, wrong=0, ms=2_000, ts=at(hour=15))  # ms is one try
    put("tries", event="333", skill="x", ok=1, ms=None, ts=at(hour=16))
    solve(1000, "not a date"), solve(1000, None)
    got = month()
    assert got["days_practised"] == 1 and got["first"] == "2026-03"
    (d,) = got["days"]
    # solves 1+10+30, reviews 1+1, cross drill 1, exam 3-1, look round 1
    assert d == {"day": "2026-03-15", "minutes": 47, "solves": 3, "reviews": 3, "exercises": 4, "events": {"3x3": 2, "3bld": 1}}
    assert got["total_minutes"] == 47


def test_days_are_local_and_months_do_not_leak():
    solve(60_000, at(day=1, hour=0)), solve(60_000, at(day=31, hour=23)), solve(60_000, at(day=1, hour=0, month=4)), solve(60_000, at(day=28, hour=23, month=2))
    assert [d["day"] for d in month()["days"]] == ["2026-03-01", "2026-03-31"]
    assert month()["first"] == "2026-02" and month("2026-05")["days"] == []
    assert c.get("/api/calendar").status_code == 200
    for bad in ("2026-13", "march", "0001-01"):
        assert c.get("/api/calendar", params={"month": bad}).status_code == 422


def test_weeks_give_medians_of_successful_solves_of_practice_sessions():
    today = date.today()
    monday = today - timedelta(days=today.weekday() + 14)
    ts = datetime(monday.year, monday.month, monday.day, 12).astimezone().isoformat()
    for ms in (10_000, 11_000, 12_000, 13_000):
        solve(ms, ts)
    solve(14_000, ts, penalty="+2"), solve(1000, ts, penalty="DNF"), solve(1000, ts, session="warm-up"), solve(1000, ts, session="competition rounds")
    solve(1000, ts, event="2x2"), solve(1000, "rubbish")
    assert c.get("/api/solve-list/weeks", params={"event": "3x3"}).json() == {"weeks": [{"week": monday.isoformat(), "n": 5, "median": 12_000}]}
    assert c.get("/api/solve-list/weeks", params={"event": "4x4"}).json() == {"weeks": []}


def weeks(medians, n=30, step=7):
    return [{"week": (date(2026, 1, 5) + timedelta(days=i * step)).isoformat(), "n": n, "median": m} for i, m in enumerate(medians)]


@needs_node
def test_the_forecast_says_only_what_the_past_can_tell():
    steady = [round(20_000 * 0.99 ** i) for i in range(20)]
    cases = [[weeks(steady[:3]), 10_000], [weeks(steady[:6]), 10_000], [weeks(steady[:10], n=5), 10_000], [weeks(steady), 30_000],
             [weeks(steady[::-1]), 10_000], [weeks(steady), 15_000], [weeks(steady), 8_000], [weeks([20_000 - i for i in range(20)]), 5_000],
             [weeks([20000, 19000, 21000, 18000, 20500, 17500, 19800, 17000, 19000, 16500, 18500, 16000]), 15_000]]
    got = node("const m = await import(web + '/forecast-rules.js'); console.log(JSON.stringify(data.map(([w, g]) => m.forecast(w, g, w.length ? Date.parse(w.at(-1).week) + 7 * 864e5 : 0))))", cases)
    old = node("const m = await import(web + '/forecast-rules.js'); console.log(JSON.stringify(data.map(([w, g]) => m.forecast(w, g, Date.parse('2099-01-01')).kind)))", cases)
    assert set(old) <= {"weeks", "span", "solves", "old"} and "old" in old
    assert [r["kind"] for r in got] == ["weeks", "span", "solves", "reached", "flat", "range", "past", "far", "early"]
    assert got[0]["have"] == 3
    level = steady[-2]
    import math
    assert got[5]["from"] == pytest.approx(math.log(15_000 / level) / math.log(0.99) * 7, rel=0.02) and got[5]["to"] == pytest.approx(got[5]["from"], rel=0.02)


@needs_node
def test_two_sessions_are_told_apart_only_when_chance_would_not_do_it():
    slow, fast = [12_000 + i * 10 for i in range(40)], [11_000 + i * 10 for i in range(40)]
    same = [10_000] * 8
    got = node("""const m = await import(web + '/forecast-rules.js');
        console.log(JSON.stringify([...data.map(([a, b]) => m.compare(a, b)), m.mannWhitney([1, 2, 3, 4, 5], [6, 7, 8, 9, 10])]))""",
               [[slow, fast + [None] * 5], [slow, slow[::-1]], [same, same], [[1, 2, 3, 4, None], slow], [[99_000] * 50 + fast[:1] * 100, fast]])
    a, b, tied, few, long, u = got
    assert a["clear"] and a["difference"] == 1000 and a["b"]["n"] == 40
    assert not b["clear"] and not tied["clear"] and few is None
    assert long["a"] == {"n": 100, "median": 11_000}                        # only the last 100
    assert u["u"] == 0 and u["p"] == pytest.approx(0.0122, abs=0.0005)


@needs_node
def test_the_calendar_always_has_six_rows_from_monday():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const m = await import(web + '/practice-calendar.js');
        console.log(JSON.stringify([m.cells('2026-03'), m.cells('2026-06').slice(0, 2), m.shift('2026-01', -1), [null, {minutes: 0}, {minutes: 10}, {minutes: 59}, {minutes: 60}].map(m.step)]))""", None)
    assert len(got[0]) == 42 and got[0][5:8] == [None, 1, 2] and got[1] == [1, 2]
    assert got[2] == "2025-12" and got[3] == [0, 1, 2, 3, 4]
