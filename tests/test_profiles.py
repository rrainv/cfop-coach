"""Profiles (app/profiles.py). Each test gets a main database of its own, swapped into the app's one connection."""
import json
import os
import sqlite3
import tempfile
import threading
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import db, main, profiles as pm
from tests import conftest

c = TestClient(main.app)
p = main.app.state.profiles
SWITCH = {"x-cfop": "1"}


@pytest.fixture(autouse=True)
def fresh():
    """A new main database and no other profiles; afterwards the app has its test database back."""
    was = p.main_path
    start = Path(tempfile.mkdtemp()) / "user.db"
    main.con.replace_with(db.connect(start))
    p.main_path, p.open_id = start, pm.MAIN
    p.folder, p.listing = pm.places(start)
    yield start
    p.open(pm.MAIN) if p.open_id != pm.MAIN else None
    main.con.replace_with(db.connect(was))
    p.main_path = was
    p.folder, p.listing = pm.places(was)


def solve(ms=9000, **headers):
    return c.post("/api/solves", json={"event": "3x3", "time_ms": ms, "scramble": "R U"}, headers=headers)


def times():
    return sorted(r["time_ms"] for r in c.get("/api/export").json()["solves"])


def make(name):
    r = c.post("/api/profiles", json={"name": name})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def switch(pid, **headers):
    return c.post(f"/api/profiles/{pid}/open", headers={**SWITCH, **headers})


def names():
    return {x["name"]: x for x in c.get("/api/profiles").json()["profiles"]}


def test_no_default_of_the_tests_is_the_real_data():
    assert Path(tempfile.gettempdir()).resolve() in Path(os.environ["CFOP_DB"]).resolve().parents
    for real in (conftest._ROOT / "data" / "user.db", conftest._ROOT / "data" / "profiles" / "a.db", conftest._ROOT / "data" / "profiles.json",
                 *([Path(conftest._REAL_APPDATA) / "CFOPCoach" / "user.db"] if conftest._REAL_APPDATA else [])):
        with pytest.raises(RuntimeError):
            sqlite3.connect(str(real))
    assert os.environ["APPDATA"] != conftest._REAL_APPDATA


def test_one_person_gets_no_new_files(fresh):
    solve()
    assert c.get("/api/profiles").json()["profiles"][0] | {"last": None} == {"id": "main", "name": "Main", "main": True, "solves": 1, "last": None}
    assert not p.folder.exists() and not p.listing.exists()


def test_data_stays_apart_both_ways(fresh):
    solve(1000)
    c.put("/api/prefs", json={"theme": "light", "last": "main"})
    c.put("/api/settings", json={"new_per_day": 4, "target_oll": 9.0, "auto_update": False})
    other = make("Kid")
    assert switch(other).status_code == 200
    assert times() == [] and c.get("/api/prefs").json() == {"theme": "light"}       # only the look comes along
    cfg = c.get("/api/settings").json()
    assert (cfg["new_per_day"], cfg["target_oll"], cfg["auto_update"]) == (2, 1.2, False)
    assert main.queue.TARGET["oll"] == 1.2                                           # the scheduler's numbers are not carried over
    assert c.get("/api/welcome").json()["needed"] is True
    solve(2000)
    c.put("/api/state/oll/27", json={"status": "mastered"})
    switch("main")
    assert times() == [1000] and c.get("/api/state").json()["oll:27"]["status"] == "unseen"
    assert main.queue.TARGET["oll"] == 9.0 and c.get("/api/prefs").json()["last"] == "main"
    switch(other)
    assert times() == [2000] and c.get("/api/state").json()["oll:27"]["status"] == "mastered"
    assert {k: v["solves"] for k, v in names().items()} == {"Main": 1, "Kid": 1}


def test_a_switch_during_writes_loses_and_mixes_nothing(fresh):
    other = make("Kid")
    stop, done, bad = threading.Event(), {"main": [], other: []}, []

    def writer(start):
        client, n = TestClient(main.app), start
        who = "main"
        while not stop.is_set():
            n += 1
            r = client.post("/api/solves", json={"event": "3x3", "time_ms": n, "scramble": "R"}, headers={"x-profile": who})
            if r.status_code == 200:
                done[who].append(n)
            elif r.headers.get("x-profile-stale"):
                who = other if who == "main" else "main"
            else:
                bad.append(r.text)

    workers = [threading.Thread(target=writer, args=(i * 100000,)) for i in range(4)]
    for w in workers:
        w.start()
    try:
        for i in range(12):
            threading.Event().wait(.05)
            assert switch(other if i % 2 == 0 else "main").status_code == 200
    finally:
        stop.set()
        for w in workers:
            w.join(30)
    assert not bad
    for pid in ("main", other):
        assert switch(pid).status_code == 200
        assert times() == sorted(done[pid]) and done[pid]


