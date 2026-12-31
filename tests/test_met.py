"""Cases named after a real solve: kept with the solve, and counted once as a review."""
import pytest
from fastapi.testclient import TestClient

from app import main, met_api
from pipeline.scrambles import dataset
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        for t in ("solves", "case_state", "review_log", "milestones"):
            main.con.execute(f"DELETE FROM {t}")
    yield


def solve(event="3x3"):
    return c.post("/api/solves", json={"event": event, "time_ms": 20000, "scramble": "R U F", "extra": {"solution": "R"}}).json()["id"]


def say(sid, stage, case, how=None):
    return c.put(f"/api/met/{sid}", json={"stage": stage, "case": case, "how": how})


def logs():
    return [r["rating"] for r in main.con.execute("SELECT rating FROM review_log ORDER BY id")]


def extra(sid):
    return next(x for x in c.get("/api/solves", params={"event": "3x3"}).json()["solves"] if x["id"] == sid)["extra"]


def state(key="oll:33"):
    return c.get("/api/state").json()[key]


def test_a_case_is_kept_with_the_solve_and_can_be_taken_off():
    sid = solve()
    assert say(sid, "oll", "33").json()["met"] == {"oll": {"case": "33"}}
    assert say(sid, "pll", "skip").json()["met"]["pll"] == {"case": "skip"}
    assert extra(sid) == {"solution": "R", "met": {"oll": {"case": "33"}, "pll": {"case": "skip"}}}
    say(sid, "oll", None), say(sid, "pll", None)
    assert extra(sid) == {"solution": "R"} and logs() == []


def test_a_case_you_have_not_started_stays_that_way():
    r = say(solve(), "oll", "33", "wrong").json()
    assert r["counted"] is False and r["state"]["status"] == "unseen" and logs() == []


def test_how_it_went_is_one_review_whatever_you_change():
    c.put("/api/state/oll/33", json={"status": "comfortable"})
    before, sid = state(), solve()
    assert say(sid, "oll", "33", "fine").json()["counted"] is True
    fine = state()
    assert logs() == [3] and fine["due"] >= before["due"] and fine["reps"] == 1
    say(sid, "oll", "33", "fine")
    assert logs() == [3]                                      # said twice is said once
    say(sid, "oll", "33", "wrong")
    assert logs() == [1] and state()["status"] == "shaky" and state()["reps"] == 1
    say(sid, "oll", "33", "think")
    assert logs() == [2] and state()["status"] == "comfortable" and state()["due"] <= main._now().isoformat()
    say(sid, "oll", "34")                                     # the wrong picture was tapped
    assert logs() == [] and {k: v for k, v in state().items() if k != "updated"} == {k: v for k, v in before.items() if k != "updated"}


def test_a_later_review_is_never_undone_and_the_solve_is_not_counted_twice():
    c.put("/api/state/oll/33", json={"status": "learning"})
    sid = solve(); say(sid, "oll", "33", "fine")
    c.post("/api/review", json={"stage": "oll", "case_id": "33", "rating": 3})
    r = say(sid, "oll", "33", "wrong").json()
    assert r["counted"] is False and logs() == [3, 3] and r["met"]["oll"]["how"] == "wrong"
    say(sid, "oll", "33", "fine")
    assert logs() == [3, 3]


def test_a_first_pick_that_did_not_count_leaves_the_second_free():
    c.put("/api/state/oll/33", json={"status": "learning"})
    sid = solve(); say(sid, "oll", "34", "fine")
    assert say(sid, "oll", "33", "fine").json()["counted"] is True and logs() == [3]


def test_taking_the_case_off_after_a_restart_does_not_open_the_door_to_a_second_review():
    c.put("/api/state/oll/33", json={"status": "learning"})
    sid = solve(); say(sid, "oll", "33", "fine"); met_api._undo.clear()
    say(sid, "oll", None)
    assert say(sid, "oll", "33", "fine").json()["counted"] is False and logs() == [3]
    say(sid, "oll", None)
    assert c.get("/api/met").json() == {"solves": 0, "oll": [], "pll": []}


