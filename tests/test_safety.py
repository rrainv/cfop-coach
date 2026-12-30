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
