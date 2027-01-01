"""Everything due: one queue over all events."""
import json, os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from datetime import timedelta

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import due_api, main
from pipeline import sets

c = TestClient(main.app)
own = FastAPI()                                   # the router alone, so the test does not depend on where main includes it
own.include_router(due_api.router)
d = TestClient(own)


def _all():
    return {e["event"]: e for e in d.get("/api/due").json()["events"]}


def _later(monkeypatch, days=400):
    real = main._now
    monkeypatch.setattr(main, "_now", lambda: real() + timedelta(days=days))


def test_every_event_is_listed_and_only_the_3x3_knows_its_new_cases():
    got = _all()
    assert list(got) == ["333", *main.OTHER, *(f"sets-{p}" for p in sets.packs()), "pairs"]
    for name, e in got.items():
        assert isinstance(e["due"], list) and e["seconds"] > 0 and e["measured"] in ("own", "other", "guess")
        assert (e["next"] is None) == (name != "333")


def test_what_is_due_and_what_is_not(monkeypatch):
    for stage, i in (("two", "cll-u-2"), ("oll", "27"), ("bld", "AB")):
        assert c.post("/api/review", json={"stage": stage, "case_id": i, "rating": 3}).status_code == 200
    assert "cll-u-2" not in _all()["two"]["due"] and _all()["two"]["next_due"]
    _later(monkeypatch)
    got = _all()
    assert got["two"]["touched"] and "cll-u-2" in got["two"]["due"]
    assert "oll:27" in got["333"]["due"] and "AB" in got["pairs"]["due"]
    c.put("/api/state/two/cll-u-2", json={"status": "suspended"})
    assert "cll-u-2" not in _all()["two"]["due"]


def test_shaky_cases_come_first_then_the_longest_waiting():
    ids = [x["id"] for x in c.get("/api/oh/cases").json()["cases"] if x["set"] == "pll"][:3]
    old, newer, shaky = ids
    for i, status, days in ((old, "comfortable", -90), (newer, "comfortable", -5), (shaky, "shaky", -1)):
        c.put(f"/api/state/oh/{i}", json={"status": status})
        with main.con:
            main.con.execute("UPDATE case_state SET due=? WHERE stage='oh' AND case_id=?", ((main._now() + timedelta(days=days)).isoformat(), i))
    assert [i for i in _all()["oh"]["due"] if i in ids] == [shaky, old, newer]


def test_hundreds_of_due_cases(monkeypatch):
    ids = [x["id"] for x in c.get("/api/sq/cases").json()["cases"]]
    assert len(ids) > 100
    c.post("/api/sq/known", json={"ids": ids})
    _later(monkeypatch)
    assert len(_all()["sq"]["due"]) == len(ids)


def test_the_time_comes_from_the_pauses_between_ratings():
    start = main._now() - timedelta(hours=1)
    with main.con:
        for n in range(8):                        # 20 s apart, and one long break that must not count
            at = start + timedelta(seconds=20 * n + (3600 if n == 7 else 0))
            main.con.execute("INSERT INTO review_log(stage,case_id,rating,ts) VALUES('skewb','x',3,?)", (at.isoformat(),))
    try:
        e = _all()["skewb"]
        assert e["measured"] == "own" and e["seconds"] == 20.0
    finally:
        with main.con:
            main.con.execute("DELETE FROM review_log WHERE stage='skewb' AND case_id='x'")


def test_the_extra_sets_come_up_a_pack_each(monkeypatch):
    for case in ("coll-sune-1", "wv-1"):
        assert c.post("/api/review", json={"stage": "sets", "case_id": case, "rating": 3}).status_code == 200
    _later(monkeypatch)
    got = _all()
    assert got["sets-coll"]["due"] == ["coll-sune-1"] and got["sets-wv"]["due"] == ["wv-1"]
    assert got["sets-ell"]["due"] == [] and got["sets-coll"]["touched"]


