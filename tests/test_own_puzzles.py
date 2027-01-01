"""Cases you make yourself for the other puzzles: the same checks as the cases of the library, and a set of their own in it."""
import random

import pytest
from fastapi.testclient import TestClient

from app import joining, main
from pipeline import big_cases, fto_cases, mega_cases, own_puzzles as o, pyra_cases, skewb, skewb_cases, sq1_cases, two_cases
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

c = TestClient(main.app)
LIBRARY = {"two": two_cases, "pyra": pyra_cases, "skewb": skewb_cases, "mega": mega_cases, "sq": sq1_cases, "fto": fto_cases}
ALG = {"two": "R U R' U R U2 R'", "pyra": "R' L R L' U L' U' L", "skewb": "R' L R L'", "mega": "R U R' U R U2' R'", "sq": "1,0 / -1,-1 / 0,1", "fto": "R U R' U'",
       "four": "2R2 U2 2R2 Uw2 2R2 Uw2", "five": "Rw U2 Rw'", "six": "3Rw U2 3Rw'", "seven": "3Rw U2 3Rw'"}
# sets of the library and the goal their algs reach
SAME = {"two": {"cll": "solved", "eg2": "solved", "ortega": "top"}, "pyra": {"l3e": "solved", "l4e": "solved", "insert": "layer", "turn": "turn"},
        "skewb": {"all": "solved", "corners": "corners", "twist-corners": "corners"}, "mega": {"cp": "solved", "last": "solved", "co": "top", "eo": "edges", "pair": "below"},
        "sq": {"ep": "solved", "par": "solved", "cp": "corners", "ori": "colours", "cs": "shape"}, "fto": {"whole": "solved", "insert": "below", "join": "below", "centre3": "centres"},
        "four": {"pll": "solved", "oll": "top", "edges": "edges", "centres": "centres"}, "five": {"edges": "edges", "centres": "centres"},
        "six": {"pll": "solved", "oll": "top", "centres": "centres"}, "seven": {"centres": "centres", "edges": "edges"}}


@pytest.fixture(autouse=True)
def clean():
    def empty():
        with main.con:
            for t in ("own_cases", "own_sets", "notes"):
                main.con.execute(f"DELETE FROM {t}")
            main.con.execute("DELETE FROM case_state WHERE case_id LIKE 'own-%'")
    empty()
    yield
    empty()


def put(event, **x):
    return c.put("/api/own-cases", json={"event": event, "name": "Mine", "goal": "solved", "algs": [ALG[event]], **x})


def cases(event):
    return LIBRARY[event].load()["cases"] if event in LIBRARY else big_cases.load()[event]


@pytest.mark.parametrize("event", list(o.GOALS))
def test_the_cases_of_the_library_pass_and_their_scrambles_show_them(event):
    rng, seen = random.Random(5), set()
    for name, goal in SAME[event].items():
        pool = [x for x in cases(event) if x["set"] == name and x.get("kind") != "bars"]
        assert pool, name
        for x in rng.sample(pool, min(4, len(pool))):
            mine = o.case_of(event, "own-1", x["name"], "g", goal, "", [a["alg"] for a in x["algs"]][:o.ALGS])
            assert len(mine["algs"]) == len({a["alg"] for a in mine["algs"]}) >= 1
            first, scramble = mine["algs"][0], o.drill(event, mine, rng)["scramble"]
            if event == "fto":
                assert fto_cases._holds(fto_cases._after(scramble, fto_cases.SOLVED), fto_cases._pattern(mine)), (x["id"], scramble)
            elif event == "skewb":           # its scrambles are written in the letters of the WCA
                want = skewb.solved if goal == "solved" else skewb_cases.corners_done
                assert skewb_cases.fits(skewb.play(scramble), first["alg"], want) is not None, (x["id"], scramble)
            else:
                assert o.check(event, {**mine, "setup": scramble}, first["alg"]), (x["id"], scramble)
        seen.add(goal)
    assert event in ("five", "six", "seven") or seen | {"layer"} >= set(o.GOALS[event])


