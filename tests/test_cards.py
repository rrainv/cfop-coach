"""Flashcards for letter pairs: what comes today, what the buttons promise, taking an answer back, setting a card aside."""
import json
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import cards_api, main
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        for t in ("case_state", "review_log"):
            main.con.execute(f"DELETE FROM {t} WHERE stage IN ('bld','bldword')")
        for t in ("bld_words", "bld_defaults"):
            main.con.execute(f"DELETE FROM {t}")
    yield


def cards(**q):
    r = c.get("/api/cards", params=q)
    assert r.status_code == 200, r.text
    return r.json()["cards"]


def say(pair, rating, deck="word", ms=1500):
    return c.post("/api/cards/answer", json={"deck": deck, "pair": pair, "rating": rating, "ms": ms})


def row(pair, stage="bld"):
    r = main.con.execute("SELECT * FROM case_state WHERE stage=? AND case_id=?", (stage, pair)).fetchone()
    return dict(r) if r else None


def words(**w):
    for p, x in w.items():
        c.put(f"/api/bld/word/{p}", json={"word": x})


def make_due(pair, days=1, stage="bld"):
    with main.con:
        main.con.execute("UPDATE case_state SET due=? WHERE stage=? AND case_id=?", ((main._now() - timedelta(days=days)).isoformat(), stage, pair))


def yesterday():
    """Everything reviewed so far happened yesterday."""
    with main.con:
        for r in main.con.execute("SELECT id,ts FROM review_log").fetchall():
            main.con.execute("UPDATE review_log SET ts=? WHERE id=?", ((main.datetime.fromisoformat(r["ts"]) - timedelta(days=1)).isoformat(), r["id"]))


def test_new_cards_have_a_limit_for_the_day_and_pairs_with_a_word_come_first():
    words(QX="quicksand", CB="cab")
    got = cards(new=5)
    assert len(got) == 5 and {x["pair"] for x in got[:2]} == {"QX", "CB"} and all(x["new"] for x in got)
    say(got[0]["pair"], 3), say(got[1]["pair"], 4)
    left = [x for x in cards(new=5) if x["new"]]
    assert len(left) == 3 and not {x["pair"] for x in left} & {"QX", "CB"}
    assert [x for x in cards(new=0) if x["new"]] == []
    assert [x["pair"] for x in cards(new=3 + 2, order="az", first="K")] == ["KA", "KB", "KC"]


def test_the_buttons_promise_what_happens():
    new = cards(new=1)[0]
    assert new["next"] == sorted(new["next"]) and new["next"][0] <= 60 and new["next"][3] >= 86400
    got = say(new["pair"], 3).json()["card"]
    assert not got["new"] and got["learning"] and got["next"][0] <= 60
    due = main.datetime.fromisoformat(row(new["pair"])["due"])
    assert abs((due - main._now()).total_seconds() - new["next"][2]) < 60


def test_an_answer_can_be_taken_back_once_and_only_while_it_is_the_last():
    say("AB", 3); before, logs = row("AB"), main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"]
    token = say("AB", 1).json()["token"]
    assert row("AB")["lapses"] == before["lapses"] + 1
    assert c.post("/api/cards/undo", json={"token": token}).status_code == 200
    assert row("AB") == before and main.con.execute("SELECT COUNT(*) n FROM review_log").fetchone()["n"] == logs
    assert c.post("/api/cards/undo", json={"token": token}).status_code == 409
    old = say("AB", 3).json()["token"]; say("AB", 3)
    assert c.post("/api/cards/undo", json={"token": old}).status_code == 409
    first = say("CD", 4).json()["token"]
    back = c.post("/api/cards/undo", json={"token": first}).json()["card"]
    assert back["new"] and row("CD")["fsrs_json"] is None and row("CD")["due"] is None
    assert "CD" not in {x["pair"] for x in cards(new=0)}


