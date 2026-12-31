"""Two example solves of the 2x2: every step, every bad habit and every claim is played on the simulator."""
import json
import re
from itertools import product
from pathlib import Path

import pytest

from pipeline import two
from tests.test_player import node, pytestmark  # noqa: F401

DATA = Path(__file__).parent.parent / "data" / "two_cases.json"


@pytest.fixture(scope="module")
def solves():
    got = node("const m = await import(web + '/example-two.js'); console.log(JSON.stringify(m.SOLVES))", None)
    return {s["id"]: s for s in got}


@pytest.fixture(scope="module")
def cases():
    return {c["id"]: c for c in json.loads(DATA.read_text("utf-8"))["cases"]}


def at(*moves):
    """The six sides, from yellow on top and green in front."""
    return two.net(" ".join(m for m in moves if m))


def done(*moves):
    return all(len(set(v)) == 1 for v in at(*moves).values())


def moves(alg):
    return sum(m[0] not in "xyz" for m in alg.split())


# which face now holds what was on another face, after a turn of the whole cube
ROT = {"x": {"U": "F", "F": "D", "D": "B", "B": "U"}, "y": {"F": "R", "R": "B", "B": "L", "L": "F"}, "z": {"U": "L", "R": "U", "D": "R", "L": "D"}}
# on a 2x2 a turn of L, D or B is a turn of the opposite side and a turn of the whole cube
OTHER = {"L": ("x", "R"), "D": ("y", "U"), "B": ("z", "F")}


def cancelled(alg):
    """The turns that are left once neighbours that undo or join each other are merged, also across cube turns."""
    frame, out = {f: f for f in "UFRBLD"}, []

    def turn(axis, times):
        for _ in range(times):
            frame.update({new: frame[old] for new, old in ROT[axis].items()})

    for m in alg.split():
        face, k = m[0], {"": 1, "2": 2, "'": 3}[m[1:]]
        if face in ROT:
            turn(face, k)
            continue
        if face in OTHER:
            axis, face = OTHER[face]
            turn(axis, 4 - k)
        side = frame[face]
        if out and out[-1][0] == side:
            k = (out.pop()[1] + k) % 4
        if k:
            out.append((side, k))
    return out


def shorter(limit, scramble, good):
    """Does any way of fewer than `limit` turns of R, U and F do it?"""
    return any(good(at(scramble, " ".join(way))) for n in range(limit) for way in product(two.TURNS, repeat=n))


def side(net, colour):
    return next((f for f, v in net.items() if v == colour * 4), None)


def layer(net, colour):
    """Is there a whole layer of this colour, with its neighbours matching?"""
    over = {"D": "", "U": "x2", "F": "x'", "B": "x", "R": "z", "L": "z'"}
    f = side(net, colour)
    if not f:
        return False
    turned = two._faces(two.play(net, over[f])) if over[f] else net
    return two.layer_done(turned)


def test_the_format(solves):
    assert list(solves) == ["ex2-colour", "ex2-bar"]
    for s in solves.values():
        assert s["event"] == "two" and s["title"] and s["about"] and s["rule"]
        so = s["scramble"]
        for x in s["steps"]:
            assert x["setup"] == so and x["t"] and x["p"] and x["alg"]
            so = f"{so} {x['alg']}"
        assert any(x.get("habit") for x in s["steps"])


def test_the_scramble_hides_its_length(solves):
    for s in solves.values():
        assert len(s["scramble"].split()) == 11 and {m[0] for m in s["scramble"].split()} <= set("RUF")
        assert not any(len(set(v)) == 1 for v in at(s["scramble"]).values())


