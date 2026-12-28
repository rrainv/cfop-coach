"""Lookalike drills: which sets come first, what a round deals, and what an answer changes."""
import json, os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from app.lookalikes import SETS, ordered
from pipeline.oll import rotate_mask
from tests.test_player import node, pytestmark  # noqa: F401

c = TestClient(main.app)
OLL = {str(x["id"]): x for x in main.DATA["stages"]["oll"]}


@pytest.fixture(autouse=True)
def clean():
    for t in ("looks", "confusion"):
        main.con.execute(f"DELETE FROM {t}")
    main.con.commit()


def js(expr, data=None):
    return node(f"const m = await import(web + '/reading.js'); console.log(JSON.stringify({expr}))", data)


# ---------- the sets ----------
def test_sets_cover_every_case_that_has_a_lookalike():
    oll = {i for s in SETS if s["stage"] == "oll" for i in s["ids"]}
    assert oll == set(OLL) - {"28", "57", "20", "25", "17"}
    assert {i for s in SETS if s["stage"] == "pll" for i in s["ids"]} == {x["id"] for x in main.DATA["stages"]["pll"]}
    assert len({s["id"] for s in SETS}) == len(SETS) and all(2 <= len(s["ids"]) <= 6 for s in SETS)


def test_mix_ups_come_first_then_what_you_are_learning():
    states = {"oll:3": {"status": "learning"}, "oll:33": {"status": "comfortable"}}
    looks = [{"stage": "oll", "shown": "33", "said": "45", "ms": 900}]
    rows = ordered(looks, [], states)
    assert rows[0]["ids"] == ["33", "45"] and rows[0]["why"] == "mixed" and rows[0]["wrong"] == 1
    assert next(r for r in rows if r["ids"] == ["3", "4"])["why"] == "learning"
    assert [r["why"] for r in rows] == sorted((r["why"] for r in rows), key=["mixed", "learning", "rest"].index)


def test_a_clean_round_takes_a_set_off_the_mixed_list():
    looks = [{"stage": "oll", "shown": "33", "said": "45", "ms": 900}] + [{"stage": "oll", "shown": "45", "said": "45", "ms": 800}] * 12
    row = next(r for r in ordered(looks, [{"stage": "oll", "a": "33", "b": "45", "count": 9}], {}) if r["ids"] == ["33", "45"])
    assert row["why"] == "rest" and row["wrong"] == 0 and row["ms"] == 800


def test_a_mix_up_from_the_quiz_counts_and_an_unusual_pair_gets_its_own_set():
    rows = ordered([], [{"stage": "oll", "a": "32", "b": "44", "count": 1}, {"stage": "oll", "a": "5", "b": "9", "count": 2}], {})
    assert {tuple(r["ids"]) for r in rows if r["why"] == "mixed"} == {("32", "44"), ("5", "9")}
    assert not [r for r in ordered([], [{"stage": "f2l", "a": "5", "b": "9", "count": 2}], {}) if r["stage"] == "f2l"]


# ---------- an answer ----------
def test_a_wrong_answer_is_a_mix_up_and_never_moves_the_schedule():
    c.put("/api/state/oll/33", json={"status": "comfortable"})
    before = c.get("/api/state").json()["oll:33"]
    for said in ("33", "45"):
        assert c.post("/api/lookalikes", json={"stage": "oll", "shown": "33", "said": said, "ms": 700}).status_code == 200
    assert c.get("/api/state").json()["oll:33"] == before
    assert [(r["a"], r["b"], r["count"]) for r in c.get("/api/confusions").json()] == [("33", "45", 1)]
    assert c.get("/api/lookalikes").json()[0]["ids"] == ["33", "45"]


def test_bad_answers_are_refused():
    assert c.post("/api/lookalikes", json={"stage": "oll", "shown": "33", "said": "99", "ms": 1}).status_code == 404
    assert c.post("/api/lookalikes", json={"stage": "oll", "shown": "33", "said": "45", "ms": "x"}).status_code == 422


def test_a_backup_carries_the_answers():
    c.post("/api/lookalikes", json={"stage": "oll", "shown": "33", "said": "33", "ms": 700})
    assert "looks" in main.BACKUP_TABLES


# ---------- a round ----------
def test_a_round_shows_every_case_from_every_side():
    for ids in (["33", "45"], ["Ga", "Gb", "Gc", "Gd"], ["47", "48", "49", "50", "53", "54"]):
        for round_ in js(f"[...Array(20)].map(() => m.dealRound({json.dumps(ids)}))"):
            assert {(x["id"], x["r"]) for x in round_} == {(i, r) for i in ids for r in range(4)}
            assert len(round_) == max(12, 4 * len(ids))
            assert {sum(x["id"] == i for x in round_) for i in ids} == {len(round_) // len(ids)}
            assert all(a != b for a, b in zip(round_, round_[1:]))


def test_a_pair_is_not_dealt_in_turns():
    rounds = js("[...Array(200)].map(() => m.dealRound(['1', '2']).map(x => x.id))")
    same = sum(a == b for r in rounds for a, b in zip(r[::2], r[1::2]))
    assert .3 < same / (6 * len(rounds)) < .6


def test_the_other_case_is_shown_in_the_same_position():
    m33, m45 = (OLL[i]["algs"][0]["exec_mask"] for i in ("33", "45"))
    for r in range(4):
        shown = rotate_mask(m33, r)
        t = js("m.twinTurn(...data)", [shown, m45])
        assert rotate_mask(m45, t)[:9] == shown[:9]
    s, z = (OLL[i]["algs"][0]["exec_mask"] for i in ("39", "40"))
    assert js("m.twinTurn(...data)", [s, z]) in range(4)


def test_an_alg_that_starts_like_yours_is_found():
    mine, algs = OLL["3"]["algs"][0]["exec_mask"], [a["exec_mask"] for a in OLL["4"]["algs"]]
    i = js("m.sameStart(...data)", [mine, algs])
    assert algs[i][:9] == mine[:9]
    assert js("m.sameStart(...data)", [OLL["5"]["algs"][0]["exec_mask"], [a["exec_mask"] for a in OLL["6"]["algs"]]]) == -1
