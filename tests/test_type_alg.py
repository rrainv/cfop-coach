"""Type the alg (app/type_api.py): every library's alg is accepted, a wrong one says where it parts from the nearest,
and recognising times are kept by the angle the case was shown at."""
import pytest
from fastapi.testclient import TestClient

from app import main, type_api
from pipeline import big_cases, fto_cases, mega_cases, oh_cases, pyra_cases, sets, skewb_cases, sq1_cases, two_cases

c = TestClient(main.app)


def first_cases():
    out = [(s, str(main.DATA["stages"][s][0]["id"]), main.DATA["stages"][s][0]["algs"][0]["alg"]) for s in ("oll", "pll", "f2l")]
    for stage, lib in (("two", two_cases), ("pyra", pyra_cases), ("skewb", skewb_cases), ("mega", mega_cases), ("sq", sq1_cases), ("fto", fto_cases)):
        case = next(iter(lib.by_id().values()))
        out.append((stage, case["id"], case["algs"][0]["alg"]))
    case = next(iter(oh_cases.by_id().values()))
    out.append(("oh", case["id"], case["algs"][0]["alg"]))
    for event in big_cases.EVENTS:
        case = next(iter(big_cases.by_id(event).values()))
        out.append((event, case["id"], case["algs"][0]["alg"]))
    seen = set()
    for case in sets.by_id().values():
        if case["set"] not in seen:
            seen.add(case["set"])
            out.append(("sets", case["id"], case["algs"][0]["alg"]))
    return out


def check(stage, case_id, alg):
    return c.post("/api/type/check", json={"stage": stage, "case_id": case_id, "alg": alg})


@pytest.mark.parametrize("stage,case_id,alg", first_cases(), ids=lambda x: str(x)[:20])
def test_the_alg_of_the_library_solves_its_case(stage, case_id, alg):
    r = check(stage, case_id, alg)
    assert r.status_code == 200 and r.json()["ok"], (stage, case_id, alg, r.json())


def test_a_turn_of_the_top_or_of_the_cube_before_the_alg_is_allowed():
    case = main.CASES["pll:T"]
    for alg in ("U2 " + case["algs"][0]["alg"], "y " + case["algs"][0]["alg"] + " U'"):
        assert check("pll", "T", alg).json()["ok"], alg


def test_a_wrong_alg_says_at_which_move_it_parts_from_the_nearest():
    known = main.CASES["oll:27"]["algs"][0]["alg"].split()
    wrong = [*known[:3], "F", *known[4:]]
    got = check("oll", "27", " ".join(wrong)).json()
    assert not got["ok"] and got["at"] == 4 and got["typed"] == "F" and got["before"].split() == wrong[:3]
    short = check("oll", "27", " ".join(known[:3])).json()
    assert not short["ok"] and short["at"] is None and short["matched"] == 3


def test_parts_skips_the_opening_turns_of_both():
    got = type_api.parts("pll", "U R U R'", ["y R U R' F"])
    assert (got["matched"], got["at"], got["before"]) == (3, None, "U R U R'")
    assert type_api.parts("oll", "F", ["R U"])["at"] == 1


def test_moves_that_cannot_be_read_and_cases_that_are_not_there():
    assert check("oll", "27", "hello").status_code == 422
    assert check("oll", "27", "").status_code == 422
    assert check("oll", "999", "R").status_code == 404
    assert check("oll", "27", "x y").json()["ok"] is False          # turning the cube solves nothing


