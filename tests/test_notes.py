"""Your own notes on cases and algs, and the voice that calls the inspection."""
import json, os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import joining, main, notes_api
from tests.test_player import node, pytestmark  # noqa: F401

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def empty():
    with main.con:
        main.con.execute("DELETE FROM notes")
    yield
    with main.con:
        main.con.execute("DELETE FROM notes")


def put(text, stage="oll", case_id="27", alg=""):
    return c.put("/api/notes", json={"stage": stage, "case_id": case_id, "alg": alg, "text": text})


def test_a_note_on_a_case_and_one_on_an_alg_are_two_notes():
    put("  left thumb below "), put("regrip after U2", alg="R U2 R' U' R U' R'"), put("other", "two", "cll-1")
    assert [(n["stage"], n["case_id"], n["alg"], n["text"]) for n in c.get("/api/notes").json()] == [
        ("oll", "27", "", "left thumb below"), ("oll", "27", "R U2 R' U' R U' R'", "regrip after U2"), ("two", "cll-1", "", "other")]
    put("changed")
    assert c.get("/api/notes").json()[0]["text"] == "changed"
    assert put("   ").json() == {"text": ""} and len(c.get("/api/notes").json()) == 2


def test_what_is_not_a_note_is_refused():
    assert put("x" * notes_api.MOST).status_code == 200 and put("x" * (notes_api.MOST + 1)).status_code == 422
    assert put("x", stage="").status_code == 422 and put("x", case_id="").status_code == 422 and put(5).status_code == 422
    assert put("x", alg="R " * 300).status_code == 422
    assert len(c.get("/api/notes").json()) == 1


def test_an_old_cue_becomes_a_note_once_and_other_preferences_stay():
    old = main.con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()
    try:
        put("newer", case_id="21")
        with main.con:
            main.con.execute("INSERT OR REPLACE INTO settings(key,value) VALUES('prefs',?)", (json.dumps({"cue:oll:27": "fish", "cue:oll:21": "older", "cue:pll:T": " ", "theme": "slate"}),))
        assert {(n["stage"], n["case_id"]): n["text"] for n in c.get("/api/notes").json()} == {("oll", "27"): "fish", ("oll", "21"): "newer\nolder"}
        assert json.loads(main.con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()["value"]) == {"theme": "slate"}
        put("", case_id="27")
        assert len(c.get("/api/notes").json()) == 1                       # a removed note does not come back
    finally:
        with main.con:
            main.con.execute("DELETE FROM settings WHERE key='prefs'")
            if old:
                main.con.execute("INSERT INTO settings(key,value) VALUES('prefs',?)", (old["value"],))


def test_notes_are_backed_up_and_joined():
    assert "notes" in main.BACKUP_TABLES
    note = lambda cid, text: {"stage": "oll", "case_id": cid, "alg": "", "text": text, "ts": "2026-12-01T00:00:00+00:00"}
    base = {"format": "cfop-coach-backup", "version": 1, "solves": [], "case_state": [], "review_log": [], "confusion": [], "settings": []}
    out, _ = joining.joined({**base, "notes": [note("1", "mine")]}, {**base, "notes": [note("1", "theirs"), note("2", "new")]})
    assert {n["case_id"]: n["text"] for n in out["notes"]} == {"1": "mine", "2": "new"}
    out, _ = joining.joined({**base, "notes": [note("1", "mine")]}, base)      # a copy from before there were notes
    assert len(out["notes"]) == 1


def test_the_voice_is_english_and_on_this_computer():
    voices = [{"lang": "ru-RU", "localService": True, "default": True}, {"lang": "en-GB", "localService": False, "name": "net"},
              {"lang": "en-GB", "localService": True, "name": "gb"}, {"lang": "en-US", "localService": True, "name": "us"}]
    got = node("const m = await import(web + '/calls.js'); console.log(JSON.stringify(data.map(l => m.voiceOf(l)?.name ?? null)))", [voices, voices[:2], voices[:3], [], None])
    assert got == ["us", None, "gb", None, None]
    assert c.get("/api/settings").json()["call_sound"] == "beep"
