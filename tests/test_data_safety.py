"""No solve is lost or changed without the user knowing: imports, restores, profiles. What the pages do about the same
things is in tests/page_run.mjs (its last block) and tests/test_pages_run.py."""
import json
import random
import threading
import time

import pytest
from fastapi.testclient import TestClient

from app import db, main, profiles as pm
from pipeline import sq1
from tests.test_profiles import c, fresh, make, p, switch      # noqa: F401  (fresh: a database of its own for each test)

pytestmark = pytest.mark.usefixtures("fresh")


def paste(text, session="t", event="3x3"):
    r = c.post("/api/import/cstimer", json={"data": text, "event": event, "session": session})
    assert r.status_code == 200, r.text
    return r.json()


def stored(session=None):
    rows = c.get("/api/export").json()["solves"]
    return [r for r in rows if session is None or r["session"] == session]


def put(time_ms, scramble, session="main", penalty="", ts="2026-01-01T00:00:00+00:00"):
    with main.con:
        main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,ts) VALUES('3x3',?,?,?,?,?)",
                         (session, scramble, time_ms, penalty, ts))


def restore(backup, **headers):
    return c.post("/api/import/backup", json=backup, headers=headers)


# ---- 1: bare times
def test_an_equal_time_alone_does_not_drop_a_solve():
    paste("12.34\n13.00")
    paste("12.34\n11.50")
    assert [r["time_ms"] for r in stored()] == [12340, 13000, 12340, 11500]


def test_every_dnf_of_another_list_is_kept():
    paste("10.00\nDNF")
    paste("11.00\nDNF\n12.00\nDNF")
    assert [r["penalty"] for r in stored()].count("DNF") == 3


def test_the_same_list_again_adds_nothing_and_a_longer_one_only_its_tail():
    paste("12.34\nDNF\n13.00+")
    assert paste("12.34\nDNF\n13.00+")["skipped"] == 3
    assert paste("12.34\nDNF")["skipped"] == 2                               # an older export of the same session
    r = paste("12.34\nDNF\n13.00+\n14.00\n12.34")
    assert (r["skipped"], r["imported"][0]["count"], len(stored())) == (3, 2, 5)


# ---- 9: the app's own export
def test_the_apps_own_text_export_adds_nothing_although_it_rounds():
    put(12345.678, "R U F")
    put(9004.4, "R2 D'", penalty="+2")
    put(61234.9, None)                                                       # typed, without a scramble
    text = c.get("/api/solve-list/export", params={"event": "3x3", "kind": "txt"}).text
    assert paste(text, session="main")["skipped"] == 3 and len(stored()) == 3
    scrambled = "\n".join(x for x in text.splitlines() if " R" in x)
    assert paste(scrambled, session="elsewhere")["skipped"] == 2 and len(stored()) == 3      # any session of the event


def test_two_real_equal_solves_stay_two():
    put(10001, "R U")
    r = paste("10.00   R U\n10.00   R U")
    assert (r["skipped"], len(stored())) == (1, 2)


# ---- 10
@pytest.mark.parametrize("bad", [{"session": 5}, {"session": ["a"]}, {"event": ["3x3"]}, {"event": {}}, {"event": 3}])
def test_a_session_or_event_that_is_not_text_is_refused(bad):
    quiet = TestClient(main.app, raise_server_exceptions=False)
    for data in ("12.34", {"session1": [[[0, 1000], "R"]]}):
        assert quiet.post("/api/import/cstimer", json={"data": data, **bad}).status_code == 422
    assert stored() == []


def test_a_null_session_is_no_session():
    assert c.post("/api/import/cstimer", json={"data": "12.34", "session": None}).status_code == 200
    assert stored()[0]["session"] == "imported"


# ---- 8
@pytest.mark.parametrize("column,value", [("time_ms", "fast"), ("time_ms", None), ("time_ms", True), ("time_ms", 1e300),
                                          ("penalty", "+4"), ("penalty", "dnf"), ("penalty", None), ("penalty", [1])])
def test_a_backup_with_a_broken_solve_changes_nothing(column, value):
    put(1000, "R")
    backup = c.get("/api/export").json()
    backup["solves"][0][column] = value
    backup["solves"][0]["scramble"] = "changed"
    assert restore(backup).status_code == 422
    assert stored()[0]["scramble"] == "R"


def test_a_backup_of_an_early_version_still_restores():
    put(-500, None, penalty="+2")                        # v0.3 read "1.50+" from text as this
    put(0, None, penalty="DNF")
    backup = c.get("/api/export").json()
    for r in backup["solves"]:
        del r["note"]
    for t in ("bld_words", "drills", "bld_ideas", "milestones", "looks"):
        del backup[t]
    assert restore(backup).status_code == 200 and len(stored()) == 2


# ---- 6
@pytest.mark.parametrize("mine,theirs", [(False, True), (True, False), (False, None), (None, False)])
def test_a_restore_keeps_how_this_computer_updates(mine, theirs):
    def have(value):
        with main.con:
            main.con.execute("DELETE FROM settings WHERE key='auto_update'")
            if value is not None:
                main.con.execute("INSERT INTO settings VALUES('auto_update',?)", (json.dumps(value),))
    have(theirs)
    backup = c.get("/api/export").json()
    have(mine)
    assert restore(backup).status_code == 200
    row = main.con.execute("SELECT value FROM settings WHERE key='auto_update'").fetchone()
    assert (json.loads(row["value"]) if row else None) == mine


