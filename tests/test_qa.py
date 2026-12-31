"""Bugs found by an outside review of v0.7.0; each test failed before its fix."""
import json, os, shutil, subprocess, tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

os.environ["CFOP_NO_RANDSTATE"] = "1"
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))
import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.db import connect
from pipeline import bld as bld_mod
from pipeline.build_dataset import _conj
from pipeline.cube import Cube

c = TestClient(main.app)
ROOT = Path(__file__).resolve().parent.parent
TURNS = ["", "U", "U2", "U'"]
NOW = datetime.now(timezone.utc)


@pytest.fixture(autouse=True)
def fresh_profile(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "con", connect(tmp_path / "qa.db"))


def state(key):
    return c.get("/api/state").json()[key]


def today():
    return {f"{i['stage']}:{i['case_id']}": i["kind"] for i in c.get("/api/session").json()}


def later(iso, days=0):
    return datetime.fromisoformat(iso) > datetime.now(timezone.utc) + timedelta(days=days)


def turned(cube, t):
    return cube.apply(t) if t else cube


# ---- PLL pictures ----
def pictured(case):
    """The cube exactly as the picture shows it."""
    for k in range(4):
        for t in TURNS:
            p = turned(_conj(case["setup"], k), t).held()
            if p.view27() == case["view"] and p.back_left() == case["bl"]:
                return p
    raise AssertionError(f"no cube looks like the picture of {case['id']}")


def test_every_pll_alg_solves_the_pictured_cube_after_its_stated_turn():
    wrong = []
    for case in main.DATA["stages"]["pll"]:
        picture = pictured(case)
        for i, a in enumerate(case["algs"]):
            done = turned(picture, a["pre_auf"]).apply(a["alg"]).held()                  # an alg may end rotated
            if not any(turned(done, t).is_solved() for t in TURNS):
                wrong.append(f"{case['id']} #{i + 1}")
        if case["algs"][0]["pre_auf"]:
            wrong.append(f"{case['id']} default needs a turn")
    assert wrong == []


def test_the_pll_setup_produces_the_pictured_cube():
    for case in main.DATA["stages"]["pll"]:
        p = Cube.solved().apply(case["fixed_setup"]).held()
        assert (p.view27(), p.back_left()) == (case["view"], case["bl"]), case["id"]


# ---- backup ----
def test_backup_keeps_alternative_letter_pairs():
    main.con.execute("INSERT INTO bld_ideas(pair,words) VALUES('AB','[\"abba\"]')")
    main.con.commit()
    dump = c.get("/api/export").json()
    main.con.execute("DELETE FROM bld_ideas")
    assert c.post("/api/import/backup", json=dump).status_code == 200
    assert main.con.execute("SELECT words FROM bld_ideas WHERE pair='AB'").fetchone()["words"] == '["abba"]'


def test_restoring_an_incomplete_file_is_refused_and_changes_nothing():
    c.put("/api/state/oll/7", json={"status": "shaky"})
    assert c.post("/api/import/backup", json={"format": "cfop-coach-backup"}).status_code == 422
    assert state("oll:7")["status"] == "shaky"


def test_restoring_an_older_backup_leaves_newer_tables_alone():
    dump = c.get("/api/export").json()
    del dump["bld_ideas"]
    main.con.execute("INSERT INTO bld_ideas(pair,words) VALUES('AB','abba')")
    main.con.commit()
    assert c.post("/api/import/backup", json=dump).status_code == 200
    assert main.con.execute("SELECT COUNT(*) n FROM bld_ideas").fetchone()["n"] == 1


def test_restore_rejects_unknown_columns():
    c.put("/api/state/oll/7", json={"status": "shaky"})
    dump = c.get("/api/export").json()
    dump["case_state"][0]["nope) --"] = 1
    assert c.post("/api/import/backup", json=dump).status_code == 422
    assert state("oll:7")["status"] == "shaky"


# ---- learning loop ----
def review(cid, rating):
    return c.post("/api/review", json={"stage": "oll", "case_id": cid, "rating": rating}).json()


def test_a_reviewed_case_leaves_today_until_it_is_due():
    c.put("/api/state/oll/7", json={"status": "learning"})
    assert today()["oll:7"] == "repair"
    review(7, 4)
    assert "oll:7" not in today()
    main.con.execute("UPDATE case_state SET due=? WHERE case_id='7' AND stage='oll'", (datetime.now(timezone.utc).isoformat(),))
    assert state("oll:7")["status"] == "comfortable" or "oll:7" in today()


