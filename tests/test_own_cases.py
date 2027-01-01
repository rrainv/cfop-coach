"""Cases you make yourself: every alg is checked, they behave like a pack of More sets, and they travel in a file."""
import random
import re

import pytest
from fastapi.testclient import TestClient

from app import joining, main
from pipeline import own_cases as o, sets
from pipeline.oh_cases import held, play
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

c = TestClient(main.app)
SUNE, PAIR, SLEDGE = "R U R' U R U2 R'", "U R U' R'", "R' F R F'"
TABLES = ("own_cases", "own_sets", "notes")


@pytest.fixture(autouse=True)
def clean():
    def empty():
        with main.con:
            for t in TABLES:
                main.con.execute(f"DELETE FROM {t}")
            main.con.execute("DELETE FROM case_state WHERE stage='sets'")
            main.con.execute("UPDATE case_state SET custom_algs='[]', active_alg=0")
    empty()
    yield
    empty()


def put(**x):
    return c.put("/api/own-cases", json={"name": "Mine", "goal": "top", "algs": [SUNE], **x})


def ids():
    return [x["id"] for x in c.get("/api/own-cases").json()]


def test_turns_of_any_kind_become_turns_of_the_outer_sides():
    rng, moves = random.Random(4), [a + b for a in "RLUDFBMESxyzrludfb" for b in ("", "2", "'")]
    for _ in range(400):
        m = " ".join(rng.choice(moves) for _ in range(rng.randint(1, 14)))
        assert not re.search("[a-zMES]", o.plain(m)) and play(o.plain(m)) == held(play(m)), m
        assert held(play(m, play(o.undone(m)))) == play(""), m


def test_what_an_alg_has_to_leave_done():
    make = lambda goal, *algs, setup="": o.made(setup, goal, algs)
    assert make("f2l", PAIR, SLEDGE)[2] is False and make("top", SUNE, f"y2 {SUNE.replace('R', 'L')}")[2] is True
    assert [a["turn"] for a in make("top", SUNE, f"U {SUNE}")[1]] == ["", "U'"]
    assert make("solved", f"{SUNE} U")[1][0]["last"] == ""
    assert len(make("pair", PAIR, SLEDGE, f"{PAIR} U")[1]) == 3
    assert len(make("blocks", "r U' r' U2 r U R'", "R2 U2 r' U' R U' R2")[1]) == 2
    for goal, algs, setup in (("top", ("R U R'", "F R U"), ""), ("solved", (SUNE, "y2 R U2 R'"), ""), ("top", ("U",), ""), ("solved", ("R",), "U"), ("f2l", ("x y",), ""),
                              ("f2l", (), ""), ("f2l", ("R Q",), ""), ("f2l", ("R",), "R Q"), ("nothing", ("R",), ""), ("f2l", ("R",), "R U"), ("same", ("R",), ""), ("blocks", ("M U",), ""), ("blocks", ("R U R'", "R U2 R'"), ""), ("cmll", (SUNE, "F R U R' U' F'"), ""), ("pair", (PAIR, "L' U' L"), "")):
        with pytest.raises(ValueError):
            o.made(setup, goal, algs)


def test_every_scramble_shows_the_case():
    rng = random.Random(2)
    for goal, algs in (("top", (SUNE, f"y2 {SUNE.replace('R', 'L')}")), ("f2l", (PAIR, SLEDGE)), ("solved", ("R U R' U' R' F R2 U' R' U' R U R' F'",)), ("pair", (PAIR, SLEDGE)), ("blocks", ("R U' r' U2 r U r'",)), ("cmll", (f"r U R' U R U2 r'", SUNE))):
        case = o.case_of("", "x", "g", "", goal, "", list(algs))
        shown = sets.own_picture(case)
        for _ in range(25):
            s = o.drill(case, rng)["scramble"]
            assert o.check({**case, "setup": s}, algs[0])
            if not case["flat"]:
                assert sets.own_picture({**case, "setup": s}) == shown


def test_the_algs_of_the_library_for_roux_fit_together():
    """Wide turns leave the middle slice turned, which Roux allows."""
    for pack, goal in (("cmll", "cmll"), ("sbls", "blocks")):
        for c in sets.packs()[pack]:
            algs = [a["alg"] for a in c["algs"]][:o.ALGS]
            assert len(o.made("", goal, tuple(algs))[1]) == len(set(algs)), c["name"]


