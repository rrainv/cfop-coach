"""Today's choices: only from data, with the numbers, and a no that is remembered."""
import json, os, tempfile
from datetime import datetime, timedelta, timezone

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main, suggest

c = TestClient(main.app)
NOW = datetime(2026, 12, 28, 18, 0, tzinfo=timezone.utc)
CASES = main.CASES
SETS = [{"id": "oll:33-45", "stage": "oll", "name": "T", "ids": ["33", "45"]}, {"id": "pll:G", "stage": "pll", "name": "G perms", "ids": ["Ga", "Gb", "Gc", "Gd"]}]


def states(**changes):
    out = {k: {"status": "unseen", "comfort": 3, "due": None, "telemetry": {}, "tier": 0, "rank": None} for k in CASES}
    for k, v in changes.items():
        out[k.replace("_", ":")].update(v)
    return out


def prof(solves=20, **skills):
    base = {"seconds": None, "success": None, "coverage": None, "cost": None, "confidence": "none", "target": 3.0}
    return {"goal": 25, "current": 28.4, "solves": solves, "skills": [{**base, "skill": s, "name": s, **skills.get(s, {})} for s in ("cross", "f2l", "oll", "pll")]}


def pick(**kw):
    args = dict(queued=[], states=states(), cases=CASES, sets=SETS, looks=[], confusions=[], profile=prof(0), lessons=[], at_once=2, noes=[], now=NOW)
    return suggest.choices(**{**args, **kw})


def look(shown, said, stage="oll"):
    return {"stage": stage, "shown": shown, "said": said, "ms": 900}


MIX = [look("33", "33"), look("33", "45"), look("45", "45"), look("45", "33")]


# ---------- only from data ----------
def test_without_data_it_only_asks_for_data():
    assert [i["id"] for i in pick()] == ["measure:solves"]
    assert pick()[0]["why"] == ["The app has no solves of yours. With five it can say what fits your level."]
    assert [i["id"] for i in pick(profile=prof())] == ["measure:check"]


def test_no_word_about_a_weak_part_before_there_are_solves_and_enough_tries():
    weak = dict(seconds=6.0, cost=3.0, success=1.0)
    assert not suggest.skill(prof(4, cross={**weak, "confidence": "measured"}))
    assert not suggest.skill(prof(20, cross={**weak, "confidence": "rough"}))
    assert suggest.skill(prof(20, cross={**weak, "confidence": "measured"}))


def test_the_weakest_part_shows_its_numbers():
    s = suggest.skill(prof(20, cross=dict(seconds=6.04, cost=3.04, success=.75, confidence="measured"), pll=dict(seconds=4.0, cost=1.0, success=1.0, coverage=1.0, confidence="measured")))
    assert [i["id"] for i in s] == ["skill:cross", "skill:pll"]
    assert s[0]["why"] == ["Your crosses take 6.0 s. A sub-25 solve leaves about 3.0 s for it.", "25% of the last ones did not work out.",
                           "More to gain here than anywhere else: about 3.0 s per solve."]
    assert s[0]["bars"] == [{"label": "You", "value": 6.0}, {"label": "Aim", "value": 3.0}]


def test_one_wrong_answer_is_not_a_mix_up():
    assert not suggest.mixed(SETS, MIX[:3], [])
    m = suggest.mixed(SETS, MIX, [])[0]
    assert m["why"] == ["You named the wrong case in 2 of your last 4 looks at this set."] and m["marks"] == [True, False, True, False]
    assert m["title"] == "Tell them apart: OLL 33 and OLL 45" and m["action"]["ids"] == ["33", "45"]


def test_a_bigger_set_names_the_pair_you_mix_most():
    rows = [look("Ga", "Gc", "pll"), look("Gc", "Ga", "pll"), look("Gb", "Gd", "pll")]
    m = suggest.mixed(SETS, rows, [])[0]
    assert m["cases"] == ["pll:Ga", "pll:Gc"] and m["why"][1] == "Mostly PLL Ga and PLL Gc, 2 times."