def test_it_only_reads_the_log():
    before = main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"]
    d.get("/api/due")
    assert main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"] == before


def test_the_page_names_every_event():
    page = (main.ROOT / "web" / "due.js").read_text(encoding="utf-8")
    for event in ("333", "pairs", *main.OTHER):
        assert f"'{event}'" in page, event
    assert "due:${pack}" in page and "PACKS" in page
    assert "–" not in page and "—" not in page


def test_after_a_break_due_cases_can_be_looked_through(monkeypatch):
    """It changes the date or the status, never the record of reviews, and each answer can be taken back."""
    for i in ("3", "4", "5"):
        assert c.put(f"/api/state/oll/{i}", json={"status": "comfortable"}).status_code == 200
    _later(monkeypatch)
    say = lambda i, **how: d.post("/api/due/sort", json={"stage": "oll", "case_id": i, **how})
    log = main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"]
    before = _all()["333"]["due"]
    assert {"oll:3", "oll:4", "oll:5"} <= set(before)
    known, rusty, gone = say("3", answer="known").json(), say("4", answer="rusty").json(), say("5", answer="gone").json()
    wait = main.datetime.fromisoformat(known["due"]) - main._now()
    assert timedelta(days=2) < wait < timedelta(days=21) and known["status"] == "comfortable"
    assert rusty["due"] == rusty["was"]["due"] and rusty["status"] == "comfortable" and gone["status"] == "shaky"
    due = _all()["333"]["due"]
    assert "oll:3" not in due and "oll:4" in due and due.index("oll:5") < due.index("oll:4")       # what is gone comes first
    for i, r in (("3", known), ("5", gone)):
        assert say(i, back=r["was"]).json()["due"] == r["was"]["due"]
    assert set(_all()["333"]["due"]) == set(before)
    assert main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"] == log
    assert [say("3", answer="x").status_code, say("3").status_code, say("3", back={"status": "unseen", "due": None}).status_code,
            say("3", back={"status": "comfortable", "due": "soon"}).status_code, say("3", back=5).status_code] == [422] * 5
    assert [say("3", back=b).status_code for b in ({"status": "comfortable", "due": "2027-01-01"}, {"status": ["x"], "due": None},
                                                  {"status": "comfortable", "due": None, "held": 5}, {"status": "comfortable", "due": None, "held": {"days": ["x"], "last": None}})] == [422] * 4
    assert d.post("/api/due/sort", json={"stage": "nothing", "case_id": "3", "answer": "known"}).status_code == 422
    assert d.post("/api/due/sort", json={"stage": "pyra", "case_id": "nothing", "answer": "known"}).status_code == 404


def test_a_case_that_is_gone_needs_its_days_again(monkeypatch):
    """One good answer must not make it known at once, and what has waited longer keeps its place in front."""
    days = {"days": ["2026-01-01", "2026-01-02", "2026-01-03"], "last": "2026-01-03"}
    for i in ("7", "8"):
        assert c.put(f"/api/state/oll/{i}", json={"status": "comfortable"}).status_code == 200
        with main.con:
            main.con.execute("UPDATE case_state SET telemetry=? WHERE stage='oll' AND case_id=?", (json.dumps({"held": days}), i))
    _later(monkeypatch)
    held = lambda i: json.loads(main.con.execute("SELECT telemetry FROM case_state WHERE stage='oll' AND case_id=?", (i,)).fetchone()["telemetry"])["held"]
    say = lambda i, **how: d.post("/api/due/sort", json={"stage": "oll", "case_id": i, **how}).json()
    gone = say("7", answer="gone")
    assert held("7") == {"days": [], "last": "2026-01-03"} and gone["was"]["held"] == days and gone["due"] == gone["was"]["due"]
    assert "held" not in say("7", answer="gone")["was"]                                # shaky already: nothing more to forget
    assert say("7", back=gone["was"])["status"] == "comfortable" and held("7") == days
    assert say("8", answer="known")["status"] == "comfortable" and held("8") == days