@pytest.mark.parametrize("event", list(o.GOALS))
def test_it_is_a_set_of_the_library_and_behaves_like_any_case(event):
    before = c.get(f"/api/{event}/cases").json()["cases"]
    one = put(event, group="G", clue="fish").json()["id"]
    after = c.get(f"/api/{event}/cases").json()["cases"]
    assert len(after) == len(before) + 1 and after[-1]["id"] == one and after[-1]["set"] == "own" and after[-1]["clue"] == "fish"
    assert c.get(f"/api/{event}/drill?case={one}").json()["scramble"]
    bad = {"sq": "3,3 / 3,3 /"}.get(event, "R")
    assert c.post(f"/api/custom_alg/{event}/{one}", json={"alg": bad}).status_code == 422
    assert c.put(f"/api/state/{event}/{one}", json={"status": "learning"}).json()["status"] == "learning"
    assert event in [e["event"] for e in c.get("/api/due").json()["events"]]
    assert put(event, id=one, name="Other").json()["id"] == one and c.get(f"/api/{event}/cases").json()["cases"][-1]["name"] == "Other"
    other = "two" if event != "two" else "pyra"
    assert put(other, id=one).status_code == 404                                          # a case does not change its puzzle
    assert c.delete(f"/api/own-cases/{one}").status_code == 200
    assert c.get(f"/api/{event}/cases").json()["cases"] == before and one not in c.get(f"/api/{event}/states").json()
    assert c.get(f"/api/{event}/drill?case={one}").status_code == 404


@pytest.mark.parametrize("event,algs,goal,says", [
    ("two", ["M2 U M2"], "solved", "no middle layers"), ("mega", ["y R U R'"], "below", "without y"), ("sq", ["1,0"], "solved", "turn something"), ("sq", ["R U"], "solved", "cannot read"),
    ("pyra", ["F U"], "solved", "cannot read"), ("fto", ["U"], "below", "already done"), ("skewb", ["R", "R'"], "solved", "does not do the case"), ("five", [""], "solved", "at least one"),
    ("four", ["R U R' U'"], "centres", "already done"), ("two", ["R"], "cmll", "Choose"), ("333", ["R"], "layer", "Choose"), ("oh", ["R"], "solved", "not a case")])
def test_wrong_cases_are_refused_with_a_sentence(event, algs, goal, says):
    r = c.put("/api/own-cases", json={"event": event, "name": "X", "goal": goal, "algs": algs})
    assert r.status_code == 422 and says in r.json()["detail"], r.text


def test_a_set_travels_and_only_with_cases_of_its_puzzle():
    one = put("mega", goal="below", algs=["R U R'"]).json()["id"]
    c.post(f"/api/custom_alg/mega/{one}", json={"alg": "U2' R U R' U2"})
    c.put("/api/notes", json={"stage": "mega", "case_id": one, "text": "mine"})
    s = c.put("/api/own-sets", json={"name": "S", "src": "mega", "cases": [one]}).json()
    more = c.get(f"/api/own-sets/{s['id']}/more").json()
    file = {"name": "S", "src": "mega", "cases": [one], **more, "extras": True}
    assert len(more["own"]) == 1 and len(more["algs"][one]) == 1
    c.delete(f"/api/own-cases/{one}")
    got = c.post("/api/own-sets/open", json=file).json()
    assert got["made"] == {"cases": 1, "kept": 0, "bad": 0} and (got["algs"], got["notes"]) == (1, 1)
    c.delete(f"/api/own-cases/{one}")
    wrong = [{**more["own"][0], "event": "two"}]
    assert c.post("/api/own-sets/open", json={**file, "own": wrong}).status_code == 422 and c.get("/api/own-cases").json() == []


