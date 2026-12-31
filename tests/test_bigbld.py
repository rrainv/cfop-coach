"""Orbits, letters, tracing, holds and scrambles of 4x4 and 5x5 blindfolded."""
import random
from pathlib import Path

import pytest

from pipeline import bigbld as bb, nxn


def test_every_orbit_has_24_places_and_they_fill_the_cube():
    for n, orbits in bb.ORBITS.items():
        seen = []
        for o in orbits:
            at = bb.index(o, n)
            assert list(at) == list(bb.ALPHA) and len(set(at.values())) == 24
            pieces = {bb.piece(o, n, x) for x in at}
            assert len(pieces) == {"corner": 8, "midge": 12}.get(o, 24)
            seen += [i for p in pieces for i in p]
        fixed = 6 if n % 2 else 0
        assert len(seen) == len(set(seen)) == 6 * n * n - fixed
        assert sum(bb.orbit_of(i, n) == "fixed" for i in range(6 * n * n)) == fixed


def test_a_letter_stays_a_letter_of_its_orbit_under_any_turn():
    for n, orbits in bb.ORBITS.items():
        for o in orbits:
            lettered = set(bb.index(o, n).values())
            for side in "URFDLB":
                for m in (side, "2" + side):
                    table = nxn.move(n, m)
                    assert {table[i] for i in lettered} == lettered


def test_default_buffers_are_where_the_plan_says():
    cube = {0: "U", 1: "R", 2: "F", 3: "D", 4: "L", 5: "B"}

    def sides(orbit, n):
        return "".join(cube[i // (n * n)] for i in bb.stickers(orbit, n)[bb.BUFFERS[orbit]])

    assert sides("wing", 5) == "FD" and sides("corner", 5)[0] == "L" and sides("midge", 5) == "UR"
    assert bb.index("wing", 5)["C"] == 4 * 5 + 3                 # the U sticker of UFr
    assert bb.index("x", 5)["C"] == 3 * 5 + 3 and bb.index("t", 5)["C"] == 3 * 5 + 2


@pytest.mark.parametrize("n", [4, 5])
def test_random_scrambles_trace_and_replay_to_solved(n):
    rng = random.Random(n)
    want = bb.target(n)
    parities = set()
    for _ in range(200):
        state = bb.held(bb.scramble(n, rng), n)
        m = bb.memo_all(state, n, want)
        parities.add((m["parity"]["wing"], m["parity"]["corner"]))
        for o in bb.ORBITS[n]:
            start = state
            if o == "wing" and n == 5 and m["parity"]["midge"]:
                start = bb.edge_swap_wings(state, "B", m["midge"]["letters"][-1])
            letters = m[o]["letters"]
            assert bb.trace(start, n, o, letters, want)["wrong"] is None
            end = bb.replay(start, n, o, letters)
            left = [x for x, s in bb.stickers(o, n).items() if any(end[i] != want[i] for i in s)]
            # only pieces turned in their own place are left, the buffer among them
            allowed = {bb.piece(o, n, x) for x in [*m[o]["turned"], bb.BUFFERS[o]]} if o in ("corner", "midge") else set()
            assert {bb.piece(o, n, x) for x in left} <= allowed, (o, left)
            for x in left:
                assert sorted(end[i] for i in bb.stickers(o, n)[x]) == sorted(want[i] for i in bb.stickers(o, n)[x])
            if o in bb.CENTRES:
                assert len(letters) % 2 == 0
        if n == 5:
            assert m["parity"]["corner"] == m["parity"]["midge"]
    assert parities == {(a, b) for a in (False, True) for b in (False, True)}


def test_centre_tracing_takes_any_free_spot_of_the_colour_and_no_other():
    rng = random.Random(7)
    want = bb.target(5)
    for _ in range(20):
        state = bb.held(bb.scramble(5, rng), 5)
        for o in bb.CENTRES:
            # choose at random among the letters that are called right: every such order must solve the orbit
            done, now = [], state
            while True:
                step = bb.trace(state, 5, o, done, want)
                assert step["wrong"] is None
                if step["state"] == "done":
                    break
                nexts = step["next"]
                wrong = next(x for x in bb.ALPHA if x not in nexts)
                assert bb.trace(state, 5, o, done + [wrong], want)["wrong"] == len(done)
                done.append(rng.choice(nexts))
                assert len(done) < 80
            end = bb.replay(now, 5, o, done)
            assert all(end[i] == want[i] for i in bb.index(o, 5).values())


def test_holds_count_the_unsolved_centres_of_all_24():
    rng = random.Random(1)
    want = bb.target(4)
    state = bb.held(bb.scramble(4, rng), 4)
    rows = bb.holds(state, 4, want)
    assert len(rows) == 24
    for row in rows:
        turned = nxn.play(row["turn"], 4, state)
        assert row["unsolved"] == sum(turned[i] != want[i] for i in bb.index("x", 4).values())


def test_the_5x5_is_held_by_its_fixed_centres_and_scrambles_turn_the_cube():
    rng = random.Random(2)
    want = bb.target(5)
    turns = set()
    for _ in range(30):
        text = bb.scramble(5, rng)
        assert bb.held(text, 5)[12::25] == want[12::25]
        turns.add(text.split()[-1][0] in "xyz")
    assert True in turns
    assert want[2 * 25 + 12] == "G" and want[12] == "W"


@pytest.mark.parametrize("n", [4, 5])
def test_the_hold_of_a_scramble_is_the_picture_the_timer_shows(n):
    """web/tools.js pictureN: white on top and green in front (z2), then the scramble."""
    assert "'z2 '}${cur.scramble}" in (Path(__file__).parents[1] / "web" / "tools.js").read_text(encoding="utf-8")
    rng = random.Random(5)
    for _ in range(20):
        text = nxn.scramble(n, rng)
        assert bb.held(text, n) == nxn.play(f"z2 {text}", n)
        # with the random turn at the end the 5x5 is turned back by its middles; the 4x4 stays as the picture shows it
        turned = bb.scramble(n, rng)
        shown = nxn.play(f"z2 {turned}", n)
        held = bb.held(turned, n)
        assert held == shown if n == 4 else held in {nxn.play(r, n, shown) for r in nxn.rotations()}


@pytest.mark.parametrize("n", [4, 5])
def test_a_scramble_solved_by_its_inverse_is_solved_in_that_hold(n):
    rng = random.Random(6)
    for top, front in (("W", "G"), ("Y", "R"), ("G", "O")):
        text = bb.scramble(n, rng)
        assert bb.held(f"{text} {nxn.invert(text, n)}", n, top, front) == bb.target(n, top, front)
