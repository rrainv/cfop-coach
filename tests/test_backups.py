"""Automatic backups and the factory reset (app/backup_api.py). Each test gets a main database of its own, swapped into the
app's one connection, with its backups, profiles and errors.log beside it in a temporary folder."""
import json
import os
import sqlite3
import subprocess
import tempfile
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import backup_api, db, main, profiles as pm

c = TestClient(main.app)
p = main.app.state.profiles
b = main.app.state.backups
log = main.app.state.error_log
OWN = {"x-cfop": "1"}


def point_at(start: Path):
    main.con.replace_with(db.connect(start))
    p.main_path, p.open_id, p.unopened = start, pm.MAIN, None
    p.folder, p.listing = pm.places(start)


@pytest.fixture(params=["user.db"])
def fresh(request, monkeypatch):
    was = p.main_path
    start = Path(tempfile.mkdtemp()) / request.param
    point_at(start)
    p.opened()
    monkeypatch.setattr(log, "file", start.parent / "errors.log")
    b._solves.clear()
    yield start
    if p.open_id != pm.MAIN:
        p.open(pm.MAIN)
    point_at(was)


def solve(ms=9000):
    assert c.post("/api/solves", json={"event": "3x3", "time_ms": ms, "scramble": "R U"}).status_code == 200


def times():
    return sorted(r["time_ms"] for r in c.get("/api/export").json()["solves"])


def make(name):
    r = c.post("/api/profiles", json={"name": name})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def switch(pid):
    assert c.post(f"/api/profiles/{pid}/open", headers=OWN).status_code == 200


def backups():
    return c.get("/api/backups").json()


def names():
    return [x["name"] for x in backups()["backups"]]


def now_backup():
    r = c.post("/api/backups", headers=OWN)
    assert r.status_code == 200, r.text
    return r.json()


def choose(path):
    return c.put("/api/backups/folder", json={"path": str(path)}, headers=OWN)


def reset(keep=None, phrase="DELETE EVERYTHING", **headers):
    body = {"phrase": phrase} if keep is None else {"phrase": phrase, "keep": keep}
    return c.post("/api/reset", json=body, headers={**OWN, **headers})


def age(folder, name, hours, profile="main"):
    """Gives a backup the name of one made some hours ago."""
    new = f"{profile}-{datetime.now(timezone.utc) - timedelta(hours=hours):%Y%m%d-%H%M%S}.json"
    os.replace(folder / name, folder / new)
    return new


def old_files(folder, n, profile="main"):
    folder.mkdir(exist_ok=True)
    made = [f"{profile}-202001{d:02d}-120000.json" for d in range(1, n + 1)]
    for name in made:
        (folder / name).write_text("{}", "utf-8")
    return made


# ---------------- backups ----------------
def test_the_tests_make_no_backups_of_their_own(fresh):
    assert os.environ["CFOP_NO_BACKUP"] == "1"
    solve()
    saved = c.get("/api/export").json()
    assert c.post("/api/import/backup", json=saved).status_code == 200
    assert not (fresh.parent / "backups").exists()


def test_a_backup_is_the_export_and_is_listed(fresh):
    assert backups() == {"folder": str(fresh.parent / "backups"), "second": "", "problem": "", "backups": []}
    solve(1000)
    out = now_backup()
    [row] = out["backups"]
    assert set(row) == {"name", "profile", "when", "size", "solves"} and row["profile"] == "main" and row["solves"] == 1
    f = fresh.parent / "backups" / row["name"]
    assert row["size"] == f.stat().st_size and backup_api._NAME.fullmatch(row["name"]) and datetime.fromisoformat(row["when"])
    data, export = json.loads(f.read_text("utf-8")), c.get("/api/export").json()
    assert data.pop("profile") == "Main" and data.pop("exported") and export.pop("exported") and data == export
    assert [x.name for x in f.parent.iterdir()] == [row["name"]]          # no temporary file is left
    now_backup()                                                          # the same second: another name, newest first
    assert len(names()) == 2 and names()[1] == row["name"]


