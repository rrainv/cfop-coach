"""The cases of the 4x4 to 7x7: every alg solves its case, no two cases are the same, and every one can be told apart by its clue."""
import random
import re

import pytest

from pipeline import big_cases as bc
from pipeline import nxn

EVENTS = list(bc.EVENTS.items())
COUNT = {"four": {"centres": 7, "edges": 2, "oll": 3, "pll": 22}, "five": {"centres": 17, "edges": 13}, "six": {"centres": 32, "edges": 3, "oll": 3, "pll": 1}, "seven": {"centres": 17, "edges": 15}}


@pytest.mark.parametrize("event,n", EVENTS)
def test_every_alg_solves_its_case(event, n):
    cases = bc.load()[event]
    assert {s: sum(c["set"] == s for c in cases) for s in COUNT[event]} == COUNT[event]
    for c in cases:
        start = nxn.play(c["setup"], n)
        assert nxn.faces(start) == c["net"], c["id"]
        for a in c["algs"]:
            end = nxn.play(f"{a['turn']} {a['alg']} {a['last']}".strip(), n, start)
            f = nxn.faces(end)
            assert nxn.centres_done(end, n) and a["moves"] == nxn.length(a["alg"], n), (c["id"], a["alg"])
            if c["set"] == "pll":
                assert nxn.is_solved(end), (c["id"], a["alg"])
            elif c["set"] == "oll":
                assert set(f["U"]) == {"Y"} and set(f["D"]) == {"W"}, (c["id"], a["alg"])
            elif c["set"] == "edges":
                assert nxn.edges_done(end, n) == 12, (c["id"], a["alg"])


@pytest.mark.parametrize("event,n", EVENTS)
def test_two_centres_that_changed_places_are_not_done(event, n):
    s = nxn.solved(n)
    assert all(nxn.centres_done(nxn.play(r, n), n) for r in ("", "x", "y'", "z2", "x y"))
    swapped = s.translate(str.maketrans("YG", "GY"))
    assert not nxn.centres_done(swapped, n)
    for c in bc.load()[event]:
        if c["set"] == "centres":
            for a in c["algs"]:                                             # yellow on top and green in front, not the other way round
                f = nxn.faces(nxn.play(f"{a['turn']} {a['alg']}", n, nxn.play(c["setup"], n)))
                assert (f["U"][n + 1], f["F"][n + 1]) == ("Y", "G"), (c["id"], a["alg"])
    if n == 4:
        assert not bc.check("four", "centres-all-four", "R") and not bc.check("four", "centres-all-four", "R U R' U'")


@pytest.mark.parametrize("event,n", EVENTS)
def test_no_case_twice_and_every_clue_its_own(event, n):
    cases = bc.load()[event]
    assert len({c["id"] for c in cases}) == len(cases)
    for s in {c["set"] for c in cases}:
        clues = [c["clue"] for c in cases if c["set"] == s]
        assert len(set(clues)) == len(clues), s
        assert not any(re.search("[\u2013\u2014]", x) or not x.endswith(".") for x in clues)
        assert len({tuple(c["net"].values()) for c in cases if c["set"] == s}) == len(clues)


@pytest.mark.parametrize("event,n", EVENTS)
def test_an_alg_of_your_own_is_checked(event, n):
    c = bc.load()[event][0]
    a = c["algs"][0]["alg"]
    assert bc.check(event, c["id"], a) and not bc.check(event, c["id"], "R U R' U'")


@pytest.mark.parametrize("event,n", EVENTS)
def test_a_drill_scramble_gives_the_case(event, n):
    rng = random.Random(3)
    for c in bc.load()[event]:
        d = bc.drill(event, c["id"], rng)
        text = d["scramble"] if isinstance(d, dict) else d
        a = c["algs"][0]
        s = nxn.play(text, n)
        if c["set"] in ("centres", "edges"):                                  # the page shows this turn and this alg, and nothing else
            end = nxn.play(f"{a['turn']} {a['alg']}", n, s)
            assert nxn.centres_done(end, n) and (c["set"] == "centres" or nxn.edges_done(end, n) == 12), (c["id"], text)
            continue
        ways = [nxn.play(f"{y} {u} {a['turn']} {a['alg']}".strip(), n, s) for y in ("", "y", "y'", "y2", "x", "x'", "x2") for u in ("", "U", "U'", "U2", "F", "F'", "F2", *(f"{p} {q}" for p in ("U", "U'", "U2") for q in ("F", "F'", "F2")))]
        good = lambda e: len(set(nxn.faces(e)["U"])) == 1 and nxn.reduced(e, n)
        assert any(good(e) for e in ways), (c["id"], text)


def test_the_mirror_of_an_alg_is_its_mirror():
    """In a mirror right and left change places: the two states are each other's picture, sticker by sticker."""
    n, flip = 5, str.maketrans("RO", "OR")
    other = {"U": "U", "D": "D", "F": "F", "B": "B", "R": "L", "L": "R"}
    for alg in ("Rw U2 Rw' U", "3Lw' U Lw 2R'", "M' U M2 x U", "x' R F2 M'"):
        a, b = nxn.faces(nxn.play(alg, n)), nxn.faces(nxn.play(bc.mirrored(alg), n))
        assert bc.mirrored(bc.mirrored(alg)) == alg
        for f in "UDFBRL":
            assert "".join(a[f][r * n:r * n + n][::-1] for r in range(n)).translate(flip) == b[other[f]], (alg, f)


def test_the_big_centres_have_an_alg_for_the_left_hand():
    """Added ones stand last, and `was` is the length of the list before them."""
    for event in ("five", "six", "seven"):
        for c in bc.load()[event]:
            assert len({a["alg"] for a in c["algs"]}) == len(c["algs"])
            if "was" in c:
                assert 1 <= len(c["algs"]) - c["was"] <= 2 and all(a["from"] == "app" for a in c["algs"][c["was"]:]) and c["algs"][0]["from"] == "scdb"
        centres = [c for c in bc.load()[event] if c["set"] == "centres"]
        assert all(len(c["algs"]) > 1 and any("L" in a["alg"] for a in c["algs"]) for c in centres), event
