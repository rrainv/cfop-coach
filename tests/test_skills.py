"""Skills: the rounds that are kept, when a skill is passed and comes back, and the exercises done with your hands."""
import json, os, random, shutil, subprocess, tempfile
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from pipeline import bld_moves
from pipeline.bld import LOCS, bld_cube

WEB = (Path(__file__).resolve().parent.parent / "web").as_uri()


def rules(code, data=None):
    if not shutil.which("node"):
        pytest.skip("needs node")
    r = subprocess.run(["node", "--input-type=module", "-e", f"const m = await import('{WEB}/skill-rules.js'), data = {json.dumps(data)}; console.log(JSON.stringify({code}))"],
                       capture_output=True, text=True, encoding="utf-8")
    assert not r.returncode, r.stderr
    return json.loads(r.stdout)


START = datetime(2027, 1, 4, 18, 0)


def rounds(*days):
    """rounds((day, "1101"), ...): what came of the rounds of each day."""
    return [{"ok": int(x), "slip": "" if x == "1" else "side", "ts": (START + timedelta(days=d, minutes=i)).isoformat()} for d, row in days for i, x in enumerate(row)]


def state(today, *days):
    now = (START + timedelta(days=today, hours=1)).isoformat()
    return rules(f"m.stateOf(data, undefined, new Date('{now}').getTime())", rounds(*days))


def test_four_of_the_last_five_pass_a_skill():
    assert not state(0, (0, "11010"))["passed"]
    assert state(0, (0, "1111"))["passed"] and state(0, (0, "10111"))["passed"]
    s = state(0, (0, "0001101"))
    assert not s["passed"] and s["last"] == [0, 1, 1, 0, 1] and s["right"] == 3


def test_a_passed_skill_comes_back_after_1_4_and_14_days_and_then_rests():
    passed = (0, "1111")
    assert state(0, passed)["inDays"] == 1 and not state(0, passed)["isDue"]
    assert state(1, passed)["isDue"] and state(9, passed)["isDue"]
    assert state(1, passed, (1, "11"))["inDays"] == 4
    assert state(5, passed, (1, "11"), (5, "101"))["inDays"] == 14
    s = state(19, passed, (1, "11"), (5, "11"), (19, "11"))
    assert s["held"] and s["passed"] and not s["isDue"]


def test_practice_before_the_day_changes_nothing():
    assert state(1, (0, "1111000"))["isDue"]
    assert state(2, (0, "1111"), (1, "11"), (2, "0000"))["inDays"] == 3


def test_two_wrong_bring_it_back_tomorrow_and_two_such_checks_begin_anew():
    s = state(1, (0, "1111"), (1, "00"))
    assert s["passed"] and s["inDays"] == 1 and s["step"] == 0
    s = state(2, (0, "1111"), (1, "00"), (2, "100"))
    assert not s["passed"] and s["again"] and s["last"] == []
    assert state(2, (0, "1111"), (1, "00"), (2, "001111"))["passed"]
    s = state(3, (0, "1111"), (1, "00"), (2, "11"), (6, "00"))          # one good check in between: not two in a row
    assert s["passed"]


def test_a_solve_has_a_bar_of_its_own():
    got = rules("[m.stateOf(data, {need: 2, of: 3, check: 1}).passed, m.stateOf(data.slice(0, 2), {need: 2, of: 3, check: 1}).passed]", rounds((0, "101")))
    assert got == [True, False]


def test_the_slip_that_keeps_coming_back():
    assert rules("m.worstSlip(data)", [{"ok": 0, "slip": s} for s in ("early", "side", "early")] + [{"ok": 1, "slip": ""}]) == ["early", 2]
    assert rules("m.worstSlip(data)", [{"ok": 0, "slip": "early"}, {"ok": 0, "slip": "side"}]) is None
    assert rules("[m.shareRight(data), m.shareRight(data.slice(0, 3))]", rounds((0, "1101"))) == [0.75, None]


@pytest.fixture(scope="module")
def client():
    os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))
    from fastapi.testclient import TestClient
    import app.main as m
    before = {k: m._settings()[k] for k in ("bld_method", "bld_corner_scheme", "bld_edge_scheme", "bld_corner_buffer", "bld_edge_buffer", "bld_top", "bld_front")}
    yield TestClient(m.app)
    m.put_settings(before)


