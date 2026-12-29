"""Backend bugs found by going through app/ endpoint by endpoint; each test failed before its fix."""
import json, subprocess, threading, time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app import cstimer, stats, updater
from app.db import connect

c = TestClient(main.app, raise_server_exceptions=False)


@pytest.fixture(autouse=True)
def fresh_profile(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "con", connect(tmp_path / "qa.db"))


def send(method, url, body=None):
    """As typed, so that NaN and other things a JSON library would refuse can be sent."""
    text = body if isinstance(body, str) else None if body is None else json.dumps(body)
    return c.request(method, url, content=text, headers={"content-type": "application/json"})


def count(table):
    return main.con.execute(f"SELECT COUNT(*) n FROM {table}").fetchone()["n"]


BAD = [
    ("POST", "/api/solves", {}),
    ("POST", "/api/solves", {"time_ms": "x"}),
    ("POST", "/api/solves", '{"time_ms": NaN}'),
    ("POST", "/api/solves", '{"time_ms": Infinity}'),
    ("POST", "/api/solves", {"time_ms": -5}),
    ("POST", "/api/solves", {"time_ms": 5, "penalty": "zz"}),
    ("POST", "/api/solves", {"time_ms": 5, "extra": 5}),
    ("POST", "/api/solves", {"time_ms": 5, "session": None}),
    ("POST", "/api/review", {}),
    ("POST", "/api/review", {"stage": "oll", "case_id": "1", "rating": 9}),
    ("POST", "/api/review", {"stage": "oll", "case_id": "1", "total_ms": "a"}),
    ("PUT", "/api/state/oll/1", {"comfort": "a"}),
    ("PUT", "/api/state/oll/1", {"active_alg": "a"}),
    ("PUT", "/api/state/oll/1", {"active_alg": -99}),
    ("POST", "/api/custom_alg/bld/AB", {"alg": "R"}),
    ("POST", "/api/custom_alg/oll/1", {"alg": 5}),
    ("DELETE", "/api/custom_alg/two/sune", {"alg": "R"}),
    ("DELETE", "/api/custom_alg/bld/AB", {"alg": "R"}),
    ("POST", "/api/import/v4", {"status": [1]}),
    ("POST", "/api/import/v4", {"status": {"1": "new"}, "selectedAlg": {"1": "x"}}),
    ("POST", "/api/import/v4", {"status": {"1": "new"}, "confusions": {"1-2": "x"}}),
    ("POST", "/api/import/cstimer", {"data": {"session1": 5}}),
    ("POST", "/api/bld/check", {}),
    ("POST", "/api/bld/trace", {"kind": "edge", "scramble": "Mw"}),
    ("GET", "/api/bld/solution?scramble=Mw", None),
    ("GET", "/api/tools/draw?scramble=Mw", None),
    ("GET", "/api/tools/pairs?scramble=Mw", None),
    ("POST", "/api/bld/wrong", {"wrong": 5, "scramble": "R"}),
    ("POST", "/api/fmc/attempts", {"scramble": "R U", "time_ms": "x"}),
    ("POST", "/api/fmc/check", {"scramble": "Mw", "solution": "R"}),
    ("POST", "/api/fmc/review", {"scramble": "Mw"}),
    ("POST", "/api/fmc/draft", {"scramble": "Mw"}),
    ("POST", "/api/beginner/walk", {"scramble": "Mw"}),
    ("PUT", "/api/settings", {"bld_setups": {"zz": 1}}),
    ("PUT", "/api/settings", {"bld_setups": {"corner:A": "Q"}}),
    ("POST", "/api/two/solve", {"faces": 5}),
    ("POST", "/api/pyra/solve", {"faces": 5}),
    ("POST", "/api/skewb/solve", {"faces": 5}),
    ("POST", "/api/suggest/no", {"how": [1]}),
    ("POST", "/api/lookalikes", {"stage": "oll", "shown": "1", "said": "2", "ms": "nan"}),
]


@pytest.mark.parametrize("method,url,body", BAD)
def test_a_bad_request_is_refused_and_not_a_crash(method, url, body):
    r = send(method, url, body)
    assert 400 <= r.status_code < 500, (r.status_code, r.text)
    for page in ("/api/state", "/api/settings", "/api/stats", "/api/bld/library", "/api/solves?event=free", "/api/export"):
        assert c.get(page).status_code == 200, page                       # and nothing is left that breaks a page
    assert count("solves") == 0


@pytest.mark.parametrize("solve", [[[0, "x"], "R"], [[0, 1000], "R", "", 1e20], [[0, 1000], "R", "", -5e9]])
def test_one_broken_cstimer_solve_does_not_stop_the_import(solve):
    data = {"session1": [solve, [[0, 2000], "U", "", 1700000000]]}
    r = send("POST", "/api/import/cstimer", {"data": data})
    assert r.status_code == 200, r.text
    assert 2000 in [s["time_ms"] for s in c.get("/api/solves?event=3x3&session=cs:1").json()["solves"]]