def test_a_case_is_made_changed_and_removed():
    made = put(name="  My  Sune ", group="Tops", clue="One fish").json()
    assert made["name"] == "My Sune" and made["group"] == "Tops" and made["algs"] == [SUNE] and made["id"].startswith("own-")
    assert put(id=made["id"], name="Sune").json()["id"] == made["id"] and len(ids()) == 1
    assert put(id="own-000000000000").status_code == 404
    sid = c.put("/api/own-sets", json={"name": "S", "src": "sets:own", "cases": [made["id"]]}).json()["id"]
    c.put("/api/notes", json={"stage": "sets", "case_id": made["id"], "text": "hello"})
    c.delete(f"/api/own-cases/{made['id']}")
    assert ids() == [] and sid not in [s["id"] for s in c.get("/api/own-sets").json()] and c.get("/api/notes").json() == []


def test_wrong_cases_are_refused_with_a_sentence():
    for bad in ({"name": ""}, {"name": "x" * 61}, {"name": 4}, {"algs": []}, {"algs": "R"}, {"algs": [3]}, {"algs": ["R U R'", "L"]}, {"goal": None}, {"goal": "x"}, {"setup": 3}, {"setup": "R9"}, {"algs": ["R " * 400]}, {"clue": "x" * 501}):
        r = put(**bad)
        assert r.status_code == 422 and isinstance(r.json()["detail"], str), bad
    assert ids() == [] and c.post("/api/own-cases/many", json={"cases": "x"}).status_code == 422


def test_it_behaves_like_a_case_of_a_pack():
    one = put(group="Tops").json()["id"]
    assert next(p for p in c.get("/api/sets/packs").json()["packs"] if p["id"] == "own")["parts"] == [{"name": "Tops", "count": 1, "known": 0}]
    got = c.get("/api/sets/cases?pack=own").json()["cases"][0]
    assert got["name"] == "Mine" and got["clue"] == "" and len(got["pic"]["view"]) == 27 and got["algs"][0]["alg"] == SUNE
    assert c.get(f"/api/sets/drill?case={one}").json()["scramble"]
    assert c.post(f"/api/custom_alg/sets/{one}", json={"alg": "R U R'"}).status_code == 422
    assert c.post(f"/api/custom_alg/sets/{one}", json={"alg": f"y2 {SUNE.replace('R', 'L')}"}).status_code == 200
    assert c.put(f"/api/state/sets/{one}", json={"status": "learning"}).json()["status"] == "learning"
    assert "sets-own" in [e["event"] for e in c.get("/api/due").json()["events"]]
    assert one not in [x["id"] for x in c.get("/api/sets/names").json()["cases"]]      # the search asks for them apart, because they change


def test_a_change_keeps_the_alg_you_use_and_drops_those_that_no_longer_fit():
    left = f"y2 {SUNE.replace('R', 'L')}"
    one = put().json()["id"]
    c.post(f"/api/custom_alg/sets/{one}", json={"alg": left})
    c.put(f"/api/state/sets/{one}", json={"active_alg": 1})
    assert put(id=one, algs=[left, SUNE]).json()["dropped"] == 0
    st = c.get("/api/sets/states").json()[one]
    assert st["active_alg"] == 0 and st["custom_algs"] == []
    c.post(f"/api/custom_alg/sets/{one}", json={"alg": f"U2 {SUNE} U2"})
    assert put(id=one, algs=["F R U R' U' F'"]).json()["dropped"] == 1


def test_many_at_once():
    r = c.post("/api/own-cases/many", json={"cases": [{"name": "A", "goal": "f2l", "algs": [PAIR, SLEDGE]}, {"name": "B", "goal": "f2l", "algs": [PAIR, "R"]}, 5]}).json()
    assert len(r["added"]) == 1 and [f["at"] for f in r["failed"]] == [1, 2] and r["failed"][0]["name"] == "B"
    got = node("""const m = await import(web + '/own-cases-rules.js'); console.log(JSON.stringify([m.readMany("Front:\\nA: R U\\n\\nA: F\\r\\nB\\tL"), m.readMany('no colon here\\n: R')])); process.exit(0);""", None)
    assert got[0] == {"cases": [{"name": "A", "group": "Front", "algs": ["R U", "F"]}, {"name": "B", "group": "Front", "algs": ["L"]}], "odd": []} and got[1]["odd"] == [1, 2]


