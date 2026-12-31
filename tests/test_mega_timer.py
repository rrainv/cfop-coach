"""Megaminx as a timer event: scrambles, solves, csTimer import and the event lists."""
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app import main
from app.cstimer import parse_json, parse_text

c = TestClient(main.app)
WEB = Path(__file__).resolve().parent.parent / "web"
LINE = re.compile(r"(R(\+\+|--) D(\+\+|--) ){5}U'?")


def _seven(scramble: str) -> bool:
    lines = scramble.split("\n")
    return len(lines) == 7 and all(LINE.fullmatch(x) for x in lines)


def test_the_scramble_keeps_its_seven_lines():
    r = c.get("/api/scramble?event=megaminx").json()
    assert r["event"] == "megaminx" and r["random_moves"] and _seven(r["scramble"])


def test_solves_sessions_and_statistics():
    s = c.get("/api/scramble?event=megaminx").json()["scramble"]
    for ms in (61000, 62000, 63000, 64000, 65000):
        r = c.post("/api/solves", json={"event": "megaminx", "session": "mega", "scramble": s, "time_ms": ms})
        assert r.status_code == 200, r.text
    assert r.json()["stats"]["ao5"] == 63000
    assert c.get("/api/solves?event=megaminx&session=mega").json()["solves"][0]["scramble"] == s
    assert {"name": "mega", "count": 5} in c.get("/api/sessions?event=megaminx").json()["sessions"]
    assert c.get("/api/solves/series?event=megaminx&session=mega").json()["stats"]["count"] == 5
    left = next(x for x in c.get("/api/suggest").json()["left"] if x["type"] == "timer")
    assert left["event"] == "megaminx" and left["count"] == 5
    assert c.delete("/api/sessions/megaminx/mega").json()["deleted"] == 5


def test_cstimer_json_import():
    scr = c.get("/api/scramble?event=megaminx").json()["scramble"]
    data = {"session1": [[[0, 71000], scr, "", 1700000000]],
            "properties": {"sessionData": '{"1":{"name":"mega","opt":{"scrType":"mgmp"}}}'}}
    assert parse_json(data)[0]["event"] == "megaminx"
    r = c.post("/api/import/cstimer", json={"data": data}).json()
    assert r["imported"] == [{"event": "megaminx", "session": "cs:mega", "count": 1}]
    assert c.get("/api/solves?event=megaminx&session=cs:mega").json()["solves"][0]["scramble"] == scr


def test_scramble_lines_in_a_text_list_are_not_read_as_times():
    scr = c.get("/api/scramble?event=megaminx").json()["scramble"]
    assert [x["time_ms"] for x in parse_text(f"1. 71.00 {scr}\n2. 1:02.50 {scr}")] == [71000, 62500]


def test_the_timer_knows_the_event():
    pages = (WEB / "pages.js").read_text(encoding="utf-8")
    for file, text in (("timer-events.js", "['megaminx', 'Megaminx']"), ("solve-list.js", "megaminx: 'Megaminx'")):                  # the timer, and the shared list for Statistics and All solves
        assert (WEB / file).read_text(encoding="utf-8").count(text) == 1
    assert "ev === 'megaminx' ? ['pictureM', 'metronome'] :" in pages
