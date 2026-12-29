"""The FTO simulator: its turns, its pieces and its scrambles."""
import random
from collections import Counter
from itertools import combinations

import pytest

from pipeline import fto

MOVES = [f + w for f in fto.FACES for w in ("", "w")]


def order(alg):
    s, n = fto.play(alg), 1
    while s != fto.SOLVED:
        s, n = fto.play(alg, s), n + 1
    return n


def changed(a, b):
    return sum(x != y for x, y in zip(a, b))


def test_every_turn_has_order_three_and_an_undo():
    mixed = fto.play(fto.scramble(random.Random(1)))
    for m in MOVES:
        assert order(m) == 3, m
        assert fto.play(f"{m} {m}'", mixed) == mixed and fto.play(f"{m} {m}", mixed) == fto.play(f"{m}'", mixed), m


def test_the_pieces():
    assert len(fto.KEYS) == len(set(fto.KEYS)) == len(fto.SOLVED) == 72
    assert Counter(fto.SOLVED) == {f: 9 for f in fto.FACES}
    stickers = Counter(piece for piece, _ in fto.KEYS)
    kinds = Counter((piece[0], n) for piece, n in stickers.items())
    assert kinds == {("corner", 4): 6, ("edge", 2): 12, ("centre", 1): 24}


def test_a_turn_moves_its_layer_and_the_strips_beside_it():
    for f in fto.FACES:
        # nine stickers of the face, five on each of the three faces along its edges, one on each of the three at its corners
        moved = [face for (_, face), i, j in zip(fto.KEYS, range(72), fto._GO[f]) if i != j]
        assert len(moved) == 27 and sorted(Counter(moved).values()) == [1, 1, 1, 5, 5, 5, 9], f
        assert fto.OPPOSITE[f] not in moved
        still = [face for (_, face), i, j in zip(fto.KEYS, range(72), fto._GO[f + "w"]) if i == j]
        assert len(still) == 27 and Counter(still)[fto.OPPOSITE[f]] == 9, f


def test_opposite_faces_commute_and_others_do_not():
    assert all(fto.OPPOSITE[fto.OPPOSITE[f]] == f != fto.OPPOSITE[f] for f in fto.FACES)
    for a, b in combinations(fto.FACES, 2):
        assert (fto.play(f"{a} {b}") == fto.play(f"{b} {a}")) == (fto.OPPOSITE[a] == b), (a, b)


def test_known_orders():
    assert order("R U R' U'") == 60
    assert order("R U") == 210
    # two faces that only share a corner: their commutator is a three cycle of pieces
    assert order("R' L R L'") == 3


def test_a_wide_turn_is_the_other_face_and_the_whole_puzzle():
    for f in fto.FACES:
        s = fto.play(f"{f}w {fto.OPPOSITE[f]}'")
        assert s != fto.SOLVED and fto.solved(s), f
        assert not fto.solved(fto.play(f)) and not fto.solved(fto.play(f + "w"))
    assert fto.solved(fto.SOLVED) and len(fto._SOLVED_HELD) == 24


def test_reading_and_writing():
    assert fto.parse("(R U’) BR' BLw, Dw'") == ["R", "U'", "BR'", "BLw", "Dw'"]
    assert fto.clean("  R   U' ") == "R U'" and fto.write(["R", "U'"]) == "R U'"
    assert fto.undo("R U' BRw") == "BRw' U R'" and fto.length("R U' BRw") == 3
    for bad in ("x", "R2", "M", "Rww", "r", "RU", "y'"):
        with pytest.raises(ValueError, match="not a move"):
            fto.parse(bad)


def test_scrambles():
    rng = random.Random(2)
    for _ in range(100):
        alg = fto.scramble(rng)
        faces = [m.rstrip("'") for m in fto.parse(alg)]
        assert len(faces) == 30
        for i in range(1, 30):
            assert faces[i] != faces[i - 1]
            assert not (i > 1 and faces[i] == faces[i - 2] and faces[i - 1] == fto.OPPOSITE[faces[i]]), alg
        s = fto.play(alg)
        assert not fto.solved(s) and fto.play(fto.undo(alg), s) == fto.SOLVED
    assert len(fto.parse(fto.scramble(rng, n=5))) == 5
