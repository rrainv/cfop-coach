"""The random positions of the Square-1 and the solver that scrambles to them."""
import random
import time
from collections import Counter

import pytest

from pipeline import sq1, sq1_solver as solver


def _states(seed: int, n: int) -> list[tuple]:
    rng = random.Random(seed)
    return [solver.random_state(rng) for _ in range(n)]


def test_layouts():
    assert len(solver.LAYERS) == 13 * 13
    assert solver._build(*solver.layout(sq1.SOLVED), list(range(8)), list(range(8)), 0) == sq1.SOLVED
    # every layout leads to the square shape
    assert set(solver.LAYOUTS) == set(solver.tables().far)


def test_random_states_are_positions_of_the_puzzle():
    """Built from a layout and two orders of pieces; positions reached by turning must have the same form."""
    rng, s = random.Random(3), sq1.SOLVED
    for _ in range(300):
        s = sq1.cut(sq1.turn(s, *rng.choice(sq1.turns(s))))
        pieces = {0: [], 1: []}
        for layer in s[:2]:
            for i, u in enumerate(layer):
                if not sq1.is_corner(u):
                    pieces[0].append(sq1.PIECE[u] // 2)
                elif sq1.PIECE[u] != sq1.PIECE[layer[i - 1]]:
                    pieces[1].append(sq1.PIECE[u] // 2)
        assert solver._build(*solver.layout(s), pieces[1], pieces[0], s[2]) == s
    for t, b, m in _states(4, 200):
        assert sorted(t + b) == list(range(24)) and m in (0, 1)
        assert sq1.fits_cut(t) and sq1.fits_cut(b)


def test_shapes_come_out_as_often_as_their_layouts():
    corners = lambda mask: bin(mask).count("1")
    want = Counter(corners(t) for t, _ in solver.LAYOUTS)
    got = Counter(corners(solver.layout(s)[0]) for s in _states(5, 4000))
    assert set(got) <= set(want)
    for n, ways in want.items():
        assert got[n] / 4000 == pytest.approx(ways / len(solver.LAYOUTS), abs=.025)


def test_solve_undoes_random_states():
    states = _states(1, 60)
    assert {s[2] for s in states} == {0, 1}
    solver.tables()
    start, lengths = time.time(), []
    for s in states:
        alg = solver.solve(s)
        assert sq1.play(alg, s) == sq1.SOLVED                              # play raises when a corner is in the way
        lengths.append(sq1.slices(alg))
    assert time.time() - start < 240
    assert max(lengths) <= 17 and sum(lengths) / len(lengths) <= 13.5


def test_solve_near_solved_and_the_middle_alone():
    assert solver.solve(sq1.SOLVED) == ""
    for s in [(sq1.TOP, sq1.BOTTOM, 1), sq1.play("1,0 / -1,0"), sq1.play("3,0"), sq1.play("/")]:
        assert sq1.play(solver.solve(s), s) == sq1.SOLVED
    # two edges alone trade: the parity
    top = list(sq1.TOP)
    top[0], top[3] = top[3], top[0]
    s = (tuple(top), sq1.BOTTOM, 0)
    assert sq1.play(solver.solve(s), s) == sq1.SOLVED


def test_scramble_reaches_its_state():
    for seed in range(8):
        alg = solver.scramble(random.Random(seed))
        assert sq1.play(alg) == solver.random_state(random.Random(seed))
        assert alg == sq1.clean(alg)


def test_blocked_position_is_refused():
    with pytest.raises(ValueError):
        solver.solve(sq1.turn(sq1.SOLVED, 2, 0))
