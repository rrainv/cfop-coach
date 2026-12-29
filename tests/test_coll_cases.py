"""The COLL pack: every case once, every alg does its case, and the clues tell the cases of a shape apart."""
from __future__ import annotations

from collections import Counter

from pipeline import coll_cases as coll
from pipeline.cube import Cube, parse_moves

CASES = coll.load()["cases"]


def _state(c: dict) -> bytes:
    """The case as its setup leaves it, on a solved cube, with the side stickers of the last layer's edges blank."""
    return coll.then(coll.SOLVED, coll.perm_of(c["setup"]))


def test_every_case_is_there_once():
    assert Counter(c["shape"] for c in CASES) == {"sune": 6, "antisune": 6, "u": 6, "t": 6, "l": 6, "pi": 6, "h": 4, "cp": 2}
    assert len({c["id"] for c in CASES}) == len({c["name"] for c in CASES}) == 42
    keys = {coll.key_of(*coll.read(_state(c))) for c in CASES}
    solved = coll.key_of((0, 1, 2, 3), (0, 0, 0, 0))
    assert len(keys) == 42 and solved not in keys and keys | {solved} == set(coll.classes())
    for c in CASES:
        assert c["odds"] == [coll.classes()[coll.key_of(*coll.read(_state(c)))], 648]
    assert sum(c["odds"][0] for c in CASES) + coll.classes()[solved] == 648


def test_every_alg_does_its_case_and_keeps_the_edges_oriented():
    """Played on the whole cube, apart from the builder's own shortcuts."""
    for c in CASES:
        assert 2 <= len(c["algs"]) <= coll.KEEP, c["id"]
        start = Cube.solved().apply(c["setup"])
        assert start.u_layer_mask()[1:8:2] == "1111" and start.f2l_solved(), c["id"]
        for a in c["algs"]:
            end = start.apply(f"{a['turn']} {a['alg']} {a['last']}".strip())
            assert end.f2l_solved() and end.u_layer_mask()[:9] == "1" * 9, (c["id"], a["alg"])
            view, hidden = end.view27(), end.back_left()                      # the corners at home, whatever the edges do
            assert [view[9], view[11], view[18], view[20], hidden[0], hidden[2], hidden[3], hidden[5]] == list("GGOOBBRR"), (c["id"], a["alg"])
            assert a["moves"] == sum(t[0] not in "xyz" for t in parse_moves(a["alg"])) and a["from"] in ("scdb", "app")


def test_cheapest_comes_first_and_both_sources_are_there():
    for c in CASES:
        costs = [coll.cost(a["alg"]) for a in c["algs"]]
        assert costs == sorted(costs), c["id"]
    assert {a["from"] for c in CASES for a in c["algs"]} == {"scdb", "app"}


def test_the_picture_is_what_the_setup_leaves():
    for c in CASES:
        held = Cube.solved().apply(c["setup"]).held()
        assert c["pic"] == {"view": held.view27(), "bl": held.back_left()}, c["id"]


def test_clues_tell_the_cases_of_a_shape_apart():
    for c in CASES:
        if c["shape"] == "cp":                                                # told by how many sides have a matching pair
            pairs = sum((i, i + 1, "same") in coll.relations(_state(c)) for i in (0, 2, 4, 6))
            assert pairs == (1 if c["name"] == "Adjacent corner swap" else 0) and c["clue"] == coll.SWAPS[c["name"]]
            continue
        facts = {tuple(f) for f in c["tell"]}
        assert facts <= coll.relations(_state(c)) and c["clue"] == coll.say([tuple(f) for f in c["tell"]]), c["id"]
        for o in CASES:
            if o["shape"] != c["shape"] or o is c:
                continue
            assert coll.read(_state(o))[1] == coll.read(_state(c))[1] and o["hold"].split(" The yellow")[0] == c["hold"].split(" The yellow")[0]
            assert not any(facts <= coll.relations(way) for way in coll.alignments(_state(o))), (c["id"], o["id"])
