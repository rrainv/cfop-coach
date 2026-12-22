import random
import pytest
from pipeline.bld import CORNER_LOC, EDGE_LOC, LETTER, bld_cube, execute, memo_for, mismatches
from pipeline.cross import random_scramble
from pipeline.cube import Cube


def test_speffz_layout_is_the_standard_one():
    assert CORNER_LOC["A"][0] == (-1, 1, -1) and CORNER_LOC["C"][0] == (1, 1, 1)          # UBL, UFR
    assert EDGE_LOC["A"][0] == (0, 1, -1) and EDGE_LOC["C"][0] == (0, 1, 1)               # UB, UF
    assert EDGE_LOC["E"][0] == (-1, 1, 0) and EDGE_LOC["N"][0] == (1, 0, -1)              # LU, RB
    assert len(LETTER["corner"]) == 24 and len(LETTER["edge"]) == 24
    # each cubie has 3 (corner) / 2 (edge) distinct letters
    assert len({p for p, n in CORNER_LOC.values()}) == 8 and len({p for p, n in EDGE_LOC.values()}) == 12


def test_solved_cube_has_empty_memo():
    m = memo_for(bld_cube(""))
    assert m.corners == [] and m.edges == [] and not m.parity and not m.corner_twists and not m.edge_flips


def test_known_single_edge_swap_memo():
    # T-perm swaps UR and UL (and corners UFR/UBR)
    m = memo_for(bld_cube("R U R' U' R' F R2 U' R' U' R U R' F'"))
    # corners: UFR<->UBR swap = 1 letter (buffer cycle); edges: UR<->UL = B D B (non-buffer cycle)
    assert m.corners == ["B"] and m.edges == ["B", "D", "B"] and m.parity is True


@pytest.mark.parametrize("method", ["op", "m2", "3style"])
@pytest.mark.parametrize("seed", range(60))
def test_memo_executes_to_solved_up_to_reported_twists(seed, method):
    rng = random.Random(seed)
    scr = random_scramble(rng, 25)
    if seed % 3 == 0:
        scr = rng.choice(["x", "y2", "z'", "x y"]) + " " + scr       # BLD scrambles may start with an orientation
    cube = bld_cube(scr)
    m = memo_for(cube, method=method)
    left = mismatches(execute(cube, m, method=method))
    reported = set()
    for t in m.corner_twists:
        reported.add("c" + t["cubie"])
    for f in m.edge_flips:
        reported.add("e" + f["cubie"])
    # every leftover cubie must be a reported in-place twist/flip; nothing else may remain
    assert len(left) == len(m.corner_twists) + len(m.edge_flips), (scr, left, m)
    st = execute(cube, m, method=method)
    from pipeline.bld import _solved_maps
    col, _ = _solved_maps("W", "G")
    for p in left:      # whatever is left must be a piece sitting in its own slot
        assert {c for (pp, n), c in st.items() if pp == p} == {c for (pp, n), c in col.items() if pp == p}
    assert m.parity == (len(m.corners) % 2 == 1) == (len(m.edges) % 2 == 1)


def test_leftovers_are_in_place_pieces():
    """Reported twists/flips must be pieces that sit in their own slot (only orientation wrong)."""
    from pipeline.bld import _solved_maps
    col, _ = _solved_maps("W", "G")
    seen = 0
    for seed in range(60):
        rng = random.Random(1000 + seed)
        cube = bld_cube(random_scramble(rng, 25))
        m = memo_for(cube)
        st = execute(cube, m)
        for p in mismatches(st):
            have = {c for (pp, n), c in st.items() if pp == p}
            want = {c for (pp, n), c in col.items() if pp == p}
            assert have == want, "a piece is in the wrong slot after executing the memo"
            seen += 1
    assert seen > 10      # the sample really contains twisted/flipped pieces


@pytest.mark.parametrize("letter", list("ABCDEFGHIJKLMNOPQRSTUVWX"))
def test_every_letter_works_as_a_buffer(letter):
    """Customisable buffers: any of the 24 sticker locations, for corners and for edges, replays to solved."""
    from pipeline.bld import _solved_maps
    col, _ = _solved_maps("W", "G")
    for seed in range(4):
        cube = bld_cube(random_scramble(random.Random(seed * 31 + ord(letter)), 25))
        b = {"corner": letter, "edge": letter}
        m = memo_for(cube, buffers=b)
        st = execute(cube, m, buffers=b)
        for p in mismatches(st):
            assert {c for (pp, n), c in st.items() if pp == p} == {c for (pp, n), c in col.items() if pp == p}


def test_scheme_validation_and_translation():
    from pipeline.bld import Scheme
    with pytest.raises(ValueError):
        Scheme("AAAAAAAAAAAAAAAAAAAAAAAA")
    s = Scheme("BADCEFGHIJKLMNOPQRSTUVWX")
    assert s.to_user("corner", ["A", "B", "Z"][:2]) == ["B", "A"] and s.to_speffz("corner", "B") == "A"


def test_every_way_of_holding_the_cube_works():
    from pipeline.bld import oriented
    opposite = dict(zip("WYGBRO", "YWBGOR"))
    holds = [(t, f) for t in "WYGBRO" for f in "WYGBRO" if f not in (t, opposite[t])]
    assert len(holds) == 24
    for top, front in holds:
        c = oriented(Cube.solved(), top, front)
        assert {p: col for p, n, col in c.stickers if p == n}[(0, 1, 0)] == top