def test_changes_need_the_header(fresh):
    assert c.post("/api/backups").status_code == 403
    assert c.post("/api/backups/main-20200101-120000.json/restore").status_code == 403
    assert c.put("/api/backups/folder", json={"path": ""}).status_code == 403
    assert c.post("/api/reset", json={"phrase": "DELETE EVERYTHING"}).status_code == 403
    assert not (fresh.parent / "backups").exists()


def test_it_is_written_when_due_and_changed(fresh):
    folder = fresh.parent / "backups"
    c.get("/api/state")                                                   # rows for every case, none of them touched
    backup_api.maybe_backup()
    assert not folder.exists()
    solve(1000)
    backup_api.maybe_backup()
    [first] = names()
    solve(2000)
    backup_api.maybe_backup()
    assert names() == [first]                                             # not 24 hours old
    first = age(folder, first, 25)
    backup_api.maybe_backup()
    assert len(names()) == 2
    newest = age(folder, names()[0], 30)
    os.remove(folder / first)
    backup_api.maybe_backup()
    assert names() == [newest]                                            # old, but nothing has changed
    (folder / newest).write_text("{broken", "utf-8")
    backup_api.maybe_backup()
    assert len(names()) == 2 and backups()["backups"][1]["solves"] is None


def test_a_touched_case_alone_is_worth_keeping(fresh):
    assert c.post("/api/review", json={"stage": "pll", "case_id": "T", "rating": 3}).status_code == 200
    backup_api.maybe_backup()
    assert len(names()) == 1


def test_maybe_backup_never_raises_and_waits_for_a_switch(fresh, monkeypatch):
    solve()
    with p.gate.alone(1):
        t = threading.Thread(target=backup_api.maybe_backup)
        t.start()
        t.join(.4)
        assert t.is_alive() and not (fresh.parent / "backups").exists()
    t.join(10)
    assert len(names()) == 1
    (fresh.parent / "backups" / names()[0]).unlink()
    monkeypatch.setattr(b, "export", lambda: 1 / 0)
    backup_api.maybe_backup()
    assert names() == [] and p.gate._inside == 0


def test_only_the_newest_ten_of_each_profile_are_kept(fresh):
    folder = fresh.parent / "backups"
    old = old_files(folder, 12)
    theirs = old_files(folder, 12, "kid")
    foreign = ["notes.txt", "main-20200101-120000.json.bak", "main-2020-01-01.json", "main copy-20200101-120000.json"]
    for name in foreign:
        (folder / name).write_text("mine", "utf-8")
    (folder / "main-20190101-120000.json").mkdir()
    solve()
    now_backup()
    assert names()[1:] == old[::-1][:9] and len(names()) == 10
    assert all((folder / n).exists() for n in theirs + foreign + ["main-20190101-120000.json"])


def test_the_backups_shown_are_the_open_profile_s(fresh):
    solve()
    [mine] = [x["name"] for x in now_backup()["backups"]]
    other = make("Kid")
    switch(other)
    assert names() == []
    assert c.post(f"/api/backups/{mine}/restore", headers=OWN).status_code == 404
    [theirs] = [x["name"] for x in now_backup()["backups"]]
    assert theirs.startswith(other + "-")


def test_restore(fresh):
    solve(1000)
    [saved] = [x["name"] for x in now_backup()["backups"]]
    solve(2000)
    page = c.get("/api/prefs").headers["x-profile"]
    r = c.post(f"/api/backups/{saved}/restore", headers=OWN)
    assert r.status_code == 200 and r.json()["solves"] == 1 and times() == [1000]
    assert len(names()) == 2                                              # what there was is saved first
    before = json.loads((fresh.parent / "backups" / names()[0]).read_text("utf-8"))
    assert sorted(x["time_ms"] for x in before["solves"]) == [1000, 2000]
    assert c.post("/api/solves", json={"event": "3x3", "time_ms": 1}, headers={"x-profile": page}).status_code == 409


def test_restoring_the_oldest_does_not_prune_it(fresh):
    solve(1000)
    folder = fresh.parent / "backups"
    [saved] = [x["name"] for x in now_backup()["backups"]]
    oldest = age(folder, saved, 24 * 900)
    old_files(folder, 9)
    assert c.post(f"/api/backups/{oldest}/restore", headers=OWN).status_code == 200
    assert (folder / oldest).is_file() and times() == [1000]


