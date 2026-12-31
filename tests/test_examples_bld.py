"""Two blindfolded example solves: the memo is traced again, every setup and step is played, and what the text claims is checked."""
import re

import pytest

from pipeline import bld_moves
from pipeline.bld import bld_cube
from pipeline.bld_course import LOCS, walk
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401

BUFFERS = {"edge": "B", "corner": "E"}


@pytest.fixture(scope="module")
def solves():
    return {s["id"]: s for s in node("const m = await import(web + '/example-bld.js'); console.log(JSON.stringify(m.SOLVES))", None)}


def walks(s):
    return {k: walk(bld_cube(s["scramble"]), k, BUFFERS, "W", "G") for k in BUFFERS}


@pytest.mark.parametrize("id", ["exb-order", "exb-cycle"])
def test_memo_moves_and_end(solves, id):
    s = solves[id]
    traced = {k: [x["letter"] for x in w] for k, w in walks(s).items()}
    memo = {x["kind"]: "".join(m[0] for m in x["memo"]) for x in s["steps"] if x.get("memo")}
    assert memo == {k: "".join(v) for k, v in traced.items()}
    assert [x["kind"] for x in s["steps"] if x.get("memo")] == ["corner", "edge"], "the corners go in first"
    for x in s["steps"]:
        for letters, word in x.get("memo", []):
            assert word == "alone" and len(letters) == 1 or word[0].upper() == letters[0], (letters, word)
            assert word == "alone" or word in x["p"], word
    want = bld_moves.plan(traced["edge"], traced["corner"], "op")
    done = [(x["kind"], *shot) for x in s["steps"] for shot in x.get("shots", [])]
    assert done == [(w["kind"], w["letter"], w["setup"]) for w in want if w["kind"] != "parity"]
    played = " ".join(x["alg"] for x in s["steps"] if x["alg"])
    assert played == " ".join(w["alg"] for w in want)
    at = f"z2 {s['scramble']}"
    for x in s["steps"]:
        assert x["setup"] == at
        at = f"{at} {x['alg']}".strip()
    assert Cube.solved().apply(at).is_solved()
    assert not any(ch in x["p"] + x.get("habit", {}).get("p", "") for x in s["steps"] for ch in "\u2013\u2014")


def test_what_the_first_one_says(solves):
    s = solves["exb-order"]
    w = walks(s)
    assert (len(w["edge"]), len(w["corner"])) == (8, 6) and all(x["why"] == "follow" for v in w.values() for x in v)
    setups = {(x["kind"], a): b for x in s["steps"] for a, b in x.get("shots", [])}
    assert setups["edge", "D"] == "" and len(setups["edge", "G"].split()) == 3 and ("edge", "I") in setups and ("corner", "I") in setups
    before = next(x["setup"] for x in s["steps"] if x["t"].startswith("C and G"))
    assert walk(bld_cube(before[3:]), "edge", BUFFERS, "W", "G") == []


def test_what_the_second_one_says(solves):
    s = solves["exb-cycle"]
    w = walks(s)
    edge, corner = w["edge"], w["corner"]
    assert len(edge) == len(corner) == 7
    assert [x["letter"] for x in edge if x["why"] == "new"] == ["C"] and edge[-1]["closes"] and edge[-1]["letter"] == "I"
    assert LOCS["edge"]["C"][0] == LOCS["edge"]["I"][0] == (0, 1, 1), "top front, both stickers"
    assert [x["letter"] for x in corner if x["turned"]] == ["O"] and LOCS["corner"]["O"][0] == LOCS["corner"]["W"][0] == (1, -1, -1)
    cube = bld_cube(s["scramble"])
    letters = {k: [x["letter"] for x in v] for k, v in w.items()}

    def wrong(edges, corners, parity=True):
        steps = bld_moves.plan(edges, corners, "op")
        alg = " ".join(x["alg"] for x in steps if parity or x["kind"] != "parity")
        end, good = cube.apply(alg), bld_cube("")
        a, b = ({p: {} for p, _, _ in end.stickers} for _ in "ab")
        for d, c in ((a, end), (b, good)):
            for p, n, col in c.stickers:
                d[p][n] = col
        off = [p for p in a if a[p] != b[p]]
        return off, [p for p in off if sorted(a[p].values()) == sorted(b[p].values())]

    off, turned = wrong(letters["edge"], letters["corner"])
    assert off == []
    off, turned = wrong(letters["edge"], letters["corner"][:5])               # the twisted corner forgotten
    assert sorted(off) == sorted(turned) and set(off) == {(1, -1, -1), LOCS["corner"]["E"][0]}
    off, turned = wrong([*letters["edge"][:-1], "C"], letters["corner"])      # C again in place of I
    assert (0, 1, 1) in turned and set(off) == {(0, 1, 1), LOCS["edge"]["B"][0]}
    off, turned = wrong(letters["edge"], letters["corner"], parity=False)
    assert turned == [] and sorted(sum(map(abs, p)) for p in off) == [2, 2, 3, 3]
    now = {n: c for p, n, c in cube.stickers if p == (1, -1, -1)}
    assert now[1, 0, 0] == "Y" and now[0, -1, 0] != "Y"


def test_the_texts_name_the_letters_of_their_step(solves):
    for s in solves.values():
        for x in s["steps"]:
            if x.get("shots"):
                named = re.findall(r"\b([A-X])\b", x["t"])
                assert named[:len(x["shots"])] == [a for a, _ in x["shots"]], x["t"]
