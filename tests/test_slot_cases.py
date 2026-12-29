"""Winter and Summer Variation: the built data file, checked on the simulator."""
from itertools import product

import pytest

from pipeline import slot_cases as sc
from pipeline.cube import Cube, parse_moves

CASES = sc.load()["cases"]
INSERT = {"wv": "R U' R'", "sv": "R U R'"}


def cube(c):
    return Cube.solved().apply(c["setup"])


def twists(c):
    """Which side the yellow sticker faces on each of the three corners of the last layer that are on top."""
    return tuple(sorted(sc.seen(sc.generic(cube(c))).items()))


@pytest.mark.parametrize("kind", INSERT)
def test_every_case_once(kind):
    mine = [c for c in CASES if c["set"] == kind]
    got = {twists(c) for c in mine}
    assert len(mine) == len(got) == 27
    # three corners, three ways each: the fourth is down in the slot and follows from them
    corners = [k for k, _ in next(iter(got))]
    assert len(corners) == 3 and all([k for k, _ in t] == corners for t in got)
    for i, name in enumerate(corners):
        assert len({t[i][1] for t in got}) == 3, name


def test_cases_are_what_they_say():
    assert len({c["id"] for c in CASES}) == len(CASES) == 54
    assert len({c["name"] for c in CASES}) == 54
    for c in CASES:
        start = cube(c)
        # the plain insert finishes the two lower layers, and the last layer's edges show yellow
        done = start.apply(INSERT[c["set"]])
        assert done.f2l_solved(), c["id"]
        assert all(done.u_layer_mask()[i] == "1" for i in (1, 3, 4, 5, 7)), c["id"]
        assert not start.f2l_solved()
        assert c["net"] == start.net() and c["view"] == start.view27()
        assert c["odds"] == [1, 27]
        assert c["group"] == sc.GROUPS[3 - [face for _, face in twists(c)].count("top")]


def test_every_alg_does_its_case():
    for c in CASES:
        assert 2 <= len(c["algs"]) <= sc.KEEP, c["id"]
        assert len({a["alg"] for a in c["algs"]}) == len(c["algs"])
        for a in c["algs"]:
            end = cube(c).apply(f"{a['turn']} {a['alg']} {a['last']}")
            assert end.f2l_solved(), (c["id"], a["alg"])             # the cross, this slot and the other three
            assert end.u_layer_mask()[:9] == "1" * 9, (c["id"], a["alg"])   # every edge and corner of the last layer
            assert a["moves"] == sum(m[0] not in "xyz" for m in parse_moves(a["alg"]))
            assert " ".join(parse_moves(a["alg"])) == a["alg"]
            assert a["from"] in ("app", "scdb")


def test_sorted_by_how_they_turn():
    for c in CASES:
        ranks = [sc.cost(a["alg"]) + (.3 if a["turn"] else 0) for a in c["algs"]]
        assert ranks == sorted(ranks), c["id"]


def test_shortest_is_marked_alike_and_is_the_fewest():
    for c in CASES:
        short = {a["moves"] for a in c["algs"] if a["shortest"]}
        assert len(short) <= 1, c["id"]
        if short:
            assert min(a["moves"] for a in c["algs"] if not set("MES") & set(a["alg"])) == short.pop(), c["id"]


def test_clues_tell_cases_apart():
    for kind in INSERT:
        assert len({c["clue"] for c in CASES if c["set"] == kind}) == 27
    assert all(c["clue"].startswith("Yellow ") and c["clue"].endswith(".") for c in CASES)


def test_the_search_positions_are_the_counted_ones():
    for kind in INSERT:
        assert len(set(sc.starts(kind))) == 27
