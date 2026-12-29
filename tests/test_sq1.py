"""The Square-1 simulator: turns, the cut, and scrambles."""
import random

import pytest

from pipeline import sq1


def test_turns_and_the_way_back():
    s = sq1.SOLVED
    for m in ("3,0", "0,3", "1,0", "0,-1"):
        assert sq1.play(sq1.undo(m), sq1.play(m)) == s
    assert sq1.play("/ /") == s and sq1.play("6,6 6,6") == s
    rng = random.Random(4)
    for _ in range(50):
        text = sq1.scramble(rng)
        there = sq1.play(text)
        assert sorted(there[0] + there[1]) == list(range(24))              # nothing is lost
        assert sq1.play(sq1.undo(text), there) == s
        assert there[2] == sq1.slices(text) % 2


def test_a_corner_blocks_the_cut():
    for m in ("2,0", "-1,0", "0,1", "1,1"):
        with pytest.raises(ValueError):
            sq1.play(m + " /")
    for m in ("1,0", "0,-1", "1,-1", "3,3"):
        sq1.play(m + " /")


def test_reading_moves():
    assert sq1.clean("(1,0)/(3, 0)/(-1,0)") == "1,0 / 3,0 / -1,0"
    assert sq1.clean("1,0 2,0 /") == "3,0 /"
    with pytest.raises(ValueError):
        sq1.clean("R U R'")
