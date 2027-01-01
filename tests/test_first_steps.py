"""The solver for the first steps: every way it gives is played here on the plain simulator, with a check of its own, and its
shortest length is held against a search that tries every sequence of moves."""
import itertools
import random

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import cross, cross_colours, first_steps, roux
from pipeline.cube import Cube, parse_moves

client = TestClient(main.app)
MOVES = [f + t for f in "RUFL" for t in ("", "2", "'")]
AROUND = {"white": "GOBR", "yellow": "GOBR", "green": "YOWR", "blue": "YOWR", "red": "YGWB", "orange": "YGWB"}


def home(cube: Cube, colour: str) -> set:
    """The pieces of the first two layers that are home, each as the set of its colours (this file's own check)."""
    centre = {c: n for p, n, c in cube.stickers if p == n}
    at: dict = {}
    for p, n, c in cube.stickers:
        at.setdefault(p, []).append((c, n))
    return {frozenset(c for c, _ in m) for p, m in at.items() if len(m) > 1 and all(centre[c] == n for c, n in m)}


def crossed(cube, colour):
    down = cross_colours.COLOURS[colour]
    return sum(down in k and len(k) == 2 for k in home(cube, colour)) == 4


def pairs_in(cube, colour) -> set:
    down = cross_colours.COLOURS[colour]
    got = home(cube, colour)
    sides = {k - {down} for k in got if down in k and len(k) == 3}
    return {s for s in sides if s in got}


def names(colour, pairs):
    words = {"Y": "yellow", "W": "white", "G": "green", "B": "blue", "R": "red", "O": "orange"}
    return {frozenset(words[c] for c in p) for p in pairs}


def named(text):
    return frozenset(text.split("-"))


@pytest.fixture(scope="module", autouse=True)
def tables():
    first_steps.warm()


@pytest.mark.parametrize("seed, colour", [(1, "white"), (2, "yellow"), (3, "green"), (4, "orange"), (5, "red"), (6, "blue")])
def test_every_way_works_at_none_one_two_and_three_pairs(seed, colour):
    scramble = cross.random_scramble(random.Random(seed))
    r = client.post("/api/first/pairs", json={"scramble": scramble, "color": colour}).json()
    done = "" if r["crossed"] else r["cross"]["ways"][0]["moves"] + " // cross"
    if not r["crossed"]:
        for w in r["cross"]["ways"]:
            assert crossed(first_steps.start_cube(parse_moves(scramble), parse_moves(w["moves"])), colour), w
    seen = []
    for _ in range(4):
        r = client.post("/api/first/pairs", json={"scramble": scramble, "moves": done, "color": colour}).json()
        now = first_steps.start_cube(parse_moves(scramble), _moves(done))
        assert r["crossed"] and crossed(now, colour)
        inside = pairs_in(now, colour)
        assert {named(n) for n in r["done"]} == names(colour, inside)
        if not r["slots"]:
            break
        seen.append(len(inside))
        assert len(r["slots"]) == 4 - len(inside)
        for slot in r["slots"]:
            assert slot["ways"], slot
            assert slot["length"] == slot["ways"][0]["turns"]
            assert [w["turns"] for w in slot["ways"]] == sorted(w["turns"] for w in slot["ways"])
            for w in slot["ways"]:
                after = now.apply(parse_moves(w["moves"]))
                assert crossed(after, colour), w
                got = names(colour, pairs_in(after, colour))
                assert names(colour, inside) | {named(slot["colours"])} <= got, w
                turns = [m for m in parse_moves(w["moves"]) if m[0] not in "xyz"]
                assert len(turns) == w["turns"] and all(m[0] in "RUFLrld" for m in turns), w
        done += f"\n{r['slots'][0]['ways'][0]['moves']} // {r['slots'][0]['colours']} pair"
    assert seen[0] <= 1 and seen == sorted(seen) and len(seen) >= 2


def _moves(text):
    return [m for line in text.split("\n") for m in parse_moves(line.split("//")[0])]


def brute(cube, colour, slot_name, kept, longest):
    """The fewest turns of R, U, F and L, after a y turn or none, that keep what is in and add the pair. Tries everything."""
    want = kept | {named(slot_name)}

    def goal(c):
        return crossed(c, colour) and want <= names(colour, pairs_in(c, colour))

    for length in range(longest + 1):
        for turn in ("", "y", "y2", "y'"):
            start = cube.apply([turn]) if turn else cube
            stack = [(start, 0, "")]
            while stack:
                c, depth, last = stack.pop()
                if depth == length:
                    if goal(c):
                        return length
                    continue
                for m in MOVES:
                    if m[0] != last:
                        stack.append((c.apply([m]), depth + 1, m[0]))
    return None