def test_old_mix_ups_in_the_quiz_count_until_you_have_looked_again():
    quiz = [{"stage": "oll", "a": "45", "b": "33", "count": 3}]
    assert suggest.mixed(SETS, [], quiz)[0]["why"] == ["You took OLL 33 and OLL 45 for each other 3 times in the quiz."]
    assert not suggest.mixed(SETS, [look("33", "33")] * 4, quiz)


def test_a_slow_case_is_compared_with_your_own_others():
    n = lambda k: suggest._moves(k, {}, CASES)
    def t(k, per, **more):
        return {"status": "comfortable", "telemetry": {"exec_ms": [per * n(k) * 1000] * 5, **more}}
    known = dict(oll_1=t("oll:1", .2), oll_2=t("oll:2", .2), oll_3=t("oll:3", .2))
    s = suggest.slow(states(**known, oll_21=t("oll:21", .4)), CASES)
    took, want = .4 * n("oll:21"), .2 * n("oll:21")
    assert s["id"] == "slow:oll:21" and s["action"] == {"type": "speed", "stage": "oll", "case_id": "21"}
    assert s["why"][0] == f"Your alg has {n('oll:21')} moves and takes you {took:.1f} s. At the speed of your other OLLs it would take {want:.1f} s."
    assert suggest.slow(states(**known, oll_21=t("oll:21", .25)), CASES) is None
    assert suggest.slow(states(oll_1=t("oll:1", .2), oll_21=t("oll:21", .9)), CASES) is None               # too few to compare with
    assert suggest.slow(states(**known, oll_21=t("oll:21", .2, total_ms=[9000] * 5)), CASES) is None        # slow to see, not to turn


def test_a_speed_round_leaves_the_case_alone_for_three_days():
    n = lambda k: suggest._moves(k, {}, CASES)
    st = states(**{k.replace(":", "_"): {"status": "comfortable", "telemetry": {"exec_ms": [per * n(k) * 1000] * 5}} for k, per in (("oll:1", .2), ("oll:2", .2), ("oll:3", .2), ("oll:21", .4))})
    day = lambda back: [{"stage": "oll", "ids": ["21"], "day": NOW.astimezone().date() - timedelta(days=back)}]
    assert suggest.slow(st, CASES, day(2), NOW) is None
    assert suggest.slow(st, CASES, day(3), NOW)["id"] == "slow:oll:21"


def test_reviews_say_what_and_how_long():
    q = lambda k, kind: {"stage": k.split(":")[0], "case_id": k.split(":")[1], "kind": kind, "reason": ""}
    st = states(oll_33={"status": "comfortable", "due": (NOW - timedelta(days=4, hours=2)).isoformat()}, oll_5={"status": "learning"}, pll_T={"status": "comfortable", "comfort": 2})
    d = suggest.due([q("oll:33", "overdue"), q("oll:5", "repair"), q("pll:T", "repair"), q("oll:1", "isolation")], st, NOW)
    assert d["title"] == "Review 3 cases" and len(d["action"]["items"]) == 3
    assert d["why"] == ["1 you know, 1 you are learning and 1 you flagged.", "OLL 33 has waited longest, 4 days past its date."]


def test_something_new_only_with_room_for_it():
    st = states(oll_5={"tier": 1, "rank": 1}, oll_7={"tier": 1, "rank": 2}, pll_T={"tier": 1, "rank": 0, "status": "learning"})
    n = suggest.fresh(st, CASES, 2, 0)
    assert n["id"] == "new:oll:5" and n["why"] == ["You are learning 1 case and set yourself 2 at once.", "It is next in your study plan.", "It comes up about once in 54 solves."]
    assert suggest.fresh(st, CASES, 1, 0) is None and suggest.fresh(st, CASES, 2, 11) is None


# ---------- order, and saying no ----------
def full(**kw):
    q = [{"stage": "oll", "case_id": "33", "kind": "overdue", "reason": ""}]
    st = states(oll_33={"status": "comfortable", "due": (NOW - timedelta(days=1)).isoformat()}, oll_5={"tier": 1, "rank": 1})
    return pick(queued=q, states=st, looks=MIX, profile=prof(20, cross=dict(seconds=6, cost=3, success=1.0, confidence="measured")),
                lessons=[{"id": "a", "title": "A", "done": 1, "total": 3}], **kw)


