"""The rules of a competition round (web/round-rules.js), against the WCA Regulations."""
import json, shutil, subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def rules(expr):
    """Evaluates a JavaScript expression with the rules module as R."""
    script = f"const R = await import(process.argv[1] + '/round-rules.js'); console.log(JSON.stringify({expr} ?? null))"
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web").as_uri()], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_formats():
    got = rules("Object.fromEntries(Object.keys(R.EVENTS).map(k => [k, [R.EVENTS[k].format, R.countOf(k), R.cutoffAttempts(k)]]))")
    assert got["3x3"] == ["ao5", 5, 2] and got["6x6"] == ["mo3", 3, 1] and got["7x7"] == ["mo3", 3, 1] and got["3bld"] == ["bo5", 5, 0]
    assert got["4bld"] == ["bo3", 3, 0] and got["5bld"] == ["bo3", 3, 0]
    assert "fmc" not in got and len(got) == 15


def test_inspection_and_truncation():
    assert rules("[14999, 15000, 16999, 17000].map(R.inspectionPenalty)") == ["", "+2", "+2", "DNF"]
    assert rules("[9999.6, 12345, 601999].map(R.truncate)") == [10000, 12340, 601000]


def test_attempt_penalties_add_up_and_the_limit_counts_them():
    a = rules("R.attempt({ time: 10005, inspection: '+2', plus2: true })")
    assert (a["result"], a["penalty"], a["time_ms"]) == (14000, "+2", 12000)         # stored time + 2000 gives the result
    assert rules("R.attempt({ time: 59000, plus2: true, limit: 60000 }).result") is None
    assert rules("R.attempt({ time: 59000, limit: 60000 }).result") == 59000
    assert rules("R.attempt({ time: 60000, limit: 60000 }).penalty") == "DNF"
    assert rules("R.attempt({ time: 5000, inspection: 'DNF' }).result") is None


def test_averages():
    assert rules("R.average('3x3', [10000, 11000, 12000, 13000, 30000])") == 12000
    assert rules("R.average('3x3', [10000, 11000, 12000, null, 9000])") == 11000       # one DNF is the worst
    assert rules("R.average('3x3', [10000, null, 12000, null, 9000]) === null") is True
    assert rules("R.average('6x6', [100000, 110000, 120010])") == 110000
    assert rules("R.average('6x6', [100000, null, 120000]) === null") is True
    assert rules("R.average('3x3', [1000, 10000, 10000, 10010, 20000])") == 10000      # rounded, not truncated
    assert rules("R.average('3x3', [1000, 10000, 10010, 10010, 20000])") == 10010


def test_blindfolded_is_best_of_5_with_an_average_of_5_beside_it():
    s = rules("R.standing('3bld', [70000, null, 60000, 65000, 80000], null)")
    assert s["over"] and s["best"] == 60000 and s["average"] == 71670        # 70, 65, 80: the best and the DNF are left out
    assert rules("R.standing('3bld', [70000, null, 60000, null, 80000], null).average === null") is True
    assert rules("R.standing('3bld', [null, null, 60000, null, null], null).best") == 60000
    assert rules("R.standing('3bld', [70000, 60000, 65000], null).over") is False
    assert rules("R.possible('3bld', [70000, 60000, 65000, 80000])") == {"best": 65000, "worst": 71670}


def test_big_blindfolded_is_best_of_3_with_a_mean_and_no_limit_of_its_own():
    s = rules("R.standing('4bld', [500000, null, 400000], null)")
    assert s["over"] and s["best"] == 400000 and s["average"] is None
    assert rules("R.standing('5bld', [900000, 1200000, 990000], null).average") == 1030000
    assert rules("R.attempt({ time: 3600000, limit: 0 }).penalty") == ""          # no limit: an hour still counts
    assert rules("['4bld', '5bld'].every(e => R.EVENTS[e].noLimit)") is True


def test_cutoff_must_be_beaten():
    c = "{ attempts: 2, time: 20000 }"
    assert rules(f"R.cutoffState([25000], {c})") == "open"
    assert rules(f"R.cutoffState([25000, 20000], {c})") == "missed"
    assert rules(f"R.cutoffState([25000, 19990], {c})") == "made"
    assert rules(f"R.cutoffState([null, null, 1], {c})") == "missed"
    s = rules(f"R.standing('3x3', [25000, 21000], {c})")
    assert s["over"] and s["best"] == 21000 and "average" not in s
    assert rules("R.standing('3x3', [25000, 21000], null).over") is False


def test_possible():
    assert rules("R.possible('3x3', [10000, 11000, 12000, 13000])") == {"best": 11000, "worst": 12000}
    assert rules("R.possible('3x3', [10000, 11000, 12000, null])") == {"best": 11000, "worst": None}
    assert rules("R.possible('7x7', [30000])") == {"best": 10000, "worst": None}
    assert rules("R.possible('3x3', [])") is None and rules("R.possible('6x6', [1, 2, 3])") is None


def test_times_typed():
    assert rules("['45', '1:30', '10:00', '1:00:00', ' 12.5 '].map(R.parseTime)") == [45000, 90000, 600000, 3600000, 12500]
    assert rules("R.parseTime('')") == 0
    assert rules("['abc', '1:75', '0', '-3'].map(v => Number.isNaN(R.parseTime(v)))") == [True] * 4


def test_practice_comparison():
    assert rules("R.usual(Array(4).fill({ time_ms: 1000, penalty: '' }))") is None
    solves = "[1, 10, 12, 14, 99].map(s => ({ time_ms: s * 1000, penalty: '' })).concat({ time_ms: 5, penalty: 'DNF' })"
    assert rules(f"R.usual({solves})") == 12000
    assert rules("R.againstPractice([{average: 12000, usual: 10000}, {average: null, usual: 1}, {average: 11000, usual: 10000}])") == {"rounds": 2, "diff": 1500}
    assert rules("R.againstPractice([])") is None


def test_solves_of_a_round_are_stored_in_their_own_session():
    from fastapi.testclient import TestClient
    from app import main
    api = TestClient(main.app)
    name = rules("R.SESSION")
    body = {"event": "3x3", "session": name, "scramble": "R U", "time_ms": 12000, "penalty": "+2", "splits": [], "extra": {"round": "a", "attempt": 1}}
    assert api.post("/api/solves", json=body).status_code == 200
    assert api.get("/api/solves", params={"event": "3x3", "session": name}).json()["solves"][0]["extra"]["round"] == "a"
    for event in rules("Object.keys(R.EVENTS)"):
        assert api.get("/api/scramble", params={"event": event}).status_code == 200, event
