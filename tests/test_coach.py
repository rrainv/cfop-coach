"""The coach: what the solver's level is, what costs them time, and what to practise."""
from app import coach

CASES = {f"oll:{i}": {"id": i, "weight": 4} for i in range(1, 11)} | {
    f"pll:{n}": {"id": n, "weight": 4} for n in ("Aa", "Ab", "T", "Y", "F", "H")} | {
    f"f2l:{i}": {"id": i} for i in range(1, 25)}


def states(known_oll=4, known_pll=6):
    out = {k: {"status": "unseen", "comfort": 3} for k in CASES}
    for i in range(1, known_oll + 1):
        out[f"oll:{i}"]["status"] = "comfortable"
    for n in ("Aa", "Ab", "T", "Y", "F", "H")[:known_pll]:
        out[f"pll:{n}"]["status"] = "mastered"
    return out


def tries(skill, seconds, n=6, ok=True, case=None):
    return [{"skill": skill, "case_id": case, "time_ms": seconds * 1000, "ok": int(ok)} for _ in range(n)]


def test_goal_is_the_next_five_seconds_below_the_current_median():
    assert coach.goal_seconds([28000, 29000, 31000]) == 25
    assert coach.goal_seconds([25000]) == 20
    assert coach.goal_seconds([]) == 25
    assert coach.goal_seconds([6000]) == 5


def test_unmeasured_skills_say_so_and_have_no_cost():
    p = coach.profile([], states(), CASES, solves_ms=[30000])
    assert [s["skill"] for s in p["skills"]] == ["cross", "f2l", "oll", "pll"]
    assert all(s["confidence"] == "none" and s["seconds"] is None and s["cost"] is None for s in p["skills"])
    assert p["goal"] == 25 and p["current"] == 30


def test_cost_weighs_how_often_a_skill_happens():
    attempts = tries("cross", 5) + tries("f2l", 5)
    by = {s["skill"]: s for s in coach.profile(attempts, states(), CASES, [30000])["skills"]}
    assert by["cross"]["target"] == 3.0 and by["cross"]["cost"] == 2.0
    assert by["f2l"]["cost"] == 4 * round(5 - by["f2l"]["target"], 4)
    assert by["f2l"]["confidence"] == "measured"


def test_unknown_last_layer_cases_cost_the_two_look_fallback():
    attempts = tries("oll", 2.0)
    few = {s["skill"]: s for s in coach.profile(attempts, states(known_oll=1), CASES, [30000])["skills"]}["oll"]
    many = {s["skill"]: s for s in coach.profile(attempts, states(known_oll=10), CASES, [30000])["skills"]}["oll"]
    assert few["cost"] > many["cost"]
    assert many["coverage"] == 1.0


def test_failures_make_a_skill_cost_more():
    clean = tries("cross", 4, n=6)
    shaky = tries("cross", 4, n=3) + tries("cross", 4, n=3, ok=False)
    cost = lambda a: coach.profile(a, states(), CASES, [30000])["skills"][0]["cost"]
    assert cost(shaky) > cost(clean)


def test_checkup_only_tests_cases_the_solver_says_they_know():
    items = coach.checkup(states(known_oll=2), CASES, seed=1)
    skills = [i["skill"] for i in items]
    assert skills.count("cross") == 5 and skills.count("f2l") == 6 and skills.count("pll") == 6
    assert {i["case_id"] for i in items if i["skill"] == "oll"} == {"1", "2"} and skills.count("oll") == 2


def test_plan_spends_most_on_what_costs_most_and_explains_itself():
    attempts = tries("cross", 3.0) + tries("f2l", 7.0) + tries("oll", 2.5) + tries("pll", 3.0)
    items = coach.plan(attempts, states(known_oll=10), CASES, [30000], queued=[], seed=2)
    count = lambda s: sum(i["skill"] == s for i in items)
    assert count("f2l") >= 8 and count("f2l") > count("oll")
    assert 12 <= len(items) <= 20
    assert all(i["reason"] for i in items)


def test_plan_puts_due_cases_first_and_prefers_slow_or_untried_pairs():
    attempts = tries("f2l", 9.0, n=5, case="3") + tries("f2l", 2.0, n=4, case="4")
    queued = [{"kind": "repair", "stage": "oll", "case_id": "2", "reason": "shaky"},
              {"kind": "warmup", "stage": "cross", "case_id": "easy-cross", "reason": "burst"}]
    items = coach.plan(attempts, states(), CASES, [30000], queued=queued, seed=3)
    assert items[0] == {"skill": "oll", "case_id": "2", "reason": "shaky"}
    pairs = [i["case_id"] for i in items if i["skill"] == "f2l"]
    assert pairs and pairs.index("3") < len(pairs) and "4" not in pairs[:3]


