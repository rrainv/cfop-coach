"""The simulator for cubes of any size, held against the ones for the 2x2 and the 3x3, and against itself."""
import random

import pytest

from pipeline import nxn, two
from pipeline.cube import Cube

SIZES = (4, 5, 6, 7)


def _algs(n, count, rng):
    kinds = [s + w + k for s in "RLUDFB" for w in ("", "w") for k in ("", "'", "2")] + [m + k for m in "MESxyz" for k in ("", "'", "2")]
    kinds += [f"{d}{s}{k}" for d in range(2, n // 2 + 1) for s in "RLUDFB" for k in ("", "'", "2")] + [f"3{s}w{k}" for s in "RLUDFB" for k in ("", "'", "2") if n > 4]
    return [" ".join(rng.choices(kinds, k=25)) for _ in range(count)]


def _looks(cube):
    """A 3x3 as a string, side by side: only which stickers have the same colour counts."""
    at = {(tuple(p), tuple(n)): c for p, n, c in cube.stickers}
    unit = max(abs(x) for p, _ in at for x in p)
    return [at[tuple(x * unit // 2 for x in p), n] for p, n in nxn.places(3)]


def test_a_3x3_turns_like_the_simulator_of_the_3x3():
    kinds = [f + m for f in "RLUDFBMESxyzrludfb" for m in ("", "2", "'")]
    for alg in kinds + [" ".join(random.Random(i).choices(kinds, k=20)) for i in range(40)]:
        assert _looks(Cube.solved().apply(alg)) == list(nxn.play(alg, 3)), alg


@pytest.mark.parametrize("n", SIZES)
def test_back_and_forth(n):
    rng = random.Random(n)
    for alg in _algs(n, 25, rng):
        s = nxn.play(alg, n)
        assert sorted(s) == sorted(nxn.solved(n)) and nxn.is_solved(nxn.play(nxn.invert(alg, n), n, s)), alg


@pytest.mark.parametrize("n", SIZES)
def test_layers_add_up(n):
    whole = " ".join(f"{d}R" if d > 1 else "R" for d in range(1, n + 1))
    s = nxn.play(_algs(n, 1, random.Random(1))[0], n)
    assert nxn.play(whole, n, s) == nxn.play("x", n, s)
    assert nxn.play("Rw", n, s) == nxn.play("R 2R", n, s) and nxn.play("3Rw", n, s) == nxn.play("R 2R 3R", n, s)
    assert nxn.play("r", n, s) == nxn.play("Rw", n, s)


def test_what_cannot_be_read_is_refused():
    for text in ("Q", "R4", "8R", "Rw3w", "hello"):
        with pytest.raises(nxn.Problem):
            nxn.play(text, 4)


@pytest.mark.parametrize("n", SIZES)
def test_scrambles_are_as_long_as_in_competitions(n):
    rng = random.Random(2)
    for _ in range(20):
        t = nxn.scramble(n, rng).split()
        assert len(t) == {4: 40, 5: 60, 6: 80, 7: 100}[n] and all(a.strip("'2") != b.strip("'2") for a, b in zip(t, t[1:]))


def test_an_odd_number_of_quarter_turns_is_the_oll_parity():
    """What the lesson about parity says: outer turns keep the wings even, one inner quarter turn makes them odd."""
    ident = "".join(chr(256 + i) for i in range(96))
    wings = {i for g in nxn.edge_groups(4) for i in _flat(g)}
    def odd(alg):
        to = [ord(c) - 256 for c in nxn.play(alg, 4, ident)]
        firsts = _one_each(4)
        spot = {i: k for k, i in enumerate(firsts)}; mate = _mates(4)
        perm = [spot[to[i]] if to[i] in spot else spot[mate[to[i]]] for i in firsts]
        seen, swaps = set(), 0
        for i in range(24):
            j = i
            while j not in seen:
                seen.add(j); j = perm[j]; swaps += j not in seen
        return swaps % 2
    assert wings and not any(odd(m) for m in "RLUDFB") and all(odd(m) for m in ("2R", "Rw", "Uw'")) and not odd("3Rw")
    assert odd("Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'") and not odd("2R2 U2 2R2 Uw2 2R2 Uw2")


def _flat(x):
    return [x] if isinstance(x, int) else [i for y in x for i in _flat(y)]


def _mates(n):
    by = {}
    for i, (p, _) in enumerate(nxn.places(n)):
        by.setdefault(p, []).append(i)
    return {a: b for v in by.values() if len(v) == 2 for a, b in (v, v[::-1])}


def _one_each(n):
    m = _mates(n)
    return [i for i in m if i < m[i]]


def test_the_2x2_agrees():
    for i in range(20):
        alg = " ".join(random.Random(i).choices([a + b for a in "RUFLDB" for b in ("", "'", "2")], k=12))
        assert nxn.play(alg, 2) == "".join(two.net(alg)[f] for f in "URFDLB"), alg