def test_both_ways_round_have_a_plan_each_and_never_meet_on_one_day():
    words(AB="abbey", CD="candy")
    got = cards(ask="both", new=400)
    pairs = [x["pair"] for x in got]
    assert len(pairs) == len(set(pairs)) and {x["pair"] for x in got if x["deck"] == "letters"} <= {"AB", "CD"}      # without a word there is nothing to ask
    say("AB", 4, "letters")
    assert row("AB") is None and row("AB", "bldword")["reps"] == 1
    assert "AB" not in {x["pair"] for x in cards(ask="both", new=400)}
    say("CD", 4), say("CD", 4, "letters"); yesterday()
    make_due("CD"), make_due("CD", 2, "bldword")
    got = c.get("/api/cards", params={"ask": "both", "new": 0}).json()
    assert [(x["deck"], x["pair"]) for x in got["cards"]] == [("letters", "CD")] and got["waiting"] == 1
    due = next(e for e in c.get("/api/due").json()["events"] if e["event"] == "pairs")
    assert sorted(due["due"]) == ["CD"]


def test_reviews_have_a_limit_too_but_cards_being_learned_always_come():
    for p in ("AB", "AC", "AD", "AE"):
        say(p, 4)
    say("AF", 1); yesterday()
    for p in ("AB", "AC", "AD", "AE", "AF"):
        make_due(p)
    got = c.get("/api/cards", params={"new": 0, "most": 2}).json()
    assert len(got["cards"]) == 3 and got["cards"][0]["pair"] == "AF" and got["waiting"] == 2


def test_a_card_set_aside_stays_away_and_comes_back_with_its_plan():
    say("AB", 4); make_due("AB"); plan = row("AB")["fsrs_json"]
    c.post("/api/cards/aside", json={"deck": "word", "pair": "AB", "on": True})
    assert cards(new=0) == [] and [x["pair"] for x in c.get("/api/cards/overview").json()["aside"]] == ["AB"]
    c.post("/api/cards/aside", json={"deck": "word", "pair": "AB", "on": False})
    assert [x["pair"] for x in cards(new=0)] == ["AB"] and row("AB")["fsrs_json"] == plan
    c.post("/api/cards/aside", json={"deck": "word", "pair": "KL", "on": True})
    assert "KL" not in {x["pair"] for x in cards(new=500)}


def test_extra_practice_and_the_numbers():
    for _ in range(6):
        say("AB", 1)
    say("AC", 4), say("AC", 4)
    assert [x["pair"] for x in cards(extra="forgotten")] == ["AB"] and {x["pair"] for x in cards(extra="all")} == {"AB", "AC"}
    o = c.get("/api/cards/overview").json()
    assert o["started"] == 2 and [x["pair"] for x in o["hard"]] == ["AB"] and o["today"] == {"new": 2, "reviews": 0} and sum(o["days"]) >= 1 and o["kept"]["n"] == 0
    yesterday(); say("AC", 3), say("AB", 1)
    assert c.get("/api/cards/overview").json()["kept"] == {"n": 2, "good": 1}


def test_wrong_questions_are_refused():
    bad = [c.get("/api/cards", params=q).status_code for q in ({"ask": "x"}, {"new": -1}, {"first": "a"}, {"extra": "x"}, {"order": "x"})]
    bad += [say("AA", 3).status_code, say("AB", 7).status_code, say("AB", 3, "x").status_code, say("AB", 3, ms="x").status_code, c.post("/api/cards/aside", json={"deck": "word", "pair": "AB"}).status_code]
    assert bad == [422] * 10 and row("AB") is None and c.post("/api/cards/undo", json={"token": "x"}).status_code == 409