def test_a_switch_waits_for_a_write_that_is_running(fresh):
    other = make("Kid")
    inside, go = threading.Event(), threading.Event()

    def slow():
        with main.con:
            inside.set()
            go.wait(10)
            main.con.execute("INSERT INTO solves(event,time_ms) VALUES('3x3',1)")

    w = threading.Thread(target=slow)
    w.start()
    inside.wait(10)
    s = threading.Thread(target=lambda: switch(other))
    s.start()
    s.join(.3)
    assert s.is_alive() and p.open_id == "main"
    go.set()
    w.join(10)
    s.join(10)
    assert p.open_id == other and times() == []
    switch("main")
    assert times() == [1]


def test_a_stale_tab_is_refused(fresh):
    first = c.get("/api/prefs").headers["x-profile"]
    other = make("Kid")
    switch(other)
    r = solve(**{"x-profile": first})
    assert r.status_code == 409 and r.headers["x-profile-stale"] == "1" and "Reload" in r.json()["detail"]
    assert c.put("/api/prefs", json={"a": "b"}, headers={"x-profile": first}).status_code == 409
    assert switch("main", **{"x-profile": first}).status_code == 409
    assert c.get("/api/export", headers={"x-profile": first}).status_code == 409
    assert times() == [] and "a" not in c.get("/api/prefs").json()
    assert solve(**{"x-profile": other}).status_code == 200


def test_another_website_cannot_switch(fresh):
    other = make("Kid")
    assert c.post(f"/api/profiles/{other}/open").status_code == 403 and p.open_id == "main"


@pytest.mark.parametrize("text", ["{not json", "[]", '{"profiles": 3}', '{"current": {"a": 1}, "profiles": {"x": 4}}', ""])
def test_a_broken_list_falls_back_to_main_and_keeps_every_file(fresh, text):
    solve(1000)
    other = make("Kid")
    switch(other)
    solve(2000)
    switch("main")
    p.listing.write_text(text, "utf-8")
    assert p.read()["current"] == "main"
    p.resume()
    assert p.open_id == "main" and times() == [1000]
    assert set(names()) == {"Main", "Kid"}                  # the file beside the database still knows the name
    broke = p._parse() is None
    make("Third")
    assert p.path(other).is_file() and set(names()) == {"Main", "Kid", "Third"}
    assert [f.read_text("utf-8") for f in p.listing.parent.glob("profiles.json.broken-*")] == ([text] if broke else [])


def test_an_unlisted_database_is_offered_again(fresh):
    p.folder.mkdir()
    found = db.connect(p.folder / "old-laptop.db")
    found.execute("INSERT INTO solves(event,time_ms) VALUES('3x3',7)")
    found.commit()
    found.close()
    (p.folder / "junk.db").write_bytes(b"this is not a database at all, not even a little" * 40)
    rows = {x["id"]: x for x in c.get("/api/profiles").json()["profiles"]}
    assert rows["old-laptop"]["solves"] == 1 and rows["junk"]["solves"] is None
    assert switch("junk").status_code == 409 and p.open_id == "main" and solve().status_code == 200
    assert switch("old-laptop").status_code == 200 and times() == [7]


def test_it_opens_again_where_you_left_and_on_main_when_that_file_is_gone(fresh):
    other = make("Kid")
    switch(other)
    assert json.loads(p.listing.read_text("utf-8"))["current"] == other
    p.open(pm.MAIN)
    data = p.read()
    data["current"] = other
    p.write(data)
    p.resume()
    assert p.open_id == other
    p.open(pm.MAIN)
    data["current"] = "gone"
    p.write(data)
    p.resume()
    assert p.open_id == "main" and not p.path("gone").exists()


def test_delete_can_be_undone_by_moving_the_file_back(fresh):
    other = make("Kid")
    switch(other)
    solve(5)
    assert c.delete(f"/api/profiles/{other}").status_code == 409          # the open one
    assert c.delete("/api/profiles/main").status_code == 409
    switch("main")
    assert c.delete(f"/api/profiles/{other}").status_code == 200
    assert set(names()) == {"Main"} and not p.path(other).exists()
    [kept] = (p.folder / "removed").glob("*.db")
    for f in (p.folder / "removed").iterdir():
        f.rename(p.folder / f.name)
    assert names()["Kid"]["solves"] == 1
    assert switch(kept.stem).status_code == 200 and times() == [5]


