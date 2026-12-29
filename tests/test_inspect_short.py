"""The inspection trainers of the Pyraminx and the 2x2: what is shown solves the puzzle, and the best solve is the best one."""
import os
import random
import tempfile
from functools import lru_cache
from itertools import product

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import inspect_short as ins
from pipeline import pyra, two, two_cases
from pipeline import pyra_cases as pc
from pipeline.cube import Cube

c = TestClient(main.app)


def _join(*p):
    return " ".join(x for x in p if x)


def _turns(moves):
    return sum(m[0] not in "xyz" for m in moves.split())


def _check_pyra(r, e, hold=True):
    """The start on the scramble, the puzzle turned into the hold, then the alg and the tips: solved."""
    end = pyra.after(r["net"], e["start"])
    assert not hold or any(pc.held(end, u, f) == e["held"] for u in pyra.CORNERS for f in pyra.EDGES if u not in f) or (e["case"] is None and e["held"] == end)
    assert pyra.solved(pyra.play(_join(e["turn"], e["alg"], e["last"], e["tips"]), pyra.state(e["held"]))), e
    if e["case"]:
        assert e["alg"] == pc.by_id()[e["case"]]["algs"][0]["alg"]
    assert e["moves"] == pyra.length(e["start"]) and e["total"] == e["moves"] + sum(pyra.length(e[k]) for k in ("turn", "alg", "last"))


def _check_two(r, e):
    """Every turn of it on the simulator of the 2x2: solved, with the finished side where it is said to be."""
    start = two.net(f"z2 {r['scramble']}")
    moves = _join(e["start"], e["over"], *(x for step in (e, e["then"]) if step for x in (step["turn"], step["alg"], step["last"])))
    assert two.solved(two.play(start, moves)), (r["scramble"], e)
    down = two._faces(two.play(start, _join(e["start"], e["over"])))
    assert len(set(down["D"])) == 1 and (r["method"] != "cll" or two.layer(down, 1) == "solved")
    assert e["moves"] == _turns(e["start"]) and e["total"] == _turns(moves)


def test_200_pyraminx_scrambles_start_and_alg_solve_the_puzzle():
    """Catches an alg or a hold that does not fit the start, a wrong count, or the faster search missing a start."""
    rng = random.Random(1)
    for i in range(200):
        method = "layer" if i % 8 == 0 else "v"
        r = ins.analyse("pyra", method, rng=rng)
        assert r["starts"] and r["tips"] == sum(m[0] in "ulrb" for m in r["scramble"].split())
        least = min(e["moves"] for e in r["starts"])
        assert all(e["moves"] <= least + 1 for e in r["starts"]) and r["best"] == min(e["total"] for e in r["starts"])
        for n, e in enumerate(r["starts"]):
            _check_pyra(r, e, n == 0)                                        # the hold is slow to check, so once a scramble
        if i % 8 < 2:                                                        # the same starts as the solver's own search
            assert {(e["start"], e["colour"]) for e in r["starts"]} == {(w["alg"], ins._colour_across(ins._pflat(pyra.after(r["net"], w["alg"])), w["corner"])) for w in pyra.starts(r["net"], method, 1)}


def test_200_2x2_scrambles_start_and_algs_solve_the_cube():
    rng = random.Random(2)
    for i in range(200):
        r = ins.analyse("two", ("ortega", "cll", "eg")[i % 3], rng=rng)
        least = min(e["moves"] for e in r["starts"])
        assert all(e["moves"] <= least + 1 for e in r["starts"]) and r["best"] == min(e["total"] for e in r["starts"])
        for e in r["starts"]:
            _check_two(r, e)


def test_the_best_pyraminx_solve_is_the_best_of_all_starts_by_brute_force():
    """Every run of moves up to one past the shortest V, with the case named by the library's own finder."""
    rng = random.Random(3)
    for _ in range(4):
        r = ins.analyse("pyra", "v", rng=rng)
        longest = min(e["moves"] for e in r["starts"]) + 1
        best = 99

        def walk(path, sides):
            nonlocal best
            corners = {k for k, _ in pyra.done(sides, "v")}
            if corners:
                found = {w["corner"]: w for w in pc.which(sides) if w["set"] in ("l3e", "l4e")}
                for corner in corners:
                    w = found.get(corner)
                    rest = sum(pyra.length(w[k]) for k in ("turn", "alg", "last")) if w else pyra.solve(sides, 1)["moves"]
                    best = min(best, len(path) + rest)
            if len(path) < longest:
                for m in pyra.TURNS:
                    if not path or path[-1][0] != m[0]:
                        walk(path + [m], pyra.after(sides, m))

        walk([], r["net"])
        assert r["best"] == best, r["scramble"]