def test_every_step_does_what_its_title_says(solves, cases):
    one, two_ = solves["ex2-colour"]["steps"], solves["ex2-bar"]["steps"]
    assert [x["t"] for x in one] == ["The yellow side", "The top: U", "Both layers"]
    assert [x["t"] for x in two_] == ["The white side", "The rest: Pi 4"]
    assert at(one[1]["setup"])["D"] == "YYYY"
    top = at(one[2]["setup"])
    assert top["D"] == "YYYY" and top["U"] == "WWWW"
    assert done(one[2]["setup"], one[2]["alg"])
    assert at(two_[1]["setup"])["D"] == "WWWW"
    assert done(two_[1]["setup"], two_[1]["alg"])
    # the algs are those of the app, between turns of the top
    for step, case in ((one[1], "u"), (one[2], "bar-none"), (two_[1], "eg1-pi-4")):
        assert re.fullmatch(rf"(U2? |U' )?{re.escape(cases[case]['algs'][0]['alg'])}( U2?| U')?", step["alg"]), case
    assert cases["u"]["name"] == "U" and cases["eg1-pi-4"]["name"] == "Pi 4"
    assert two.shape(at(one[1]["setup"])) == "u" and two.shape(at(two_[1]["setup"])) == "pi"


def test_the_habit_gets_to_the_same_place_and_costs_more(solves):
    for s in solves.values():
        for i, x in enumerate(s["steps"]):
            h = x.get("habit")
            if not h:
                continue
            good = " ".join(y["alg"] for y in s["steps"][i:i + h["over"]])
            assert done(x["setup"], good) and done(x["setup"], h["alg"]), s["id"]
            assert len(cancelled(good)) == moves(good), s["id"]
            assert len(cancelled(h["alg"])) > moves(good), s["id"]


def test_no_side_is_turned_twice_in_a_row(solves):
    for s in solves.values():
        algs = [x["alg"] for x in s["steps"]] + [x["habit"]["alg"] for x in s["steps"] if x.get("habit")]
        for alg in [s["scramble"], " ".join(x["alg"] for x in s["steps"]), *algs]:
            m = [t[0] for t in alg.split()]
            assert all(a != b for a, b in zip(m, m[1:])), (s["id"], alg)


def test_what_is_said_about_the_first_solve(solves, cases):
    s = solves["ex2-colour"]
    sc, (first, top, both) = s["scramble"], s["steps"]
    assert at(sc)["U"][:2] == "YY"                                          # side by side on top, at the back
    assert first["alg"] == "U' R' x2" and at(sc, "U' R'")["U"] == "YYYY"
    # the two white corners on top are at the right after the turns, and the front shows none
    assert top["alg"].startswith("U2 ")
    n = at(top["setup"], "U2")
    assert [c == "W" for c in n["U"]] == [False, True, False, True] and "W" not in n["F"][:2]
    n = at(both["setup"])
    assert n["F"][:2] == "GG" and two.bars(n, 0) == ["F"] and two.bars(n, 1) == []
    assert both["alg"].startswith(cases["bar-none"]["algs"][0]["alg"]) and both["alg"].endswith(" U")
    # twice as many turns for white, and neither colour can be had in fewer
    assert not shorter(2, sc, lambda n: side(n, "Y")) and moves(first["alg"]) == 2
    assert not shorter(4, sc, lambda n: side(n, "W"))
    white = "U2 R2 U R'"
    assert first["habit"]["alg"].startswith(white) and moves(white) == 4 and at(sc, white)["D"] == "WWWW"


def test_what_is_said_about_the_second_solve(solves):
    s = solves["ex2-bar"]
    sc, (first, rest) = s["scramble"], s["steps"]
    assert first["alg"] == "R2 F'"
    n = at(sc, "R2")
    assert n["D"][2:] == "WW" and n["B"][2:] == "BB"                        # two white corners at the back, sides matching
    n = at(sc, first["alg"])
    assert n["D"] == "WWWW" and two.bars(n, 1) == ["B"]
    assert rest["alg"].startswith("U ") and rest["alg"].endswith(" U")
    n = at(rest["setup"], "U")
    assert [c == "Y" for c in n["F"][:2]] == [False, True] and n["R"][0] == n["R"][1]
    # the habit starts with a whole white layer, and there is none that is quicker
    build = "R U2 F2 R' F"
    assert first["habit"]["alg"].startswith(build) and layer(at(sc, build), "W") and not done(sc, build)
    assert not shorter(moves(build), sc, lambda n: layer(n, "W"))


def test_words(solves):
    text = str([[s["title"], s["about"], s["rule"], [[x["t"], x["p"], (x.get("habit") or {}).get("p")] for x in s["steps"]]] for s in solves.values()])
    assert not re.search("[\u2013\u2014]|Antisune|daisy", text)
