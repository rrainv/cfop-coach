"""The extra one-alg sets of the Pyraminx and the Skewb: every case once, every alg solves it, shortest proven."""
from itertools import product

import pytest

from pipeline import pyra, skewb
from pipeline import pyra_cases as pc
from pipeline import skewb_cases as sc
from pipeline import small_packs as sp

PYRA = sp.load("pyra")["cases"]
SKEWB = sp.load("skewb")["cases"]
SET = lambda cases, s: [c for c in cases if c["set"] == s]


@pytest.mark.parametrize("which, cases, positions", [("flip", 30, 84), ("vleft", 30, 84), ("vfront", 64, 192)])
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
    for s in ("flip", "vleft", "vfront"):
        texts = {}
        for c in SET(PYRA, s):
            for t in [c["clue"], *[a["clue"] for a in c["angles"]]]:
                if sp.TWIN in t:                                             # it says itself that two cases look like this
                    assert t != c["clue"]
                    continue
                assert texts.setdefault(t, c["id"]) == c["id"], t
    for s in ("twist", "twist-corners"):
        assert len({c["clue"] for c in SET(SKEWB, s)}) == len(SET(SKEWB, s))