def test_the_slowest_angle_is_named_only_with_three_right_answers_from_each():
    def answer(angle, ms, rating=3):
        r = c.post("/api/review", json={"quiz": True, "stage": "pll", "case_id": "Ja", "rating": rating, "recog_ms": ms, "angle": angle})
        assert r.status_code == 200
    with main.con:
        main.con.execute("DELETE FROM review_log WHERE stage='pll' AND case_id='Ja'")
    for k, ms in enumerate((1000, 3000, 900)):
        for _ in range(3):
            answer(k, ms)
    answer(3, 800)
    answer(3, 800)
    answer(3, 9999, rating=1)                                        # a wrong name does not count
    got = c.get("/api/angles/pll/Ja").json()
    assert got["counts"] == [3, 3, 3, 2] and got["slowest"] is None
    answer(3, 800)
    got = c.get("/api/angles/pll/Ja").json()
    assert got["slowest"] == 1 and got["times"][1] == 3000 and got["need"] == 3
    assert c.post("/api/review", json={"stage": "pll", "case_id": "Ja", "angle": 7}).status_code == 422


def test_angles_that_look_the_same_are_counted_together():
    from app.type_api import by_angle
    rows = [(0, 1000), (2, 1000), (2, 1100), (1, 2000), (3, 2100), (3, 2200)]
    got = by_angle(rows, "0101")
    assert (got["angles"], got["counts"], got["slowest"]) == ([0, 1], [3, 3], 1)
    assert by_angle(rows, "0000")["slowest"] is None                 # one picture has no slowest side
    assert c.get("/api/angles/pll/Ja?same=01").status_code == 422
    assert c.get("/api/angles/pll/Ja?same=0129").status_code == 422


def test_an_older_database_gets_the_angle_column(tmp_path):
    import sqlite3
    from app.db import connect
    path = tmp_path / "old.db"
    old = sqlite3.connect(path)
    old.execute("CREATE TABLE review_log(id INTEGER PRIMARY KEY AUTOINCREMENT, stage TEXT, case_id TEXT, rating INTEGER, recog_ms REAL, exec_ms REAL, total_ms REAL, auf_ok INTEGER, ts TEXT)")
    old.execute("INSERT INTO review_log(stage) VALUES('oll')")
    old.commit()
    old.close()
    assert [r["angle"] for r in connect(path).execute("SELECT angle FROM review_log")] == [None]


def test_the_slow_angle_is_named_for_the_drills():
    def answer(cid, angle, ms):
        assert c.post("/api/review", json={"quiz": True, "stage": "pll", "case_id": cid, "rating": 3, "recog_ms": ms, "angle": angle}).status_code == 200
    for angle in range(4):
        for _ in range(3):
            answer("Rb", angle, 2600 if angle == 2 else 1000)              # clearly slower
            answer("Gd", angle, 1100 if angle == 2 else 1000)              # hardly slower
    same = {"Rb": "0123", "Gd": "0123", "H": "0000"}
    assert c.post("/api/angles/slow", json={"stage": "pll", "same": same}).json() == {"Rb": 2}
    assert c.post("/api/angles/slow", json={"stage": "pll", "same": {"Rb": "0101"}}).json() == {"Rb": 0}      # 0 and 2 look alike and are one angle
    assert c.post("/api/angles/slow", json={"stage": "pll", "same": {"Rb": "0000"}}).json() == {}
    assert c.post("/api/angles/slow", json={"stage": "oll", "same": {}}).json() == {}
    for bad in ({"stage": "f2l", "same": {}}, {"stage": "pll"}, {"stage": "pll", "same": {"Rb": "9999"}}):
        assert c.post("/api/angles/slow", json=bad).status_code == 422


def test_the_slow_angle_comes_up_more_often():
    import json
    from pathlib import Path
    from tests.test_player import node
    cases = json.loads((Path(__file__).resolve().parent.parent / "data/cfop_dataset.json").read_text(encoding="utf-8"))["stages"]["pll"]
    got = node("""await import(web + '/../tests/page_stub.mjs');
      const a = await import(web + '/angles.js'); let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
      const count = known => { const n = [0, 0, 0, 0]; for (let i = 0; i < 4000; i++) n[a.pickTurn('pll', data, {}, rnd, known)]++; return n; };
      console.log(JSON.stringify([count(undefined), count(2)])); process.exit(0)""", next(x for x in cases if x["id"] == "Rb"))
    assert all(850 < n < 1150 for n in got[0]) and 2000 < got[1][2] < 2400 and min(got[1]) > 480