def test_three_choices_in_the_order_the_page_explains():
    assert [i["id"] for i in full()] == ["mix:oll:33-45", "due", "skill:cross"]


def no(id, how, group=None, at=NOW):
    return {"id": id, "group": group or id.split(":")[0], "how": how, "title": "", "words": "", "until": suggest.until(how, at)}


def test_a_no_makes_room_for_the_next_one():
    assert [i["id"] for i in full(noes=[no("due", "today")])] == ["mix:oll:33-45", "skill:cross", "new:oll:5"]
    assert [i["id"] for i in full(noes=[no("mix:pll:x", "kind")])] == ["due", "skill:cross", "new:oll:5"]
    assert [i["id"] for i in full(noes=[no("mix:pll:x", "weeks")])][0] == "mix:oll:33-45"


def test_how_long_a_no_lasts():
    gone = lambda n, later: suggest.turned_down({"id": "due", "group": "due"}, [n], NOW + later)
    assert gone(no("due", "today"), timedelta(hours=5)) and not gone(no("due", "today"), timedelta(hours=6))
    assert gone(no("due", "weeks"), timedelta(days=13)) and not gone(no("due", "weeks"), timedelta(days=14))
    assert gone(no("due", "kind"), timedelta(days=4000))


# ---------- over the API ----------
@pytest.fixture
def clean():
    def wipe():
        for t in ("looks", "confusion", "solves", "drills"):
            main.con.execute(f"DELETE FROM {t}")
        main.con.execute("DELETE FROM settings WHERE key IN ('today_no','fmc_current','suggest')"); main.con.commit()
    wipe(); yield; wipe()


def test_say_no_and_bring_it_back(clean):
    first = c.get("/api/suggest").json()["choices"][0]
    before = c.get("/api/state").json(), c.get("/api/plan").json()
    r = c.post("/api/suggest/no", json={"id": first["id"], "group": first["group"], "title": first["title"], "how": "weeks", "words": "I use another app for this"}).json()
    assert first["id"] not in [i["id"] for i in r["choices"]]
    assert r["aside"][0]["words"] == "I use another app for this" and r["aside"][0]["title"] == first["title"]
    assert (c.get("/api/state").json(), c.get("/api/plan").json()) == before                # a no changes nothing else
    back = c.request("DELETE", "/api/suggest/no", json={"id": first["id"]}).json()
    assert back["choices"][0]["id"] == first["id"] and back["aside"] == []


def test_a_no_needs_a_known_length(clean):
    assert c.post("/api/suggest/no", json={"id": "due", "group": "due", "title": "x", "how": "never"}).status_code == 422
    assert c.post("/api/suggest/no", json={"how": "today"}).status_code == 422


def test_it_can_be_switched_off(clean):
    c.put("/api/settings", json={"suggest": False})
    r = c.get("/api/suggest").json()
    assert r["on"] is False and r["choices"] == []


def test_where_you_left_off(clean):
    assert c.get("/api/suggest").json()["left"] == []
    c.post("/api/solves", json={"event": "3x3", "session": "evening", "time_ms": 24310, "penalty": "", "splits": [], "scramble": "R U"})
    c.put("/api/fmc/current", json={"scramble": "R U F", "timed": False})
    left = c.get("/api/suggest").json()["left"]
    assert [l["type"] for l in left] == ["fmc", "timer"]
    assert left[1]["event"] == "3x3" and left[1]["session"] == "evening" and left[1]["count"] == 1 and left[1]["time_ms"] == 24310


def test_practice_for_one_part(clean):
    items = c.get("/api/coach/plan?only=cross").json()
    assert len(items) == 8 and {i["skill"] for i in items} == {"cross"} and all(i["scramble"] for i in items)
    assert c.get("/api/coach/plan?only=zzz").status_code == 422


