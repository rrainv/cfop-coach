"""What must not lose data: a damaged database, a damaged backup, and imports over what you have."""
import json
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import backup_api, colpi, db, main


@pytest.fixture(scope="module")
def client():
    return TestClient(main.app)


@pytest.fixture()
def before(client):
    """A backup of the test profile, put back afterwards."""
    was = client.get("/api/export").json()
    yield was
    assert client.post("/api/import/backup", json=was).status_code == 200


def with_setting(backup, key, value):
    rows = [r for r in backup["settings"] if r["key"] != key] + [{"key": key, "value": json.dumps(value)}]
    return {**backup, "settings": rows}


def test_a_damaged_database_is_put_aside_and_an_empty_one_begun(tmp_path):
    path = tmp_path / "user.db"
    path.write_bytes(b"this is not a database at all" * 200)
    con, aside = db.connect_or_begin(path)
    assert aside and aside.parent == tmp_path and aside.read_bytes().startswith(b"this is not")
    assert con.execute("SELECT COUNT(*) n FROM solves").fetchone()["n"] == 0
    con._con.close()


def test_a_database_with_one_bad_page_is_put_aside_too(tmp_path):
    path = tmp_path / "user.db"
    con = db.connect(path)
    with con:
        for i in range(400):
            con.execute("INSERT INTO solves(event,scramble,time_ms) VALUES('3x3',?,1000)", ("R U " * 20,))
    page = con.execute("SELECT rootpage FROM sqlite_master WHERE name='solves'").fetchone()[0]
    con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    con.close()
    data = bytearray(path.read_bytes())
    size = int.from_bytes(data[16:18], "big")
    data[(page - 1) * size:page * size] = b"\xaa" * size
    path.write_bytes(data)
    con, aside = db.connect_or_begin(path)
    assert aside and aside.exists() and con.execute("SELECT COUNT(*) n FROM solves").fetchone()["n"] == 0
    con.close()


def _filled(path):
    """A database with 400 solves: (its bytes, the size of a page, the root page of a name)."""
    con = db.connect(path)
    with con:
        for i in range(400):
            con.execute("INSERT INTO solves(event,scramble,time_ms,ts) VALUES('3x3',?,1000,?)", ("R U " * 20, f"2026-12-01T10:00:{i}"))
    roots = {r["name"]: r["rootpage"] for r in con.execute("SELECT name,rootpage FROM sqlite_master")}
    con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    con.close()
    data = bytearray(path.read_bytes())
    return data, int.from_bytes(data[16:18], "big"), roots


def _solves(con):
    return con.execute("SELECT COUNT(*) n FROM solves").fetchone()["n"]


def test_a_page_that_belongs_to_nothing_costs_no_data(tmp_path):
    path = tmp_path / "user.db"
    data, size, _ = _filled(path)
    pages = int.from_bytes(data[28:32], "big") + 1
    data[28:32] = pages.to_bytes(4, "big")
    path.write_bytes(data + bytes(size))
    con, aside = db.connect_or_begin(path)
    assert aside is None and _solves(con) == 400
    con.close()
    assert [p.name for p in tmp_path.iterdir() if "repair" in p.name] == []


def test_a_damaged_index_is_repaired_and_every_solve_stays(tmp_path):
    path = tmp_path / "user.db"
    data, size, roots = _filled(path)
    at = (roots["solves_ts"] - 1) * size
    data[at:at + size] = b"\xaa" * size
    path.write_bytes(data)
    con, aside = db.connect_or_begin(path)
    assert aside is None and _solves(con) == 400 and con.execute("PRAGMA quick_check").fetchone()[0] == "ok"
    con.close()
    assert len([p for p in tmp_path.iterdir() if "before-repair" in p.name]) == 1


def _kept(path):
    return [p for p in path.parent.iterdir() if "before-repair" in p.name]


def test_rows_lost_without_a_read_error_are_not_passed_over(tmp_path):
    """The root page of a table as it was while the table was small: every read works, and most solves are gone."""
    path = tmp_path / "user.db"
    con = db.connect(path)
    for part in range(2):
        with con:
            for i in range(900):
                con.execute("INSERT INTO drills(skill,case_id,time_ms,ok,ts) VALUES('pll',?,1000,1,'2026-12-01')", ("T" * 30,))
        root = con.execute("SELECT rootpage FROM sqlite_master WHERE name='drills'").fetchone()[0]
        con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        now = path.read_bytes()
        size = int.from_bytes(now[16:18], "big")
        page = now[(root - 1) * size:root * size]
        old = old if part else page
    con.close()
    path.write_bytes(now[:(root - 1) * size] + old + now[root * size:])
    con, aside = db.connect_or_begin(path)
    assert aside is None and 0 < con.execute("SELECT COUNT(*) n FROM drills").fetchone()["n"] < 1800
    assert con.doubt and _kept(path) == [con.doubt]
    con.close()


