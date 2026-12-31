"""The two Pyraminx example solves: every step, every bad habit and every claim is played on the simulator."""
from pathlib import Path
import re

import pytest

from pipeline import pyra
from pipeline import pyra_cases as pc
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)


@pytest.fixture(scope="module")
def solves():
    return node("const m = await import(web + '/example-pyra.js'); console.log(JSON.stringify(m.SOLVES))", None)


def piece(moves, colours):
    """Where the piece with these colours is: (its name, {side: colour})."""
    s = pyra.play(moves)
    for name in pyra.EDGES:
        shown = {pyra._F[n]: s[p, n] for p, n in pyra.SLOTS[name]}
        if sorted(shown.values()) == sorted(colours):
            return name, shown
    raise AssertionError(colours)


def home(moves):
    """The bottom edges that are home, however the whole puzzle is turned."""
    s = pyra.play(moves)
    turned = next(y for y in pc.WHOLE if pyra.play(y)[pyra.AT["L"], pyra._N["F"]] == s[pyra.AT["L"], pyra._N["F"]])
    want = pyra.play(turned)
    return {e for e in ("LR", "LB", "RB") if all(s[k] == want[k] for k in pyra.SLOTS[e])}


def down(moves, corner):
    s = pyra.play(moves)
    return any(n == pyra._N["D"] and s[p, n] == "Y" for p, n in pyra.SLOTS[corner])


def tips_on(moves):
    return pyra._read(pyra.play(moves))[2] == [0, 0, 0, 0]


def bars(moves):
    """The sides on which the edge left or right of the top corner has its colour."""
    n = pyra.net(moves)
    return {f: "left" if n[f][1] == n[f][2] else "right" for f in "FLR" if n[f][2] in (n[f][1], n[f][3])}


def solved(moves):
    return pyra.solved(pyra.play(moves))


def cancelled(alg):
    """The alg with neighbouring turns of the same thing merged."""
    out = []
    for m in alg.split():
        by = 2 if m.endswith("'") else 1
        if out and out[-1][0] == m[0]:
            by = (out.pop()[1] + by) % 3
        if by:
            out.append((m[0], by))
    return [m for m, _ in out]


def cost(alg):
    return sum(m != "y" for m in cancelled(alg))


def test_the_shape_is_what_the_page_expects(solves):
    assert [s["id"] for s in solves] == ["exp-stuck", "exp-v"] and all(s["event"] == "pyra" for s in solves)
    for s in solves:
        assert set(s) == {"id", "event", "title", "about", "rule", "scramble", "steps"}
        assert "yellow at the bottom and green in front" in (Path(__file__).parent.parent / "web" / "event-examples.js").read_text("utf-8")   # the page says how to hold it
        so = s["scramble"]
        for x in s["steps"]:
            assert set(x) - {"habit"} == {"t", "alg", "p", "setup"} and x["setup"] == so
            so += " " + x["alg"]
        habits = [(i, x["habit"]) for i, x in enumerate(s["steps"]) if "habit" in x]
        assert habits and all(set(h) == {"p", "alg", "over"} and 0 < h["over"] <= len(s["steps"]) - i for i, h in habits)


def test_every_solve_ends_solved_with_its_tips(solves):
    for s in solves:
        end = " ".join([s["scramble"], *(x["alg"] for x in s["steps"])])
        assert solved(end) and tips_on(end), s["id"]
        assert not solved(s["scramble"]) and not tips_on(s["scramble"])


def test_the_first_solve_does_what_it_says(solves):
    s = solves[0]
    tips, corners, red, blue, last = s["steps"]
    # the left and the back tip are off, the other two are right
    assert [bool(t) for t in pyra._read(pyra.play(s["scramble"]))[2]] == [False, True, False, True]   # U, L, R, B
    assert tips_on(corners["setup"])
    # one turn for each of the three lower corners
    assert [m[0] for m in corners["alg"].split()] == ["L", "R", "B"]
    assert not any(down(corners["setup"], c) for c in "LRB") and all(down(red["setup"], c) for c in "LRB")
    assert piece(red["setup"], "GY") == ("LR", {"F": "G", "D": "Y"}) and home(red["setup"]) == {"LR"}
    # red in front: the blue edge is stuck there, the red one is ready at the top right
    turned = red["setup"] + " y'"
    assert pyra.net(turned)["F"][4] == "R" and red["alg"] == "y' L' U L"
    assert piece(turned, "BY") == ("LR", {"F": "Y", "D": "B"})
    assert piece(turned, "RY") == ("UR", {"F": "R", "R": "Y"})
    assert piece(blue["setup"], "RY") == ("LR", {"F": "R", "D": "Y"}) and piece(blue["setup"], "BY")[0].startswith("U")
    assert ("U", "") not in pyra.done(pyra.net(blue["setup"]), "layer")
    turned = blue["setup"] + " y'"
    assert pyra.net(turned)["F"][4] == "B" and blue["alg"] == "y' R U' R'"
    assert piece(turned, "BY") == ("UL", {"F": "B", "L": "Y"})
    assert ("U", "") in pyra.done(pyra.net(last["setup"]), "layer")
    assert bars(last["setup"]) == {"F": "left", "L": "left"}
    held = last["setup"] + " y'"
    assert set(bars(held)) == {"F", "R"} and pyra.net(held)["F"][4] == "G"
    assert [c["case"] for c in pc.which(pyra.net(last["setup"])) if c["corner"] == "U"] == ["l3e-lefty-bars"]
    assert last["alg"] == "y' R' U' L' U L R U" and not solved(f"{held} R' U' L' U L R") and solved(f"{held} R' U' L' U L R U")