def test_plan_with_nothing_measured_is_empty_so_the_checkup_comes_first():
    assert coach.plan([], states(), CASES, [30000], queued=[], seed=1) == []


def test_when_every_measured_skill_is_on_target_there_is_still_a_short_session():
    attempts = tries("cross", 2.0) + tries("f2l", 2.0) + tries("oll", 1.5) + tries("pll", 2.0)
    items = coach.plan(attempts, states(known_oll=10), CASES, [30000], queued=[], seed=4)
    assert {i["skill"] for i in items} == {"cross", "f2l", "oll", "pll"} and len(items) <= 12


# ---- API ----
import os
import tempfile

os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))


def client():
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


def test_checkup_attempts_build_a_profile_and_a_session():
    c = client()
    item = c.get("/api/coach/checkup").json()[0]
    assert item["skill"] == "cross" and item["scramble"] and item["hold"]
    for _ in range(5):
        r = c.post("/api/coach/attempt", json={"skill": "f2l", "case_id": "3", "time_ms": 9000, "ok": True, "source": "checkup"})
        assert r.status_code == 200
    f2l = {s["skill"]: s for s in c.get("/api/coach/profile").json()["skills"]}["f2l"]
    assert f2l["seconds"] == 9.0 and f2l["cost"] > 0
    plan = c.get("/api/coach/plan").json()
    assert any(i["skill"] == "f2l" and i["scramble"] for i in plan)
    assert "drills" in c.get("/api/export").json()


def test_a_missed_case_is_recorded_as_a_failed_review_and_bad_input_is_refused():
    c = client()
    c.put("/api/state/pll/T", json={"status": "mastered"})
    c.post("/api/coach/attempt", json={"skill": "pll", "case_id": "T", "time_ms": 4000, "ok": False, "source": "today"})
    assert c.get("/api/state").json()["pll:T"]["status"] == "shaky"
    assert c.post("/api/coach/attempt", json={"skill": "bogus", "case_id": "1", "time_ms": 1, "ok": True}).status_code == 422
    assert c.post("/api/coach/attempt", json={"skill": "f2l", "case_id": "1", "time_ms": -5, "ok": True}).status_code == 422


IN_STEPS = {"kind": "cfop", "count": 60, "varies": None, "steps": [{"name": n, "usual": ms, "slow": ms + 300, "share": .2, "change": 0} for n, ms in (("Cross", 3500), ("F2L", 12000), ("OLL", 4000), ("PLL", 4500))]}


def test_parts_never_timed_alone_are_read_from_the_steps_of_solves():
    p = coach.profile([], states(), CASES, [24000] * 60, IN_STEPS)
    by = {s["skill"]: s for s in p["skills"]}
    assert p["goal"] == 20 and all(s["confidence"] == "solves" and s["from"] == 60 and s["attempts"] == 0 for s in by.values())
    assert by["f2l"]["seconds"] == 3.0 and by["oll"]["seconds"] == 4.0
    assert abs(sum(s["target"] * coach.PER_SOLVE[k] for k, s in by.items()) - p["goal"]) < .05            # the whole solve, looking included
    assert abs(sum(s["cost"] for s in by.values()) - 4) < .1                                             # what there is to gain down to the goal
    alone = {s["skill"]: s for s in coach.profile([{"skill": "oll", "case_id": "1", "time_ms": 2000, "ok": True}] * 5, states(), CASES, [24000] * 60, IN_STEPS)["skills"]}
    assert alone["oll"]["confidence"] == "measured" and alone["cross"]["confidence"] == "solves"          # its own measurement comes first
    assert all(s["confidence"] == "none" for s in coach.profile([], states(), CASES, [24000] * 60, {**IN_STEPS, "kind": "roux"})["skills"])


def test_a_mixed_session_needs_no_check_up_when_the_steps_are_known():
    items = coach.plan([], states(known_oll=10), CASES, [24000] * 60, queued=[], seed=2, steps=IN_STEPS)
    assert {"cross", "f2l", "oll"} <= {i["skill"] for i in items}


def test_before_a_competition_the_mixed_session_has_nothing_new():
    attempts = tries("oll", 9) + tries("pll", 9)
    fresh = lambda **k: [i for i in coach.plan(attempts, states(known_oll=4, known_pll=4), CASES, [30000], queued=[], seed=2, **k) if i["reason"].startswith("new")]
    assert fresh() and not fresh(new=False)
