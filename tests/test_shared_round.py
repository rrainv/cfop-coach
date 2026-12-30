"""One code, the same scrambles everywhere: also in another process, and also after the next change of a scrambler."""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main, scrambles_api, shared_round as sr
from tests.test_player import node

ROOT = Path(__file__).resolve().parent.parent
c = TestClient(main.app)


def fixed(event):
    body = sr.LETTERS[sr.EVENTS.index(event)] + "7K2QX"
    return body + sr._check(body)


@pytest.mark.parametrize("event", sr.EVENTS)
def test_a_code_gives_its_event_and_scrambles_that_can_be_read(event):
    code = c.get("/api/shared-round/new", params={"event": event}).json()["code"]
    got = c.get("/api/shared-round", params={"code": f" {code[:4].lower()}-{code[4:]} "}).json()
    assert got["event"] == event and got["code"] == code
    assert len(got["scrambles"]) == len(set(got["scrambles"])) == (3 if event in sr.MEAN_OF_3 else 5)
    for s in got["scrambles"]:
        assert scrambles_api.read(event, s)
    assert c.get("/api/shared-round", params={"code": code}).json() == got


def test_another_process_makes_the_same():
    say = "import json; from app import shared_round as s; print(json.dumps([s.scrambles(x) for x in %r]))" % [fixed(e) for e in sr.EVENTS]
    out = [subprocess.run([sys.executable, "-c", say], cwd=ROOT, capture_output=True, text=True, check=True,
                          env={**os.environ, "PYTHONHASHSEED": seed}).stdout for seed in ("1", "2")]
    assert out[0] == out[1] and json.loads(out[0]) == [sr.scrambles(fixed(e)) for e in sr.EVENTS]


def test_the_recipe_has_not_changed():
    """If this fails, a scrambler gives something else than before. Codes of an older version would lead to other scrambles
    without a word: raise RECIPE in app/shared_round.py, and then write the new value here."""
    text = json.dumps([sr.scrambles(fixed(e)) for e in sr.EVENTS])
    assert (sr.RECIPE, hashlib.sha256(text.encode()).hexdigest()[:16]) == (1, "2f6831156bdca10e")


def test_a_wrong_code_is_refused():
    code = fixed("3x3")
    slips = [code[:i] + x + code[i + 1:] for i in range(1, len(code)) for x in sr.LETTERS if x != code[i]]
    let = sum(c.get("/api/shared-round", params={"code": s}).status_code == 200 for s in slips)
    assert let < len(slips) / 100                                                            # one letter wrong is nearly always noticed
    for bad in ("", "ABC", code + "2", code[:-1] + "0", "é" * 8):
        assert c.get("/api/shared-round", params={"code": bad}).status_code == 422, bad
    assert c.get("/api/shared-round/new", params={"event": "clock"}).status_code == 422


def test_events_and_attempts_are_those_of_the_round():
    got = node("const g = await import(web + '/round-rules.js'); console.log(JSON.stringify(Object.keys(g.EVENTS).map(e => [e, g.countOf(e)])))", None)
    assert dict(map(tuple, got)) == {e: 3 if e in sr.MEAN_OF_3 else 5 for e in sr.EVENTS}


def test_the_line_you_send_can_be_read_back():
    rounds = [["3x3", [["", 12340, 0], ["+2", 13000, 1], ["DNF", None, 0], ["", 71200, 0], ["", 9990, 0]]], ["6x6", [["", 200000, 0], ["", 190010, 0], ["+2", 650000, 1]]], ["3x3", [["DNF", None, 0], ["", 20000, 0]]]]
    got = node("""const g = await import(web + '/round-share.js');
        console.log(JSON.stringify(data.map(([event, rs]) => { const r = rs.map(([penalty, result, pluses]) => ({ penalty, result, pluses })), line = g.lineOf({ event, code: '27K2QXZ3', results: r });
          return [line, g.readLine('Look!\\n' + line + '\\nbye')]; })))""", rounds)
    for (event, rs), (line, back) in zip(rounds, got):
        assert back == {"code": "27K2QXZ3", "results": [{"penalty": p, "result": r, "pluses": n} for p, r, n in rs]}, line
    assert got[0][0].startswith("Cubing Atlas, round 27K2-QXZ3, 3x3: 12.34, 13.00+, DNF, 1:11.20, 9.99.")
    assert node("const g = await import(web + '/round-share.js'); console.log(JSON.stringify(data.map(g.readLine)))", ["", "hello", "round 27K2-QXZ3"]) == [None, None, None]


def test_comparing_follows_the_rules_of_the_event():
    r = lambda *ms: [{"result": m, "pluses": 0} for m in ms]
    got = node("const g = await import(web + '/round-share.js'); console.log(JSON.stringify(data.map(([e, a, b]) => { const x = g.compare(e, a, b); return [x.ahead, x.totals]; })))", [
        ["3x3", r(10000, 11000, 12000, 13000, None), r(12100, 12100, 12100, 12100, 1000)],                         # 12.00 against 12.10
        ["3x3", r(10000, 10000, 10000, None, None), r(60000, 60000, 60000, 60000, 60000)],                         # two DNFs are a DNF average
        ["3bld", r(None, None, None, None, 90000), r(100000, 100000, 100000, 100000, 100000)],                     # the best counts
        ["6x6", r(200000, 200000, 200000), r(190000, 200000, 210000)],                                             # the same mean: the better single
        ["3x3", r(10000), r(9000, 9000, 9000, 9000, 9000)]])
    assert got == [["me", ["12.00", "12.10"]], ["them", ["DNF", "1:00.00"]], ["me", ["1:30.00", "1:40.00"]], ["them", ["3:20.00", "3:20.00"]], ["", None]]


def test_a_copied_chat_with_your_own_line_compares_with_the_other():
    got = node("""const g = await import(web + '/round-share.js'), r = ms => ({ event: '3x3', code: '27K2QXZ3', results: [{ result: ms, pluses: 0 }] });
        const mine = g.lineOf(r(10000)), theirs = g.lineOf(r(12000));
        console.log(JSON.stringify([`${mine}\\n${theirs}`, `${theirs}\\n${mine}`, mine].map(t => g.readLine(t, mine).results[0].result)))""", None)
    assert got == [12000, 12000, 10000]
