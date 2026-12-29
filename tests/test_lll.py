"""The 1LLL pack. What an alg does, which positions a case stands for and what a clue says are read off the cube here, not
taken from the builder."""
import json
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import sets_api
from pipeline import lll_cases, sets
from pipeline.coll_cases import perm_of, then
from pipeline.cube import Cube
from pipeline.zbll_cases import SOLVED

ROOT = Path(__file__).resolve().parent.parent
TURNS = ("", "U", "U2", "U'")


@lru_cache(None)
def data():
    return json.loads((ROOT / "data" / "lll_cases.json").read_text("utf-8"))["cases"]


@lru_cache(None)
def mine():
    sets.clear()
    return sets.packs()["1lll"]


def moves(*parts):
    return " ".join(p for p in parts if p)


def state(alg):
    return then(SOLVED, perm_of(alg))


def test_every_alg_does_its_case():
    """Catches an alg filed under the wrong case, a wrong turn of the top, or one that moves the first two layers."""
    for c in mine():
        start = state(c["setup"])
        assert c["algs"] and len(c["algs"]) <= lll_cases.KEEP, c["id"]
        for a in c["algs"]:
            assert then(start, perm_of(moves(a["turn"], a["alg"], a["last"]))) == SOLVED, (c["id"], a)
    for c in mine()[::97]:                                   # and once on the other simulator
        cube = Cube.solved().apply(c["setup"])
        assert cube.f2l_solved() and not cube.u_layer_solved_below()
        a = c["algs"][0]
        assert cube.apply(moves(a["turn"], a["alg"], a["last"])).is_solved(), c["id"]


def test_the_counts_add_up_to_every_last_layer():
    """Catches a case that is missing, stored twice, or belongs to another page.

    4! x 4! x 3^3 x 2^3 / 2 = 62208 positions. Elsewhere: top yellow 288 (PLL and solved), edges yellow 7776 - 288
    (ZBLL), corners home with an edge flipped 7 x 12 x 4 = 336 (ELL)."""
    owner = {}
    for c in mine():
        views = {state(moves(after, c["setup"], before)) for before in TURNS for after in TURNS}
        assert c["odds"] == [len(views), 62208], c["id"]
        for v in views:
            assert owner.setdefault(v, c["id"]) == c["id"], (c["id"], owner[v])
    assert len(owner) == 62208 - 288 - (7776 - 288) - 336
    got = lll_cases.counts()
    assert got["positions"] == 62208 and got["cases"] == 3916 and sum(got["kinds"].values()) == 3916
    assert got["kinds"] == {"solved": 1, "pll": 21, "zbll": 472, "ell": 25, "1lll": len(mine())}
    assert got["mirror_inverse"] == sum(got["kinds_mirror_inverse"].values()) == 1212


def test_inverse_and_mirror_are_what_moves_do():
    """Catches a wrong count up to mirror and inverse."""
    for alg in ("R U R' U R U2 R'", "F R U R' U' F'", "R U2 R2 F R F' U2 R' F R F'"):
        got = next(c for c in lll_cases.positions() if lll_cases.state(*c) == state(alg))
        assert lll_cases.state(*lll_cases.inverse_of(got)) == state(lll_cases.undo(alg))
        assert lll_cases.mirrored(state(alg)) == state(lll_cases.mirror_alg(alg))


def test_one_alg_or_two():
    """Catches an alg passed off as one alg that saves too little, and a pair shown where one was found."""
    base = lll_cases.pairs()
    every = lll_cases.cases()
    number = lll_cases.orbits()[1]
    assert [(r[0], r[2]) for r in data()] == [(c["oll"], c["number"]) for c in every]
    for row, c in zip(data(), every):
        _, _, _, _, pair, algs = row
        assert pair == base[number[c["at"]]][0]
        if algs[0][3] == "two":
            assert len(algs) == 1
            continue
        for alg, _, _, source in algs:
            assert source in ("data", "app", "joined")
            assert lll_cases.moves(alg) <= min(lll_cases.LONGEST, pair - lll_cases.SAVES), (row[:3], alg)


