"""The Megaminx simulator, checked by what must be true of the real puzzle."""
import random

import pytest

from pipeline import mega as m


def pieces(s):
    out = {}
    for (p, _), c in zip(m.KEYS, s):
        out.setdefault(p, set()).add(c)
    return sorted(map(sorted, out.values()))


def test_the_parts():
    assert (len(m.FACES), len(m.EDGES), len(m.CORNERS), len(m.KEYS)) == (12, 30, 20, 132) and len(m.IX) == 132
    for f in m.FACES:
        assert len(set(m.AROUND[f])) == 5 and m.OPPOSITE[f] not in m.AROUND[f] and m.OPPOSITE[m.OPPOSITE[f]] == f
        assert all(f in m.AROUND[g] for g in m.AROUND[f])


def test_neighbours_run_clockwise_everywhere():
    """At a corner of three sides, each of them must see the other two in the same turning direction."""
    for f in m.FACES:
        for i, g in enumerate(m.AROUND[f]):
            h = m.AROUND[f][(i + 1) % 5]                                  # clockwise around f: g, then h
            ring = m.AROUND[g]
            assert ring[(ring.index(h) + 1) % 5] == f, (f, g, h)


def test_turns():
    for f in m.FACES:
        assert m.play(f"{f} {f} {f} {f} {f}") == m.SOLVED != m.play(f"{f} {f}") == m.play(f + "2")
        assert m.play(f"{f}2'") == m.play(f"{f}' {f}'")
        assert sum(a != b for a, b in zip(m.play(f), m.SOLVED)) == 15    # three stickers on each of five sides
    for a, b, n in (("R", "U", 1), ("F", "U", 1)):                        # sides that touch: (R U R' U') comes back after 6
        alg = f"{a} {b} {a}' {b}'"
        assert m.play(" ".join([alg] * 6)) == m.SOLVED != m.play(" ".join([alg] * 3))
    assert m.play("U D U' D'") == m.SOLVED                                # opposite sides do not touch


def test_the_sides_are_where_the_names_say():
    top = m.play("U")
    assert top[m.IX[frozenset(("U", "L")), "L"]] == "F"                   # U takes the front to the left, as on a cube
    assert m.play("R")[m.IX[frozenset(("U", "R")), "U"]] == "F"           # and R takes the front to the top
    assert m.play("y U y'") == m.play("U") and m.play("y R y'") == m.play("BR")


def test_undo_and_whole_puzzle():
    rng = random.Random(1)
    moves = [f + s for f in m.FACES for s in m.POWER]
    for _ in range(30):
        alg = " ".join(rng.choices(moves, k=25))
        s = m.play(alg)
        assert pieces(s) == pieces(m.SOLVED) and m.play(m.undo(alg), s) == m.SOLVED and not m.solved(s)
    assert m.solved(m.play("y")) and not m.solved(m.play("U"))


def test_scrambles():
    s = m.scramble(random.Random(2))
    rows = s.split("\n")
    assert len(rows) == 7 and all(len(r.split()) == 11 for r in rows)
    assert all(r.endswith("D++ U") or r.endswith("D-- U'") for r in rows)
    assert pieces(m.play(s)) == pieces(m.SOLVED) and m.play(m.undo(s), m.play(s)) == m.SOLVED
    for big, still in (("R++", "L"), ("D++", "U")):
        after = m.play(big)
        assert all(after[i] == c for i, ((p, _), c) in enumerate(zip(m.KEYS, m.SOLVED)) if still in p)
        assert m.play(" ".join([big] * 5)) == m.SOLVED


def test_what_is_not_a_move():
    for bad in ("x", "M", "R3", "B", "R+", "y++", "U--"):
        with pytest.raises(ValueError):
            m.parse(bad)


def test_the_last_layer():
    """Moves that put a pair in and take it out again leave the rest alone."""
    assert m.below_done(m.play("U")) and not m.below_done(m.play("R"))
    assert m.below_done(m.play("R U R' U R U2' R'"))
