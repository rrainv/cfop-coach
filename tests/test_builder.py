"""The study program built from what someone already knows and how they like to turn."""
import os, tempfile

os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")

import pytest
from fastapi.testclient import TestClient

from app import builder, main

c = TestClient(main.app)
CASES = {k: v for k, v in main.CASES.items() if k.startswith(("oll:", "pll:"))}
BASE = {f"oll:{i}" for i in (2, 21, 22, 23, 24, 25, 26, 27, 28, 32, 33, 37, 45, 51, 57)}
PLAIN = {"wide": False, "slices": False, "rotations": False, "lefty": False, "first": "pll"}
ANY = {"wide": True, "slices": True, "rotations": True, "lefty": True, "first": "oll"}


@pytest.fixture(autouse=True)
def as_found():
    """The app and its database are shared with the other test files: leave them as they were."""
    tables = ("case_state", "settings")
    before = {t: [tuple(r) for r in main.con.execute(f"SELECT * FROM {t}")] for t in tables}
    yield
    with main.con:
        for t, rows in before.items():
            main.con.execute(f"DELETE FROM {t}")
            for row in rows:
                main.con.execute(f"INSERT INTO {t} VALUES({','.join('?' * len(row))})", row)


def placed(program):
    return [k for s in program["stages"] for k in s["cases"]]


@pytest.mark.parametrize("known", [set(), BASE, set(CASES) - {"oll:1"}, set(CASES)])
def test_every_unknown_case_is_in_exactly_one_stage_and_no_known_one(known):
    program = builder.build(CASES, known, ANY)
    assert sorted(placed(program)) == sorted(set(CASES) - known)
    names = [s["name"] for s in program["stages"]]
    assert len(names) == len(set(names))


def test_stages_are_a_learnable_size():
    for known in (set(), BASE):
        for puzzle in ("oll", "pll"):
            sizes = [len(s["cases"]) for s in builder.build(CASES, known, ANY)["stages"] if s["cases"][0].startswith(puzzle)]
            assert min(sizes) >= 3 and max(sizes) <= 8, sizes


def test_a_dislike_picks_another_alg_whenever_the_case_has_one():
    picked = builder.build(CASES, set(), PLAIN)["algs"]
    for key, i in picked.items():
        algs = CASES[key]["algs"]
        if any(not builder.dislikes(a["alg"], PLAIN) for a in algs):
            assert not builder.dislikes(algs[i]["alg"], PLAIN), (key, algs[i]["alg"])


@pytest.mark.parametrize("alg,found", [("r U R' U'", {"wide"}), ("M' U M", {"slices"}), ("R U y R", {"rotations"}),
                                       ("L' U' L U' L'", {"lefty"}), ("R U R' U'", set()), ("y R U R'", set())])
def test_what_an_alg_asks_of_your_hands(alg, found):
    assert builder.features(alg) == found


def test_first_puzzle_comes_first_and_every_case_says_why():
    for first in ("oll", "pll"):
        program = builder.build(CASES, BASE | {"oll:44", "pll:T", "pll:Y", "pll:Ua", "pll:Ub"}, {**ANY, "first": first})
        assert placed(program)[0].startswith(first)
        assert all(program["why"][k] for k in placed(program))


def test_applying_sets_the_baseline_and_the_plan_and_can_be_removed():
    _wipe()
    original = c.get("/api/plan").json()["stages"]
    body = {"known": sorted(BASE), "prefs": PLAIN}
    preview = c.post("/api/program/preview", json=body).json()
    assert c.get("/api/plan").json()["stages"] == original                       # looking changes nothing
    plan = c.post("/api/program", json=body).json()
    assert plan["built"] and [s["cases"] for s in plan["stages"]] == [s["cases"] for s in preview["stages"]]
    state = c.get("/api/state").json()
    assert {k for k, s in state.items() if s["status"] == "comfortable"} == BASE
    key = next(k for k, i in preview["algs"].items() if i)
    assert state[key]["active_alg"] == preview["algs"][key]
    assert plan["next"] and plan["next"][0] == plan["stages"][0]["cases"][0]

    moved = plan["stages"][::-1]                                                  # a built plan can be rearranged
    assert [s["name"] for s in c.put("/api/plan", json={"stages": moved}).json()["stages"]] == [s["name"] for s in moved]
    assert c.delete("/api/plan").json()["stages"] == plan["stages"]               # ... and put back as built
    back = c.delete("/api/program").json()
    assert not back["built"] and back["stages"][0]["name"] == original[0]["name"]


def test_a_case_you_forget_later_joins_a_built_plan_even_without_its_puzzle():
    everything_but_one = sorted(set(CASES) - {"oll:1", "oll:3", "oll:4"})
    c.post("/api/program", json={"known": everything_but_one, "prefs": ANY})
    c.put("/api/state/pll/T", json={"status": "unseen"})
    assert any("pll:T" in s["cases"] for s in c.get("/api/plan").json()["stages"])
    c.post("/api/program", json={"known": sorted(CASES), "prefs": ANY})
    assert c.get("/api/plan").json()["stages"] == []
    c.put("/api/state/oll/1", json={"status": "unseen"})
    assert [s["cases"] for s in c.get("/api/plan").json()["stages"]] == [["oll:1"]]
    c.delete("/api/program")