@needs_node
def test_the_round_brings_missed_cards_back_and_reads_typed_answers():
    got = node("""const { roundOf, draw, comeBack, counts, waits, right } = await import(web + '/card-rules.js');
      const card = (pair, x = {}) => ({ pair, deck: 'word', word: 'a Cat, kitten', ...x }), r = roundOf([card('AB', { new: true }), card('AC'), card('AD')]), out = [];
      const a = draw(r, 0); comeBack(r, { ...a, new: false, learning: true }, 60, 0); out.push(a.pair, draw(r, 1000).pair, draw(r, 61000).pair, draw(r, 62000).pair, draw(r, 63000));
      comeBack(r, a, 600, 0); out.push(comeBack(r, card('AE'), 86400, 0), draw(r, 1000).pair);
      const n = counts(roundOf([card('AB', { new: true }), card('AC', { learning: true }), card('AD'), card('AE')]));
      const l = { ...card('AB'), deck: 'letters' };
      console.log(JSON.stringify([out, n, [30, 600, 7200, 86400, 86400 * 90, 86400 * 800].map(waits), [right(card('AB'), 'kitten'), right(card('AB'), 'A cat!'), right(card('AB'), 'dog'), right(card('AB'), ''), right(l, 'a b'), right(l, 'ba')]]));""", None)
    assert got[0] == ["AB", "AC", "AB", "AD", None, False, "AB"] and got[1] == {"fresh": 1, "steps": 1, "old": 2}
    assert got[2] == ["under 1 min", "10 min", "2 h", "1 d", "3 months", "2.2 years"] and got[3] == [True, True, False, False, True, False]


def test_one_way_round_a_day_also_after_the_other_was_answered():
    words(CD="cod")
    say("CD", 4), say("CD", 4, "letters"), yesterday()
    make_due("CD"), make_due("CD", stage="bldword")
    first = cards(ask="both", new=0)
    assert len(first) == 1
    say("CD", 3, first[0]["deck"])
    assert cards(ask="both", new=0) == []
    assert "CD" not in str(c.get("/api/due").json()["events"][-1]["due"]), "Reviews does not offer it today either"


def test_a_card_still_being_learned_takes_nothing_from_the_limit():
    say("AB", 1), say("AC", 4), say("AD", 4), yesterday()
    for p in ("AB", "AC", "AD"):
        make_due(p)
    assert len(cards(new=0, most=1)) == 2
    say("AB", 3)
    assert len(cards(new=0, most=1)) == 1, "the review of today is still to come"


def test_reviews_get_exactly_the_cards_they_asked_for():
    words(EF="elf")
    say("EF", 1), say("GH", 4), say("EF", 4, "letters")
    assert [x["pair"] for x in cards(ask="both", new=0, only="GH,EF")] == ["GH", "EF"], "also those that are not due yet"
    assert cards(ask="both", only="word:EF")[0]["deck"] == "letters"
    assert cards(ask="both", only="XY") == []
    assert c.get("/api/cards", params={"only": "a;b"}).status_code == 422
    c.put("/api/bld/word/EF", json={"word": ""})
    make_due("EF", stage="bldword")
    assert "word:EF" not in c.get("/api/due").json()["events"][-1]["due"], "without a word it cannot be asked"


def test_setting_aside_and_back_changes_nothing_and_leaves_undo_alone():
    token = say("KL", 4).json()["token"]
    before = row("KL")
    for on in (True, True, False):
        assert c.post("/api/cards/aside", json={"deck": "word", "pair": "KL", "on": on}).status_code == 200
    assert row("KL") == before
    assert c.post("/api/cards/undo", json={"token": token}).status_code == 200


def test_reviews_leave_out_the_way_back_of_a_card_still_being_learned():
    words(AB="abbot")
    say("AB", 4), say("AB", 1, "letters"), yesterday()
    make_due("AB"), make_due("AB", stage="bldword")
    assert c.get("/api/due").json()["events"][-1]["due"] == ["word:AB"]


@needs_node
def test_a_card_taken_back_is_in_the_round_once():
    left = node("const m = await import(web + '/card-rules.js'); const a = { deck: 'word', pair: 'AB' }, b = { deck: 'word', pair: 'CD' }, r = m.roundOf([b]);"
                "r.rest.unshift({ ...a }); m.comeBack(r, { ...a }, 60, 0); m.without(r, a); console.log(JSON.stringify([r.rest.map(x => x.pair), r.back.length]))", None)
    assert left == [["CD"], 0]
