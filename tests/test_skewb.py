"""Skewb: the puzzle itself, every position solved, scrambles, and reading a real one."""
import random

import pytest

from pipeline import skewb


def moved(moves, notation="wca"):
    start, end = skewb.play(""), skewb.play(moves, notation=notation)
    return {i for i in range(30) if start[i] != end[i]}


def test_every_turn_has_three_positions_and_moves_half_the_puzzle():
    for notation, letters in skewb.NOTATIONS.items():
        for m, at in letters.items():
            s = lambda t: skewb.play(t, notation=notation)
            assert s(f"{m} {m} {m}") == s("") == s(f"{m} {m}'") and s(f"{m}2") == s(f"{m}'") != s(m)
            # four corners and three centres go round or twist, none of the other half
            assert all(sum(a * b for a, b in zip(skewb.KEYS[i][0], skewb.corner(at))) > 0 for i in moved(m, notation))
            assert {i % 5 for i in moved(m, notation)} >= {2} and len([i for i in moved(m, notation) if i % 5 == 2]) == 3


def test_the_wca_letters_turn_these_corners():
    # R: the back bottom right corner (regulation 12h2). Clockwise seen from it, the right centre goes to the back.
    assert skewb.net("R")["B"][2] == "R" and skewb.net("R")["D"][2] == "B" and skewb.net("R")["R"][2] == "Y"
    assert skewb.net("R")["U"] == "WWWWW"[:1] + skewb.net("R")["U"][1:] and skewb.net("R")["U"][2] == "W"
    # U: the back top left corner. L: the front bottom left. B: the hidden back bottom left one.
    for m, centres in (("U", "ULB"), ("L", "DFL"), ("B", "DBL")):
        assert {f for f in skewb.FACES if skewb.net(m)[f][2] != skewb.net("")[f][2]} == set(centres)
    # the corner at the top front right stays where it is in every scramble
    s = skewb.play("R U L B R' U' L' B'")
    assert [s[i] for i in skewb.SLOTS["UFR"]] == ["W", "R", "G"]


def test_the_speedcubedb_letters_are_the_same_corners_and_more():
    for a, b in zip("RULB", "rBlb"):
        assert skewb.play(a) == skewb.play(b, notation="scdb")
    assert skewb.net("R", "scdb")["U"][2] != "W" and skewb.net("B", "scdb")["U"][2] != "W"       # the upper ones
    assert skewb.net("r", "scdb")["U"][2] == "W" == skewb.net("b", "scdb")["U"][2]
    s = lambda t: skewb.play(t, notation="scdb")
    assert s("S") == s("L' F L F'") and s("H") == s("F L' F' L") and s("S S S S S S") == s("") == s("H H'") != s("S S S")
    assert s("S'") == s("F L' F' L") and s("S2") == s("S S") != s("S'") and s("S2'") == s("S' S'") and s("z S") != s("S")
    assert skewb.turns("S H'", "scdb") == ["L'", "F", "L", "F'", "L'", "F", "L", "F'"] and skewb.length("x S H", "scdb") == 8
    assert skewb.parse("S2 y H2'", "scdb") == ["S", "S", "y", "H'", "H'"]
    with pytest.raises(ValueError):
        skewb.parse("S")
    with pytest.raises(ValueError):
        skewb.parse("r")


def test_rotations():
    assert skewb.net("y")["L"] == "GGGGG" and skewb.net("x")["U"] == "GGGGG" and skewb.net("z")["R"] == "WWWWW"
    assert len(skewb.rotations()) == 24


def test_undo():
    rng = random.Random(1)
    for notation, letters in skewb.NOTATIONS.items():
        words = [m + k for m in [*letters, *(skewb.MACRO if notation == "scdb" else ()), "x", "y", "z"] for k in ("", "'", "2")]
        for _ in range(20):
            alg = " ".join(rng.choice(words) for _ in range(8))
            assert skewb.play(f"{alg} {skewb.undo(alg, notation)}", notation=notation) == skewb.play("")


def test_the_number_of_positions_at_every_distance():
    # the published numbers for the Skewb
    assert skewb.counts() == [1, 8, 48, 288, 1728, 10248, 59304, 315198, 1225483, 1455856, 81028, 90]
    assert sum(skewb.counts()) == 3149280


def test_random_positions_are_solved_in_the_fewest_moves():
    rng = random.Random(3)
    for _ in range(8):
        s = skewb.scramble(rng)
        r = skewb.solve(skewb.net(s))
        assert r["solutions"] and all(skewb.length(x) == r["moves"] for x in r["solutions"])
        assert all(skewb.solved(skewb.play(f"{s} {x}")) for x in r["solutions"])
    assert skewb.solve(skewb.net(""))["solutions"] == [""]


def test_scrambles_have_eleven_moves_and_need_seven():
    rng = random.Random(4)
    for _ in range(20):
        t = skewb.scramble(rng).split()
        assert len(t) == 11 and all(a[0] != b[0] for a, b in zip(t, t[1:])) and set("".join(t)) <= set("RULB'")
        assert skewb.solve(skewb.net(" ".join(t)), 1)["moves"] >= 7


def test_a_real_one_is_read_however_it_is_held():
    rng = random.Random(5)
    s = skewb.scramble(rng)
    for r, _ in skewb.rotations():
        n = skewb.net(f"{s} {r}")
        for x in skewb.solve(n, 3)["solutions"]:
            assert skewb.solved(skewb.state(skewb.after(n, x)))
        again = skewb.written(n, rng)
        assert skewb.solve(n, 1)["moves"] == skewb.length(again)


def test_mistakes_are_named():
    n = skewb.net("R U' L")
    with pytest.raises(skewb.Problem, match="no colour"):
        skewb.solve({**n, "F": "GGGG."})
    with pytest.raises(skewb.Problem, match="white"):
        skewb.solve({**skewb.net(""), "F": "WGGGG"})

    def changed(*cycle):
        s = list(skewb.play("R U' L"))
        old = [s[i] for i in cycle]
        for i, c in zip(cycle, old[-1:] + old[:-1]):
            s[i] = c
        return skewb.faces(tuple(s))

    with pytest.raises(skewb.Problem, match="twisted"):
        skewb.solve(changed(*skewb.SLOTS["DBL"]))
    with pytest.raises(skewb.Problem):
        skewb.solve(changed(*skewb.SLOTS["UFR"]))
    with pytest.raises(skewb.Problem, match="centres"):
        skewb.solve(changed(skewb.CENTRE["U"], skewb.CENTRE["F"]))
    with pytest.raises(skewb.Problem, match="corner"):
        skewb.solve(changed(skewb.SLOTS["DBL"][0], skewb.SLOTS["DBL"][1]))
