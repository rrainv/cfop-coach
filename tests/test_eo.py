"""Bad edges, EOLine, EOCross and the inspection planner: the taught rule and every move shown are tried on the cube."""
import os, random, tempfile
from itertools import product

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import cross, eo, openings
from pipeline.cube import Cube

c = TestClient(main.app)
KEPT = [f + m for f in "RLUD" for m in ("", "2", "'")] + ["F2", "B2"]          # turns that never turn an edge over


def edges(cube):
    """Every edge as {place: {facing: colour}}."""
    at = {}
    for p, n, colour in cube.stickers:
        if sum(map(abs, p)) == 2:
            at.setdefault(p, {})[n] = colour
    return at


def first_and_other(place, stickers):
    """The words of the lesson: top and bottom layers read the sticker facing up or down, the middle layer front or back."""
    key = (0, place[1], 0) if place[1] else (0, 0, place[2])
    return stickers[key], next(colour for n, colour in stickers.items() if n != key)


@pytest.mark.parametrize("held", ["", "z2"])                     # yellow on top, and white on top
def test_the_taught_rule_matches_the_simulator_for_every_edge_in_every_place(held):
    """Would catch a wrong rule, a wrong reading face or a wrong colour set, in either hold."""
    solved = Cube.solved().apply(held) if held else Cube.solved()
    seen = 0
    for place in edges(solved):
        piece = Cube([s for s in solved.stickers if s[0] == place])
        key = lambda cube: frozenset(cube.stickers)

        def reach(moves):
            found, front = {key(piece): piece}, [piece]
            while front:
                new = {key(n): n for x in front for m in moves for n in [x.apply(m)] if key(n) not in found}
                found.update(new)
                front = list(new.values())
            return found

        good, every = reach(KEPT), reach(cross.MOVES)             # good: everywhere the kept turns can take it
        assert (len(good), len(every)) == (12, 24)
        for k, cube in every.items():
            (p, stickers), = edges(cube).items()
            assert eo.is_bad(*first_and_other(p, stickers)) == (k not in good)
            for m in cross.MOVES:                                 # only a quarter turn of F or B, on an edge it moves, changes it
                turned = cube.apply(m)
                (q, after), = edges(turned).items()
                changed = eo.is_bad(*first_and_other(p, stickers)) != eo.is_bad(*first_and_other(q, after))
                assert changed == (m in ("F", "F'", "B", "B'") and q != p)
            seen += 1
    assert seen == 12 * 24


def test_bad_edges_come_in_an_even_number_and_the_marks_are_on_their_stickers():
    rng = random.Random(3)
    for _ in range(40):
        scramble, color = cross.random_scramble(rng), rng.choice(["white", "yellow"])
        cube = eo.held(scramble, color)
        places = eo.bad_places(cube)
        assert len(places) % 2 == 0
        net, squares = cube.net(), eo.squares(places)
        assert len(squares) == len(set(squares)) == 2 * len(places)
        for i, place in enumerate(places):
            a, b = squares[2 * i:2 * i + 2]
            assert {net[a[0]][int(a[1])], net[b[0]][int(b[1])]} == set(edges(cube)[eo._PLACES[place]].values())


def test_the_hold_puts_the_cross_colour_at_the_bottom_with_green_in_front():
    for color, down in (("white", "W"), ("yellow", "Y")):
        net = eo.held("", color).net()
        assert (net["D"][4], net["F"][4]) == (down, "G")


def shorter(cube, kind, length):
    """True when some sequence of fewer than ``length`` moves does the step, by trying them all."""
    return any(eo.done(cube.apply(list(seq)), kind)["done"] for n in range(length) for seq in product(cross.MOVES, repeat=n))