def days(monkeypatch, n):
    at = NOW + timedelta(days=n)
    monkeypatch.setattr(main, "_now", lambda: at)


def test_a_case_graduates_after_it_has_held(monkeypatch):
    for _ in range(5):
        assert review(7, 4)["status"] == "learning"      # one evening is not enough
    days(monkeypatch, 2)
    assert review(7, 4)["status"] == "learning"          # nor are two days
    days(monkeypatch, 9)
    assert review(7, 3)["status"] == "comfortable"
    assert "oll:7" not in today()


def test_cramming_a_case_in_one_sitting_does_not_graduate_it():
    for _ in range(4):
        st = review(8, 3)
    assert st["status"] == "learning"


def test_marking_a_case_unseen_does_not_make_it_due():
    review(7, 3)
    c.put("/api/state/oll/7", json={"status": "unseen"})
    st = state("oll:7")
    assert st["due"] is None and st["fsrs"] is None and today().get("oll:7") in (None, "new")


def know(*ids):
    for i in ids:
        c.put(f"/api/state/oll/{i}", json={"status": "comfortable"})


def test_cases_marked_known_are_reviewed_later_and_not_all_at_once():
    know(21, 22, 23, 24, 25, 26, 27, 28, 32, 33, 37, 45, 51, 57)
    main.con.execute("UPDATE case_state SET due=NULL")          # as an older version left them
    main.con.commit()
    dues = [s["due"] for k, s in c.get("/api/state").json().items() if s["status"] == "comfortable"]
    assert dues and all(d and later(d, 3) for d in dues) and len({d[:10] for d in dues}) > 5
    c.put("/api/state/pll/T", json={"status": "comfortable"})
    assert later(state("pll:T")["due"], 3) and "pll:T" not in today()


def test_a_known_case_comes_up_when_its_date_arrives():
    know(33)
    main.con.execute("UPDATE case_state SET due=? WHERE case_id='33' AND stage='oll'", ((datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),))
    assert today()["oll:33"] == "overdue"


# ---- study plan ----
@pytest.fixture
def first_plan():
    """A plan that leaves some cases out."""
    with main.con:
        main._put_setting("study_program", [{"name": n, "cases": k} for n, k in main.plan_mod.FIRST_PLAN])
    yield
    with main.con:
        main.con.execute("DELETE FROM settings WHERE key IN ('study_program','program_plan')")


def test_every_case_offered_next_is_listed_in_the_plan_after_the_planned_ones(first_plan):
    p = c.get("/api/plan").json()
    listed = [k for s in p["stages"] for k in s["cases"]]
    assert p["next"] == ["pll:Gc", "pll:Nb"] and "pll:Aa" in listed and listed.index("pll:Aa") > listed.index("pll:E")


def test_a_plan_with_the_extra_cases_can_be_reordered(first_plan):
    stages = c.get("/api/plan").json()["stages"]
    stages[0]["cases"].remove("pll:Aa")
    stages[0]["cases"].insert(0, "pll:Aa")
    assert c.put("/api/plan", json={"stages": stages}).json()["next"][0] == "pll:Aa"


# ---- blindfolded memo ----
def test_a_different_valid_cycle_break_is_accepted():
    cfg = main._bld_cfg(None)
    for scramble in ("R U F' L2 D B R' U2 F L' D2 B'", "F2 U' R D' L B2 U R' F D L2 B", "L D2 R F' U B' R2 D' F L U2 R'",
                     "B R' D F2 L' U B2 R D' F' U2 L", "D F' R2 B U' L D2 F R' B2 U L'"):
        cube = bld_mod.bld_cube(scramble, cfg["top"], cfg["front"])
        memo = cfg["scheme"].memo_to_user(bld_mod.memo_for(cube, cfg["top"], cfg["front"], buffers=cfg["buffers"]))
        other = {}
        for kind in ("corner", "edge"):
            got = []
            while True:
                r = bld_mod.trace(cube, kind, got, cfg["buffers"], cfg["top"], cfg["front"])
                if r["state"] == "done":
                    break
                got.append(r["next"][-1])
            other[kind] = cfg["scheme"].to_user(kind, got)
        if other["corner"] == memo["corners"] and other["edge"] == memo["edges"]:
            continue
        body = {"scramble": scramble, "corners": "".join(other["corner"]), "edges": "".join(other["edge"])}
        assert c.post("/api/bld/check", json=body).json()["all_correct"]
        r = c.post("/api/bld/check", json={**body, "corners": body["corners"][:-1]}).json()
        assert not r["all_correct"] and r["corners"]["first_error"] is not None
        return
    pytest.fail("no scramble with a choice of cycle break")


