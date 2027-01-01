"""Timed solves on the on-screen cube: the keys, the turns, when it is solved, and that these times count nowhere else."""
import json, os, shutil, subprocess, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main

ROOT = Path(__file__).parent.parent
c = TestClient(main.app)

NODE = """
const web = process.argv[1];
const R = await import(web + 'screen-rules.js');
const key = (k, more = {}) => R.keyMove({ key: k, code: '', ...more }), out = {};
out.keys = ['r', 'm', 'e', 's', 'x', 'y', 'z', 'q', ' ', '1'].map(k => key(k));
out.shift = ['R', 'M', 'X'].map(k => key(k, { shiftKey: true }));
out.other = [R.keyMove({ key: 'к', code: 'KeyR' }), R.keyMove({ key: 'ч', code: 'KeyX' }), key('r', { ctrlKey: true }), key('y', { metaKey: true })];
const solve = moves => { const s = R.createSolve("R U F'"); return [moves.map(m => s.turn(m)), s.turns, s.moves.length]; };
out.solved = solve(['F', "U'", "R'"]);
out.hold = solve(['x', 'y', 'F', "U'"]);
// the same turns with the cube held another way: after y the front face is on the left
out.turned = solve(['y', 'L', "U'", "F'"]);
const slice = R.createSolve("M' x'"); out.slice = R.createSolve('R').turn("R'");
const m = R.createSolve("R L'"); out.sliceSolve = [m.turn("M'"), m.turns];               // R L' M' is a turn of the whole cube
out.penalty = [0, 15, 15.01, 17, 17.5].map(R.penaltyOf);
out.tps = [R.perSecond(40, 10000), R.perSecond(3, 0)];
const S = { timerSession: { '3x3': R.SCREEN } }; out.asked = [R.screenAsked(S), S.timerSession, R.screenAsked({ timerSession: { '3x3': 'main' } })];
console.log(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def out():
    if not shutil.which("node"):
        pytest.skip("needs Node")
    run = subprocess.run(["node", "--input-type=module", "-e", NODE, (ROOT / "web").as_uri() + "/"], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert run.returncode == 0, run.stderr
    return json.loads(run.stdout)


def test_every_part_has_a_key_and_shift_turns_it_back(out):
    assert out["keys"] == ["R", "M", "E", "S", "x", "y", "z", None, None, None]
    assert out["shift"] == ["R'", "M'", "x'"]
    assert out["other"] == ["R", "x", None, None]                       # other alphabets work, shortcuts are left alone


def test_the_cube_is_solved_in_any_hold_and_turns_of_the_whole_cube_do_not_count(out):
    assert out["solved"] == [[False, False, True], 3, 3]
    assert out["turned"] == [[False, False, False, True], 3, 4]
    assert out["slice"] is True
    assert out["sliceSolve"] == [True, 1]


def test_inspection_penalties_and_turns_a_second(out):
    assert out["penalty"] == ["", "", "+2", "+2", "DNF"] and out["tps"] == ["4.00", "0.00"]


def test_choosing_its_session_shows_the_cube(out):
    assert out["asked"] == [True, {}, False]


def test_times_on_the_screen_count_in_nothing_else():
    """A fast time on the screen must not become a record, a usual time, the last session or part of a total."""
    with main.con:
        main.con.execute("DELETE FROM solves")
    for session, ms in (("main", 20000), ("on-screen cube", 900)):
        assert c.post("/api/solves", json={"event": "3x3", "session": session, "scramble": "R", "time_ms": ms, "penalty": "",
                                           "extra": {"moves": "R'", "turns": 1}}).status_code == 200
    assert c.get("/api/solves?event=3x3&session=main").json()["stats"]["best"] == 20000
    assert c.get("/api/solves?event=3x3&session=on-screen%20cube").json()["solves"][0]["extra"] == {"moves": "R'", "turns": 1}
    across = c.get("/api/solve-list/across?event=3x3").json()
    assert across["all"]["count"] == 1 and {s["name"] for s in across["sessions"]} == {"main", "on-screen cube"}
    assert main._solve_times() == [20000]
