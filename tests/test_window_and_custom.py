import os, tempfile
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))
from fastapi.testclient import TestClient

import winmemory
from app.main import app

c = TestClient(app)


def test_window_memory_falls_back_on_bad_or_silly_files(tmp_path, monkeypatch):
    monkeypatch.setattr(winmemory, "_file", lambda: tmp_path / "window.json")
    assert winmemory.load_window() == winmemory.DEFAULT
    (tmp_path / "window.json").write_text("{not json")
    assert winmemory.load_window() == winmemory.DEFAULT
    (tmp_path / "window.json").write_text('{"width": 10, "height": 99999, "maximized": true}')
    assert winmemory.load_window() == {"width": 900, "height": 4320, "maximized": True}


def test_custom_oll_alg_gets_its_own_angle_and_description():
    assert c.post("/api/custom_alg/oll/27", json={"alg": "y2 R U R' U R U2 R'"}).status_code == 200
    st = c.get("/api/state").json()["oll:27"]
    info = st["custom_info"][-1]
    assert len(info["exec_mask"]) == 21 and info["recog"]["hold"]


def test_session_names_with_awkward_characters_can_be_deleted():
    name = "a/b & c#"
    c.post("/api/solves", json={"event": "3x3", "session": name, "time_ms": 1000})
    assert c.get("/api/solves", params={"event": "3x3", "session": name}).json()["stats"]["count"] == 1
    assert c.delete("/api/sessions/3x3/a%2Fb%20%26%20c%23").json()["deleted"] == 1


def test_an_own_alg_can_be_removed_and_the_choice_stays_on_the_same_alg():
    from app import main
    c = TestClient(main.app)
    built_in = len(main.CASES["oll:45"]["algs"])
    algs = ["F R U R' U' F' U2 U2", "F R U R' U' F' U U'"]
    added = [c.post("/api/custom_alg/oll/45", json={"alg": a}).json()["alg"] for a in algs]
    try:
        c.put("/api/state/oll/45", json={"active_alg": built_in + 1})
        s = c.request("DELETE", "/api/custom_alg/oll/45", json={"alg": added[0]}).json()
        assert s["custom_algs"] == [added[1]] and s["active_alg"] == built_in              # still the second one
        s = c.request("DELETE", "/api/custom_alg/oll/45", json={"alg": added[1]}).json()
        assert s["custom_algs"] == [] and s["active_alg"] == 0                              # it was in use: back to the usual alg
        assert c.request("DELETE", "/api/custom_alg/oll/45", json={"alg": "R U"}).status_code == 404
    finally:
        with main.con:
            main.con.execute("UPDATE case_state SET custom_algs='[]', active_alg=0 WHERE stage='oll' AND case_id='45'")


def _set(case, **state):
    c = TestClient(app)
    return c, c.put(f"/api/state/oll/{case}", json=state).json()


def test_naming_a_case_in_the_quiz_does_not_start_or_finish_learning_it():
    from app import main
    for status in ("unseen", "learning"):
        c, before = _set("15", status=status)
        for rating in (4, 1, 4, 4, 4):
            after = c.post("/api/review", json={"stage": "oll", "case_id": "15", "rating": rating, "recog_ms": 700, "quiz": True}).json()
        assert {k: v for k, v in after.items() if k != "updated"} == {k: v for k, v in before.items() if k != "updated"}
    n = main.con.execute("SELECT COUNT(*) FROM review_log WHERE stage='oll' AND case_id='15'").fetchone()[0]
    assert n >= 10                                                     # still counted as practice
    c.post("/api/review", json={"stage": "oll", "case_id": "15", "rating": 1, "quiz": True, "confused_with": "14"})
    assert any({str(r["a"]), str(r["b"])} == {"14", "15"} for r in c.get("/api/confusions").json())


