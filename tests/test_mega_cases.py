"""The Megaminx library: every case there is, every alg played, clues that tell the cases apart."""
import random
import re

import pytest

from pipeline import mega
from pipeline import mega_cases as mc

CASES = [c for c in mc.load()["cases"] if c["set"] not in ("keep", "top", "last")]                # those have tests of their own in test_top_packs.py
SET = lambda n: [c for c in CASES if c["set"] == n]


def test_every_case_is_there():
    assert [len(SET(n)) for n in mc.SETS] == [47, 3, 16, 3, 15] and len(CASES) == 84 and len(mc.by_id()) == 84 + 240 + 136 + 60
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


# Read back from the words, knowing only what is seen: every sticker on top, the sides in front and on the right
EDGE_AT = {"in front": 0, "on the right": 1, "at the back right": 2, "at the back left": 3, "on the left": 4}
CORNER_AT = {"front right": 0, "right": 1, "back": 2, "left": 3, "front left": 4}
BELONGS = {"at the front right": 0, "on the right": 1, "at the back": 2, "on the left": 3, "at the front left": 4}
UP = {"lower": "DR", "front": "F", "right": "R"}
PIECE = {"The front edge": 0, "The right edge": 1, "The front left corner": 4, "The front right corner": 0, "The right corner": 1}


def _names(text):
    return re.split(", | and ", text)


def _corners(s):
    """(grey on top, the left and right end of the front and of the right side)."""
    top = {i for i in range(5) if s[mc.CORNER[i][0]] == "U"}
    sides = {}
    for f, words in (("F", "in front"), ("R", "on the right")):
        i = mega.RING.index(f)
        sides[words] = (s[mc.CORNER[i - 1][2]] == "U", s[mc.CORNER[i][1]] == "U")
    return top, sides


def _true(line, s):
    ep, eo, cp, co = mc.read(s) if not any(s[i] != mega.SOLVED[i] for i in mc._LOW) else (None,) * 4
    ends = {"the left end": (True, False), "the right end": (False, True), "both ends": (True, True)}
    if m := re.fullmatch(r"Grey edges? on top: (.+)\.", line):
        return {i for i in range(5) if not eo[i]} == {EDGE_AT[n] for n in _names(m[1])}
    if m := re.fullmatch(r"Grey corners? on top: (.+)\.", line):
        return _corners(s)[0] == {CORNER_AT[n] for n in _names(m[1])}
    if line == "All five corners are twisted.":
        return not _corners(s)[0]
    if m := re.fullmatch(r"(In front|On the right): grey at (.+)\.", line):
        return _corners(s)[1][m[1].lower()] == ends[m[2]]
    if m := re.fullmatch(r"In front and on the right, grey shows only (.+)\.", line):
        want = {"in front": (False, False), "on the right": (False, False)}
        want.update({side: ends[end] for side, end in re.findall(r"(in front|on the right) at (the left end|the right end|both ends)", m[1])})
        return _corners(s)[1] == want
    if m := re.fullmatch(r"(The [a-z ]+?) (?:is home|belongs ((?:at|on) [a-z ]+))\.", line):
        i = PIECE[m[1]]
        return (ep if "edge" in m[1] else cp)[i] == (BELONGS[m[2]] if m[2] and "corner" in m[1] else EDGE_AT[m[2]] if m[2] else i)
    if m := re.fullmatch(r"The corner is on top (.+?), (lower|front|right) colour up\.", line):
        c = mc._pair_at(s)[0]
        i = BELONGS[m[1]]
        return mega.KEYS[c][0] == mega.KEYS[mc.CORNER[i][0]][0] and s[mc.CORNER[i][0]] == UP[m[2]]
    if m := re.fullmatch(r"The edge is on top (.+?), (front|right) colour up\.", line):
        e = mc._pair_at(s)[1]
        i = EDGE_AT[m[1]]
        return mega.KEYS[e][0] == mega.KEYS[mc.EDGE[i][0]][0] and s[mc.EDGE[i][0]] == UP[m[2]]
    if m := re.fullmatch(r"The corner is in the slot, (the way it should be|lower colour in front|lower colour on the right)\.", line):
        c = mc._pair_at(s)[0]
        face = {"the way it should be": "DR", "lower colour in front": "F", "lower colour on the right": "R"}[m[1]]
        return mega.KEYS[c] == (mc.SLOT[0], face)
    if m := re.fullmatch(r"The edge is in the slot, (the way it should be|flipped)\.", line):
        e = mc._pair_at(s)[1]
        return mega.KEYS[e] == (mc.SLOT[1], "F" if m[1] != "flipped" else "R")
    raise AssertionError(f"cannot read: {line}")


def test_what_a_clue_says_is_seen_and_fits_no_other_case_of_the_group():
    """Catches a sticker named on the left or back, a long clue, a wrong one and two cases that read alike."""
    for c in CASES:
        s, said = mega.play(c["setup"]), [x + "." for x in c["clue"][:-1].split(". ")]
        assert len(c["clue"].split()) <= 30, (c["id"], c["clue"])
        assert all(_true(line, s) for line in said), (c["id"], c["clue"])
        turns = ("",) if c["set"] == "cp" else mc.TURNS                    # with the edges home the top stays put
        for o in SET(c["set"]):
            if o is not c and o["group"] == c["group"]:
                for t in turns:
                    # two corner cases can look alike from here with the top turned: only their pictures differ
                    if t and c["set"] == "co" and _corners(mega.play(t, mega.play(o["setup"]))) == _corners(s):
                        continue
                    assert not all(_true(line, mega.play(t, mega.play(o["setup"]))) for line in said), (c["id"], o["id"], c["clue"])


def test_own_algs():
    for c in CASES:
        a = c["algs"][-1]
        assert mc.check(c["id"], a["alg"]) == {"turn": a["turn"], "last": a["last"], "moves": a["moves"]}
        assert mc.check(c["id"], "R2") is None
    with pytest.raises(ValueError):
        mc.check("eo-1", "R x U")