@pytest.mark.parametrize("data", ["[1]", '{"1": 5}', '{"1": {"opt": 5}}'])
def test_odd_cstimer_session_properties_are_ignored(data):
    r = send("POST", "/api/import/cstimer", {"data": {"session1": [[[0, 1000]]], "properties": {"sessionData": data}}})
    assert r.status_code == 200, r.text


def test_cstimer_text_with_comments_keeps_every_solve():
    solves = cstimer.parse_text("1. 12.34[popped a corner]   R U F\n2. 11.00+[x]   L D\n3. DNF(9.00)[y]   B")
    assert [(s["time_ms"], s["penalty"], s["note"]) for s in solves] == [
        (12340, "", "popped a corner"), (9000, "+2", "x"), (9000, "DNF", "y")]


@pytest.mark.parametrize("row", [{"event": "3x3"}, {"event": ["x"], "time_ms": 1}])
def test_a_backup_with_a_row_the_database_refuses_changes_nothing(row):
    c.post("/api/solves", json={"event": "3x3", "time_ms": 1000})
    dump = c.get("/api/export").json()
    dump["solves"] = [row]
    r = send("POST", "/api/import/backup", dump)
    assert r.status_code == 422, r.text
    assert count("solves") == 1


@pytest.mark.parametrize("table,column", [("settings", "value"), ("case_state", "custom_algs"), ("case_state", "telemetry"),
                                          ("case_state", "fsrs_json"), ("solves", "splits"), ("solves", "extra")])
def test_a_backup_with_unreadable_contents_is_refused(table, column):
    """Restored, it would break every page from then on."""
    c.get("/api/state")
    c.put("/api/prefs", json={"a": "b"})
    c.post("/api/solves", json={"event": "3x3", "time_ms": 1000})
    dump = c.get("/api/export").json()
    dump[table][0][column] = "{not json"
    assert send("POST", "/api/import/backup", dump).status_code == 422
    assert c.get("/api/state").status_code == 200 and c.get("/api/settings").status_code == 200


def test_restoring_an_old_backup_moves_the_corner_buffer_like_a_start_does():
    dump = c.get("/api/export").json()
    dump["settings"] = [{"key": "bld_method", "value": '"op"'}, {"key": "bld_corner_buffer", "value": '"A"'}]
    assert send("POST", "/api/import/backup", dump).status_code == 200
    assert c.get("/api/settings").json()["bld_corner_buffer"] == "E"


def local(days_ago: int, hour: int) -> datetime:
    """A moment on this computer's calendar, as UTC."""
    day = datetime.now().date() - timedelta(days=days_ago)
    return datetime(day.year, day.month, day.day, hour, 30).astimezone(timezone.utc)


def review_at(when):
    main.con.execute("INSERT INTO review_log(stage,case_id,rating,ts) VALUES('oll','1',3,?)", (when.isoformat(),))
    main.con.commit()


@pytest.mark.parametrize("hour", [0, 23])
def test_today_and_the_streak_follow_this_computers_calendar(monkeypatch, hour):
    """Away from Greenwich one of these two hours is another date in UTC."""
    monkeypatch.setattr(main, "_now", lambda: local(0, hour))
    review_at(local(0, hour))
    review_at(local(1, 12))
    r = c.get("/api/today").json()
    assert (r["reviews_today"], r["streak"]) == (1, 2)


def test_the_last_seven_days_are_never_eight(monkeypatch):
    monkeypatch.setattr(main, "_now", lambda: local(0, 12))
    for days in range(8):
        review_at(local(days, 13))
    assert c.get("/api/today").json()["days_of_7"] == 7
    assert c.get("/api/progress").json()["week"]["days"] == 7


def test_a_failed_change_does_not_take_another_requests_write_with_it():
    """One thread has inserted and not yet committed when another's transaction fails."""
    main.con.execute("INSERT INTO bld_words(pair,word) VALUES('AB','abba')")
    with pytest.raises(RuntimeError):
        with main.con:
            main.con.execute("INSERT INTO bld_words(pair,word) VALUES('CD','cod')")
            raise RuntimeError
    assert [r["pair"] for r in main.con.execute("SELECT pair FROM bld_words")] == ["AB"]


def test_a_nested_transaction_is_still_all_or_nothing():
    with pytest.raises(RuntimeError):
        with main.con:
            main.con.execute("INSERT INTO bld_words(pair,word) VALUES('AB','abba')")
            with main.con:
                pass
            raise RuntimeError
    assert count("bld_words") == 0


def test_two_algs_added_at_once_are_both_kept(monkeypatch):
    real = main._state_of

    def slow(*a):
        found = real(*a)
        time.sleep(0.2)
        return found
    monkeypatch.setattr(main, "_state_of", slow)
    case = main.two_cases.load()["cases"][0]
    alg = case["algs"][0]["alg"]
    threads = [threading.Thread(target=main._add_own, args=("two", case["id"], m)) for m in (alg, f"{alg} U")]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(real("two", case["id"])["custom_algs"]) == 2