# ---- 4
def test_a_page_from_before_a_restore_is_refused_and_a_new_one_works():
    put(1000, "R")
    before = c.get("/api/prefs").headers["x-profile"]
    backup = c.get("/api/export").json()
    assert restore(backup, **{"x-profile": before}).status_code == 200
    sid = stored()[0]["id"]
    r = c.delete(f"/api/solves/{sid}", headers={"x-profile": before})
    assert r.status_code == 409 and r.headers["x-profile-stale"] == "restore" and "restored" in r.json()["detail"]
    assert len(stored()) == 1
    after = c.get("/api/prefs").headers["x-profile"]                          # the window that restored, reloaded
    assert after != before and c.patch(f"/api/solves/{sid}", json={"note": "mine"}, headers={"x-profile": after}).status_code == 200
    assert restore(c.get("/api/export").json()).status_code == 200            # the same backup again changes it again
    assert c.get("/api/prefs", headers={"x-profile": after}).status_code == 409
    newest = c.get("/api/prefs").headers["x-profile"]
    assert newest not in (before, after)
    assert pm.Profiles(db.connect(p.main_path), lambda: None).mark() == newest          # after a server restart too


def test_a_page_of_another_profile_is_still_told_so():
    first = c.get("/api/prefs").headers["x-profile"]
    assert switch(make("Kid")).status_code == 200
    r = c.get("/api/prefs", headers={"x-profile": first})
    assert r.status_code == 409 and r.headers["x-profile-stale"] == "1"


def test_a_restore_waits_for_a_request_that_is_running():
    backup = c.get("/api/export").json()
    assert p.gate.enter()                                                     # a request in the middle of its work
    got = []
    t = threading.Thread(target=lambda: got.append(restore(backup).status_code), daemon=True)
    try:
        t.start()
        t.join(1)
        assert not got
    finally:
        p.gate.leave()
    t.join(20)
    assert got == [200]


# ---- 2
def answered(url, within):
    got = []
    t = threading.Thread(target=lambda: got.append(c.get(url).status_code), daemon=True)
    t.start()
    t.join(within)
    return got[0] if got else None, t


@pytest.mark.parametrize("url", ["/api/eo/lesson", "/api/inspect/task", "/api/tools/xxcross?scramble=R&seconds=1"])
def test_what_touches_no_database_is_not_held_up_by_a_switch(url):
    with p.gate.alone(1):
        status, t = answered(url, 4 if "lesson" in url else 60)
    t.join(60)
    assert status == 200


def test_a_long_search_does_not_keep_a_profile_from_being_opened(monkeypatch):
    from pipeline import xxcross
    started, go = threading.Event(), threading.Event()
    monkeypatch.setattr(xxcross, "solve", lambda *a, **k: (started.set(), go.wait(30), {})[-1])
    other = make("Kid")
    search = threading.Thread(target=lambda: c.get("/api/tools/xxcross?scramble=R"), daemon=True)
    search.start()
    try:
        assert started.wait(30)
        assert switch(other).status_code == 200
    finally:
        go.set()
        search.join(30)


def test_requests_are_not_held_long_while_a_switch_waits_and_it_never_goes_ahead():
    other = make("Kid")
    assert p.gate.enter()                                                     # a database request that does not end
    try:
        got = []
        t = threading.Thread(target=lambda: got.append(switch(other).status_code), daemon=True)
        t.start()
        time.sleep(.3)
        began = time.monotonic()
        assert c.get("/api/prefs").status_code == 200
        assert time.monotonic() - began < 9
        t.join(10)
        assert got == [409] and p.open_id == pm.MAIN
    finally:
        p.gate.leave()


# ---- 7
def test_a_profile_that_cannot_be_opened_is_named_once():
    pid = make("Kid <1>")
    assert switch(pid).status_code == 200 and switch("main").status_code == 200
    p.write({**p.read(), "current": pid})
    p.path(pid).write_bytes(b"not a database" * 200)
    for end in ("-wal", "-shm"):
        p.path(pid).with_name(p.path(pid).name + end).unlink(missing_ok=True)
    p.resume()
    assert p.open_id == pm.MAIN
    assert c.get("/api/profiles").json()["unopened"] == {"name": "Kid <1>", "main": "Main"}
    assert "unopened" not in c.get("/api/profiles").json()


def test_a_start_that_goes_well_says_nothing():
    p.write({**p.read(), "current": make("Kid")})
    p.resume()
    assert "unopened" not in c.get("/api/profiles").json()


# ---- 11
def test_a_huge_square1_paste_is_read_in_linear_time():
    began = time.monotonic()
    with pytest.raises(ValueError):
        sq1.parse("1,0 /" + " " * 100_000 + "x")
    assert sq1.parse("( 1 , 0 )/\n -3 ,  -1 /") == [(1, 0), "/", (-3, -1), "/"]
    assert time.monotonic() - began < 3


@pytest.mark.parametrize("event", ["square1", "3x3", "megaminx"])
def test_one_scramble_over_1000_characters_is_refused_with_its_line(event):
    good = {"square1": "1,0 / 3,0 /", "3x3": "R U F", "megaminx": "R++ D-- U'"}[event]
    r = c.post("/api/own-scrambles/check", json={"event": event, "text": f"1) {good}\n2) " + "R " * 600}).json()
    assert len(r["scrambles"]) == 1 and r["errors"][0]["line"] == 2 and "1000 characters" in r["errors"][0]["why"]