def test_bad_names_and_broken_files(fresh):
    solve(1000)
    folder = fresh.parent / "backups"
    now_backup()
    (fresh.parent / "x-20200101-120000.json").write_text("{}", "utf-8")
    for bad in ("..%2Fx", "../x", "..%5Cx-20200101-120000.json", "user.db", "main-20200101-120000.json.bak", "main-20200101-120000.json"):
        assert c.post(f"/api/backups/{bad}/restore", headers=OWN).status_code in (404, 405), bad
    for i, text in enumerate(("{broken", "[1]", '{"format": "other"}', '{"format": "cfop-coach-backup", "solves": []}')):
        name = f"main-2020020{i + 1}-120000.json"
        (folder / name).write_text(text, "utf-8")
        r = c.post(f"/api/backups/{name}/restore", headers=OWN)
        assert r.status_code == 422 and times() == [1000], text


def test_no_restore_without_a_backup_first(fresh, monkeypatch):
    solve(1000)
    [saved] = [x["name"] for x in now_backup()["backups"]]
    export = c.get("/api/export").json()
    solve(2000)
    monkeypatch.setattr(backup_api, "_write", lambda *a: (_ for _ in ()).throw(OSError("full")))
    assert c.post(f"/api/backups/{saved}/restore", headers=OWN).status_code == 409 and times() == [1000, 2000]
    assert c.post("/api/backups", headers=OWN).status_code == 409
    monkeypatch.delenv("CFOP_NO_BACKUP")
    assert c.post("/api/import/backup", json=export).status_code == 409 and times() == [1000, 2000]


def test_an_import_saves_what_there_is_first(fresh, monkeypatch):
    export = c.get("/api/export").json()
    solve(2000)
    monkeypatch.delenv("CFOP_NO_BACKUP")
    assert c.post("/api/import/backup", json={"format": "x"}).status_code == 422 and names() == []
    assert c.post("/api/import/backup", json=export).status_code == 200 and times() == []
    [row] = backups()["backups"]
    assert row["solves"] == 1


def test_the_second_folder(fresh):
    second = Path(tempfile.mkdtemp())
    sub = second / "Cubing Atlas backups" / backup_api._computer()
    solve()
    r = choose(second)
    assert r.status_code == 200 and r.json()["second"] == str(second) and not sub.exists()
    assert json.loads((fresh.parent / "backups.json").read_text("utf-8"))["folder"] == str(second)
    sub.mkdir(parents=True)
    theirs = old_files(sub, 12, "kid")
    old_files(sub, 12)
    (sub / "photo.jpg").write_bytes(b"x")
    out = now_backup()
    mine = sorted(f.name for f in sub.glob("main-*.json"))
    assert out["problem"] == "" and len(mine) == 10 and (sub / "photo.jpg").exists() and all((sub / n).exists() for n in theirs)
    assert (sub / mine[-1]).read_bytes() == (fresh.parent / "backups" / out["backups"][0]["name"]).read_bytes()
    other = make("Kid")
    switch(other)
    assert backups()["second"] == str(second)                             # of the computer, not of the profile
    switch("main")
    assert choose("").json()["second"] == ""


def test_a_second_folder_that_fails_is_told(fresh):
    second = Path(tempfile.mkdtemp()) / "usb"
    second.mkdir()
    solve()
    choose(second)
    (second / "Cubing Atlas backups").write_text("a file in the way", "utf-8")
    out = now_backup()
    assert len(out["backups"]) == 1 and str(second) in out["problem"] and "written" in out["problem"]
    (second / "Cubing Atlas backups").unlink()
    second.rmdir()
    out = now_backup()
    assert len(out["backups"]) == 2 and "cannot be found" in out["problem"] and not second.exists()
    assert backups()["problem"] == out["problem"]
    second.mkdir()
    assert now_backup()["problem"] == ""