def test_the_shortest_answers_do_the_step_and_nothing_shorter_does():
    """Would catch a wrong table, a cut that is too strong and a solution in the wrong hold."""
    rng = random.Random(8)
    for i in range(12):
        cube = eo.held(cross.random_scramble(rng), rng.choice(["white", "yellow"]))
        line, full = eo.solve_line(cube), eo.solve_cross(cube)
        assert line["solutions"] and full["solutions"] and line["length"] <= full["length"]
        for kind, r in (("line", line), ("cross", full)):
            for s in r["solutions"]:
                assert len(s.split()) == r["length"] and eo.done(cube.apply(s), kind)["done"]
    for i in range(6):
        short = " ".join(rng.choice(cross.MOVES) for _ in range(5))
        cube = eo.held(short, "yellow")                            # yellow cross: the scramble's own frame
        for kind, solve in (("line", eo.solve_line), ("cross", eo.solve_cross)):
            r = solve(cube)
            assert r["length"] <= 5 and not shorter(cube, kind, min(r["length"], 4))


def test_the_cross_search_gives_up_at_the_time_limit():
    cube = eo.held("R U F D L B R2 U' F' D2 L' B2 R' F U", "white")
    r = eo.solve_cross(cube, seconds=-1)
    assert r == {"length": None, "solutions": []}


def test_every_move_in_the_lesson_shows_what_it_says():
    """Would catch a lesson step whose cube has another number of bad edges than the text."""
    shown = [s for s in openings.LESSON if "alg" in s]
    assert len(shown) >= 4
    for s in shown:
        start = Cube.solved().apply(s["setup"])
        assert [len(eo.bad_places(start)), len(eo.bad_places(start.apply(s["alg"])))] == s["bad"], s["t"]
    assert Cube.solved().apply(f"{shown[0]['setup']} {shown[0]['alg']}").is_solved()      # "they solve it"
    for s in openings.LESSON:
        assert "—" not in s["t"] + s["p"] and "–" not in s["t"] + s["p"]


@pytest.mark.parametrize("color", ["white", "yellow"])
def test_the_inspection_task_tells_where_the_two_pieces_really_end_up(color):
    rng = random.Random(5)
    for n in (3, 5, 7):
        t = openings.inspection(rng, color, n)
        start = Cube.solved().apply(t["setup"])                     # what the player shows
        assert start.net() == t["net"]
        end = start.apply(t["solution"])
        assert len(t["solution"].split()) == n == cross.cross_length(
            t["scramble"] if color == "yellow" else " ".join({"U": "D", "D": "U", "R": "L", "L": "R"}.get(m[0], m[0]) + m[1:] for m in t["scramble"].split()))
        down = end.net()["D"]
        assert [down[i] for i in (1, 3, 4, 5, 7)] == [t["down"]] * 5
        assert t["down"] not in t["edge"]["colours"]
        for piece in (t["corner"], t["edge"]):
            for cube, key in ((start, "from"), (end, "at")):
                assert openings.place_name(next(p for k, p in openings._pieces(cube).items() if sorted(k) == sorted(piece["colours"]))) == piece[key]
        assert t["corner"]["at"] in t["corners"] and t["edge"]["at"] in t["edges"]


def test_the_addresses():
    """Would catch a lost router, moves that are not face turns getting through, and a count that is wrong."""
    t = c.get("/api/eo/task?color=white").json()
    assert t["bad"] % 2 == 0 and len(t["squares"]) == 2 * t["bad"]
    best = c.get("/api/eo/solve", params={"scramble": t["scramble"], "color": "white", "kind": "line"}).json()
    body = {"scramble": t["scramble"], "color": "white", "kind": "line", "moves": best["solutions"][0]}
    r = c.post("/api/eo/check", json=body).json()
    assert (r["done"], r["moves"], r["bad"]) == (True, best["length"], 0)
    r = c.post("/api/eo/check", json={**body, "moves": ""}).json()
    assert r["done"] is False and r["bad"] == t["bad"] and r["moves"] == 0
    for bad in ("x R", "r U", "M2", "<b>", "R U " * 300):
        assert c.post("/api/eo/check", json={**body, "moves": bad}).status_code == 422
    assert c.get("/api/eo/task?color=red").status_code == 422
    assert c.get("/api/inspect/task?n=9").status_code == 422
    assert c.get("/api/inspect/task?color=yellow&n=4").json()["length"] == 4
    assert len(c.get("/api/eo/lesson").json()) == len(openings.LESSON)
