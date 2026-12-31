"""The 2x2 database: every case and every alg in it is worked out again here."""
import os
import re
import tempfile
from collections import Counter

from pipeline import two
from pipeline import two_cases as t
from pipeline.cube import Cube

CASES = [c for c in t.load()["cases"] if c["set"] != "leg1" and not c["set"].startswith("tcll")]        # TCLL and LEG-1 have their own tests
BIG = [c for c in CASES if c["set"] != "ortega"]

os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))


def _client():
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


def test_every_case_there_is_and_each_only_once():
    assert Counter(c["set"] for c in CASES) == {"ortega": 12, "cll": 40, "eg1": 40, "eg2": 40}
    assert len({c["id"] for c in CASES}) == 132
    for s, bottom in (("cll", "solved"), ("eg1", "bar"), ("eg2", "none")):
        mine = [c for c in BIG if c["set"] == s]
        # 43 tops, of which three already show one colour
        assert len({t.top_key(c["net"]) for c in mine}) == 40 and len(t.top_counts()) == 43
        assert all(two.layer(c["net"], 1) == bottom and c["net"]["D"] == "WWWW" for c in mine)
        assert sum(c["odds"] for c in mine) == 624 and sum(t.top_counts().values()) == 648


def test_every_alg_solves_its_case_from_the_picture():
    for c in CASES:
        assert two.net(c["setup"]) == c["net"] and len(c["algs"]) == len({a["alg"] for a in c["algs"]}) >= 1
        for a in c["algs"]:
            end = Cube.solved().apply(t.join(c["setup"], a["turn"], a["alg"], a["last"]))
            n = two._faces(end)
            if c["kind"] == "both":
                assert two.solved(end), (c["id"], a)
            else:
                assert len(set(n["U"])) == len(set(n["D"])) == 1 and (c["kind"] == "top" or {two.layer(n, 0), two.layer(n, 1)} == {"solved"}), (c["id"], a)


def test_a_shape_is_always_seen_from_the_same_side():
    for shape in {c["shape"] for c in BIG}:
        assert len({two._twists(c["net"]) for c in CASES if c["shape"] == shape}) == 1


def test_a_clue_belongs_to_one_case_only():
    for s in ("cll", "eg1", "eg2"):
        for shape in {c["shape"] for c in BIG}:
            mine = [c for c in BIG if (c["set"], c["shape"]) == (s, shape)]
            assert len({c["clue"] for c in mine}) == len(mine) in (4, 6)
            for c in mine:                                                   # and what it says is not true of the others
                for o in mine:
                    if o is not c:
                        assert all(not _true(c["clue"], n) for n in t._twins(c["net"], o["net"])), (c["id"], o["id"])
                assert _true(c["clue"], c["net"])


def _true(clue: str, net: dict) -> bool:
    said = {t._say(r) for r in t.relations(net).items() if r[1] != "next"}
    return all(p.strip() + "." in said for p in clue.split(".") if p.strip())


def test_the_same_top_is_found_in_the_other_two_sets():
    by = {c["id"]: c for c in CASES}
    for c in BIG:
        assert sorted(by[i]["set"] for i in c["same_top"]) == sorted({"cll", "eg1", "eg2"} - {c["set"]})
        assert all(t.top_key(by[i]["net"]) == t.top_key(c["net"]) for i in c["same_top"])


def test_the_shortest_alg_is_marked_and_nothing_is_shorter():
    for c in BIG:
        best = [a["moves"] for a in c["algs"] if a["shortest"]]
        assert best and min(a["moves"] for a in c["algs"]) == best[0] == max(best)


def test_the_bar_of_the_bottom_layer_is_where_the_words_say():
    """Catches a hold that names the bar at the back or on the left, where it cannot be seen, or points at the wrong side."""
    for c in BIG:
        if c["set"] != "eg1":
            continue
        front, right = c["net"]["F"][2:], c["net"]["R"][2:]
        said = c["hold"].split(". ")[-1].rstrip(".")
        if front[0] == front[1]:
            assert said == "The bar of the bottom layer is in front", c["id"]
        elif right[0] == right[1]:
            assert said == "The bar of the bottom layer is on the right", c["id"]
        else:                                                     # out of sight: the side across from it shows opposites
            across = [name for name, row in (("in front", front), ("on the right", right)) if two.OPPOSITE[row[0]] == row[1]]
            assert [said] == [f"The bottom layer shows two opposite colours {w}" for w in across], c["id"]