def preset(client, name):
    b = client.get("/api/bld/methods").json()["methods"][name]
    plain = "ABCDEFGHIJKLMNOPQRSTUVWX"
    client.put("/api/settings", json={"bld_corner_scheme": plain, "bld_edge_scheme": plain, "bld_corner_buffer": b["corner"], "bld_edge_buffer": b["edge"], "bld_method": name, "bld_top": "W", "bld_front": "G"})


def test_rounds_are_kept_corrected_and_read_back(client):
    a = client.post("/api/tries", json={"event": "bld", "skill": "new", "ok": False, "slip": "early", "ms": 61000}).json()
    client.post("/api/tries", json={"event": "bld", "skill": "new", "ok": True})
    client.post("/api/tries", json={"event": "pyra", "skill": "v", "ok": True})
    assert client.put(f"/api/tries/{a['id']}", json={"slip": "turned"}).status_code == 200
    got = [r for r in client.get("/api/tries?event=bld").json() if r["skill"] == "new"]
    assert [(r["ok"], r["slip"]) for r in got] == [(0, "turned"), (1, "")] and got[0]["ms"] == 61000
    assert {r["event"] for r in client.get("/api/tries").json()} >= {"bld", "pyra"}
    for bad in ({"event": "bld", "skill": "new", "ok": 1}, {"event": "B L D", "skill": "new", "ok": True}, {"event": "bld", "skill": "new", "ok": True, "ms": -1},
                {"event": "bld", "skill": "new", "ok": True, "ms": True}, {"event": "bld", "skill": "new", "ok": True, "slip": "<b>"}, {"event": "bld", "ok": True}):
        assert client.post("/api/tries", json=bad).status_code == 422, bad
    assert client.put("/api/tries/999999", json={"slip": ""}).status_code == 404


def test_every_round_of_a_skill_is_sent_and_in_order(client):
    for i in range(65):
        client.post("/api/tries", json={"event": "bld", "skill": "many", "ok": bool(i % 2), "ms": i})
    got = [r["ms"] for r in client.get("/api/tries?event=bld").json() if r["skill"] == "many"]
    assert got == list(range(65))


def test_rounds_travel_with_a_backup_and_are_added_once(client):
    from app import joining
    mine = client.get("/api/export").json()
    assert mine["tries"]
    empty = {**mine, "tries": []}
    both, came = joining.joined(empty, mine)
    assert len(both["tries"]) == len(mine["tries"]) and came["other"] == len(mine["tries"])
    assert not any(joining.joined(mine, mine)[1].values())
    assert client.post("/api/import/backup", json=mine).status_code == 200
    assert client.get("/api/export").json()["tries"] == mine["tries"]


@pytest.mark.parametrize("method", ["op", "m2"])
def test_the_letters_to_do_by_hand_solve_the_scramble(client, method):
    preset(client, method)
    for kind, n in (("edge", 2), ("corner", 2), ("both", 4), ("edge", 6)):
        r = client.get(f"/api/bld/hands?kind={kind}&letters={n}").json()
        assert len(r["edges"]) == (0 if kind == "corner" else n) and len(r["corners"]) == (0 if kind == "edge" else n)
        assert [s["letter"] for s in r["steps"]] == r["edges"] + r["corners"]
        for k, letters in (("edge", r["edges"]), ("corner", r["corners"])):
            assert len({LOCS[k][x][0] for x in letters}) == len(letters)                      # every piece once
        cube = bld_cube(r["scramble"])
        for s in r["steps"]:
            cube = cube.apply(s["alg"])
        assert all(len(set(face)) == 1 for face in cube.net().values())
    assert client.get("/api/bld/hands?kind=edge&letters=3").status_code == 422


