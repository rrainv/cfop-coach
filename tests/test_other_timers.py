"""Solves from Twisty Timer, CubeDesk and Acubemy: what their files say comes in, twice the same file adds nothing."""
import json

from fastapi.testclient import TestClient

from app import other_timers as ot
from app.main import app

c = TestClient(app)
HEAD = "Puzzle,Category,Time(millis),Date(millis),Scramble,Penalty,Comment\n"
TWISTY = HEAD + '\n'.join(['"333";"Normal";"12340";"1700000000000";"R U R\'";"0";""', '"333";"Normal";"11000";"1700000100000";"F2  L";"1";"he said "hi""',
                           '"333";"OH";"25000";"1700000200000";"R";"2";"two', 'lines; "a";"b""', '"mega";"Normal";"90000";"1700000300000";"R++ D-- U";"0";"x"',
                           '"333";"Normal";"9000";"1700000400000";"R";"10";"an alg"', '"clock";"Normal";"8000";"1700000500000";"UR1+";"0";""']) + "\n"
DESK = {"sessions": [{"id": "a", "name": "Home"}], "solves": [
    {"id": 1, "session_id": "a", "event_type": "333", "time": 14.5, "raw_time": 12.5, "plus_two": True, "dnf": False, "scramble": "R U", "started_at": 1700001000000, "ended_at": 1700001012500, "notes": "ok"},
    {"id": 2, "session_id": "a", "cube_type": "pyram", "time": -1, "raw_time": 7.25, "plus_two": False, "dnf": True, "scramble": "U L r", "ended_at": "1700001100000"},
    {"id": 3, "trainer_name": "oll-1", "event_type": "333", "time": 2, "raw_time": 2, "scramble": "R"},
    {"id": 4, "session_id": "gone", "event_type": "other", "time": 5, "scramble": None}]}


def flat(groups):
    return {(g["event"], g["name"]): [(s["time_ms"], s["penalty"], s["scramble"], s["note"], s["ts"]) for s in g["solves"]] for g in groups}


def test_twisty_backup():
    assert flat(ot.twisty("\ufeff" + TWISTY.replace("\n", "\r\n"))) == {
        ("3x3", "Normal"): [(12340, "", "R U R'", "", 1700000000), (9000, "+2", "F2 L", 'he said "hi"', 1700000100)],
        ("3x3-oh", "OH"): [(25000, "DNF", "R", 'two\nlines; "a";"b"', 1700000200)],
        ("megaminx", "Normal"): [(90000, "", "R++ D-- U", "x", 1700000300)],
        ("free", "clock Normal"): [(8000, "", "UR1+", "", 1700000500)]}


def test_twisty_list_for_other_programs():
    got = ot.twisty_list('"1:02.34";"R U R\'";"2023-11-14T22:13:20.000Z"\n"9.87";"F2";"2023-11-14T22:14:20.000+00:00";"DNF"\n"--";"R";"x"\n')
    assert [(s["time_ms"], s["penalty"], s["scramble"], s["ts"]) for s in got] == [(62340, "", "R U R'", 1700000000), (9870, "DNF", "F2", 1700000060)]


def test_cubedesk():
    assert flat(ot.cubedesk(DESK)) == {("3x3", "Home"): [(12500, "+2", "R U", "ok", 1700001012.5)], ("pyra", "Home"): [(7250, "DNF", "U L r", "", 1700001100)], ("free", "other main"): [(5000, "", None, "", None)]}
    old = {"timer": {"sessionMap": {"a": {"name": "First", "solves": {"333": [[10.5, 10.5, "333", "R U", "a", 1, 1700000000000, "x", False, False, "n"]]}}}}}
    assert flat(ot.cubedesk(old)) == {("3x3", "First"): [(10500, "", "R U", "n", 1700000000)]}


def test_acubemy():
    want = {("3x3", "main"): [(9120, "", "R U F", "", 1700000000)], ("3x3", "Smart"): [(8000, "", None, "", 1700000060)]}
    rows = [{"date": "2023-11-14T22:13:20Z", "total_time": 9120, "scramble": "R U  F", "session_name": None}, {"date": "2023-11-14T22:14:20Z", "total_time": "8000", "scramble": "", "session_name": "Smart"}]
    assert flat(ot.acubemy(rows)) == want
    assert flat(ot.acubemy("date,total_time,scramble,session_name\n2023-11-14T22:13:20Z,9120,R U F,\n2023-11-14T22:14:20Z,8000,,Smart\n")) == want


def test_files_that_are_none_of_these_or_broken():
    for x in ("", "12.34\n9.87", "time,date", {"session1": []}, [1, 2], [], None, 5, {"solves": 1}):
        assert ot.read(x) is None, x
    for x in ({"timer": {}}, {"timer": {"sessionMap": {"a": 1, "b": {"solves": {"333": [1, []]}}}}}, {"solves": [1, {}, {"time": "x"}, {"time": float("nan")}, {"time": True}, {"time": 1e300}], "sessions": [1, {"id": []}]},
              [{"total_time": None}, {"total_time": "-4"}, 3], HEAD, HEAD + "garbage\n" * 50, HEAD + '"333";"N";"99999999999999999999";"1";"R";"0";""'):
        found = ot.read(x)
        assert found is not None and not any(g["solves"] for g in found[1] if g["solves"] and g["solves"][0]["time_ms"]), x


def test_the_files_arrive_once_in_their_own_events():
    def send(data):
        return c.post("/api/import/cstimer", json={"data": data, "event": None if isinstance(data, dict) else "3x3", "session": None if isinstance(data, dict) else "backup"})
    first = send(TWISTY).json()
    assert {(x["event"], x["session"], x["count"]) for x in first["imported"]} == {("3x3", "Normal (Twisty Timer)", 2), ("3x3-oh", "OH (Twisty Timer)", 1), ("megaminx", "Normal (Twisty Timer)", 1), ("free", "clock Normal (Twisty Timer)", 1)}
    again = send(TWISTY).json()
    assert again["skipped"] == 5 and not sum(x["count"] for x in again["imported"])
    assert sum(x["count"] for x in send(DESK).json()["imported"]) == 3 and send(json.loads(json.dumps(DESK))).json()["skipped"] >= 2
    assert send({"solves": [], "sessions": []}).status_code == 422 and send(HEAD).status_code == 422


def test_a_comment_of_many_lines_is_read_at_once():
    import time
    from app import other_timers
    begin = time.perf_counter()
    text = other_timers.TWISTY + '\n"333";"Normal";"12340";"1700000000000";"R U";"0";"first\n' + "x\n" * 400_000
    groups = other_timers.twisty(text)
    assert groups[0]["solves"] and time.perf_counter() - begin < 5


def test_half_a_letter_in_the_name_of_a_puzzle_is_no_bare_error():
    from fastapi.testclient import TestClient
    from app import main
    data = '{"solves":[{"time":5,"event_type":"\\ud83d"}],"sessions":[]}'
    assert TestClient(main.app).post("/api/import/cstimer", json={"data": data}).status_code in (200, 422)
