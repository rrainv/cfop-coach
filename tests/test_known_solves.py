"""The same solves brought in again add nothing, also after you changed something here; and two things at once do not undo each other."""
import json
import random
import threading

import pytest
from fastapi.testclient import TestClient

from app import alg_moves, joining, main
from app.known_solves import Known

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def empty():
    def clear():
        with main.con:
            main.con.execute("DELETE FROM solves"); main.con.execute("DELETE FROM trash")
    clear()
    yield
    clear()


def times(seed, n):
    rng = random.Random(seed)
    return [round(rng.uniform(9, 30), 2) for _ in range(n)]


def send(data, session="times"):
    r = c.post("/api/import/cstimer", json={"data": data if isinstance(data, dict) else "\n".join(f"{t:.2f}" for t in data), "event": None if isinstance(data, dict) else "3x3",
                                            "session": None if isinstance(data, dict) else session})
    assert r.status_code == 200, r.text
    return sum(x["count"] for x in r.json()["imported"]), r.json()["skipped"], r.json()["trash"]


def rows():
    return [dict(r) for r in main.con.execute("SELECT id,session,time_ms FROM solves ORDER BY id")]


def test_a_plain_list_is_known_after_you_changed_something():
    mine = times(1, 50)
    assert send(mine) == (50, 0, 0) and send(mine) == (0, 50, 0)
    c.patch(f"/api/solves/{rows()[20]['id']}", json={"penalty": "+2"})
    assert send(mine) == (0, 50, 0)
    c.delete(f"/api/solves/{rows()[7]['id']}")
    assert send(mine) == (0, 50, 1)                                    # one of them lies in the trash
    c.delete(f"/api/solves/{rows()[0]['id']}")
    assert send(mine) == (0, 50, 2)
    with main.con:
        main.con.execute("UPDATE solves SET session='renamed'")
    assert send(mine) == (0, 50, 2)
    with main.con:
        main.con.execute("DELETE FROM trash")
    assert send(mine)[0] <= 1                                          # gone for good, so nothing here remembers it


def test_a_longer_export_brings_only_what_is_new():
    mine = times(1, 50)
    send(mine)
    c.delete(f"/api/solves/{rows()[7]['id']}")
    assert send([*mine, *times(2, 9)]) == (9, 50, 1)


def test_other_lists_are_not_taken_for_known():
    send(times(1, 200))
    assert send(times(3, 50), "b") == (50, 0, 0)
    rng = random.Random(5)
    rough = [[float(rng.randint(10, 17)) for _ in range(n)] for n in (600, 40, 15, 12)]       # whole seconds: equal ones by the dozen
    assert [send(x, f"rough {i}")[0] for i, x in enumerate(rough)] == [600, 40, 15, 12]
    assert send([12.5], "one") == (1, 0, 0) and send([12.5], "two") == (1, 0, 0)            # one equal time proves nothing


def test_two_exports_of_one_timer_are_the_same_solves():
    here = Known([{"id": 1, "session": "a", "scramble": "R U  F", "time_ms": 12345, "ts": "t1"}, {"id": 2, "session": "a", "scramble": "R", "time_ms": 12345, "ts": "t2"}], [])
    assert here.find(12340, "R U F", "another way to write t1") == 0 and here.find(12340, "R U F", None) is None
    assert here.find(12350, "R", None) == 0
    assert here.find(12340, "L", None) is None


def test_a_session_in_the_trash_is_not_brought_back_double():
    data = {"session1": [[[0, 11000 + 7 * i], f"R{i} U", "", 1700000000 + i] for i in range(3)], "properties": {"sessionData": json.dumps({"1": {"name": "home", "opt": {}}})}}
    assert send(data)[0] == 3
    name = rows()[0]["session"]
    c.delete(f"/api/sessions/3x3/{name}")
    assert not rows() and send(data) == (0, 3, 3)
    c.post("/api/solve-list/trash/restore", json={"all": True})
    assert len(rows()) == 3 and send(data) == (0, 3, 0)


def test_a_step_of_an_update_runs_once_when_the_app_is_opened_twice(monkeypatch):
    """The other copy finishes the step between our first look at the marker and our write."""
    name, version = alg_moves.MARKERS[-1]
    was, looks, ran = main._setting(name), [], []
    monkeypatch.setattr(alg_moves, "whole_top_rows", lambda con: ran.append(1))
    real = alg_moves._done
    monkeypatch.setattr(alg_moves, "_done", lambda con, n, v: False if n == name and not looks.append(1) and len(looks) == 1 else real(con, n, v))
    alg_moves.run(main.con, main.CASES)
    assert len(looks) == 2 and not ran and main._setting(name) == was


def test_an_old_reading_is_not_kept_for_new_data(monkeypatch):
    """A write while the cases are read has to wait, or be seen afterwards."""
    real, writers = main._read_states, []

    def slow():
        out = real()
        t = threading.Thread(target=lambda: c.post("/api/custom_alg/oll/27", json={"alg": "U U' R U R' U R U2 R'"}))
        t.start(); writers.append(t); t.join(.3)
        return out
    monkeypatch.setattr(main, "_read_states", slow)
    main._states_kept[0] = None
    main._states()
    monkeypatch.undo()
    for t in writers:
        t.join()
    try:
        assert main._states()["oll:27"]["custom_algs"]
    finally:
        with main.con:
            main.con.execute("UPDATE case_state SET custom_algs='[]',active_alg=0 WHERE stage='oll' AND case_id='27'")


def test_left_hand_algs_of_another_computer_can_be_taken_back():
    row = lambda algs, at: {"stage": "oll", "case_id": "1", "status": "unseen", "comfort": 3, "active_alg": at, "custom_algs": json.dumps(algs), "reps": 0, "updated": "2026-12-01T00:00:00+00:00", "telemetry": "{}"}
    d = lambda r, settings: {"solves": [], "case_state": [r], "review_log": [], "confusion": [], "settings": settings}
    did = {"oll:1": {"alg": "L", "was": "R", "added": True}, "oll:2": {"alg": "L", "was": "R", "added": True}}
    there = d(row(["L"], 2), [{"key": "left_switch", "value": json.dumps(did)}])
    record = lambda out: [json.loads(r["value"]) for r in out["settings"] if r["key"] == "left_switch"]
    assert record(joining.joined(d(row([], 0), []), there)[0]) == [{"oll:1": did["oll:1"]}]             # only the case that came along
    assert record(joining.joined(d(row(["M"], 2), []), there)[0]) == []                                   # your own choice stays, and with it no record


def test_a_damaged_letter_stops_nothing(tmp_path):
    from app import db
    con = db.connect(tmp_path / "one.db")
    with con:
        con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,note,ts) VALUES('3x3','main','R U',12000,'',CAST(x'6f6bff21' AS TEXT),'2026-12-01T00:00:00+00:00')")
        con.execute("INSERT OR REPLACE INTO settings(key,value) VALUES('prefs',CAST(x'7b2261223a2278ff227d' AS TEXT))")
    con.close()
    con = db.connect(tmp_path / "one.db")
    assert con.execute("SELECT note FROM solves").fetchone()["note"] == "ok\ufffd!"
    assert json.loads(con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()["value"]) == {"a": "x\ufffd"}
    con.close()
