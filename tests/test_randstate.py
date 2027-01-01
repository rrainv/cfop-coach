import random
from collections import Counter

import pytest
from pipeline import randstate, two_phase
from pipeline.cube import Cube


def test_random_state_scrambles_reproduce_their_state():
    for _ in range(6):
        r = randstate.random_state_scramble()
        assert randstate.verify(r["scramble"], r["facelets"])
        assert 14 <= r["length"] <= 26 and not Cube.solved().apply(r["scramble"]).is_solved()


def test_pieces_and_stickers_agree_with_the_simulator():
    rng = random.Random(4)
    for _ in range(30):
        text = Cube.solved().apply([rng.choice(two_phase.TOKENS) for _ in range(25)]).facelets()
        assert two_phase.to_facelets(two_phase.from_facelets(text)) == text


def test_every_side_the_search_starts_from_gives_the_same_cube():
    rng = random.Random(5)
    for _ in range(5):
        moves = [rng.choice(two_phase.TOKENS) for _ in range(20)]
        text = Cube.solved().apply(moves).facelets()
        turned = [m.translate(two_phase._ROUND) for m in moves]
        assert two_phase._rounded(text) == Cube.solved().apply(turned).facelets()
        back = two_phase.to_facelets(two_phase._inverse(two_phase.from_facelets(text)))
        assert back == Cube.solved().apply(two_phase.undo(moves)).facelets()


@pytest.mark.parametrize("alg", ["", "R", "U2", "R L", "R U R' U'", "R L F B U D R L", "R2 L2 U2 D2 F2 B2"])
def test_easy_positions(alg):
    text = Cube.solved().apply(alg).facelets()
    moves = two_phase.solve(text)
    assert Cube.solved().apply(alg).apply(moves).is_solved() and (moves == []) == (alg == "")


def test_a_cube_that_cannot_be_solved_is_refused():
    text = list(Cube.solved().facelets())
    text[7], text[19] = text[19], text[7]                                    # one edge flipped
    with pytest.raises(ValueError):
        two_phase.solve("".join(text))


def test_positions_are_random_and_can_be_solved():
    rng, first = random.Random(6), Counter()
    for _ in range(2000):
        cp, co, ep, eo = two_phase.from_facelets(two_phase.random_position("all", rng))
        first[ep[0]] += 1
        first["flipped", eo[11]] += 1
    assert all(110 < first[e] < 230 for e in range(12)) and 900 < first["flipped", 1] < 1100
    for _ in range(50):
        assert two_phase.from_facelets(two_phase.random_position("corners", rng))[2:] == (list(range(12)), [0] * 12)
        assert two_phase.from_facelets(two_phase.random_position("edges", rng))[:2] == (list(range(8)), [0] * 8)


def test_the_tables_are_right():
    """Every move changes a distance by one at most, only the goal is at 0, and every other position has a move that comes closer."""
    t, rng = two_phase.tables(), random.Random(7)
    pairs = [("one", "slice", 495, "twist", 2187, 18, two_phase.HOME * 2187), ("two", "slice", 495, "flip", 2048, 18, two_phase.HOME * 2048),
             ("both", "twist", 2187, "flip", 2048, 18, 0), ("three", "corner", 40320, "mid", 24, 10, 0), ("four", "edge", 40320, "mid", 24, 10, 0)]
    for name, a, na, b, nb, width, goal in pairs:
        d = t[name]
        assert d[goal] == 0 and d.count(0) == 1 and 255 not in d
        for _ in range(3000):
            i, j = rng.randrange(na), rng.randrange(nb)
            near = [d[t[a][i * width + k] * nb + t[b][j * width + k]] - d[i * nb + j] for k in range(width)]
            assert all(abs(x) <= 1 for x in near) and (-1 in near or i * nb + j == goal)


def test_old_tables_are_removed_but_nothing_else(tmp_path):
    old = tmp_path / "twophase"
    old.mkdir()
    (old / "co_rep").write_text("x")
    (old / "mine.txt").write_text("x")
    assert not randstate.tidy(tmp_path) and (old / "co_rep").exists()
    (old / "mine.txt").unlink()
    assert randstate.tidy(tmp_path) and not old.exists() and tmp_path.exists() and not randstate.tidy(tmp_path)


def test_a_blindfolded_scramble_ends_with_wide_turns_that_hold_the_cube_in_any_way():
    from pipeline import nxn
    held = {nxn.play(" ".join(filter(None, h)), 3)[4::9] for h in randstate.HOLDS}
    assert len(held) == len(randstate.HOLDS) == 24
    axis = lambda m: "URFDLB".index(m[0]) % 3
    for seed in range(16):
        for text in (randstate.blind_scramble(random.Random(seed)), randstate.hold_at_random("R U F' L2 D B R L' U D'", random.Random(seed))):
            moves = text.split()
            wide = [m for m in moves if "w" in m]
            assert moves[len(moves) - len(wide):] == wide and len(wide) <= 2
            assert not wide or len(wide) == len(moves) or axis(moves[-len(wide) - 1]) != axis(wide[0]), text


@pytest.mark.parametrize("avoid", [0, 1, 2])
def test_the_first_move_can_be_kept_off_two_sides(avoid):
    for seed in range(4):
        text = two_phase.random_position(rng=random.Random(seed))
        moves = two_phase.solve(text, avoid=avoid)
        assert "URFDLB".index(moves[0][0]) % 3 != avoid
        assert randstate.verify(" ".join(two_phase.undo(moves)), text)