def test_a_leaf_that_says_it_holds_fewer_rows_is_told(tmp_path):
    path = tmp_path / "user.db"
    data, size, roots = _filled(path)
    leaf = next(p for p in range(1, len(data) // size) if data[p * size] == 13 and int.from_bytes(data[p * size + 3:p * size + 5], "big") > 12 and b"R U R U" in data[p * size:(p + 1) * size])
    cells = int.from_bytes(data[leaf * size + 3:leaf * size + 5], "big")
    data[leaf * size + 3:leaf * size + 5] = (cells - 10).to_bytes(2, "big")
    path.write_bytes(data)
    con, aside = db.connect_or_begin(path)
    assert aside is None and _solves(con) == 390 and con.doubt
    con.close()


def _with_an_old_leaf(path):
    """412 solves, and the page with the newest ones as it was 12 solves earlier: a write that never reached the disk."""
    con, kept = db.connect(path), []
    for a, b in ((0, 400), (400, 412)):
        with con:
            for i in range(a, b):
                con.execute("INSERT INTO solves(event,scramble,time_ms,ts) VALUES('3x3',?,1000,?)", ("R U " * 20, f"2026-12-01T10:00:{i}"))
        con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        kept.append(path.read_bytes())
    con.close()
    old, new = kept
    size = int.from_bytes(new[16:18], "big")
    leaf = [i for i in range(len(old) // size) if old[i * size:(i + 1) * size] != new[i * size:(i + 1) * size] and new[i * size] == 13 and b"R U R U" in new[i * size:(i + 1) * size]][-1]
    path.write_bytes(new[:leaf * size] + old[leaf * size:(leaf + 1) * size] + new[(leaf + 1) * size:])


def test_solves_that_only_an_index_still_knows_are_told_until_you_have_seen_it(tmp_path):
    path = tmp_path / "user.db"
    _with_an_old_leaf(path)
    con, aside = db.connect_or_begin(path)
    assert aside is None and _solves(con) < 412 and _kept(path) == [con.doubt]
    con.close()
    con = db.connect(path)                                   # closed before anybody read it
    assert _kept(path) == [con.doubt] and not con.unmended
    con.doubt_seen()
    assert con.doubt is None
    con.close()
    con = db.connect(path)
    assert con.doubt is None
    con.close()


def test_the_message_stays_with_its_profile(tmp_path):
    path = tmp_path / "user.db"
    _with_an_old_leaf(path)
    con = db.connect(path)
    con.replace_with(db.connect(tmp_path / "second.db"))
    assert con.doubt is None
    con.replace_with(db.connect(path))
    assert _kept(path) == [con.doubt]
    con.close()


def test_a_repair_that_could_not_be_made_is_told(tmp_path, monkeypatch):
    path = tmp_path / "user.db"
    _with_an_old_leaf(path)

    def held(a, b):
        raise OSError("held by something else")
    monkeypatch.setattr(db.os, "replace", held)
    con = db.connect(path)
    assert con.unmended and con.doubt is None
    con.close()
    monkeypatch.undo()
    con = db.connect(path)
    assert not con.unmended and con.doubt
    con.close()


def test_letters_that_cannot_be_read_do_not_stop_the_repair(tmp_path):
    path = tmp_path / "user.db"
    data, size, roots = _filled(path)
    at = (roots["solves_ts"] - 1) * size
    data[at:at + size] = b"\xaa" * size
    spot = next(p for p in range(1, len(data) // size) if data[p * size] == 13 and b"R U R U" in data[p * size:(p + 1) * size]) * size
    data[data.index(b"R U R U", spot)] = 0xFF
    path.write_bytes(data)
    con, aside = db.connect_or_begin(path)
    assert aside is None and con.doubt and len(con.execute("SELECT * FROM solves").fetchall()) == 400
    con.close()


def test_a_bad_page_in_a_small_table_does_not_cost_the_solves(tmp_path):
    path = tmp_path / "user.db"
    data, size, roots = _filled(path)
    at = (roots["looks"] - 1) * size
    data[at:at + size] = b"\xaa" * size
    path.write_bytes(data)
    con, aside = db.connect_or_begin(path)
    assert aside is None and con.doubt and _solves(con) == 400
    con.close()


def test_two_rows_with_one_key_do_not_cost_the_rest(tmp_path):
    path = tmp_path / "user.db"
    data, size, roots = _filled(path)
    path.write_bytes(data)
    con = db.connect(path)
    with con:
        con.execute("INSERT INTO case_state(stage,case_id,reps) VALUES('pll','T',1)")
    root = con.execute("SELECT rootpage FROM sqlite_master WHERE name='sqlite_autoindex_case_state_1'").fetchone()[0]
    con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    con.close()
    data = bytearray(path.read_bytes())
    at = (root - 1) * size
    data[at:at + size] = b"\x0a\0\0\0\0" + size.to_bytes(2, "big") + bytes(size - 7)          # an index that has forgotten its rows
    path.write_bytes(data)
    raw = sqlite3.connect(path)
    raw.execute("INSERT INTO case_state(stage,case_id,reps) VALUES('pll','T',7)")
    raw.commit(), raw.close()
    con, aside = db.connect_or_begin(path)
    assert aside is None and _solves(con) == 400 and con.doubt
    assert [r["reps"] for r in con.execute("SELECT reps FROM case_state WHERE stage='pll' AND case_id='T'").fetchall()] == [7]       # the newer one
    con.close()


def test_a_damaged_page_of_counters_costs_nothing(tmp_path):
    path = tmp_path / "user.db"
    data, size, roots = _filled(path)
    at = (roots["sqlite_sequence"] - 1) * size
    data[at:at + size] = b"\xaa" * size
    path.write_bytes(data)
    con, aside = db.connect_or_begin(path)
    with con:
        new = con.execute("INSERT INTO solves(event,time_ms) VALUES('3x3',1)").lastrowid
    assert aside is None and new == 401 and _solves(con) == 401
    con.close()


def test_there_is_a_database_at_every_moment_of_the_swap(tmp_path, monkeypatch):
    path = tmp_path / "user.db"
    data, size, roots = _filled(path)
    at = (roots["solves_ts"] - 1) * size
    data[at:at + size] = b"\xaa" * size
    path.write_bytes(data)
    seen, replace = [], db.os.replace

    def stops(a, b):
        seen.append(path.exists())
        raise OSError("held by something else")
    monkeypatch.setattr(db.os, "replace", stops)
    con, aside = db.connect_or_begin(path)
    assert seen and all(seen) and aside is None and con.execute("SELECT COUNT(*) n FROM solves NOT INDEXED").fetchone()["n"] == 400
    con.close()
    assert sorted(p.name for p in tmp_path.iterdir()) == ["user.db"]
    monkeypatch.setattr(db.os, "replace", replace)
    con, aside = db.connect_or_begin(path)
    assert aside is None and con.doubt is None and len(_kept(path)) == 1                            # only an index: nothing to tell
    con.close()


@pytest.mark.parametrize("data", ["[" * 100_000, "9" * 320, "No.;Time;Comment\n1;12.3;" + "x" * 140_000, '{"session1":[[[0,1e16],"R","",1700000000]]}'])
def test_an_odd_list_of_times_gives_no_bare_error_and_leaves_a_backup_that_can_be_restored(client, before, data):
    assert client.post("/api/import/cstimer", json={"data": data, "session": "odd"}).status_code in (200, 422)
    now = client.get("/api/export").json()
    assert len(now["solves"]) == len(before["solves"])
    assert client.post("/api/import/backup", json=now).status_code == 200


def test_half_an_emoji_inside_a_cstimer_export_does_no_harm(client, before):
    inner = '{"1":{"name":"abc\\ud83d","opt":{}}}'
    data = {"session1": [[[0, 9000], "R", "", 1700000000]], "properties": {"sessionData": inner}}
    assert client.post("/api/import/cstimer", json={"data": data}).status_code == 200
    assert any(s["session"] == "cs:abc" for s in client.get("/api/export").json()["solves"])


def test_a_time_no_backup_would_take_is_not_saved(client):
    assert client.post("/api/solves", json={"event": "3x3", "time_ms": 1e15}).status_code == 422


def test_half_an_emoji_in_a_name_does_not_lose_the_solve(client, before):
    head = {"content-type": "application/json"}
    r = client.post("/api/solves", content=b'{"event":"3x3","session":"abc\\ud83d","time_ms":1234}', headers=head)
    assert r.status_code == 200, r.text
    assert client.put("/api/prefs", content=b'{"odd":"\\ud83d"}', headers=head).status_code == 200
    assert client.get("/api/prefs").status_code == 200
    whole = client.put("/api/prefs", content=b'{"odd":"\\ud83d\\ude00"}', headers=head).json()
    assert whole["odd"] == "\U0001f600"                     # a whole one comes through as it is


def test_a_locked_database_is_not_put_aside(tmp_path, monkeypatch):
    def locked(path):
        raise sqlite3.OperationalError("database is locked")
    monkeypatch.setattr(db, "connect", locked)
    path = tmp_path / "user.db"
    path.write_bytes(b"x")
    with pytest.raises(sqlite3.OperationalError):
        db.connect_or_begin(path)
    assert path.read_bytes() == b"x"


def test_a_setting_that_does_not_fit_counts_as_not_set(client, before):
    for key, value in (("two_look_oll", "x"), ("bld_edge_scheme", "AB"), ("bld_top", "")):
        assert client.post("/api/import/backup", json=with_setting(before, key, value)).status_code == 200
        assert client.get("/api/settings").json()[key] == main.queue.DEFAULT_SETTINGS[key]
        assert client.get("/api/session").status_code == 200


@pytest.mark.parametrize("table,row", [
    ("case_state", {"stage": "oll", "case_id": "1", "due": "soon"}),
    ("case_state", {"stage": "oll", "case_id": "1", "status": "great"}),
    ("review_log", {"stage": "oll", "case_id": "1", "ts": "yesterday"}),
    ("bld_ideas", {"pair": "AB", "words": '"abc"'}),
    ("case_state", {"stage": "oll", "case_id": "1", "custom_algs": "[5]"}),
    ("case_state", {"stage": "oll", "case_id": "1", "due": "2026-12-01"}),
    ("own_sets", {"id": "a", "name": "a", "src": "333", "cases": "oops"}),
    ("solves", {"event": "3x3", "time_ms": 1000, "extra": '{"a":NaN}'}),
    ("solves", {"event": "3x3", "time_ms": 1000, "splits": "[Infinity]"}),
    ("drills", {"skill": "f2l", "case_id": "1", "time_ms": "x", "ok": 1}),
    ("settings", {"key": "study_plan", "value": "5"}),
    ("settings", {"key": "study_plan", "value": "[1]"}),
    ("settings", {"key": "program_plan", "value": '[{"a":1}]'}),
    ("settings", {"key": "fmc_current", "value": "5"}),
    ("settings", {"key": 'session:["3x3", "main"]', "value": "5"}),
    ("settings", {"key": "prefs", "value": "[]"}),
    ("settings", {"key": "triggers", "value": json.dumps([{"id": "a", "name": "a", "moves": "R U", "color": 'red"><b>x'}])}),
])
def test_values_that_break_pages_are_refused(client, before, table, row):
    r = client.post("/api/import/backup", json={**before, table: [row]})
    assert r.status_code == 422 and "nothing was changed" in r.json()["detail"]
    assert client.get("/api/export").json()["case_state"] == before["case_state"]


def test_a_backup_from_a_newer_version_says_so(client, before):
    r = client.post("/api/import/backup", json={**before, "things_to_come": [{"a": 1}]})
    assert r.status_code == 422 and "newer version" in r.json()["detail"]


def test_an_old_trainer_file_leaves_what_you_worked_on_alone(client, before):
    client.put("/api/state/oll/21", json={"status": "mastered"})
    assert client.get("/api/state").json()["oll:21"]["status"] == "mastered"
    r = client.post("/api/import/v4", json={"status": {"21": "new", "22": "mastered"}}).json()
    assert r["kept"] >= 1 and client.get("/api/state").json()["oll:21"]["status"] == "mastered"


def test_computers_with_names_in_other_letters_get_folders_of_their_own(monkeypatch):
    names = []
    for name in ("Компьютер", "Ноутбук", "DESKTOP-1"):
        monkeypatch.setattr(backup_api.platform, "node", lambda name=name: name)
        names.append(backup_api._computer())
    assert len(set(names)) == 3 and names[2] == "DESKTOP-1"


def test_a_page_that_only_drips_is_given_up(monkeypatch):
    class Slow:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def read1(self, n): return b"x"
    clock = iter(range(0, 1000, 10))
    monkeypatch.setattr(colpi.urllib.request, "urlopen", lambda *a, **k: Slow())
    monkeypatch.setattr(colpi.time, "monotonic", lambda: next(clock))
    with pytest.raises(ValueError):
        colpi.fetch()


# ---------------- fool-proofing ----------------
def test_opposite_colours_cannot_be_top_and_front(client, before):
    assert client.put("/api/settings", json={"bld_top": "W", "bld_front": "G"}).status_code == 200
    for wrong in ({"bld_front": "Y"}, {"bld_front": "W"}, {"bld_top": "B"}):
        assert client.put("/api/settings", json=wrong).status_code == 422
    assert client.put("/api/settings", json={"bld_top": "G", "bld_front": "W"}).json()["bld_top"] == "G"
    assert client.get("/api/bld/recall?size=4").status_code == 200


def test_a_saved_pair_of_opposite_colours_falls_back(client, before):
    broken = with_setting(with_setting(before, "bld_top", "W"), "bld_front", "Y")
    assert client.post("/api/import/backup", json=broken).status_code == 200
    got = client.get("/api/settings").json()
    assert (got["bld_top"], got["bld_front"]) == (main.queue.DEFAULT_SETTINGS["bld_top"], main.queue.DEFAULT_SETTINGS["bld_front"])


def test_settings_below_zero_are_refused(client):
    assert client.put("/api/settings", json={"new_per_day": -4}).status_code == 422


def test_the_own_export_and_the_csv_of_cstimer_can_be_read_back(client, before):
    for ms, pen in ((12340, ""), (11000, "+2"), (15000, "DNF")):
        client.post("/api/solves", json={"event": "3x3", "session": "csv-out", "scramble": "R U R' F2 D", "time_ms": ms, "penalty": pen})
    text = client.get("/api/solve-list/export?event=3x3&session=csv-out&kind=csv").content.decode("utf-8-sig")
    r = client.post("/api/import/cstimer", json={"data": text, "event": "2x2", "session": "csv-in"}).json()
    assert r["imported"][0]["count"] == 3
    got = client.get("/api/solves/series?event=2x2&session=csv-in").json()
    assert got["times"] == [12340, 13000, None]
    assert client.post("/api/import/cstimer", json={"data": text, "event": "2x2", "session": "csv-in"}).json()["skipped"] == 3
    other = "No.;Time;Comment;Scramble;Date;P.1\n1;12.34;;R U R' U';2026-01-02 03:04:05;12.34\n2;DNF(9.10);oops;F2 R;2026-01-02 03:05:05;9.10\n"
    r = client.post("/api/import/cstimer", json={"data": other, "event": "2x2", "session": "cs"}).json()
    assert r["imported"][0]["count"] == 2
    row = main.con.execute("SELECT ts,penalty FROM solves WHERE session='cs' ORDER BY id").fetchall()
    assert row[0]["ts"].startswith("2026-01-0") and row[1]["penalty"] == "DNF"


def test_a_decimal_comma_is_a_time():
    from app import cstimer
    assert [s["time_ms"] for s in cstimer.parse_text("12,34\n1:02,50")] == [12340, 62500]


def test_fewest_moves_of_cstimer_stay_out():
    from app import cstimer
    data = {"session1": [[[0, 28], "R U"]], "session2": [[[0, 9000], "R U"]], "properties": {"sessionData": json.dumps({"1": {"opt": {"scrType": "333fm"}}})}}
    assert [s["event"] for s in cstimer.parse_json(data)] == ["3x3"]


def test_personal_bests_are_those_of_the_whole_session(client, before):
    with main.con:
        for ms in (9000, 7000, 12000, 11000, 10000):
            main.con.execute("INSERT INTO solves(event,session,time_ms,ts) VALUES('3x3','long',?,'2026-01-01T00:00:00+00:00')", (ms,))
    got = main._series("3x3", "long", 3)
    assert [(p["number"], p["index"], p["time_ms"]) for p in got["pbs"]] == [(1, -2, 9000), (2, -1, 7000)] and len(got["times"]) == 3


def test_a_competition_round_is_not_where_you_left_off(client, before):
    client.post("/api/solves", json={"event": "3x3", "session": "competition rounds", "time_ms": 9000})
    assert all(x.get("session") != "competition rounds" for x in main._left_off())


def test_letter_pairs_of_another_lettering_wait(client, before):
    client.post("/api/review", json={"stage": "bld", "case_id": "QZ", "rating": 1, "total_ms": 1000})
    with main.con:
        main.con.execute("UPDATE case_state SET due='2020-01-01T00:00:00+00:00' WHERE stage='bld' AND case_id='QZ'")
    assert all(p["pair"] != "QZ" for p in client.get("/api/bld/pairs/due").json() if p["due"])