def test_a_set_travels_with_its_cases_algs_and_notes():
    one = put(group="Tops", clue="fish").json()["id"]
    c.post(f"/api/custom_alg/sets/{one}", json={"alg": f"y2 {SUNE.replace('R', 'L')}"})
    c.put("/api/notes", json={"stage": "sets", "case_id": one, "text": "mine"})
    s = c.put("/api/own-sets", json={"name": "S", "src": "sets:own", "cases": [one]}).json()
    more = c.get(f"/api/own-sets/{s['id']}/more").json()
    assert more["own"][0]["id"] == one and len(more["algs"][one]) == 1 and more["notes"] == [{"case": one, "alg": "", "text": "mine"}]
    file = {"name": "S", "src": "sets:own", "cases": [one], **more}
    c.delete(f"/api/own-cases/{one}")
    plain = c.post("/api/own-sets/open", json=file).json()
    assert plain["made"] == {"cases": 1, "kept": 0, "bad": 0} and plain["algs"] == 0 and c.get("/api/notes").json() == []
    full = c.post("/api/own-sets/open", json={**file, "extras": True}).json()
    assert (full["algs"], full["notes"], full["made"]["cases"], full["made"]["kept"]) == (1, 1, 0, 0) and ids() == [one]
    other = {**file, "own": [{**more["own"][0], "name": "Theirs"}], "notes": [{"case": one, "text": "theirs"}], "extras": True}
    assert c.post("/api/own-sets/open", json=other).json()["made"]["kept"] == 1
    assert c.get("/api/own-cases").json()[0]["name"] == "Mine" and c.get("/api/notes").json()[0]["text"] == "mine"


def test_a_file_cannot_bring_a_wrong_alg_or_half_a_set():
    bad = {"id": "own-0123456789ab", "name": "B", "goal": "f2l", "algs": [PAIR, "R"]}
    assert c.post("/api/own-sets/open", json={"name": "S", "src": "sets:own", "cases": [bad["id"]], "own": [bad]}).status_code == 422
    good = {**bad, "algs": [PAIR]}
    assert c.post("/api/own-sets/open", json={"name": "", "src": "sets:own", "cases": [bad["id"]], "own": [good]}).status_code == 422
    assert ids() == [] and c.get("/api/own-sets").json() == []
    r = c.post("/api/own-sets/open", json={"name": "S", "src": "333", "cases": ["oll:27"], "algs": {"oll:27": ["R U", f"y2 {SUNE.replace('R', 'L')}"], "oll:26": [SUNE]}, "notes": "x", "extras": True}).json()
    assert (r["algs"], r["wrong_algs"]) == (1, 1), r


def test_backup_and_joining():
    put()
    saved = c.get("/api/export").json()
    assert len(saved["own_cases"]) == 1
    mine = {k: list(v) if isinstance(v, list) else v for k, v in saved.items()}
    mine["own_cases"] = [{**saved["own_cases"][0], "name": "Here"}]
    out, _ = joining.joined(mine, {**saved, "own_cases": [*saved["own_cases"], {**saved["own_cases"][0], "id": "own-0123456789ab"}]})
    assert sorted(x["name"] for x in out["own_cases"]) == ["Here", "Mine"]
    with main.con:
        main.con.execute("UPDATE own_cases SET algs='[\"nonsense\"]'")
    assert ids() == [] and c.get("/api/sets/packs").status_code == 200


def test_a_corrected_alg_brings_its_own_setup():
    case = put(name="Typo", goal="f2l", algs=["U R U' R"]).json()
    got = put(id=case["id"], name="Typo", goal="f2l", algs=[PAIR], setup=c.get("/api/own-cases").json()[0]["setup"])
    assert got.status_code == 200 and c.get("/api/own-cases").json()[0]["algs"] == [PAIR]


def test_only_cases_you_made_can_be_deleted():
    which = sets.packs()["coll"][0]["id"]
    c.post(f"/api/custom_alg/sets/{which}", json={"alg": "x"})
    with main.con:
        main.con.execute("INSERT OR REPLACE INTO case_state (stage, case_id, status) VALUES ('sets', ?, 'known')", (which,))
    assert c.delete(f"/api/own-cases/{which}").status_code == 404
    assert c.get("/api/sets/states").json()[which]["status"] == "known"


def test_what_was_undone_is_not_shown():
    """A file whose set is refused leaves none of its cases, also not in what the app remembers."""
    own = [{"id": "own-0123456789ab", "name": "Ghost", "group": "g", "setup": "", "goal": "f2l", "clue": "", "algs": [PAIR]}]
    got = c.post("/api/own-sets/open", json={"name": "S", "src": "sets:own", "cases": ["own-ffffffffffff"], "own": own})
    assert got.status_code == 422 and c.get("/api/own-cases").json() == [] and "own" not in sets.packs()


def test_a_file_that_would_take_minutes_is_refused():
    long = " ".join(["R U"] * 120)
    own = [{"id": f"own-{i:012x}", "name": "x", "goal": "blocks", "algs": [f"{long} U{j}" for j in range(20)]} for i in range(60)]
    assert c.post("/api/own-sets/open", json={"name": "S", "src": "sets:own", "cases": [own[0]["id"]], "own": own}).status_code == 422