@lru_cache(None)
def _cheapest(net: tuple):
    """The library's finder names the case; every turn before the first alg and one turn after it are tried."""
    sides = dict(net)
    cid = two_cases.which(sides)
    if cid == "solved":
        return 0 if two.solved(two.play(sides, "")) else 1
    alg = two_cases.by_id()[cid]["algs"][0]["alg"]
    both = two_cases.by_id()[cid]["kind"] == "bars"
    befores = [_join(*p) for p in product(("", "x2") if both else ("",), ins.WHOLE, ins.SPIN, ins.DOWN if both else ("",))]
    afters = [_join(*p) for p in product(ins.SPIN, ins.DOWN)] if both else ["", *ins.ONE]
    best = 99
    for before in befores:
        end = two.play(sides, _join(before, alg))
        for after in afters:
            if _turns(_join(before, after)) < best and two.solved(end.apply(after) if after else end):
                best = _turns(_join(before, after))
    return _turns(alg) + best


def test_the_best_2x2_solve_is_the_best_of_all_starts_by_brute_force():
    rng, checked = random.Random(4), 0
    while checked < 4:
        method = "cll" if checked % 2 else "eg"
        r = ins.analyse("two", method, rng=rng)
        longest = min(e["moves"] for e in r["starts"]) + 1
        if longest > 4:
            continue
        checked += 1
        best, start = 99, two.net(f"z2 {r['scramble']}")

        def walk(path, cube):
            nonlocal best
            sides = two._faces(cube)
            for side in "UDFBRL":
                if len(set(sides[side])) == 1 and (method == "eg" or two.has_layer(sides, side)):
                    down = two._faces(two.play(sides, two._OVER[side]))
                    best = min(best, len(path) + _cheapest(tuple(down.items())))
            if len(path) < longest:
                for m in two.TURNS:
                    if not path or path[-1][0] != m[0]:
                        walk(path + [m], cube.apply(m))

        walk([], two.play(start, ""))
        assert r["best"] == best, (method, r["scramble"])


def test_the_alg_you_use_counts_and_one_that_does_not_fit_is_left_aside():
    scramble = pyra.scramble(random.Random(5))
    plain = ins.analyse("pyra", "v", scramble)
    cid = next(e["case"] for e in plain["starts"] if e["case"])
    other = pc.by_id()[cid]["algs"][-1]["alg"]
    mine = ins.analyse("pyra", "v", scramble, algs={cid: other})
    assert all(e["alg"] == other for e in mine["starts"] if e["case"] == cid)
    for e in ins.analyse("pyra", "v", scramble, algs={cid: "R U"})["starts"]:
        assert e["alg"] != "R U"
    assert all(e["alg"] != "nonsense" for e in ins.analyse("pyra", "v", scramble, algs={cid: "nonsense"})["starts"])
    s = two.scramble(random.Random(5))
    assert all(e["alg"] != "R U" for e in ins.analyse("two", "cll", s, algs={e["case"]: "R U" for e in ins.analyse("two", "cll", s)["starts"] if e["case"]})["starts"])


def test_only_the_sets_you_know_count_for_the_best():
    """A start whose case you do not know may not be named the shortest, unless you know none of them."""
    s = two.scramble(random.Random(6))
    plain = ins.analyse("two", "eg", s)
    slowest = plain["starts"][-1]
    known = [x["case"] for x in (slowest, slowest["then"]) if x and x["case"]]
    r = ins.analyse("two", "eg", s, known=known)
    assert r["best"] == min(e["total"] for e in r["starts"] if e["known"]) and r["best"] > plain["best"] and not r["none_known"]
    none = ins.analyse("two", "eg", s, known=[])
    assert none["none_known"] and none["best"] == plain["best"]


def test_your_own_start_is_checked_on_the_puzzle():
    for event, method, scramble in (("pyra", "v", pyra.scramble(random.Random(7))), ("two", "cll", two.scramble(random.Random(7)))):
        r = c.post(f"/api/inspect/{event}", json={"method": method, "scramble": scramble}).json()
        first = r["starts"][-1]
        typed = _join(first["start"], first["over"])
        got = c.post(f"/api/inspect/{event}", json={"method": method, "scramble": scramble, "text": typed}).json()["mine"]
        (_check_pyra if event == "pyra" else _check_two)(r, got)
        for bad in ("M2", "R " * 40):
            assert c.post(f"/api/inspect/{event}", json={"method": method, "scramble": scramble, "text": bad}).status_code == 422
    scramble = two.scramble(random.Random(8))
    r = c.post("/api/inspect/two", json={"method": "cll", "scramble": scramble, "text": "R"})
    assert r.status_code == 422 and "layer" in r.json()["detail"]
    r = c.post("/api/inspect/pyra", json={"method": "v", "scramble": pyra.scramble(random.Random(8)), "text": "U"})
    assert r.status_code == 422 and "no V" in r.json()["detail"]


@pytest.mark.parametrize("url,body,code", [("/api/inspect/skewb", {"method": "v"}, 404), ("/api/inspect/pyra", {"method": "cll"}, 404),
                                           ("/api/inspect/two", {"method": "eg", "scramble": "Q"}, 422), ("/api/inspect/two", {"method": "eg", "known": "all"}, 422)])
def test_wrong_requests_are_refused(url, body, code):
    assert c.post(url, json=body).status_code == code