def test_a_right_name_does_not_put_off_the_review_of_the_alg():
    """Naming a case is not doing it: the date, the count of reviews and the card stay, the time to recognise is kept."""
    for _ in range(3):
        c.post("/api/review", json={"stage": "pll", "case_id": "Rb", "rating": 3})
    was = c.put("/api/state/pll/Rb", json={"status": "comfortable"}).json()
    now = c.post("/api/review", json={"stage": "pll", "case_id": "Rb", "rating": 4, "recog_ms": 800, "quiz": True}).json()
    assert {k: now[k] for k in ("due", "reps", "fsrs", "status")} == {k: was[k] for k in ("due", "reps", "fsrs", "status")}
    assert now["telemetry"]["recog_ms"][-1] == 800


def test_the_quiz_can_shake_a_known_case_but_only_a_drill_brings_it_back(monkeypatch):
    c, _ = _set("16", status="comfortable")
    say = lambda **k: c.post("/api/review", json={"stage": "oll", "case_id": "16", **k}).json()["status"]
    assert say(rating=1, quiz=True) == "shaky"
    assert {say(rating=4, quiz=True) for _ in range(6)} == {"shaky"}
    from datetime import timedelta
    from app import main
    assert {say(rating=4) for _ in range(6)} == {"shaky"}                    # not in one sitting either
    real, got = main._now, []
    for day in (2, 9):
        monkeypatch.setattr(main, "_now", lambda: real() + timedelta(days=day))
        got.append(say(rating=4))
    assert got == ["shaky", "comfortable"]


def test_every_event_stands_apart_from_the_3x3_pages():
    from pathlib import Path
    import re
    page = (Path(__file__).parent.parent / "web" / "index.html").read_text(encoding="utf-8")
    nav = page[page.index('<nav id="tabs"'):page.index('<div class="grow">', page.index('<nav id="tabs"'))]
    groups = {}
    for event, body in re.findall(r'data-event="(\w+)">(.*?)</div></div>', nav, re.S):
        groups[event] = [sub or tab for tab, sub in re.findall(r'data-tab="(\w+)"(?: data-sub="(\w+)")?', body)]
    assert groups == {**{e: ["library", "plan", "levels", "lessons", "practice", "finder"] for e in ("fourbld", "fivebld")}, "mbld": ["attempt", "plan", "lessons", "practice", "results"], "333": ["oll", "pll", "f2l", "sets", "roux", "cross", "session", "levels", "lessons", "plan", "learn"], "oh": ["library", "plan", "levels", "lessons", "practice", "solver"], "two": ["library", "plan", "levels", "lessons", "practice", "solver"], "four": ["library", "plan", "levels", "lessons", "practice", "solver"], "five": ["library", "plan", "levels", "lessons", "practice", "solver"], "six": ["library", "plan", "levels", "lessons", "practice", "solver"], "seven": ["library", "plan", "levels", "lessons", "practice", "solver"], "pyra": ["library", "plan", "levels", "lessons", "practice", "solver"], "skewb": ["library", "plan", "levels", "lessons", "practice", "solver"], "mega": ["library", "plan", "levels", "lessons", "practice", "solver"], "sq": ["library", "plan", "levels", "lessons", "practice", "solver", "parity"],
                      "fto": ["library", "plan", "levels", "lessons", "practice", "solver"], "bld": ["library", "plan", "levels", "course", "algs", "memo", "pairs"], "fmc": ["library", "plan", "levels", "lessons", "practice", "attempts", "finder"]}
    assert nav.count("data-toggle=") == len(groups)                          # every one of them folds
    assert 'data-tab="timer"' in page[page.index('<div class="grow">', page.index('<nav id="tabs"')):]


def test_the_desktop_build_packs_every_data_file_the_app_ships():
    from pathlib import Path
    root = Path(__file__).parent.parent
    script = (root / "build_desktop.ps1").read_text(encoding="utf-8")
    assert [f.name for f in sorted((root / "data").glob("*.json")) if f"data\\{f.name};data" not in script] == []