def test_which_folders_can_be_chosen(fresh, monkeypatch):
    solve()
    now_backup()
    a_file = fresh.parent / "a.txt"
    a_file.write_text("x", "utf-8")
    for bad in ("relative", "nowhere/at/all", str(fresh.parent / "missing"), str(a_file), str(fresh.parent / "backups"),
                str(fresh.parent / "backups") + os.sep, "a\x00b", 5, None):
        r = c.put("/api/backups/folder", json={"path": bad}, headers=OWN)
        assert r.status_code == 422 and r.json()["detail"].endswith("."), bad

    def refused(**kw):
        raise PermissionError("read only")
    monkeypatch.setattr(backup_api.tempfile, "TemporaryFile", refused)
    assert choose(tempfile.mkdtemp()).status_code == 422 and backups()["second"] == ""


# ---------------- factory reset ----------------
def everything(fresh):
    """Some of all there can be. Returns the second profile and the chosen folder."""
    second = Path(tempfile.mkdtemp())
    solve(1000)
    c.put("/api/prefs", json={"note": "secret-word-zebra"})
    c.put("/api/settings", json={"new_per_day": 7})
    c.put("/api/profiles/main", json={"name": "Me"})
    other, gone = make("Kid"), make("Gone")
    assert c.delete(f"/api/profiles/{gone}").status_code == 200
    choose(second)
    now_backup()
    switch(other)
    solve(2000)
    now_backup()
    log.add("test", "something failed")
    return other, second


def a_new_database():
    con = db.connect(Path(tempfile.mkdtemp()) / "user.db")
    with con:
        for key, value in main.con.execute("SELECT key,value FROM settings").fetchall():
            if key.startswith("alg_lists") or key == "plan_version":
                con.execute("INSERT INTO settings(key,value) VALUES(?,?)", (key, value))
    return con


def as_on_the_first_start(fresh):
    assert p.open_id == "main" and p.ids() == ["main"] and not p.listing.exists() and not log.file.exists()
    assert not (fresh.parent / f"{pm.stem(fresh)}backups.json").exists()
    for t in main.BACKUP_TABLES:
        rows = [dict(r) for r in main.con.execute(f"SELECT * FROM {t}")]
        if t == "settings":
            assert {r["key"] for r in rows} == {"alg_lists", "alg_lists_1lll", "alg_lists_oh", "alg_lists_order", "alg_lists_big", "alg_lists_bld", "alg_lists_second", "alg_lists_fto", "plan_version", "restored"}
        else:
            assert rows == [], t
    assert c.get("/api/settings").json()["new_per_day"] == 2 and c.get("/api/prefs").json() == {}
    assert c.get("/api/welcome").json()["needed"] is True
    listed = c.get("/api/profiles").json()
    assert [(x["name"], x["solves"]) for x in listed["profiles"]] == [("Main", 0)] and "unopened" not in listed
    for f in (fresh, fresh.with_name(fresh.name + "-wal")):
        assert not f.exists() or b"secret-word-zebra" not in f.read_bytes()


@pytest.mark.parametrize("fresh", ["user.db", "qa.db"], indirect=True)
def test_reset_keeping_copies(fresh):
    other, second = everything(fresh)
    stem = pm.stem(fresh)
    page = c.get("/api/prefs").headers["x-profile"]
    r = reset(phrase="  delete everything ")                              # keep is the default
    assert r.status_code == 200, r.text
    kept = Path(r.json()["kept"])
    assert set(r.json()) == {"kept"} and kept.parent == fresh.parent and kept.name.startswith(stem + "before-reset-")
    as_on_the_first_start(fresh)

    def solves_in(f):
        raw = sqlite3.connect(str(f))
        try:
            return [x[0] for x in raw.execute("SELECT time_ms FROM solves")]
        finally:
            raw.close()
    assert solves_in(kept / fresh.name) == [1000] and solves_in(kept / f"{stem}profiles" / f"{other}.db") == [2000]
    assert (kept / f"{stem}profiles" / f"{other}.name").read_text("utf-8") == "Kid"
    assert "Kid" in (kept / f"{stem}profiles.json").read_text("utf-8")
    assert len(list((fresh.parent / f"{stem}backups").glob("*.json"))) == 2
    assert list((fresh.parent / f"{stem}profiles" / "removed").glob("*.db"))
    for old in (page, other, "main"):                                     # pages from before are refused
        assert c.put("/api/prefs", json={"a": "b"}, headers={"x-profile": old}).status_code == 409
    assert len(list((second / "Cubing Atlas backups" / backup_api._computer()).glob("*.json"))) == 2


