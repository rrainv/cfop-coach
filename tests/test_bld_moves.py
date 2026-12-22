import random
import pytest
from pipeline.bld import CORNER_LOC, EDGE_LOC, bld_cube, memo_for, mismatches
from pipeline.bld_moves import BUFFERS, solve, steps, tables
from pipeline.cross import random_scramble
from pipeline.cube import Cube


@pytest.mark.parametrize("method", ["op", "m2"])
def test_every_letter_has_an_algorithm(method):
    t = tables(method)
    for kind, locs in (("corner", CORNER_LOC), ("edge", EDGE_LOC)):
        own = locs[BUFFERS[method][kind]][0]
        missing = [x for x, loc in locs.items() if loc[0] != own and x not in t[kind]]
        assert not missing, f"{method} {kind}: no algorithm for {missing}"


@pytest.mark.parametrize("method", ["op", "m2"])
@pytest.mark.parametrize("seed", range(60))
def test_executing_the_memo_really_solves_the_cube(method, seed):
    """Apply the actual face turns. Only pieces the memo reports as twisted or flipped in place may remain."""
    scr = random_scramble(random.Random(seed), 25)
    cube = solve(scr, method)
    m = memo_for(bld_cube(scr), buffers=BUFFERS[method])
    state = {(p, n): c for p, n, c in cube.stickers}
    centres = {n: c for (p, n), c in state.items() if p == n}
    want = {(0, 1, 0): "W", (0, -1, 0): "Y", (0, 0, 1): "G", (0, 0, -1): "B", (1, 0, 0): "R", (-1, 0, 0): "O"}
    assert centres == want, f"centres moved: {centres}"
    left = mismatches(state)
    reported = len(m.corner_twists) + len(m.edge_flips)
    assert len(left) == reported, (scr, method, sorted(left), m.corner_twists, m.edge_flips, [s["letter"] for s in steps(m, method)])