@pytest.mark.parametrize("body", [{"known": ["oll:999"], "prefs": ANY}, {"known": "oll:1", "prefs": ANY}, {"prefs": ANY}])
def test_nonsense_is_refused(body):
    assert c.post("/api/program/preview", json=body).status_code == 422


def test_the_alg_most_people_learn_wins_unless_something_speaks_against_it():
    picked = builder.build(CASES, set(), ANY)["algs"]
    assert sum(i == 0 for i in picked.values()) >= 0.8 * len(picked), sum(i == 0 for i in picked.values())


def test_the_reason_names_only_what_was_actually_avoided():
    case = {"group": "g", "algs": [{"alg": "M' U M", "stm": 3, "triggers": []}, {"alg": "R U R'", "stm": 3, "triggers": []}]}
    program = builder.build({"oll:1": case}, set(), PLAIN)
    assert program["why"]["oll:1"].endswith("Avoids slice moves.")


def test_someone_without_two_look_gets_it_first():
    stages = builder.build(CASES, set(), ANY)["stages"]
    assert [s["name"] for s in stages[:3]] == ["2-look OLL: make the cross", "2-look OLL: finish the top", "2-look PLL"]
    assert stages[0]["cases"] == ["oll:45", "oll:44", "oll:2"]
    knows = {k for s in stages[:3] for k in s["cases"]}
    assert not any(s["name"].startswith("2-look") for s in builder.build(CASES, knows, ANY)["stages"])


def test_the_default_plan_is_for_anyone_and_covers_everything():
    from app import plan
    given = [k for _, cases in plan.DEFAULT for k in cases]
    assert sorted(given) == sorted(CASES) and len({n for n, _ in plan.DEFAULT}) == len(plan.DEFAULT)
    assert plan.DEFAULT[0][1] == ["oll:45", "oll:44", "oll:2"]


def _wipe():
    with main.con:
        main.con.execute("DELETE FROM settings")
        main.con.execute("DELETE FROM case_state")


def test_an_existing_profile_keeps_the_plan_and_order_it_had():
    from app import plan
    _wipe()
    order = [{"name": n, "cases": list(k)} for n, k in plan.FIRST_PLAN][::-1]
    c.put("/api/state/oll/33", json={"status": "comfortable"})
    with main.con:
        main.con.execute("DELETE FROM settings")
        main._put_setting("study_plan", order)
    main.keep_the_plan_you_had()
    main.keep_the_plan_you_had()                                                   # and again on the next start
    assert [s["name"] for s in c.get("/api/plan").json()["stages"]] == [s["name"] for s in order]


def test_a_new_profile_gets_the_neutral_plan():
    from app import plan
    _wipe()
    main.keep_the_plan_you_had()
    p = c.get("/api/plan").json()
    assert not p["built"] and [s["name"] for s in p["stages"]] == [n for n, _ in plan.DEFAULT]


def test_building_again_can_be_undone_with_your_order_intact():
    _wipe()
    first = c.post("/api/program", json={"known": sorted(BASE), "prefs": ANY}).json()["stages"]
    mine = c.put("/api/plan", json={"stages": first[::-1]}).json()["stages"]
    assert c.post("/api/program", json={"known": sorted(BASE), "prefs": PLAIN}).json()["previous"]
    assert c.delete("/api/program").json()["stages"] == mine


def test_the_welcome_is_only_for_an_empty_profile():
    _wipe()
    assert c.get("/api/welcome").json()["needed"]
    c.post("/api/program", json={"known": [], "prefs": ANY})
    assert not c.get("/api/welcome").json()["needed"]                              # a plan was chosen, even knowing nothing
    _wipe()
    c.put("/api/state/pll/T", json={"status": "learning"})
    assert not c.get("/api/welcome").json()["needed"]                              # someone who already uses the app


def test_a_plan_can_be_given_to_a_friend_without_your_progress():
    _wipe()
    c.post("/api/program", json={"known": sorted(BASE), "prefs": ANY})
    c.put("/api/state/oll/1", json={"active_alg": 1})
    sent = c.get("/api/plan/file").json()
    assert set(sent) == {"format", "version", "stages", "algs"} and sent["algs"]["oll:1"] == CASES["oll:1"]["algs"][1]["alg"]
    _wipe()
    c.put("/api/state/oll/3", json={"status": "comfortable"})
    got = c.post("/api/plan/file", json=sent).json()
    assert [s["name"] for s in got["stages"]] == [s["name"] for s in sent["stages"]]
    state = c.get("/api/state").json()
    assert state["oll:1"]["active_alg"] == 1 and state["oll:3"]["status"] == "comfortable"
    for bad in ({}, {"format": "cfop-coach-plan", "stages": []}, {**sent, "stages": [{"name": "x", "cases": ["oll:999"]}]},
                {**sent, "stages": sent["stages"] * 2}, {**sent, "algs": []}):
        assert c.post("/api/plan/file", json=bad).status_code == 422, bad