def test_another_alg_is_no_review_and_stays_when_the_answer_changes():
    c.put("/api/state/oll/33", json={"status": "comfortable"})
    sid = solve(); say(sid, "oll", "33", "fine")
    c.put("/api/state/oll/33", json={"active_alg": 1})
    assert say(sid, "oll", "33", "wrong").json()["counted"] is True and logs() == [1] and state()["active_alg"] == 1


def test_numbers_that_belong_to_something_else_now_are_left_alone():
    """Joining another computer gives solves and reviews new numbers."""
    for k in ("33", "21"):
        c.put(f"/api/state/oll/{k}", json={"status": "learning"})
    sid = solve(); say(sid, "oll", "33", "wrong")
    with main.con:
        main.con.execute("UPDATE review_log SET case_id='21', rating=3")                     # the number of another review
        main.con.execute("UPDATE solves SET id=id+1000, ts='2025-01-01T00:00:00+00:00' WHERE id=?", (sid,))
        main.con.execute("INSERT INTO solves(id,event,time_ms,extra,ts) VALUES(?,'3x3',9000,'{}','2024-01-01T00:00:00+00:00')", (sid,))
    was = state()
    say(sid, "oll", "21"), say(sid + 1000, "oll", "34")
    assert logs() == [3] and state()["due"] == was["due"] and state()["reps"] == was["reps"]


def test_the_moves_never_replace_what_you_picked():
    sid = solve(); say(sid, "oll", "33", "wrong")
    auto = lambda stage, case: c.put(f"/api/met/{sid}", json={"stage": stage, "case": case, "auto": True}).json()["met"]
    assert auto("oll", "34")["oll"] == {"case": "33", "how": "wrong"} and auto("pll", "T")["pll"] == {"case": "T"}


def test_one_hand_has_its_own_reviews():
    c.put("/api/state/oh/pll-aa", json={"status": "learning"})
    r = say(solve("3x3-oh"), "pll", "Aa", "fine").json()
    assert r["counted"] is True and [x["stage"] for x in main.con.execute("SELECT stage FROM review_log")] == ["oh"]


def test_the_list_puts_the_hard_ones_first():
    for case, how in [("33", "fine"), ("33", "fine"), ("45", "wrong"), ("skip", None), ("21", "think")]:
        say(solve(), "oll", case, how)
    r = c.get("/api/met").json()
    assert r["solves"] == 5 and [x["case"] for x in r["oll"]] == ["45", "21", "33", "skip"]
    assert r["oll"][2] == {"case": "33", "times": 2, "fine": 2, "think": 0, "wrong": 0} and r["pll"] == []


def test_wrong_questions_are_refused():
    sid = solve()
    assert [say(sid, "f2l", "1").status_code, say(sid, "oll", "99").status_code, say(sid, "oll", "33", "bad").status_code, say(sid, "oll", "skip", "fine").status_code,
            say(10 ** 9, "oll", "33").status_code, say(solve("2x2"), "oll", "33").status_code] == [422, 404, 422, 422, 404, 422]


@needs_node
def test_every_case_has_one_place_among_the_pictures():
    rows = node("""await import(web + '/../tests/page_stub.mjs'); const { rowsOf, after } = await import(web + '/met-cases.js');
      const s = data, ids = st => rowsOf(st, s[st]).map(([n, l]) => [n, l.map(c => c.id)]);
      console.log(JSON.stringify([ids('oll'), ids('pll'), after('fine', { status: 'unseen' }, true), after('think', { status: 'shaky', due: new Date().toISOString() }), after('wrong', { status: 'comfortable', due: new Date(Date.now() + 20 * 864e5).toISOString() }), after(null, {})])); process.exit(0);""", dataset()["stages"])
    oll, pll, fresh, think, later, none = rows
    assert [(n, len(l)) for n, l in oll] == [("A dot", 8), ("An L", 27), ("A line", 15), ("A cross", 7)] and set(oll[3][1]) == set(range(21, 28))
    assert sorted(sum((l for _, l in oll), [])) == list(range(1, 58)) and len(set(sum((l for _, l in pll), []))) == 21
    assert "for one hand" in fresh and "today" in think and "20 days" in later and none == ""