@pytest.mark.parametrize("method", ["op", "m2"])
def test_every_setup_of_the_table_is_right_and_a_wrong_one_says_why(client, method):
    preset(client, method)
    for kind in ("edge", "corner"):
        for letter, row in bld_moves.tables(method)[kind].items():
            if method == "m2" and kind == "edge" and not row["setup"] and row["alg"] != "M2":
                continue                                                 # a letter of the middle layer has no setup
            r = client.post("/api/bld/setup", json={"kind": kind, "letter": letter, "setup": row["setup"]}).json()
            assert r["ok"], (kind, letter, r)
    wrong = client.post("/api/bld/setup", json={"kind": "corner", "letter": "V", "setup": "U"}).json()
    assert not wrong["ok"] and wrong["why"].endswith(".") and wrong["mine"] is not None
    assert client.post("/api/bld/setup", json={"kind": "edge", "letter": "V", "setup": "hello"}).json()["ok"] is False
    assert client.post("/api/bld/setup", json={"kind": "edge", "letter": "?", "setup": ""}).status_code == 422


def test_the_moves_need_the_usual_hold(client):
    preset(client, "op")
    client.put("/api/settings", json={"bld_top": "Y"})
    assert client.get("/api/bld/hands").status_code == 409
    preset(client, "op")


def test_the_numbers_of_the_timer(client):
    assert client.get("/api/skills/numbers?event=cross").status_code == 422
    for i in range(22):
        client.post("/api/solves", json={"event": "3bld", "session": "main", "scramble": f"R{'2' * (i % 2)} U", "time_ms": 100000 + i, "penalty": "DNF" if i % 4 == 0 else "", "splits": [40000, 60000 + i]})
    n = client.get("/api/skills/numbers?event=bld").json()
    assert n["lately"]["solves"] == 20 and n["before"]["solves"] == 2
    assert n["lately"]["worked"] == 15 and n["lately"]["memo"] == 40000


def tidy(code, data):
    return json.loads(subprocess.run(["node", "--input-type=module", "-e", f"const m = await import('{WEB}/alg-tidy.js'), data = {json.dumps(data)}; console.log(JSON.stringify({code}))"],
                                     capture_output=True, text=True, encoding="utf-8", check=True).stdout)


def test_brackets_are_written_out_and_joined():
    got = tidy("data.map(t => [m.spread(t).join(' '), m.tidy(m.spread(t)).join(' ')])", ["[U, R D R']", "[R: [R D R', U]]", "[R' L, U2]"])
    assert got[0] == ["U R D R' U' R D' R'"] * 2
    assert got[1] == ["R R D R' U R D' R' U' R'", "R2 D R' U R D' R' U' R'"]
    assert got[2][0] == "R' L U2 L' R U2" and tidy("m.tidy(data)", ["L", "R'", "L'", "R"]) == []


def test_every_commutator_of_the_library_is_what_its_brackets_say(client):
    """The rounds compare what you type with the brackets, so the brackets have to be the moves that are shown."""
    from pipeline.cube import Cube
    cases = [c for c in client.get("/api/bld/library").json()["cases"] if c["set"] in ("corner", "edge", "turned")]
    algs = [a for c in cases for a in c["algs"][:2] if a.get("notation")]
    assert len(algs) > 800
    algs = random.Random(1).sample(algs, 150)
    out = tidy("data.map(t => m.tidy(m.spread(t)).join(' '))", [a["notation"] for a in algs])
    for a, moves in zip(algs, out):
        assert Cube.solved().apply(moves).facelets() == Cube.solved().apply(a["alg"]).facelets(), a["notation"]
    assert all(len(m.split()) <= a["length"] for a, m in zip(algs, out))


def test_the_first_corner_of_a_twist_is_the_one_that_turns_clockwise(client):
    """The round asks which corner has to turn clockwise. Seen from outside, white goes from one side of the corner to the next one round."""
    preset(client, "op")
    clockwise = {"UFR": "URF", "UBR": "UBR", "UBL": "ULB", "UFL": "UFL", "DFR": "DFR", "DBR": "DRB", "DBL": "DBL", "DFL": "DLF"}        # the sides in turning order
    face = {"U": (1, 1), "D": (1, -1), "F": (2, 1), "B": (2, -1), "R": (0, 1), "L": (0, -1)}
    seen = 0
    for c in client.get("/api/bld/library").json()["cases"]:
        if c.get("turn") != "twist":
            continue
        cube = bld_cube(" ".join(bld_moves.invert(c["algs"][0]["alg"].split())))
        at = {(p, n): col for p, n, col in cube.stickers}
        for piece, way in zip(c["pieces"], (1, -1)):
            sides = clockwise["".join(next(k for k in clockwise if set(k) == set(piece)))]
            pos = [0, 0, 0]
            for s in piece:
                pos[face[s][0]] = face[s][1]
            def colour(side):
                n = [0, 0, 0]; n[face[side][0]] = face[side][1]
                return at[(tuple(pos), tuple(n))]
            now = next(i for i, s in enumerate(sides) if colour(s) in "WY")
            home = next(i for i, s in enumerate(sides) if s in "UD")
            assert (home - now) % 3 == way % 3, (c["id"], piece)
            seen += 1
    assert seen == 112


