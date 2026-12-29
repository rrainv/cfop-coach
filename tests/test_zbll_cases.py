"""The ZBLL cases: every case once, every alg solves it on the simulator, the clues tell the cases of a group apart."""
import json
import re
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

import pytest

from pipeline.cube import Cube, parse_moves

PATH = Path(__file__).resolve().parent.parent / "data" / "zbll_cases.json"
CASES = json.loads(PATH.read_text("utf-8"))["cases"]
TURNS = ("", "U", "U2", "U'")


@lru_cache(None)
def pictured(setup: str) -> Cube:
    return Cube.solved().apply(setup)


def test_every_case_is_there_once():
    """A case is what it looks like under every turn of the top before and after, seen with green in front."""
    seen = set()
    for c in CASES:
        looks = []
        for before in TURNS:
            for after in TURNS:
                net = Cube.solved().apply(f"{before} {c['setup']} {after}").held().net()
                looks.append("".join(net[f] for f in "UFRBLD"))
        seen.add(min(looks))
    assert len(CASES) == len(seen) == 472
    assert len({c["id"] for c in CASES}) == len({c["name"] for c in CASES}) == 472
    assert Counter(c["set"] for c in CASES) == {**{f"zbll-{s}": 72 for s in ("t", "u", "l", "pi", "s", "as")}, "zbll-h": 40}


def test_every_case_is_a_zbll():
    for c in CASES:
        cube = pictured(c["setup"])
        assert cube.f2l_solved(), c["id"]
        top = cube.held().net()
        assert all(top["U"][i] == "Y" for i in (1, 3, 5, 7)), c["id"]           # edges oriented
        assert any(top["U"][i] != "Y" for i in (0, 2, 6, 8)), c["id"]           # not a PLL
        assert c["odds"][1] == 7776 and c["odds"][0] > 0


def test_every_alg_solves_its_case():
    for c in CASES:
        assert 2 <= len(c["algs"]) <= 5, c["id"]
        for a in c["algs"]:
            end = pictured(c["setup"]).apply(f"{a['turn']} {a['alg']} {a['last']}")
            assert end.is_solved(), (c["id"], a["alg"])
            assert a["from"] in ("scdb", "app") and a["shortest"] is False
            assert a["moves"] == sum(t[0] not in "xyz" for t in parse_moves(a["alg"]))


def test_clues_differ_in_a_group_and_have_no_dashes():
    groups = defaultdict(list)
    for c in CASES:
        groups[c["set"], c["group"]].append(c["clue"])
        assert not re.search("[\u2013\u2014]", c["clue"] + c["hold"] + c["group"])
    assert len(groups) == 40
    for key, clues in groups.items():
        assert len(set(clues)) == len(clues), key


@pytest.mark.parametrize("side,first,second", [("In front", "left", "right"), ("At the back", "left", "right"),
                                              ("On the right side", "front", "back"), ("On the left side", "front", "back")])
def test_bars_and_blocks_named_in_a_clue_are_in_the_picture(side, first, second):
    face = {"In front": "F", "At the back": "B", "On the right side": "R", "On the left side": "L"}[side]
    for c in CASES:
        row = pictured(c["setup"]).held().net()[face][:3]
        if face == "B":                                       # read from behind, so the cube's right comes first
            row = row[::-1]
        a, edge, b = row                                      # R is read front to back, L back to front
        if face == "L":
            a, b = b, a
        said = re.search(side + r", a (full bar|block (?:on|toward) the (\w+))", c["clue"])
        want = "bar" if a == edge == b else first if a == edge else second if b == edge else None
        got = None if not said else "bar" if said.group(1) == "full bar" else said.group(2)
        assert got == want, (c["id"], side)


def test_the_file_stays_small():
    assert PATH.stat().st_size < 600_000
