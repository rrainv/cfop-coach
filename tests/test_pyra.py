"""Pyraminx: the puzzle itself, every position solved, scrambles, and reading a real one."""
import random

import pytest

from pipeline import pyra


def test_every_layer_turns_three_times_and_moves_the_right_pieces():
    for m in "ULRBulrby":
        assert pyra.play(f"{m} {m} {m}") == pyra.play("") and pyra.play(f"{m} {m}'") == pyra.play("")
        assert pyra.play(m) != pyra.play("")
    moved = lambda m: {pyra.NAME[p] for (p, n), c in pyra.play(m).items() if pyra.play("")[p, n] != c}
    assert moved("U") == {"U", "u", "UL", "UR", "UB"} and moved("l") == {"l"} and moved("B") == {"B", "b", "UB", "LB", "RB"}


def test_u_turns_the_front_to_the_left():
    # like U on a cube, seen from above: what was in front is on the left
    assert pyra.net("U")["L"][0] == "G" and pyra.net("y")["L"] == "G" * 9
    assert pyra.net("")["D"] == "Y" * 9 and pyra.net("")["F"] == "G" * 9
    # R brings the bottom to the front, as you see it from the right corner; what was in front goes to the right side
    assert pyra.net("R")["F"][pyra.FACES["F"].index("R")] == "Y" and pyra.net("R")["R"][pyra.FACES["R"].index("R")] == "G"


def test_the_number_of_positions_at_every_distance():
    # the published numbers for the Pyraminx without its tips
    assert pyra.counts() == [1, 8, 48, 288, 1728, 9896, 51808, 220111, 480467, 166276, 2457, 32]


def test_solutions_solve_and_are_the_shortest():
    rng = random.Random(3)
    for _ in range(6):
        s = pyra.scramble(rng)
        r = pyra.solve(pyra.net(s))
        assert r["solutions"] and all(len([m for m in x.split() if m[0].isupper()]) == r["moves"] for x in r["solutions"])
        for x in r["solutions"]:
            assert pyra.solved(pyra.play(f"{s} {x} {r['tips']}"))


def test_scrambles_have_eleven_turns_and_then_tips():
    rng = random.Random(4)
    for _ in range(20):
        t = pyra.scramble(rng).split()
        big = [m for m in t if m[0].isupper()]
        assert t[:len(big)] == big and len(big) == 11 and all(a[0] != b[0] for a, b in zip(big, big[1:]))
        assert len({m[0] for m in t[11:]}) == len(t) - 11 <= 4
        assert pyra.solve(pyra.net(" ".join(t)))["moves"] >= 6


def test_a_real_one_is_read_however_it_is_held():
    s = "R U' L B' R' l b'"
    for y in ("", "y", "y'"):
        n = pyra.net(f"{s} {y}")
        r = pyra.solve(n)
        for x in r["solutions"]:
            assert all(len(set(f)) == 1 for f in pyra.after(n, f"{x} {r['tips']}").values())


def test_mistakes_are_named():
    n = {f: list(c) for f, c in pyra.net("R U' L").items()}
    bad = lambda **k: {f: "".join(k.get(f, c)) for f, c in n.items()}
    with pytest.raises(pyra.Problem):
        pyra.solve(bad(F="GGGGGGGG."))
    f, l, i, j = list(n["F"]), list(n["L"]), pyra.FACES["F"].index("UL"), pyra.FACES["L"].index("UL")
    f[i], l[j] = l[j], f[i]                                    # one edge turned over in its place
    with pytest.raises(pyra.Problem, match="flipped"):
        pyra.solve(bad(F=f, L=l))
    solved = pyra.net("")
    with pytest.raises(pyra.Problem, match="green"):
        pyra.solve({**solved, "F": "B" + solved["F"][1:]})


def test_shortest_starts():
    rng = random.Random(5)
    for _ in range(5):
        s = pyra.scramble(rng)
        for kind, most in (("v", 6), ("top", 6), ("layer", 7)):
            ways = pyra.starts(pyra.net(s), kind)
            assert ways and ways == sorted(ways, key=lambda w: w["moves"]) and ways[0]["moves"] <= most
            for w in ways:
                assert pyra.has(pyra.after(pyra.net(s), w["alg"]), kind)
        assert not pyra.has(pyra.net("R U' L B R"), "layer")


def test_moves_that_are_not_pyraminx_moves():
    for bad in ("F", "R3 X", "Rw", "hello"):
        with pytest.raises(ValueError):
            pyra.parse(bad)
    assert pyra.parse("(R U2') L2 r'") == ["R", "U", "L'", "r'"]