def test_much_practice_does_not_change_a_schedule(client):
    """The rules replay the rounds from the first one, so all of them have to be sent."""
    for _ in range(70):
        client.post("/api/tries", json={"event": "bld", "skill": "long-one", "ok": True})
    assert sum(r["skill"] == "long-one" for r in client.get("/api/tries?event=bld").json()) == 70


def test_every_slip_and_every_lesson_with_a_bar_is_complete():
    code = f"""const [{{LESSONS}}, {{SLIPS, lessonFor}}, {{ROUNDS}}, {{STUCK, WATCH}}] = await Promise.all(['bld-text', 'bld-slips', 'bld-rounds', 'bld-stuck'].map(f => import('{WEB}/' + f + '.js')));
      const ids = LESSONS.map(l => l.id), fs = await import('fs');
      const used = ['bld-rounds', 'bld-trace', 'bld-hands', 'bld-float', 'bld-recall'].flatMap(f => [...fs.readFileSync(new URL('{WEB}/' + f + '.js'), 'utf8').matchAll(/slip(?:ped\\(| \\|\\|= |: )'([a-z]+)'/g)].map(m => m[1]));
      console.log(JSON.stringify({{ bars: LESSONS.filter(l => !l.bar !== !ROUNDS[l.id]).map(l => l.id), lost: Object.keys(SLIPS).filter(s => ['edge', 'corner'].some(k => lessonFor(s, k) && !ids.includes(lessonFor(s, k)))),
        unknown: used.filter(s => !SLIPS[s]), n: used.length, watch: STUCK.filter(t => !WATCH[t.watch]).map(t => t.id), thin: LESSONS.filter(l => !l.goal || !l.key).map(l => l.id) }})); process.exit(0);"""
    out = subprocess.run(["node", "--import", f"{(Path(__file__).resolve().parent / 'page_stub.mjs').as_uri()}", "--input-type=module", "-e", code], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert out.returncode == 0, out.stderr[-1500:]
    r = json.loads(out.stdout)
    assert r.pop("n") > 5 and not any(r.values()), r


def page(code):
    """Runs code with the page stub, `m` being web/skills.js."""
    if not shutil.which("node"):
        pytest.skip("needs node")
    here = Path(__file__).resolve().parent.as_uri()
    r = subprocess.run(["node", "--input-type=module", "-e", f"await import('{here}/page_stub.mjs'); const m = await import('{WEB}/skills.js'), {{ store }} = await import('{WEB}/store.js'); {code}; process.exit(0)"],
                       capture_output=True, text=True, encoding="utf-8", env={**os.environ, "BASE": "http://localhost:9"})
    assert not r.returncode, r.stderr
    return json.loads(r.stdout.splitlines()[-1])


def test_a_lesson_read_before_it_had_rounds_stays_behind_you():
    got = page("""store.setItem('twoOpened', 'a,b'); m.keepReadBefore(); store.setItem('twoOpened', 'a,b,c'); m.keepReadBefore();
        const done = id => m.settled('two', { id, bar: {} }, () => true), first = ['a', 'b', 'c'].map(done);
        await m.record('two', 'b', { ok: false }); await m.record('two', 'a', { ok: true }); console.log(JSON.stringify([first, done('a'), done('b')]))""")
    assert got == [[True, True, False], True, False]          # c was opened later; a went well in a check-up, and b went wrong, so its rounds decide