# ---- key handlers in the drills ----
@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_a_screen_can_remove_its_key_handler():
    script = """
    let n = 0; const doc = new EventTarget(); doc.querySelector = () => null; globalThis.document = doc;
    const { onViewKey } = await import(process.argv[1]);
    const off = onViewKey(() => n++); doc.dispatchEvent(new Event('keydown'));
    if (typeof off === 'function') off(); doc.dispatchEvent(new Event('keydown'));
    console.log(n);"""
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web/core.js").as_uri()], capture_output=True, text=True)
    assert r.stdout.strip() == "1", r.stderr


def test_screens_do_not_try_to_remove_a_handler_they_never_added():
    for f in ("practice-screens.js", "bld.js"):
        assert "removeEventListener('keydown'" not in (ROOT / "web" / f).read_text("utf-8"), f


# ---- the reviewer's smaller points ----
def test_every_setup_leaves_the_cube_held_as_you_started():
    for stage, cases in main.DATA["stages"].items():
        for case in cases:
            cube = Cube.solved().apply(case.get("fixed_setup") or case["setup"])
            assert sorted(cube.stickers) == sorted(cube.held().stickers), (stage, case["id"])


def test_no_case_lists_the_same_alg_twice_or_carries_an_offensive_nickname():
    for stage, cases in main.DATA["stages"].items():
        for case in cases:
            algs = [a["alg"] for a in case["algs"]]
            assert len(algs) == len(set(algs)), (stage, case["id"])
            assert "nazi" not in str(case.get("name", "")).lower(), case["id"]


def test_your_own_pll_alg_says_which_turn_it_needs_from_the_picture():
    case = next(x for x in main.DATA["stages"]["pll"] if x["id"] == "T")
    own = "U " + case["algs"][0]["alg"]                       # the same alg with a turn built in: from the picture it needs U'
    r = c.post("/api/custom_alg/pll/T", json={"alg": own}).json()
    info = state("pll:T")["custom_info"][0]
    done = turned(pictured(case), info["pre_auf"]).apply(r["alg"]).held()
    assert any(turned(done, t).is_solved() for t in TURNS)


def test_a_new_profile_assumes_you_know_nothing():
    assert {s["status"] for s in c.get("/api/state").json().values()} == {"unseen"}


def js(module, expr):
    script = f"const m = await import(process.argv[1]); console.log(JSON.stringify({expr}));"
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web" / module).as_uri()], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_the_setup_and_turn_labels_match_the_picture_of_the_alg_shown():
    case = next(x for x in main.DATA["stages"]["oll"] if len({a["pre_auf"] for a in x["algs"]}) > 1)
    shown = next(a for a in case["algs"] if a["pre_auf"])
    setup = js("turns.js", f"m.setupAt({case['fixed_setup']!r}, {shown['pre_auf']!r})")
    cube = Cube.solved().apply(setup)
    assert cube.u_layer_mask() == shown["exec_mask"]                    # the setup produces the picture
    for a in case["algs"]:                                              # and each label is the turn from that picture
        turn = js("turns.js", f"m.turnFrom({shown['pre_auf']!r}, {a['pre_auf']!r})")
        assert turned(cube, turn).apply(a["alg"]).u_layer_solved_below()


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_dropping_a_case_on_the_row_below_moves_it_there():
    stages = "[{cases:['a','b','c']},{cases:['d']}]"
    order = lambda key, n, over: js("turns.js", f"m.dropCase({stages}, {key!r}, {n}, {json.dumps(over)}).map(s => s.cases.join(''))")
    assert order("a", 0, "b") == ["bac", "d"] and order("c", 0, "a") == ["cab", "d"]
    assert order("a", 1, "d") == ["bc", "ad"] and order("a", 1, None) == ["bc", "da"]
