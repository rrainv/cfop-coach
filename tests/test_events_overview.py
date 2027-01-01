"""The other events on Today and in Statistics."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from datetime import timedelta

from fastapi.testclient import TestClient

from app import main

c = TestClient(main.app)


def _of(event):
    return next(e for e in c.get("/api/events/overview").json() if e["event"] == event)


def test_what_waits_in_the_other_events(monkeypatch):
    fmc = c.get("/api/fmc/library").json()["cases"][0]["id"]
    bld = c.get("/api/bld/library").json()["cases"][0]["id"]
    before = {e: _of(e) for e in ("oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto", "bld", "bigbld", "fmc")}
    pace = c.get("/api/progress").json()["pace"]
    ids = {"oh": ("oh", "pll-t"), "two": ("two", "cll-sune-2"), "four": ("four", "pll-pj"), "five": ("five", "edges-6"), "six": ("six", "oll-front"), "seven": ("seven", "centres-3"), "pyra": ("pyra", "l4e-sledge"), "skewb": ("skewb", "centres-u-perm"), "mega": ("mega", "co-5"), "sq": ("sq", "ep-9"), "fto": ("fto", "triple-1"), "bigbld": ("bigbld", "r2-A"), "bld": ("bldalg", bld), "fmc": ("fmcalg", fmc)}
    for event, (stage, i) in ids.items():
        r = c.post("/api/review", json={"stage": stage, "case_id": i, "rating": 3})
        assert r.status_code == 200, r.text
        now = _of(event)
        assert now["reviews"] == before[event]["reviews"] + 1 and i not in now["due"]
    real = main._now
    monkeypatch.setattr(main, "_now", lambda: real() + timedelta(days=400))
    for event, (stage, i) in ids.items():
        assert i in _of(event)["due"]
    c.put("/api/state/two/cll-sune-2", json={"status": "suspended"})
    assert "cll-sune-2" not in _of("two")["due"]
    monkeypatch.undo()
    assert c.get("/api/progress").json()["pace"] == pace                       # the 3x3 plan does not count these


def test_cases_learned_elsewhere_are_counted_apart():
    with main.con:
        main.con.execute("INSERT OR IGNORE INTO milestones(stage,case_id,ts) VALUES('two','cll-u-1',?)", (main._now().isoformat(),))
    w = c.get("/api/progress").json()["week"]
    assert w["elsewhere"]["two"] >= 1 and not any(k.startswith("two:") for k in w["learned"])


def test_more_sets_are_counted_too():
    case = next(iter(main.sets_api.sets.by_id()))
    with main.con:
        main.con.execute("INSERT OR IGNORE INTO milestones(stage,case_id,ts) VALUES('sets',?,?)", (case, main._now().isoformat()))
    w = c.get("/api/progress").json()["week"]
    assert w["elsewhere"]["sets"] >= 1 and not any(k.startswith("sets:") for k in w["learned"])