@pytest.mark.parametrize("fresh", ["user.db", "qa.db"], indirect=True)
def test_reset_deleting_everything(fresh):
    _, second = everything(fresh)
    stem = pm.stem(fresh)
    first = Path(reset(keep=True).json()["kept"])
    mine = [first / "my notes.txt", fresh.parent / f"{stem}backups" / "mine.json", fresh.parent / f"{stem}profiles" / "removed" / "mine.db"]
    for f in mine:
        f.parent.mkdir(exist_ok=True)
        f.write_text("mine", "utf-8")
    everything_else = fresh.parent / ("qa.before-reset-20200101-000000" if not stem else "before-reset-20200101-000000")
    everything_else.mkdir()                                               # another database's
    (everything_else / "user.db").write_bytes(b"x")
    solve(1000)
    c.put("/api/prefs", json={"note": "secret-word-zebra"})
    other = make("Kid")
    now_backup()
    assert choose(second).status_code == 200
    copies = sorted((second / "Cubing Atlas backups" / backup_api._computer()).iterdir())
    r = reset(keep=False)
    assert r.status_code == 200 and r.json() == {"kept": "", "elsewhere": str(second)}, r.text
    as_on_the_first_start(fresh)
    assert all(f.read_text("utf-8") == "mine" for f in mine) and (everything_else / "user.db").exists()
    assert [x.name for x in first.iterdir()] == ["my notes.txt"]
    assert [x.name for x in (fresh.parent / f"{stem}backups").iterdir()] == ["mine.json"]
    assert [x.name for x in (fresh.parent / f"{stem}profiles").rglob("*") if x.is_file()] == ["mine.db"]
    assert sorted((second / "Cubing Atlas backups" / backup_api._computer()).iterdir()) == copies and not p.path(other).exists()


def test_reset_leaves_nothing_of_its_own(fresh):
    everything(fresh)
    reset(keep=True)
    assert reset(keep=False).json() == {"kept": "", "elsewhere": ""}
    assert all(x.name.startswith("user.db") for x in fresh.parent.iterdir()), list(fresh.parent.iterdir())


def test_reset_takes_databases_that_were_put_aside_too(fresh):
    ours = [fresh.parent / f"{fresh.name}.{end}" for end in ("broken-20261201-100000", "broken-20261201-100000-wal", "before-repair-20261201-100000")]
    not_ours = [fresh.parent / n for n in (f"{fresh.name}.broken-mine", "notes.db.broken-20261201-100000")]
    for f in ours + not_ours:
        f.write_bytes(b"x")
    solve(1000)
    assert reset(keep=False).status_code == 200
    assert [f.exists() for f in ours + not_ours] == [False] * 3 + [True] * 2


def test_reset_refuses(fresh):
    solve(1000)
    for body in ({}, {"phrase": "delete"}, {"phrase": 1}, {"phrase": "DELETE  EVERYTHING"}, {"phrase": "DELETE EVERYTHING", "keep": "false"},
                 {"phrase": "DELETE EVERYTHING", "keep": None}):
        assert c.post("/api/reset", json=body, headers=OWN).status_code == 422, body
    assert reset(**{"x-profile": "gone"}).status_code == 409
    assert times() == [1000] and list(fresh.parent.glob("before-reset-*")) == []


def test_reset_is_refused_while_busy(fresh, monkeypatch):
    solve(1000)
    monkeypatch.setattr(pm, "WAIT", .1)
    assert p.gate.enter()
    try:
        assert reset().status_code == 409
    finally:
        p.gate.leave()
    assert times() == [1000]


def test_a_copy_that_fails_changes_nothing(fresh):
    solve(1000)
    p.folder.mkdir()
    (p.folder / "junk.db").write_bytes(b"this is not a database at all, not even a little" * 40)
    r = reset()
    assert r.status_code == 409 and "nothing was changed" in r.json()["detail"]
    assert times() == [1000] and (p.folder / "junk.db").exists() and list(fresh.parent.glob("before-reset-*")) == []
    assert reset(keep=False).status_code == 200 and p.ids() == ["main"]


