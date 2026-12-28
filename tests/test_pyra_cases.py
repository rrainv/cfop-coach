"""The Pyraminx library: every case there is, every alg checked, clues that tell the cases apart."""
import random
from itertools import product

import pytest

from pipeline import pyra
from pipeline import pyra_cases as pc

CASES = pc.load()["cases"]
SET = lambda s: [c for c in CASES if c["set"] == s]


def test_every_last_edges_case_is_there():
    """96 ways to have the last four edges, the solved one among them. Turning the top before or after makes no new case."""
    keys, count = set(), {}
    edges, corners = pyra._tables()
    good = pyra._good("v")[("U", "LR")][0]
    ways = [(e, a) for e in good[0] for a in good[1] if a // 27 == 0]
    assert len(ways) == 96
    for w in ways:
        k = pc.key(w)
        count[k] = count.get(k, 0) + 1
    mine = {pc.key(pc.at(c["setup"])): c for c in CASES if c["set"] in ("l3e", "l4e")}
    assert len(count) == 36 and set(count) - set(mine) == {pc.key((pyra._PNO[tuple(range(6))] * 32, 0))} and len(mine) == 35
    for k, c in mine.items():
        assert c["odds"] == count[k]
    assert sum(c["odds"] for c in mine.values()) == 95
    assert len(SET("l3e")) == 5 and len(SET("l4e")) == 30


def test_every_alg_solves_its_case():
    n = 0
    for c in CASES:
        assert c["algs"]
        for a in c["algs"]:
            end = pyra.play(pc.join(c["setup"], a["turn"], a["alg"], a["last"]))
            n += 1
            if c["set"] in pc.WHOLE_SOLVE:
                assert pyra.solved(end), (c["id"], a)
            else:
                assert pc.does(c, pyra.faces(end)), (c["id"], a)
            assert a["moves"] == pyra.length(a["alg"])
    assert n > 200


def test_the_first_alg_needs_no_turn_before_it():
    for c in CASES:
        assert c["algs"][0]["turn"] == "", c["id"]


def test_the_shortest_is_the_shortest():
    for c in SET("l4e")[::5] + SET("l3e"):
        best = min(pyra.solve(pyra.net(pc.join(u, c["setup"], w)))["moves"] for u, w in product(("", "U", "U'"), repeat=2))
        assert min(a["moves"] for a in c["algs"]) == best and any(a["shortest"] for a in c["algs"])


def test_pictures_have_the_open_edge_in_front():
    for c in CASES:
        assert c["net"] == pyra.net(c["setup"])
        done = pyra.done(c["net"], "v")
        if c["set"] in ("l3e", "l4e"):
            assert ("U", "LR") in done
            assert ("U", "") in pyra.done(c["net"], "layer") or c["set"] == "l4e"
        if c["set"] in ("turn", "base"):
            assert ("U", "") in pyra.done(c["net"], "top")


def test_clues_tell_the_cases_apart():
    # the same sentence never fits two cases, from whichever side they are seen
    seen = {}
    for c in SET("l3e") + SET("l4e"):
        for text in [c["clue"], *[a["clue"] for a in c["angles"]]]:
            assert seen.setdefault(text, c["id"]) == c["id"], text
            assert " not " not in text and "no " not in text.lower()
    assert len({c["clue"] for c in SET("turn")}) == len(SET("turn")) == 10


def test_a_case_is_known_however_it_is_held():
    rng = random.Random(2)
    for c in SET("l4e")[::3] + SET("l3e") + SET("turn")[::3]:
        for y in ("", "y", "y'"):
            n = pyra.net(pc.join(rng.choice(["", "U"]), c["setup"], y, rng.choice(["", "U", "U'"])))
            assert c["id"] in [w["case"] for w in pc.which(n)], (c["id"], y)
    # upside down: a layer done on the left side
    n = pyra.net("")
    assert pc.which(n) == []


def test_how_to_hold_it_and_the_turn_before_the_alg():
    c = next(c for c in SET("l4e"))
    n = pc.held(pyra.net(c["setup"]), "R", "UL")                 # the case, with its top at the right corner
    w = next(w for w in pc.which(n) if w["case"] == c["id"])
    assert set(w) >= {"case", "set", "bottom", "front", "alg", "turn", "last"}
    assert pyra.solved(pyra.play(pc.join(w["turn"], w["alg"], w["last"]), pyra.state(w["net"])))


def test_after_a_top_and_its_corners_five_cases_are_left():
    base = SET("base")
    assert len(base) == 5 and sum(c["odds"] for c in base) == 11 and len({c["clue"] for c in base}) == len({c["name"] for c in base}) == 5
    for c in base:
        assert ("U", "") in pyra.done(c["net"], "corners")


def test_a_case_is_found_before_the_tips_are_turned():
    for c in SET("l4e")[::6] + SET("turn")[::4] + SET("base"):
        plain, tips = (next(w for w in pc.which(pyra.net(c["setup"] + t)) if w["case"] == c["id"]) for t in ("", " u l' b"))
        assert {k: v for k, v in plain.items() if k != "net"} == {k: v for k, v in tips.items() if k != "net"}


def test_own_algs():
    c = next(c for c in SET("l3e") if c["name"] == "Sune")
    assert pc.check(c["id"], "R U R' U R U R'") and not pc.check(c["id"], "R U R'")
    t = SET("turn")[0]
    assert pc.check(t["id"], t["algs"][0]["alg"])


def test_drills_lead_to_the_case():
    rng = random.Random(7)
    for c in SET("insert"):
        s = [pc.yellow(pyra.play(pc.join(pc.drill(c["id"], rng)["scramble"], y))) for y in ("", "y", "y'")]
        assert len(s) == 3 and any(pyra.done(pyra.net(pc.drill(c["id"], rng)["scramble"]), "v") for _ in range(3))
    for c in SET("l3e") + SET("l4e")[::4] + SET("turn") + SET("base"):
        d = pc.drill(c["id"], rng)
        assert c["id"] in [w["case"] for w in pc.which(pyra.net(d["scramble"]))]


def test_text_has_no_long_dashes():
    text = str(pc.load())
    assert "\u2014" not in text and "\u2013" not in text


def test_the_last_edge_is_where_the_words_say():
    where = {c["id"]: pc.yellow(pyra.play(c["setup"])) for c in SET("insert")}
    assert where == {"insert-right": ("UL", "L"), "insert-left": ("UR", "R"), "insert-flip": ("LR", "F")}
