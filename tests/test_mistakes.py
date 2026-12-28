"""What went wrong: reading a failed OLL or PLL backwards."""
import os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import mistakes
from pipeline.cube import Cube
from pipeline.pll import pll_fingerprint
from pipeline.oll import canonical_mask

c = TestClient(main.app)
CASES = [(s, str(x["id"])) for s in ("oll", "pll") for x in main.DATA["stages"][s]]
get = lambda stage, i: c.get(f"/api/mistakes/{stage}/{i}").json()


@pytest.fixture(autouse=True)
def clean():
    for sql in ("DELETE FROM confusion", "UPDATE case_state SET active_alg=0, custom_algs='[]'"):
        main.con.execute(sql)
    main.con.commit()
    yield
    main.con.execute("UPDATE case_state SET active_alg=0, custom_algs='[]'"); main.con.commit()


def ways(r, kind):
    return {(w.get("did"), x["id"]) for x in r["whole"] for w in x["ways"] if w["kind"] == kind}


# ---------- known by hand ----------
def test_t_perm_from_the_wrong_side_gives_an_a_or_e_perm():
    assert {i for _, i in ways(get("pll", "T"), "angle")} == {"Aa", "Ab", "E"}


def test_taking_one_u_perm_for_the_other_leaves_the_other():
    r = get("pll", "Ua")
    ub = next(x for x in r["whole"] if x["id"] == "Ub")
    assert any(w["kind"] == "other" and w["case"] == "Ub" for w in ub["ways"])


def test_oll_45_from_the_side_leaves_a_dot():
    r = get("oll", "45")
    assert {i for d, i in ways(r, "angle") if d != "U2"} == {"3", "4"}
    assert all(x["mask"][1] == x["mask"][3] == x["mask"][5] == x["mask"][7] == "0" for x in r["whole"] if x["id"] in "34")


def test_symmetric_cases_have_no_wrong_side():
    assert ways(get("oll", "20"), "angle") == set() and get("oll", "20")["line"] == ""
    assert ways(get("pll", "H"), "angle") == set()


# ---------- every case ----------
@pytest.mark.parametrize("stage,i", CASES)
def test_replaying_every_way_gives_the_result_it_is_listed_under(stage, i):
    r = get(stage, i)
    names = main._case_names()
    assert Cube.solved().apply(mistakes.setup(r["moves"])).apply(r["moves"]).is_solved()
    for x in r["whole"]:
        for w in x["ways"]:
            end = Cube.solved().apply(w["setup"]).apply(w["alg"]).normalised()
            assert end.f2l_solved()
            mask = end.u_layer_mask()
            assert names[pll_fingerprint(end) if x["stage"] == "pll" else canonical_mask(mask)] == x["id"]
    for x in r["broken"]:
        assert x["pairs"] or x["cross"]
        for w in x["ways"]:
            end = Cube.solved().apply(w["setup"]).apply(w["alg"]).normalised()
            assert not end.f2l_solved() and end.u_layer_mask() == x["mask"] and mistakes.damage(end) == (x["pairs"], x["cross"])


@pytest.mark.parametrize("stage,i", CASES)
def test_the_missing_turn_really_puts_an_angle_mistake_right(stage, i):
    r = get(stage, i)
    for x in r["whole"]:
        for w in x["ways"]:
            if w["kind"] == "angle":
                end = Cube.solved().apply(w["setup"]).apply(w["did"]).apply(r["moves"])
                assert end.is_solved()


def test_damage_names_the_right_pairs():
    assert mistakes.damage(Cube.solved().apply("R U R'")) == (["front right"], 0)
    assert mistakes.damage(Cube.solved().apply("L' U' L"))[0] == ["front left"]
    assert mistakes.damage(Cube.solved()) == ([], 0)
    assert mistakes.damage(Cube.solved().apply("D")) == (["front right", "front left", "back left", "back right"], 4)


def test_the_line_says_what_the_wrong_side_leaves():
    assert get("oll", "45")["line"] == "If you end up with {{OLL:3}} or {{OLL:4}}, you started a quarter turn off. With {{OLL:22}}, half a turn."
    assert get("oll", "53")["line"].startswith("If you end up with the same case, you started a quarter turn off.")
    assert all("the same case or" not in get(s, i)["line"] for s, i in CASES)


# ---------- your algs and your mix-ups ----------
def test_it_follows_the_alg_you_use():
    c.put("/api/state/oll/45", json={"active_alg": 1})
    assert " ".join(get("oll", "45")["moves"]) == mistakes.strip_leading_rotations(main.CASES["oll:45"]["algs"][1]["alg"])[0]


def test_a_case_you_mixed_up_joins_the_other_algs():
    others = lambda: {w["case"] for x in get("oll", "45")["whole"] for w in x["ways"] if w["kind"] == "other"}
    before = others()
    assert "33" in before and "44" not in before
    c.post("/api/lookalikes", json={"stage": "oll", "shown": "45", "said": "44", "ms": 900})
    assert "44" in others()


def test_only_for_the_last_layer():
    assert c.get("/api/mistakes/f2l/1").status_code == 404 and c.get("/api/mistakes/oll/99").status_code == 404


def test_every_way_has_words():
    from tests.test_player import node
    data = [[w, r["moves"], s] for s, i in CASES for r in [get(s, i)] for x in r["whole"] + r["broken"] for w in x["ways"]]
    # the page needs a document, so the sentences are read from the source on their own
    said = node("""const { readFileSync: read } = await import('node:fs'); const src = read(new URL(web + '/went-wrong.js'), 'utf8');
        const f = new Function(src.match(/export (function sayWay[\\s\\S]*?\\n})/)[1] + '; return sayWay')();
        console.log(JSON.stringify(data.map(a => f(...a))))""", data)
    assert all(len(t) == 2 and all(t) and "undefined" not in " ".join(t) for t in said)
    assert ["Move 5 went the wrong way", "You turned U instead of U'."] in said