EASY = ["R U R'", "F' U' F", "U R U' R'", "L' U' L", "R U2 R'"]


@pytest.mark.parametrize("colour, setups", [("white", (0,)), ("white", (2,)), ("yellow", (3,)), ("green", (1,)), ("red", (4,)), ("blue", (0, 1)), ("orange", (2, 3))])
def test_the_shortest_length_is_the_shortest_there_is(colour, setups):
    turn, _ = first_steps.bottomed(Cube.solved(), colour)
    undone = " ".join(roux.invert(EASY[i]) for i in setups)
    cube = Cube.solved().apply(parse_moves(turn) + parse_moves(undone))
    assert crossed(cube, colour)
    got = first_steps.pair_ways(cube, colour, seconds=30)
    kept = names(colour, pairs_in(cube, colour))
    held = first_steps.bottomed(cube, colour)[1]
    checked = 0
    for slot in got["slots"]:
        if slot["length"] <= 4:
            assert brute(held, colour, slot["colours"], kept, slot["length"]) == slot["length"], slot
        else:
            assert brute(held, colour, slot["colours"], kept, 4) is None, slot
        checked += 1
    assert checked and (len(setups) > 1 or got["slots"][0]["length"] <= 4)


def test_a_search_out_of_time_says_so():
    cube = first_steps.start_cube(parse_moves(cross.random_scramble(random.Random(9))), [])
    cube = cube.apply(parse_moves(first_steps.cross_ways(cube, "white")["ways"][0]["moves"]))
    got = first_steps.pair_ways(cube, "white", seconds=0, stop=lambda: True)
    slot = got["slots"][0]
    assert not slot["complete"] and (slot["length"] is not None or slot["searched"] >= 0)


def test_the_eocross_is_of_the_scramble_and_works_for_any_colour():
    scramble = cross.random_scramble(random.Random(11))
    for colour in ("white", "green"):
        r = client.post("/api/first/eocross", json={"scramble": scramble, "color": colour}).json()
        assert r["ways"]
        for w in r["ways"]:
            after = Cube.solved().apply(["z2", *parse_moves(scramble), *parse_moves(w["moves"])])
            assert crossed(after, colour), w


@pytest.mark.parametrize("colour, left, done", [("white", None, ""), ("yellow", "red", ""), ("white", "red", "M' u R"), ("blue", None, "x y")])
def test_the_roux_blocks_are_built(colour, left, done):
    scramble = cross.random_scramble(random.Random(13))
    r = client.post("/api/first/roux", json={"scramble": scramble, "moves": done, "color": colour, "left": left}).json()
    assert r["first"] and r["second"]
    start = f"z2 {scramble} {done}"
    for w in r["first"]:
        assert w["bottom"] == colour and left in (None, w["left"])
        assert roux.built(roux.play(f"{start} {w['moves']}"), "L"), w
    for w in r["second"]:
        end = roux.play(f"{start} {r['first'][0]['moves']} {w['moves']}")
        assert roux.built(end, "L") and roux.built(end, "R"), w


@pytest.mark.parametrize("url, body", [
    ("pairs", {}), ("pairs", {"scramble": "nonsense"}), ("pairs", {"scramble": "R " * 500}), ("pairs", {"scramble": 7}),
    ("pairs", {"scramble": "R U", "moves": "<b>"}), ("pairs", {"scramble": "R U", "moves": "R " * 2000}),
    ("pairs", {"scramble": "R U", "color": "pink"}), ("eocross", {"scramble": ""}), ("roux", {"scramble": "R", "color": "white", "left": "yellow"}),
    ("roux", {"scramble": "R", "left": "pink"})])
def test_wrong_input_gets_a_plain_sentence(url, body):
    r = client.post(f"/api/first/{url}", json=body)
    assert r.status_code == 422 and r.json()["detail"].endswith((".", "rotations."))


def test_comments_are_read_past():
    r = client.post("/api/first/pairs", json={"scramble": "R U", "moves": "U' R' // cross and all"}).json()
    assert r["turns"] == 2 and r["crossed"] and not r["slots"]


@pytest.mark.parametrize("moves", ["M", "E2 S'", "r u M' f", "x y z"])
def test_slices_wide_turns_and_rotations_in_the_moves_done_are_followed(moves):
    for colour in ("white", "green", "red"):
        body = {"scramble": "R U F2", "moves": moves, "color": colour}
        assert client.post("/api/first/pairs", json=body).status_code == 200, colour
        r = client.post("/api/first/roux", json=body).json()
        assert all(roux.built(roux.play(f"z2 R U F2 {moves} {w['moves']}"), "L") for w in r["first"]) and r["first"]
