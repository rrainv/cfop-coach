"""The Skewb library: every last layer there is, every alg checked, clues that tell the cases apart."""
import random

from pipeline import skewb
from pipeline import skewb_cases as sc

CASES = sc.load()["cases"]
SET = lambda s: [c for c in CASES if c["set"] == s]
FULL = SET("centres") + SET("all")
TWISTED = SET("twist-corners") + SET("twist")
LAYERED = [c for c in CASES if c not in TWISTED]


def goal(c):
    return sc.corners_done if c["set"] in ("corners", "twist-corners") else skewb.solved


def test_every_last_layer_is_there():
    states = sc._states()
    count = {}
    for s in states:
        k = sc.key(s)
        count[k] = count.get(k, 0) + 1
    mine = {sc.key(skewb.state(c["net"])): c for c in FULL}
    assert len(states) == 540 and len(mine) == len(FULL) == 134 and set(count) - set(mine) == {sc.key(skewb.play(""))}
    assert all(c["odds"] == count[k] for k, c in mine.items())
    assert len(SET("centres")) == 14 and len(SET("all")) == 120 and len({c["id"] for c in LAYERED}) == len(LAYERED) == 136 and len(TWISTED) == 54
    assert [c["id"] for c in SET("corners")] == ["corners-pi", "corners-peanut"] and [c["odds"] for c in SET("corners")] == [240, 240]
    for c in FULL:
        assert sc.corners_done(skewb.state(c["net"])) == (c["set"] == "centres")


def test_every_alg_does_its_case():
    for c in CASES:
        assert c["algs"]
        for a in c["algs"]:
            assert goal(c)(sc.play(sc.join(a["turn"], a["alg"], a["last"]), sc.play(c["setup"]))), (c["id"], a)
            assert a["moves"] == sc.length(a["alg"]) and a["from"] in ("scdb", "solver", "app")
    assert any("S" in a["alg"] for c in FULL for a in c["algs"]) and any("H" in a["alg"] for c in FULL for a in c["algs"])


def test_the_first_alg_is_a_good_one_to_learn():
    for c in FULL:
        listed = [a["alg"] for a in c["algs"] if a["from"] == "scdb"]
        if listed:
            assert c["algs"][0]["alg"] == listed[0]
            triggers = [n for a in listed if (n := sc._triggers(a))]
            assert sc._triggers(listed[0]) == (min(triggers) if triggers else 0), c["id"]
    for c in SET("corners") + SET("centres"):
        assert c["algs"][0]["turn"] == "", c["id"]


def test_the_shortest_is_there():
    for c in FULL:
        best = skewb.solve(c["net"], 1)["moves"]
        assert min(a["moves"] for a in c["algs"]) == best and all(a["shortest"] == (a["moves"] == best) for a in c["algs"])


def test_pictures_have_the_layer_at_the_bottom():
    for c in LAYERED:
        assert c["net"] == skewb.net(c["setup"], "scdb") and c["net"]["D"] == "WWWWW" and sc.layer(skewb.state(c["net"]))
    # in one alg for all the corners are held as in their own case
    for corners in SET("corners"):
        same = sc.upper(skewb.state(corners["net"]))
        assert sum(sc.upper(skewb.state(c["net"])) == same for c in SET("all")) == 60


def test_clues_tell_the_cases_apart():
    for s in sc.SETS:
        assert len({c["clue"] for c in SET(s)}) == len(SET(s))
    seen = {}
    for c in LAYERED:
        for v in [c, *c["angles"]]:
            text = v["clue"]
            corners = sc.upper(skewb.state(v["net"])) if c["set"] == "all" else ""
            assert seen.setdefault((c["set"], corners, text), c["id"]) == c["id"], text
            assert "no " not in text.lower() and " not " not in text
    assert all(c["clue"].startswith(("Pi. ", "Peanut. ")) for c in SET("all"))


def test_a_case_is_known_however_it_is_held():
    rng = random.Random(2)
    for c in CASES:
        r = rng.choice(skewb.rotations())[0]
        got = sc.which(skewb.net(sc.join(c["setup"], r), "scdb"))
        assert any(w["case"] == c["id"] and w["bottom"] == "white" for w in got), (c["id"], r)
        for w in got:                                                    # now and then a second layer is solved too
            assert goal(sc.by_id()[w["case"]])(sc.play(sc.join(w["turn"], w["alg"]), skewb.state(w["net"])))
        if c["set"] in sc.TWIST:
            assert {w["set"] for w in got} >= {c["set"]}
        if c["set"] == "all":
            assert {w["set"] for w in got} >= {"corners", "all"}
    assert sc.which(skewb.net("")) == []


def test_own_algs():
    for cid in ("corners-pi", "all-1a"):
        c = sc.by_id()[cid]
        for a in c["algs"]:
            got = sc.check(cid, sc.join(a["turn"], a["alg"]))
            assert got and got["moves"] == a["moves"]
        assert not sc.check(cid, "R r")


def test_drills_lead_to_the_case():
    rng = random.Random(7)
    for c in CASES:
        d = sc.drill(c["id"], rng)
        assert set(d["scramble"]) <= set("RULB' ")
        assert c["id"] in [w["case"] for w in sc.which(skewb.net(d["scramble"]))]


def test_text_has_no_long_dashes():
    text = str(sc.load())
    assert "\u2014" not in text and "\u2013" not in text