def test_no_alg_is_listed_twice():
    """Moves about one axis can change places (R r R' is r): catches the same alg written two ways."""
    assert lll_cases.normal("R r R' U2") == "r U2" and lll_cases.normal("R U D U' R'") == "R D R'"
    assert lll_cases.normal("F R R' F'") == "" and lll_cases.shape("R L' U") == lll_cases.shape("L' R U2")
    for row in data():
        algs = [a[0] for a in row[5]]
        assert all(lll_cases.normal(a) == a for a in algs), (row[:3], algs)
        assert len({lll_cases.shape(a) for a in algs}) == len(algs), (row[:3], algs)


SIDE = {"in front": ((0, 0, 1), {"the left corner": (-1, 1, 1), "the edge": (0, 1, 1), "the right corner": (1, 1, 1)}),
        "on the right": ((1, 0, 0), {"the front corner": (1, 1, 1), "the edge": (1, 1, 0), "the back corner": (1, 1, -1)})}
NAME = r"(the (?:left corner|right corner|front corner|back corner|edge)) (in front|on the right)"


def test_what_the_clue_says_is_there():
    """Catches a clue that names a colour, a match or a yellow that the cube does not show."""
    seen = Counter()
    for c in mine()[::7]:
        cube = Cube.solved().apply(c["setup"])
        m = {(p, n): col for p, n, col in cube.held().stickers}
        at = lambda name, side: m[SIDE[side][1][name], SIDE[side][0]]
        clue = sets.clue(c)
        assert clue.startswith(("Yellow", "Small yellow L")) and not re.search("[\u2013\u2014]", clue)
        for head, side in (("In front", "in front"), ("On the right", "on the right")):
            said = re.search(rf"{head}: (.*?)\.", clue).group(1)
            named = [] if said == "no yellow" else re.findall("the (?:left corner|right corner|front corner|back corner|edge)", said)
            assert sorted(named) == sorted(n for n in SIDE[side][1] if at(n, side) == "Y"), (c["id"], clue)
        for part in re.findall(r"Same colour: (.*?)\.", clue):
            assert len({at(*x) for x in re.findall(NAME, part)}) == 1, (c["id"], clue)
            seen["same"] += 1
        for part in re.findall(r"Opposite colours: (.*?)\.", clue):
            assert {at(*x) for x in re.findall(NAME, part)} in ({"G", "B"}, {"O", "R"}), (c["id"], clue)
            seen["opposite"] += 1
    assert seen["same"] > 100 and seen["opposite"] > 100


def test_the_names_are_those_of_ollcp():
    """Catches the two lists of corner swaps drifting apart, and a setup that is not the first alg undone."""
    assert sets.SWAP_NAME == lll_cases.ollcp.SWAP_NAME
    for c in mine()[::53]:
        a = c["algs"][0]
        assert c["setup"] == lll_cases.undo(moves(a["turn"], a["alg"], a["last"]))


def test_in_the_app():
    """Catches the pack missing from the pages, shapes without their picture, or thousands of cases in one answer."""
    assert len(mine()) == len(data()) and len({c["id"] for c in mine()}) == len({c["name"] for c in mine()}) == len(mine())
    app = FastAPI()
    app.include_router(sets_api.router)
    web = TestClient(app)
    pack = next(p for p in web.get("/api/sets/packs").json()["packs"] if p["id"] == "1lll")
    assert pack["count"] == len(mine()) and len(pack["parts"]) == 50
    assert all(p["pic"]["view"].count("Y") + p["pic"]["view"].count("X") == 27 for p in pack["parts"])
    assert sum(p["single"] for p in pack["parts"]) == sum(r[5][0][3] != "two" for r in data())
    part = web.get("/api/sets/cases", params={"pack": "1lll", "group": "OLL 1"}).json()["cases"]
    assert 0 < len(part) <= 72 and all(c["clue"] and c["pic"]["view"] for c in part)
    assert not [c for c in web.get("/api/sets/names").json()["cases"] if c["pack"] == "1lll"]
    one = part[0]
    assert sets.check(one["id"], one["algs"][0]["alg"]) and sets.check(one["id"], "R U R'") is None