def test_ids_from_outside_cannot_leave_the_folder(fresh):
    for pid in ("..", "..%2Fuser", "a.b", "nothing"):
        assert switch(pid).status_code in (404, 405)
        assert c.delete(f"/api/profiles/{pid}").status_code in (404, 405)
    assert fresh.is_file()


def test_odd_names(fresh):
    for typed, kept in [('<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>'), ("../../user", "../../user"), ("  CON \t\n x ", "CON x"),
                        ("Zoë 魔方 \U0001F642", "Zoë 魔方 \U0001F642"), ("a‮b\x00c", "abc"), ('" & \' ;--', '" & \' ;--')]:
        pid = make(typed)
        assert kept in names() and pm._ID.match(pid) and p.path(pid).parent == p.folder
    for bad in ["", "   ", "x" * 41, 7, None, "main", "MAIN", "con X", "\ud800"]:
        assert c.post("/api/profiles", content=json.dumps({"name": bad}), headers={"content-type": "application/json"}).status_code == 422, repr(bad)
    assert c.put("/api/profiles/main", json={"name": "Me"}).status_code == 200
    assert "Me" in names() and c.put("/api/profiles/main", json={"name": "Me"}).status_code == 200


def test_the_main_file_is_still_what_an_older_version_expects(fresh):
    """Same tables and columns as before but for one column that may be empty (0.9.0 was tried on such a file and reads,
    writes and exports it), no new keys of ours, and the file never moves."""
    solve(1000)
    other = make("Kid")
    c.put("/api/profiles/main", json={"name": "Me"})
    switch(other)
    switch("main")
    old = sqlite3.connect(":memory:")
    old.executescript(db.SCHEMA)
    now = sqlite3.connect(str(fresh))
    shape = lambda k: {n: sql for n, sql in k.execute("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL")}
    then, here = shape(old), shape(now)
    assert here.pop("review_log") == then.pop("review_log")[:-1] + ", angle INTEGER)" and here == then
    keys = {r[0] for r in now.execute("SELECT key FROM settings")}
    assert not any("profile" in k for k in keys) and now.execute("SELECT COUNT(*) FROM solves").fetchone()[0] == 1
    now.close()
    assert p.path("main") == fresh


def test_a_backup_from_before_the_angle_column_restores(fresh):
    c.post("/api/review", json={"quiz": True, "stage": "pll", "case_id": "T", "rating": 3, "recog_ms": 900, "auf_ok": 1, "angle": 2})
    saved = c.get("/api/export").json()
    rows = saved["review_log"]
    assert rows and all(r.pop("angle", 0) == 2 for r in rows)
    assert c.post("/api/import/backup", json=saved).status_code == 200
    assert [r["angle"] for r in main.con.execute("SELECT angle FROM review_log")] == [None]


def test_backup_and_restore_stay_in_the_open_profile(fresh):
    solve(1000)
    saved = c.get("/api/export").json()
    other = make("Kid")
    switch(other)
    assert c.post("/api/import/backup", json=saved).status_code == 200 and times() == [1000]
    solve(3000)
    switch("main")
    assert times() == [1000] and saved["format"] == "cfop-coach-backup" and saved["version"] == 1


def test_an_experiment_database_never_sees_the_real_profiles():
    folder, listing = pm.places(Path("data") / "qa.db")
    assert (folder.name, listing.name) == ("qa.profiles", "qa.profiles.json")
    assert [x.name for x in pm.places(Path("data") / "user.db")] == ["profiles", "profiles.json"]


def test_a_switch_that_cannot_get_its_turn_gives_up():
    gate = pm.Gate()
    assert gate.enter()
    with pytest.raises(TimeoutError):
        with gate.alone(.05):
            pass
    assert gate.enter()                                     # and lets people in again


def test_a_deleted_profile_can_be_brought_back(fresh):
    p = fresh
    pid = make("Anna")
    switch(pid)
    solve(8000)
    switch("main")
    c.delete(f"/api/profiles/{pid}")
    assert set(names()) == {"Main"}
    [gone] = c.get("/api/profiles").json()["removed"]
    assert gone["name"] == "Anna" and gone["when"]
    make("anna")                                                  # the name is taken by now
    out = c.post(f"/api/profiles/removed/{gone['key']}").json()
    assert out["removed"] == [] and sorted(x["name"] for x in out["profiles"]) == ["Anna 2", "Main", "anna"]
    assert next(x["solves"] for x in out["profiles"] if x["name"] == "Anna 2") == 1
    for key in (gone["key"], "nothing", "..%2F..%2Fuser", "main"):
        assert c.post(f"/api/profiles/removed/{key}").status_code in (404, 405)