def test_every_clue_is_short_and_no_hold_names_a_hidden_sticker():
    """Catches a clue of more than 30 words and a hold or clue about the back or the left of the cube."""
    for c in t.load()["cases"]:
        for text in [c["clue"]] + [a["clue"] for a in c.get("angles", [])]:
            assert len(text.split()) <= 30, (c["id"], text)
        for text in (c["clue"], c["hold"]):
            assert not re.search(r"at the back(?! (left|right))|on the left|left side|opposite sides", text), (c["id"], text)


# ---------------- through the app ----------------
def test_a_drill_scramble_leaves_its_case():
    import random
    rng = random.Random(4)
    for c in CASES:
        n = two.net(t.drill(c["id"], rng)["scramble"])
        if c["kind"] == "both":
            assert t.top_key(n) == t.top_key(c["net"]) and two.layer(n, 1) == two.layer(c["net"], 1)
        elif c["kind"] == "top":
            assert two.shape(n) == c["id"]
        else:
            assert t.which(n) == c["id"]


def test_a_cube_is_named_whichever_way_it_is_held():
    import random
    rng = random.Random(1)
    for c in BIG[::7]:
        for over in ("", "x", "x2 y", "z'", "y2 z"):
            faces = two.net(t.join(over, c["setup"], rng.choice(t.SPIN[1:]), "y"))
            assert t.which(faces) == c["id"]
    assert t.which(two.net("R U F2")) is None and t.which(two.net("")) == "solved" and t.which(two.net("U'")) == "solved"


def test_statuses_of_the_2x2_stay_out_of_the_3x3():
    c = _client()
    before, session = c.get("/api/state").json(), c.get("/api/session").json()
    got = c.put("/api/state/two/cll-sune-1", json={"status": "learning"}).json()
    assert got["status"] == "learning" and c.get("/api/two/states").json()["cll-sune-1"]["status"] == "learning"
    assert c.post("/api/review", json={"stage": "two", "case_id": "cll-sune-1", "rating": 4}).status_code == 200
    assert c.get("/api/state").json().keys() == before.keys() and [i["case_id"] for i in c.get("/api/session").json()] == [i["case_id"] for i in session]
    assert c.put("/api/state/two/cll-sune-9", json={"status": "learning"}).status_code == 404
    for url in ("/api/progress", "/api/stats", "/api/today", "/api/suggest"):
        r = c.get(url)
        assert r.status_code == 200 and "cll-sune" not in r.text, url


def test_marking_several_as_known_never_takes_anything_back():
    c = _client()
    c.put("/api/state/two/sune", json={"status": "mastered"})
    c.put("/api/state/two/pi", json={"status": "learning"})
    got = c.post("/api/two/known", json={"ids": ["sune", "pi", "t"]}).json()
    assert [got[k]["status"] for k in ("sune", "pi", "t")] == ["mastered", "comfortable", "comfortable"] and got["t"]["due"]
    assert c.post("/api/two/known", json={"ids": ["nope"]}).status_code == 404


def test_your_own_alg_is_checked_and_gets_its_turn():
    c = _client()
    r = c.post("/api/custom_alg/two/cll-sune-1", json={"alg": "R U R' U R U R'"})
    assert r.status_code == 422
    known = next(x for x in CASES if x["id"] == "cll-sune-1")["algs"][0]["alg"]
    long = f"{known} R R'"
    assert c.post("/api/custom_alg/two/cll-sune-1", json={"alg": long}).json()["custom_algs"] == [long]
    info = c.get("/api/two/states").json()["cll-sune-1"]["custom_info"][0]
    case = next(x for x in CASES if x["id"] == "cll-sune-1")
    assert two.solved(Cube.solved().apply(t.join(case["setup"], info["turn"], long, info["last"])))
    assert c.request("DELETE", "/api/custom_alg/two/cll-sune-1", json={"alg": long}).json()["custom_algs"] == []


def test_a_first_side_says_which_case_follows():
    c = _client()
    r = c.post("/api/two/solve", json={"scramble": "F2 R U2 R U R' U2 R' U F' R"}).json()
    for f in r["faces"]:
        n = two.net(t.join("z2 F2 R U2 R U R' U2 R' U F' R", f["alg"], f["over"]))
        assert f["case"] == t.which(n)