def test_the_second_solve_does_what_it_says(solves):
    s = solves[1]
    tips, v, last = s["steps"]
    assert [bool(t) for t in pyra._read(pyra.play(s["scramble"]))[2]] == [True, True, False, False]
    assert tips_on(v["setup"])
    assert ("U", "LR") not in pyra.done(pyra.net(v["setup"]), "v") and ("U", "LR") in pyra.done(pyra.net(last["setup"]), "v")
    assert ("U", "") not in pyra.done(pyra.net(last["setup"]), "layer")
    assert piece(v["setup"], "GY")[0] == "UL" and piece(last["setup"], "GY") == ("UR", {"F": "Y", "R": "G"})
    assert home(last["setup"]) == {"LB", "RB"} and all(down(last["setup"], c) for c in "LRB")
    n = pyra.net(last["setup"])
    assert n["F"][3] == "Y" and n["F"][1] == n["F"][2] == "R" and n["F"][6] == "B" and n["R"][3] == n["R"][2] == "G"
    assert [c["case"] for c in pc.which(n) if c["corner"] == "U"] == ["l4e-sledge"] and pc.by_id()["l4e-sledge"]["name"] == "Sledge"
    alg = last["alg"].split()
    assert " ".join(alg[:-1]) == pc.by_id()["l4e-sledge"]["algs"][0]["alg"] and alg[-1] == "U" and "U" not in alg[:-1]
    assert not solved(f"{last['setup']} {' '.join(alg[:-1])}")


def test_the_habit_gets_to_the_same_place_and_costs_more(solves):
    first, second = solves
    # taking the stuck edge out first: no edge comes home, the layer is finished all the same
    x, h = first["steps"][2], first["steps"][2]["habit"]
    out = f"{x['setup']} y' R U' R'"
    assert h["alg"].startswith("y' R U' R' ") and len(home(out)) == len(home(x["setup"])) == 1 and piece(out, "BY")[0] != "LR"
    good_end = first["steps"][2 + h["over"]]["setup"]
    bad_end = f"{x['setup']} {h['alg']}"
    assert home(bad_end) == home(good_end) == {"LR", "LB", "RB"} and all(down(bad_end, c) for c in "LRB")
    # the habit is not paid back later: both ways are left with the same case, so the last step is still to do
    for end in (good_end, bad_end):
        assert [c["case"] for c in pc.which(pyra.net(end)) if c["corner"] == "U"] == ["l3e-lefty-bars"], end
    # finishing the layer first: the layer, then an alg of the app for the last three edges, and solved
    x, h = second["steps"][2], second["steps"][2]["habit"]
    layer = f"{x['setup']} U R U' R'"
    assert h["alg"].startswith("U R U' R' ") and ("U", "") in pyra.done(pyra.net(layer), "layer") and not solved(layer)
    assert [c["case"] for c in pc.which(pyra.net(layer)) if c["corner"] == "U"] == ["l3e-lefty-bars"]
    assert h["alg"][len("U R U' R' "):-len(" U")] in [a["alg"] for a in pc.by_id()["l3e-lefty-bars"]["algs"]]
    assert solved(f"{x['setup']} {h['alg']}")
    for s in solves:
        for i, x in enumerate(s["steps"]):
            if h := x.get("habit"):
                good = " ".join(y["alg"] for y in s["steps"][i:i + h["over"]])
                assert cost(h["alg"]) > cost(good), (s["id"], x["t"])


def test_no_layer_is_turned_twice_in_a_row(solves):
    for s in solves:
        ways = [[x["alg"] for x in s["steps"]]]
        ways += [[*(y["alg"] for y in s["steps"][:i]), x["habit"]["alg"]] for i, x in enumerate(s["steps"]) if "habit" in x]
        for way in ways:
            m = [t[0] for t in " ".join(way).split()]
            assert all(a != b for a, b in zip(m, m[1:])), (s["id"], way)


def test_words(solves):
    text = str([[s["title"], s["about"], s["rule"], [[x["t"], x["p"], (x.get("habit") or {}).get("p")] for x in s["steps"]]] for s in solves])
    assert not re.search("[\u2013\u2014]", text) and not re.search(r"\bmoves?\b.*\d|\d", text)