@pytest.mark.parametrize("n", [5, 12, 50, 100])
def test_rolling_averages_are_those_of_each_window(n):
    import random
    rng = random.Random(n)
    vals = [None if rng.random() < 0.06 else rng.choice([rng.uniform(5000, 30000), 10000.0]) for _ in range(700)]
    assert stats.rolling(vals, n) == [stats.ao(vals[i - n + 1:i + 1]) if i >= n - 1 else None for i in range(len(vals))]


def test_statistics_of_50000_solves_are_quick():
    vals = [(10000 + (i * 7919) % 9000, "") for i in range(50000)]
    start = time.perf_counter()
    stats.summary(vals)
    assert time.perf_counter() - start < 2.5


def release():
    return {"tag_name": "v99.0.0", "_public": True,
            "assets": [{"name": updater.ASSET, "size": 1, "digest": "sha256:0", "browser_download_url": "https://x.invalid/a"}]}


def test_a_download_that_breaks_off_is_an_update_error(monkeypatch, tmp_path):
    import http.client

    def cut(*a, **k):
        raise http.client.IncompleteRead(b"half")
    exe = tmp_path / "CFOPCoach.exe"
    exe.write_bytes(b"old")
    monkeypatch.setattr(updater, "installable", lambda: True)
    monkeypatch.setattr(updater.sys, "executable", str(exe))
    monkeypatch.setattr(updater, "_latest_release", release)
    monkeypatch.setattr(updater.urllib.request, "urlopen", cut)
    r = c.post("/api/update/install", headers={"x-cfop": "1"})
    assert r.status_code == 409, r.text
    assert exe.read_bytes() == b"old"


def test_a_github_command_that_takes_too_long_is_an_update_error(monkeypatch):
    def slow(*a, **k):
        raise subprocess.TimeoutExpired("gh", 20)
    monkeypatch.setattr(updater, "_gh", lambda: "gh")
    monkeypatch.setattr(updater.subprocess, "run", slow)
    with pytest.raises(updater.UpdateError):
        updater._run_gh("api", "x", timeout=20)


def test_the_series_carries_the_dates():
    c.post("/api/solves", json={"event": "3x3", "time_ms": 1000})
    r = c.get("/api/solves/series?event=3x3").json()
    assert len(r["ts"]) == len(r["ids"]) == 1 and datetime.fromisoformat(r["ts"][0])


def test_a_note_is_saved_and_has_a_limit():
    sid = c.post("/api/solves", json={"event": "3x3", "time_ms": 1000}).json()["id"]
    assert c.patch(f"/api/solves/{sid}", json={"note": "popped"}).status_code == 200
    assert c.get("/api/solves?event=3x3").json()["solves"][0]["note"] == "popped"
    for bad in (["x"], 5, "x" * 2001):
        assert send("PATCH", f"/api/solves/{sid}", {"note": bad}).status_code == 422
    assert c.get("/api/solves?event=3x3").json()["solves"][0]["note"] == "popped"
    assert c.patch("/api/solves/999999", json={"note": "x"}).status_code == 404


@pytest.mark.parametrize("seed", range(5))
def test_the_summary_is_that_of_every_window_sorted_afresh(seed):
    import random
    rng = random.Random(seed)
    solves = [(rng.choice([rng.uniform(5000, 30000), 12000.0]), rng.choice([""] * 12 + ["+2", "DNF"])) for _ in range(rng.randrange(1, 260))]
    eff, got = [stats.effective(t, p) for t, p in solves], stats.summary(solves)
    for n in (5, 12, 50, 100):
        each = [stats.ao(eff[i - n:i]) for i in range(n, len(eff) + 1)]
        assert got[f"ao{n}"] == (each[-1] if each else None)
        assert got[f"best_ao{n}"] == min((v for v in each if v is not None), default=None)


def test_text_import_knows_hours_and_never_stops_on_one_line():
    from app.cstimer import parse_text
    got = parse_text("1. 12.34\n2. DNF(1:02:03.45)\n3. 1:02:03.45\n4. 0.50+\n5. DNF(1:2:3:4)\n6. 11.0")
    assert [(s["time_ms"], s["penalty"]) for s in got] == [(12340, ""), (3723450, "DNF"), (3723450, ""), (0, "DNF"), (11000, "")]


def test_a_failed_commit_does_not_keep_the_lock():
    import sqlite3, threading
    import pytest
    from app.db import LockedConnection

    class Broken:
        fails = 1

        def commit(self):
            if self.fails:
                self.fails -= 1
                raise sqlite3.OperationalError("disk I/O error")

        def rollback(self):
            pass
    con = LockedConnection(Broken())
    with pytest.raises(sqlite3.OperationalError):
        with con:
            pass
    done = threading.Event()

    def other():
        with con:
            done.set()
    threading.Thread(target=other, daemon=True).start()
    assert done.wait(3)
