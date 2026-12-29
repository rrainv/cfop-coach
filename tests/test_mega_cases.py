"""The Megaminx library: every case there is, every alg played, clues that tell the cases apart."""
import random

import pytest

from pipeline import mega
from pipeline import mega_cases as mc

CASES = mc.load()["cases"]
SET = lambda n: [c for c in CASES if c["set"] == n]


def test_every_case_is_there():
    assert [len(SET(n)) for n in mc.SETS] == [47, 3, 16, 3, 15] and len(mc.by_id()) == len(CASES) == 84
    # counted: all positions of a step, less the ones where it is done already
    assert [sum(c["odds"][0] for c in SET(n)) for n in mc.SETS] == [18 * 12 - 1, 16 - 1, 81 - 1, 60 - 5, 60 - 1]
    want = {**mc._pairs(), **mc._all()}
    assert {mc.key(mega.play(c["setup"])): c["odds"][0] for c in CASES} == want


def test_every_alg_does_its_case():
    for c in CASES:
        s = mega.play(c["setup"])
        assert len(c["algs"]) >= 2 and c["algs"][0]["turn"] in ("", *mc.TURNS)
        assert len({a["alg"] for a in c["algs"]}) == len(c["algs"])
        for a in c["algs"]:
            assert mc.done(c["set"], mega.play(mc.join(a["turn"], a["alg"], a["last"]), s)), (c["id"], a)
            assert not mc.done(c["set"], s) and a["moves"] == mega.length(a["alg"])
            sides = [mega.split(m)[0] for m in a["alg"].split()]
            assert all(x != y for x, y in zip(sides, sides[1:])) and sides[0] != "U" != sides[-1], (c["id"], a["alg"])
        if c["set"] == "cp":
            assert mega.play(mc.join(c["algs"][0]["turn"], c["algs"][0]["alg"], c["algs"][0]["last"]), s) == mega.SOLVED


def test_the_easiest_comes_first():
    for c in CASES:
        price = [mc.cost(a["alg"]) for a in c["algs"]]
        assert price == sorted(price), c["id"]


def test_the_case_is_known_after_a_turn_and_in_a_scramble():
    rng = random.Random(4)
    for c in CASES:
        s = mega.play(c["setup"])
        assert all(mc.which(mega.play(t, s)) == c["id"] for t in mc.TURNS)
        for _ in range(3):
            assert mc.which(mega.play(mc.drill(c["id"], rng)["scramble"])) == c["id"]
    assert mc.which(mega.SOLVED) is None and mc.which(mega.play("U")) is None and mc.which(mega.play("DL")) is None


def test_clues_tell_the_cases_apart():
    for n in mc.SETS:
        assert len({c["clue"] for c in SET(n)}) == len(SET(n))
    text = str(mc.load())
    assert "\u2014" not in text and "\u2013" not in text


def test_what_a_corner_clue_says_is_what_you_see():
    """Read back from the words: the corners named as grey on top, and the ends of the front, right and left side."""
    for c in SET("co"):
        s, words = mega.play(c["setup"]), c["clue"]
        on_top = {mc.C_AT[i] for i in range(5) if s[mc.CORNER[i][0]] == "U"}
        first = words.split(".")[0]
        assert on_top == ({w.strip() for w in first.split(": ")[1].replace(" and ", ", ").split(", ")} if ": " in first else set())
        for f, name in (("F", "In front"), ("R", "On the right side"), ("L", "On the left side")):
            i = mega.RING.index(f)
            left, right = s[mc.CORNER[i - 1][2]] == "U", s[mc.CORNER[i][1]] == "U"
            said = next((p.split(": ")[1] for p in words.split(". ") if p.startswith(name)), "").rstrip(".")
            assert said == {(0, 0): "", (1, 0): "grey at the left end", (0, 1): "grey at the right end", (1, 1): "grey at both ends"}[left, right], c["id"]


def test_own_algs():
    for c in CASES:
        a = c["algs"][-1]
        assert mc.check(c["id"], a["alg"]) == {"turn": a["turn"], "last": a["last"], "moves": a["moves"]}
        assert mc.check(c["id"], "R2") is None
    with pytest.raises(ValueError):
        mc.check("eo-1", "R x U")