def test_backup_and_joining_keep_the_puzzle():
    put("sq"), put("fto")
    saved = c.get("/api/export").json()
    assert sorted(x["event"] for x in saved["own_cases"]) == ["fto", "sq"]
    mine = {k: list(v) if isinstance(v, list) else v for k, v in saved.items()}
    out, _ = joining.joined({**mine, "own_cases": saved["own_cases"][:1]}, saved)
    assert sorted(x["event"] for x in out["own_cases"]) == ["fto", "sq"]
    assert [x["event"] for x in c.get("/api/own-cases?event=sq").json()] == ["sq"]


def test_the_form_names_every_goal_and_its_samples_are_right():
    got = node("""const m = await import(web + '/own-goals.js'), r = await import(web + '/own-cases-rules.js'); const evs = Object.keys(m.GOALS_OF);
      const sets = [['a', 'A', '']]; m.markOwn(sets, [{ set: 'own' }]); m.markOwn(sets, [{ set: 'own' }]); const n = sets.length; m.markOwn(sets, [{ set: 'a' }]);
      console.log(JSON.stringify([Object.fromEntries(evs.map(e => [e, [m.GOALS_OF[e].map(g => g[0]), m.sampleOf(e), r.readMany(m.linesSample(e)).odd, m.GOALS_OF[e].every(g => e === '333' || m.taskOf(e, { goal: g[0] }))]])), n, sets.length])); process.exit(0);""", None)
    assert got[1:] == [2, 1]
    from pipeline import own_cases
    assert set(got[0].pop("333")[0]) == set(own_cases.GOALS)
    assert set(got[0]) == set(o.GOALS)
    for event, (goals, sample, odd, tasks) in got[0].items():
        assert set(goals) == set(o.GOALS[event]) and odd == [] and tasks
        assert o.made(event, "solved", (sample,))["algs"]


def test_a_square1_alg_without_its_small_turns_gives_the_same_case():
    rng, puzzle = random.Random(8), o.PUZZLES["sq"]
    for name, goal in (("ep", "solved"), ("cp", "corners"), ("ori", "colours")):
        pool = [x for x in cases("sq") if x["set"] == name]
        for x in rng.sample(pool, min(8, len(pool))):
            full = x["algs"][0]["alg"]
            whole = o.made("sq", goal, (full,))
            for cut in {full[:full.rindex("/") + 1], full[full.index("/"):], full[full.index("/"):full.rindex("/") + 1]}:
                short = o.made("sq", goal, (cut, full))
                assert puzzle.fit(whole, cut) and len(short["algs"]) >= 1, (x["id"], cut)
    assert o.made("sq", "shape", ("/ 0,-1 / 0,-3 /",))["algs"]


@pytest.mark.parametrize("event,goal,algs", [("four", "solved", ("x R' U R' D2 R U' R' D2 R2",)), ("five", "solved", ("R U R' U' x",)), ("four", "solved", ("3Rw U R'",)),
    ("fto", "solved", ("R U R' U'", "R U R'")), ("fto", "centres", ("R F R' F'", "R F R' F' U")), ("two", "solved", ("R U R' U' x",)), ("pyra", "solved", ("R' L R L' U L' U' L u",))])
def test_how_an_alg_ends_does_not_matter(event, goal, algs):
    got = o.case_of(event, "own-1", "A", "g", goal, "", list(algs))
    assert len(got["algs"]) == len(algs)
    for a in got["algs"]:
        x = {**got, "setup": o.drill(event, got, random.Random(1))["scramble"]}
        if event != "fto":
            assert o.check(event, {**x, "setup": f"{x['setup']} {a['turn']} {a['alg']} {a['last']}"}, "") == {"turn": "", "last": "", "moves": 0}


def test_tips_alone_are_no_case():
    with pytest.raises(ValueError, match="already done"):
        o.made("pyra", "solved", ("l b R' b R",))


def test_the_timer_asks_for_the_cases_of_the_3x3_only():
    put("two")
    assert c.get("/api/own-cases?event=333").json() == [] and len(c.get("/api/own-cases?event=two").json()) == 1 and c.get("/api/own-cases?event=x").json() == []
