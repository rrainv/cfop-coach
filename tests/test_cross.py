import pytest
from pipeline.cube import Cube
from pipeline.cross import cross_length, cross_solutions, easy_cross, _table


def test_table_size_and_depth():
    t = _table()
    reachable = [d for d in t if d != 255]
    assert len(reachable) == 190080 and max(reachable) == 8


def test_known_lengths():
    assert cross_length("R") == 1 and cross_length("R U") == 1 and cross_length("R D") == 2 and cross_length("U") == 0
    assert cross_length("R2 D' F") <= 3


@pytest.mark.parametrize("n", [3, 4, 5, 6, 7, 8])
def test_easy_cross_exact_and_solutions_verify(n):
    r = easy_cross(n, seed=n)
    assert cross_length(r["scramble"]) == n
    assert r["solutions"]
    for sol in r["solutions"]:
        assert len(sol.split()) == n
        c = Cube.solved().apply(r["scramble"]).apply(sol)
        # cross solved: the four D-edges are in place with white down
        m = {(p, nn): col for p, nn, col in c.stickers}
        for pos in [(0, -1, 1), (1, -1, 0), (0, -1, -1), (-1, -1, 0)]:
            assert m[(pos, (0, -1, 0))] == "W"
        for pos, nrm, col in [((0, -1, 1), (0, 0, 1), "G"), ((1, -1, 0), (1, 0, 0), "O"),
                              ((0, -1, -1), (0, 0, -1), "B"), ((-1, -1, 0), (-1, 0, 0), "R")]:
            assert m[(pos, nrm)] == col


def test_yellow_cross():
    r = easy_cross(4, face="U", seed=1)
    c = Cube.solved().apply(r["scramble"]).apply(r["solutions"][0])
    m = {(p, n): col for p, n, col in c.stickers}
    assert all(m[(pos, (0, 1, 0))] == "Y" for pos in [(0, 1, 1), (1, 1, 0), (0, 1, -1), (-1, 1, 0)])


def test_rejects_wide_moves():
    with pytest.raises(ValueError):
        cross_length("r U")