def test_solves_in_steps_say_where_the_time_goes():
    """Nobody who times their steps is told that the app does not know which part takes the time."""
    part = lambda sec, cost, **o: dict(seconds=sec, cost=cost, confidence="solves", target=2.5, **{"from": 60}, **o)
    me = prof(60, cross=part(3.5, .7), f2l=part(3.0, 2.0), oll=part(4.0, 1.5, coverage=0.0), pll=part(4.6, 1.4, coverage=.5))
    got = {s["id"]: s for s in suggest.skill(me)}
    assert "12.0 s, 3.0 s for each pair" in got["skill:f2l"]["why"][0] and "10.0 s for it" in got["skill:f2l"]["why"][0]
    assert got["skill:oll"]["action"] == {"type": "known", "stage": "oll"} and "Mark yours" in " ".join(got["skill:oll"]["why"])
    assert got["skill:pll"]["action"]["type"] == "coach"
    assert suggest.measure(me) is None


def test_every_kind_of_suggestion_has_a_button_with_words():
    import re
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    kinds = set(re.findall(r'\{"type": "(\w+)"', (root / "app/suggest.py").read_text("utf-8")))
    page = (root / "web/today.js").read_text("utf-8")
    labels = set(re.findall(r"(\w+): '", re.search(r"const GO = \{(.*?)\};", page).group(1)))
    begins = re.search(r"const begin = \{(.*?)\n  \};", page, re.S).group(1)
    assert len(kinds) >= 8 and kinds <= labels, kinds - labels
    assert all(re.search(rf"\b{k}(:|,)", begins) for k in kinds)


# ---------- the week of a competition ----------
def test_in_the_week_of_a_competition_rounds_take_the_place_of_new_cases():
    unknown = states(**{"oll_21": dict(tier=1, rank=0)})
    usual = pick(states=unknown, profile=prof(20, cross=dict(seconds=1.0, confidence="measured")))
    assert [i["id"] for i in usual] == ["new:oll:21"]
    week = pick(states=unknown, profile=prof(20, cross=dict(seconds=1.0, confidence="measured")), comp={"days": 5, "event": "pyra"})
    assert [i["id"] for i in week] == ["comp:pyra"] and week[0]["action"] == {"type": "round", "event": "pyra"} and "in 5 days" in week[0]["why"][0]
    assert pick(states=unknown, profile=prof(20, cross=dict(seconds=1.0, confidence="measured")), comp={"days": 1, "event": "3x3"}) == []
    assert suggest.rounds({"days": 3, "event": "mbld"})["action"] == {"type": "attempt", "event": "mbld"}


def test_a_no_keeps_the_week_in_mind():
    assert c.get("/api/suggest", params={"days": 9}).status_code == 422
    got = c.post("/api/suggest/no?days=4&event=3x3", json={"id": "x", "group": "x", "title": "x", "how": "today"}).json()
    assert not any(i["group"] == "new" for i in got["choices"])
    c.request("DELETE", "/api/suggest/no", json={"id": "x"})


# ---------- what the coach reads from solves timed in steps ----------
def test_a_part_with_cases_you_are_learning_is_practised_and_not_marked():
    part = dict(seconds=6.0, cost=3.0, success=1.0, coverage=0, confidence="measured")
    assert suggest.skill(prof(20, oll={**part, "ready": 8}))[0]["action"] == {"type": "coach", "skill": "oll"}
    assert suggest.skill(prof(20, oll={**part, "ready": 0}))[0]["action"]["type"] == "known"


def test_older_solves_that_come_in_later_do_not_hide_the_steps():
    from app import skills_api
    now = datetime.now(timezone.utc)
    def add(n, days, steps):
        with main.con:
            for i in range(n):
                main.con.execute("INSERT INTO solves(event,session,time_ms,penalty,scramble,splits,extra,ts) VALUES('3x3','steps test',20000,'','',?,?,?)",
                                 (json.dumps([3000, 10000, 3000, 4000]) if steps else "[]", json.dumps({"steps": "cfop"}) if steps else "{}", (now - timedelta(days=days, minutes=i)).isoformat()))
    try:
        add(40, 1, True)
        before = skills_api.step_times("3x3")
        assert before and before["count"] == 40
        add(150, 2000, False)                                       # an import of old times
        add(30, 2000, True)                                         # and old steps say nothing about now
        assert skills_api.step_times("3x3") == before
        assert c.get("/api/skills/numbers", params={"event": "333"}).json()["steps"] == before          # the Stuck page says the same
    finally:
        with main.con:
            main.con.execute("DELETE FROM solves WHERE session='steps test'")
