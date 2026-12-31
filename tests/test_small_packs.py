"""The extra one-alg sets of the Pyraminx and the Skewb: every case once, every alg solves it, shortest proven."""
import random
import re
from itertools import product

import pytest

from pipeline import pyra, skewb
from pipeline import pyra_cases as pc
from pipeline import skewb_cases as sc
from pipeline import small_packs as sp

PYRA = sp.load("pyra")["cases"]
SKEWB = sp.load("skewb")["cases"]
SET = lambda cases, s: [c for c in cases if c["set"] == s]


@pytest.mark.parametrize("which, cases, positions", [("flip", 30, 84), ("vleft", 30, 84), ("vfront", 64, 192), ("vright", 48, 144), ("vtop", 96, 288)])
def test_every_pyraminx_position_has_one_case(which, cases, positions):
    mine = {pc.key(pc.at(c["setup"])): c for c in SET(PYRA, which)}
    found = sp.pyra_classes(which)
    assert len(found) == len(mine) == len(SET(PYRA, which)) == cases and set(found) == set(mine)
    assert all(mine[k]["odds"] == len(v) for k, v in found.items())
    assert sum(c["odds"] for c in mine.values()) == positions
    for c in mine.values():
        s = pyra._read(pyra._plain(c["net"]))
        assert c["net"] == pyra.net(c["setup"]) and s[1] == 0 and sp.PYRA_SETS[which](pyra._PERMS[s[0] // 32], pyra._FLIPS[s[0] % 32])


def test_every_pyraminx_alg_solves_and_the_shortest_is_proven():
    for c in PYRA:
        assert 2 <= len(c["algs"]) <= 6, c["id"]
        least = min(pyra.solve(pyra.net(m), 1)["moves"] for m in sp.variants(c["setup"]))
        assert min(a["moves"] for a in c["algs"]) == least, c["id"]
        for a in c["algs"]:
            assert pyra.solved(pyra.play(pc.join(c["setup"], a["turn"], a["alg"], a["last"]))), (c["id"], a)
            assert a["moves"] == pyra.length(a["alg"]) and a["shortest"] == (a["moves"] == least)


def test_one_good_bottom_edge_is_always_enough():
    """With the corners right, every position with a bottom edge right is solved, a case of the last three or four edges, or in one of the extra sets."""
    have = set(pc._keys()) | set(pc._packs())
    left = sp._LB
    for e in range(360 * 32):
        if pyra._PERMS[e // 32][left] != left or pyra._FLIPS[e % 32][left] or pc.key((e, 0)) in have:
            continue
        # held from another side, or solved up to a turn of the top
        views = [pyra._read(pyra._plain(pyra.net(pc.join(pc._back((e, 0)), y))))[:2] for y in pc.WHOLE]
        assert any(pc.key(v) in have for v in views) or pyra.solve(pyra.net(pc._back((e, 0))), 1)["moves"] <= 1, e


def _says(clue: str) -> dict:
    """What a clue of these sets claims, read apart from the code that writes it: sticker -> F, R, L (as the top corner shows) or Y."""
    out = {}
    for start, face, spots in (("In front, ", "F", {"on the left": "UL", "on the right": "UR", "at the bottom": "LR"}),
                               ("On the right side, ", "R", {"at the near end": "UR", "at the far end": "UB", "at the bottom": "RB"})):
        for line in (x for x in clue.split(". ") if x.startswith(start)):
            line = line[len(start):].rstrip(".").replace("on both sides of the top corner", "on the left on the right").replace("at both ends", "at the near end at the far end")
            line = line.replace("a bar pointing down", "a bar at the bottom")
            for part in re.split(r"(?:, | and )(?=a bar|yellow|the )", line):
                what = next(v for k, v in (("a bar", face), ("yellow", "Y"), ("the front's", "F"), ("the right side's", "R"), ("the third", "L")) if part.startswith(k))
                for words, piece in spots.items():
                    if words in part:
                        out[piece, face] = what
    return out


@pytest.mark.parametrize("which", list(sp.OPEN))
def test_a_clue_with_the_top_fitting_is_true_and_fits_no_other_case(which):
    shown = [(c["id"], pyra.state(n), t) for c in SET(PYRA, which) for n, t in [(c["net"], c["clue"]), *[(a["net"], a["clue"]) for a in c["angles"]]]]
    assert len(shown) == 3 * len(SET(PYRA, which)) == len(sp.positions(which))
    first = {"vfront": ("LR", "F"), "vright": ("RB", "R")}.get(which)
    again = 0
    for cid, s, text in shown:
        if text.startswith(sp.SOLVED_LOOK):                                  # nothing you see is wrong, and one turn shows what is
            assert sp._seen(s) == sp._seen(pyra.play(""))
            later = _says(text[len(sp.SOLVED_LOOK):].strip())
            assert all(sp._seen(pyra.play("U", s))[k] == v != sp._seen(pyra.play("U"))[k] for k, v in later.items())
            again += 1
            continue
        now, _, then = text.partition(sp.AGAIN)
        want, open_ = _says(now), "shows yellow" in now
        fits = lambda o: all(sp._seen(o)[k] == v for k, v in want.items()) and (not first or (sp._seen(o)[first] == "Y") == open_)
        assert fits(s) and ("The bottom edge" in now) == bool(first), (cid, text)
        same = [(i, o) for i, o, _ in shown if i != cid and fits(o)]
        if then:
            again += 1
            later = _says(then.strip())
            ok = lambda o: all(sp._seen(pyra.play("U", o))[k] == v for k, v in later.items())
            assert later and same and ok(s) and not any(ok(o) for _, o in same), (cid, text)
        else:
            assert not same, (cid, text)
    assert again == {"vfront": 6, "vright": 4, "vtop": 31}[which]


def test_the_other_ways_a_case_can_come():
    """U, then the alg, then the turn back solves the second picture."""
    for c in (c for c in PYRA if c["set"] in sp.OPEN):
        assert c["hold"] == sp.HOLD
        a = c["algs"][0]
        for x in c["angles"]:
            assert pyra.solved(pyra.play(pc.join(x["turn"], a["turn"], a["alg"], a["last"], x["then"]), pyra.state(x["net"]))), (c["id"], x["turn"])


def test_a_drill_says_how_the_case_came():
    """The picture named by the drill is the one on the puzzle once it is held right, and its turns solve it. The solver names the same."""
    rng, seen = random.Random(3), set()
    for c in (c for c in PYRA if c["set"] in sp.OPEN):
        got = pc.drill(c["id"], rng)
        i, a = got["angle"], c["algs"][0]
        x = c["angles"][i] if i is not None else {"turn": "", "then": ""}
        s = pyra.play(got["scramble"])
        held = [pyra.play(pc.join(y, u), s) for y in pc.WHOLE for u in pc.SPIN]
        assert any(pyra.solved(pyra.play(pc.join(x["turn"], a["turn"], a["alg"], a["last"], x["then"]), t)) and _fits(t) for t in held), c["id"]
        named = pc.which(pyra.faces(s))
        assert any(w["angle"] == i for w in named if w["case"] == c["id"]), c["id"]      # a few can be held two ways
        seen.add(i)
    assert seen == {None, 0, 1} and pc.drill("flip-1", rng)["angle"] is None


def _fits(s: dict) -> bool:
    """Do the colours of the top corner go on in the corners below?"""
    return all(s[pyra.AT["U"], pyra._N[f]] == s[pyra.AT["L" if f == "F" else "R" if f == "R" else "B"], pyra._N[f]] for f in "FR")


def test_the_twisted_skewb_cases():
    states = sp.twisted_states()
    assert len(states) == len({s for _, s in states}) == 1080
    all_nets = {s for _, s in states}
    full = [skewb.state(c["net"]) for c in SET(SKEWB, "twist")]
    short = {s for _, s in states if skewb.solve(skewb.faces(s), 1)["moves"] <= sp.MOST_MOVES}
    assert len(full) == len(set(full)) and set(full) == short
    step = SET(SKEWB, "twist-corners")
    assert len(step) == 18 and sum(c["odds"] for c in step) == 1080
    assert len({(w, sc.upper(s)) for w, s in states}) == len({sc.upper(skewb.state(c["net"])) + c["group"].split(",")[0] + c["clue"] for c in step}) == 18
    for c in SKEWB:
        assert skewb.state(c["net"]) in all_nets and sc.play(c["setup"]) == skewb.state(c["net"]), c["id"]


def test_every_skewb_alg_does_its_job_and_the_shortest_is_proven():
    for c in SKEWB:
        assert 2 <= len(c["algs"]) <= 6, c["id"]
        goal = sc.corners_done if c["set"] == "twist-corners" else skewb.solved
        for a in c["algs"]:
            assert goal(sc.play(sc.join(c["setup"], a["turn"], a["alg"]))), (c["id"], a)
            assert a["moves"] == sc.length(a["alg"])
        if c["set"] == "twist":
            least = skewb.solve(c["net"], 1)["moves"]
            assert len(c["algs"]) >= 2 and min(a["moves"] for a in c["algs"]) == least
            assert all(a["shortest"] == (a["moves"] == least) for a in c["algs"])


def test_no_shorter_way_to_the_corners():
    """With a turn around any of the eight corners, nothing shorter keeps the layer and brings all corners right."""
    for c in SET(SKEWB, "twist-corners"):
        shorter = c["algs"][0]["moves"] - 1
        back = sp._finished(shorter // 2)
        assert not set(sp.around([sp.masked(skewb.state(c["net"]))], shorter - shorter // 2)) & set(back), c["id"]


def test_ids_names_and_clues_differ():
    for cases in (PYRA, SKEWB):
        assert len({c["id"] for c in cases}) == len(cases)
        assert len({(c["set"], c["name"]) for c in cases}) == len(cases)
        for s, g in {(c["set"], c["group"]) for c in cases}:
            mine = [c for c in cases if c["set"] == s and c["group"] == g]
            assert len({c["clue"] for c in mine}) == len(mine), (s, g)
    assert len({c["name"] for c in PYRA}) == len(PYRA)
    for s in sp.PYRA_SETS:
        texts = {}
        for c in SET(PYRA, s):
            for t in [c["clue"], *[a["clue"] for a in c["angles"]]]:
                assert texts.setdefault(t, c["id"]) == c["id"], t
    for s in ("twist", "twist-corners"):
        assert len({c["clue"] for c in SET(SKEWB, s)}) == len(SET(SKEWB, s))