def test_a_reset_that_cannot_delete_a_file_says_where_the_copies_are(fresh, monkeypatch):
    solve(1000)
    other = make("Kid")
    real = Path.unlink

    def locked(self, *args, **kwargs):
        if self.name == f"{other}.db":
            raise PermissionError("in use")
        return real(self, *args, **kwargs)
    monkeypatch.setattr(Path, "unlink", locked)
    r = reset()
    [kept] = fresh.parent.glob("before-reset-*")
    assert r.status_code == 409 and str(kept) in r.json()["detail"] and f"{other}.db" in r.json()["detail"]
    assert p.path(other).exists() and (p.folder / f"{other}.name").exists() and times() == []


@pytest.mark.skipif(os.name != "nt", reason="junctions are Windows")
def test_reset_never_deletes_through_a_link(fresh):
    outside = Path(tempfile.mkdtemp())
    old_files(outside, 2)
    link = fresh.parent / "backups"
    subprocess.run(["cmd", "/c", "mklink", "/J", str(link), str(outside)], check=True, capture_output=True)
    try:
        assert reset(keep=False).status_code == 200
        assert len(list(outside.iterdir())) == 2 and link.exists()
    finally:
        os.rmdir(link)


def test_two_computers_in_one_cloud_folder_keep_apart(monkeypatch):
    seen = set()
    for name in ("DESK-1", "Laptop von Kim", "\u540d", "../x"):
        monkeypatch.setattr(backup_api.platform, "node", lambda: name)
        seen.add(backup_api._computer())
    assert seen == {"DESK-1", "Laptop-von-Kim", "computer-51a5d6", "x"}          # letters a folder name leaves out get a mark


def test_trying_one_backup_after_another_loses_none(fresh):
    folder, made = fresh.parent / "backups", []
    for day in range(10, 0, -1):
        solve(1000 * day)
        now_backup()
        made.append(age(folder, names()[0], 24 * day))
    solve(77)
    for name in reversed(made):
        assert c.post(f"/api/backups/{name}/restore", headers=OWN).status_code == 200, name
    assert set(made) <= set(names()) and len(names()) == 11               # and what there was, once
    assert times() == [10000]


def test_many_in_one_day_do_not_push_out_the_days_before(fresh):
    old = old_files(fresh.parent / "backups", 12)
    solve()
    for _ in range(12):
        now_backup()
    assert [n for n in names() if n in old] == old[::-1][:9] and len(names()) == 19


@pytest.mark.parametrize("what", ["word", "setting"])
def test_words_and_settings_alone_are_worth_keeping(fresh, what):
    if what == "word":
        with main.con:
            main.con.execute("INSERT INTO bld_words(pair,word) VALUES('AB','abbey')")
    else:
        c.put("/api/settings", json={"new_per_day": 5})
    backup_api.maybe_backup()
    assert len(names()) == 1


def test_a_clock_that_was_put_back_makes_no_backup_every_hour(fresh):
    folder = fresh.parent / "backups"
    solve(1)
    now_backup()
    ahead = age(folder, names()[0], -15)
    for ms in range(2, 6):
        solve(ms)
        backup_api.maybe_backup()
    assert len(names()) == 2 and names()[0] == ahead


def test_a_second_folder_that_does_not_answer_holds_nothing_up(fresh, monkeypatch):
    second, answer = Path(tempfile.mkdtemp()), threading.Event()
    solve()
    choose(second)
    copy = b._copy
    monkeypatch.setattr(b, "_copy", lambda *a: (answer.wait(20), copy(*a)))
    monkeypatch.setattr(backup_api, "COPY_WAIT", .05)
    [name] = [x["name"] for x in now_backup()["backups"]]
    solve(5)
    assert c.post(f"/api/backups/{name}/restore", headers=OWN).status_code == 200
    assert reset(keep=False).status_code == 200                           # and the late copy does not bring the setting back
    answer.set()
    b.wait_for_copy(10)
    assert b._copying is None and backups()["second"] == "" and not (fresh.parent / "backups.json").exists()
