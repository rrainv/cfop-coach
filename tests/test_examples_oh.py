"""Two one-handed example solves: every step, every habit and every claim is played on the simulator. The cube is in the left hand."""
import re
from pathlib import Path

import pytest

from pipeline import oh_cases
from pipeline.cube import Cube
from tests.test_course_3x3 import cross
from tests.test_examples import corners, edges, moves, pairs, played, top, upright, yellow
from tests.test_player import node, pytestmark  # noqa: F401


@pytest.fixture(scope="module")
def solves():
    return {s["id"]: s for s in node("const m = await import(web + '/example-oh.js'); console.log(JSON.stringify(m.SOLVES))", None)}


def sides(alg):
    """The sides an alg turns; turns of the whole cube are not among them."""
    return {m[0] for m in alg.split() if m[0] not in "xyz"}


def hard(alg):
    return sum(m[0] in "LlFfBbDd" for m in alg.split())


def step(s, name):
    return next(x for x in s["steps"] if x["t"] == name)


def before(s, name, turn=""):
    return Cube.solved().apply(f"{step(s, name)['setup']} {turn}".strip())


def place(cube, colours):
    """Where the piece with these colours is, as the cube is held now: {'top' or 'slot', 'front', 'back', 'left', 'right'}."""
    at = {}
    for p, _, c in cube.stickers:
        at.setdefault(p, []).append(c)
    x, y, z = next(p for p, got in at.items() if sorted(got) == sorted(colours))
    return {w for w, yes in (("top", y == 1), ("slot", y < 1), ("back", z < 0), ("front", z > 0), ("left", x < 0), ("right", x > 0)) if yes}


def home_slot(cube, pair):
    """Where the slot of a pair is, as the cube is held now."""
    centre = {c: n for p, n, c in cube.stickers if p == n}
    x, _, z = (sum(v) for v in zip(*(centre[c] for c in pair)))
    return {"back" if z < 0 else "front", "left" if x < 0 else "right"}


def side(cube, n):
    """The three top stickers of a side, in order, and the colour of its centre."""
    row = sorted((p, c) for p, m, c in cube.stickers if m == n and p[1] == 1)
    return [c for _, c in row], next(c for p, m, c in cube.stickers if p == n == m)


AROUND = ((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0))


def test_shape(solves):
    assert list(solves) == ["exo-turn", "exo-left"]
    for s in solves.values():
        assert s["event"] == "oh" and s["title"] and s["about"] and s["rule"]
        assert any(x.get("habit") for x in s["steps"])


def test_every_step_does_what_its_title_says(solves):
    for s in solves.values():
        at = played(s["steps"], s["scramble"])
        assert at[-1].is_solved(), s["id"]
        assert not cross(at[0]) and not pairs(at[0])
        for x, was, now in zip(s["steps"], at, at[1:]):
            what, where = x.get("shows"), (s["id"], x["t"])
            assert what or x.get("solves"), where
            if what == "cross":
                assert cross(now) and not pairs(now), where
            if x.get("solves"):
                assert cross(now) and pairs(now) == pairs(was) | {x["solves"]} and x["solves"] not in pairs(was), where
            if what == "oll":
                assert len(pairs(now)) == 4 and len(corners(now)) == 4 and yellow(now, 1) == 4 and yellow(now, 2) == 4, where


def test_the_last_layer_algs_are_the_first_of_the_library(solves):
    data = oh_cases.load()
    for s in solves.values():
        for x in s["steps"]:
            if x.get("shows") not in ("oll", "solved"):
                continue
            kind = "oll" if x["shows"] == "oll" else "pll"
            ref = re.search(r"OLL (\d+)", x["p"]).group(1) if kind == "oll" else re.search(r"(\w+) perm", x["p"]).group(1)
            alg = data[f"{kind}-{ref.lower()}"]["left"]["algs"][0]["alg"]
            turn, last = oh_cases.fits(oh_cases.play(x["setup"]), alg, kind)
            assert x["alg"] == oh_cases._tidy(f"{turn} {alg} {last}"), (s["id"], ref)


def test_the_habit_gets_to_the_same_place_and_is_worse_for_one_hand(solves):
    for s in solves.values():
        at = played(s["steps"], s["scramble"])
        for i, x in enumerate(s["steps"]):
            h = x.get("habit")
            if not h:
                continue
            where = (s["id"], x["t"])
            end = at[i + h["over"]]
            bad = upright(Cube.solved().apply(f"{x['setup']} {h['alg']}"))
            good = " ".join(y["alg"] for y in s["steps"][i:i + h["over"]])
            assert cross(bad) and edges(bad) == edges(end) and pairs(bad) == pairs(end), where
            assert moves(h["alg"]) >= moves(good), where
            assert hard(h["alg"]) > hard(good), where
            assert oh_cases.cost(h["alg"]) > oh_cases.cost(good), where


def test_no_side_is_turned_twice_in_a_row(solves):
    for s in solves.values():
        for x in s["steps"]:
            for alg in (x["alg"], (x.get("habit") or {}).get("alg", "")):
                m = [t[0] for t in alg.split()]
                assert all(a != b for a, b in zip(m, m[1:])), (s["id"], x["t"], alg)


def test_the_first_solve_is_as_described(solves):
    s = solves["exo-turn"]
    assert sides(step(s, "The white cross")["alg"]) == {"R", "D"}
    for x in s["steps"]:
        if x.get("solves"):
            assert sides(x["alg"]) == {"R", "U"}, x["t"]
            assert all("top" in place(before(s, x["t"]), c) for c in (["W", *x["solves"]], list(x["solves"]))), x["t"]
    assert all("front" in place(before(s, "Green and orange"), c) for c in ("WGO", "GO"))
    assert home_slot(before(s, "Green and orange"), "GO") == {"front", "right"}
    assert home_slot(before(s, "Blue and orange"), "BO") == {"back", "right"}
    assert home_slot(before(s, "Blue and red"), "BR") == {"back", "left"}
    assert home_slot(before(s, "Blue and red", "y"), "BR") == {"back", "right"}
    assert home_slot(before(s, "Green and red"), "GR") == {"back", "left"}
    assert home_slot(before(s, "Green and red", "y2"), "GR") == {"front", "right"}
    last = step(s, "Green and red")                              # the habit is the same moves with L in place of R
    assert last["habit"]["alg"] == last["alg"].removeprefix("y2 ").replace("R", "L")
    assert last["habit"]["alg"].split()[1::2] == ["L", "L'", "L", "L'"]

    t = top(before(s, "Yellow on top"))
    assert {(p[0], p[2]) for p, c in t.items() if c == "Y"} == {(-1, 0), (0, 0), (1, 0), (-1, -1), (1, -1)}
    ll = before(s, "The last layer")
    assert len(set(side(ll, (-1, 0, 0))[0])) == 1
    assert sides(step(s, "The last layer")["alg"]) == {"R", "U"}
    turned = [ll.apply(u) if u else ll for u in ("", "U", "U2", "U'")]
    right = [sum(side(c, n)[0][1] == side(c, n)[1] for n in AROUND) for c in turned
             if all(side(c, n)[0][0] == side(c, n)[1] == side(c, n)[0][2] for n in AROUND)]
    assert right == [1]                                        # corners home, one edge home: three go round


def test_the_second_solve_is_as_described(solves):
    s = solves["exo-left"]
    assert not sides(step(s, "The white cross")["alg"]) & {"L", "B"}
    start = before(s, "Blue and red")
    assert place(start, "BR") == {"slot", "back", "left"} == {"slot"} | home_slot(start, "BR")
    assert {c for p, n, c in start.stickers if p == (-1, 0, -1) and n == (-1, 0, 0)} == {"R"}          # the right way round
    assert "top" in place(start, "WBR")
    assert home_slot(before(s, "Blue and red", "y"), "BR") == {"back", "right"}
    assert home_slot(start, "GR") == {"front", "left"}
    assert step(s, "Green and red")["alg"].startswith("y' ")                     # back to the first hold
    turned = before(s, "Green and red", "y'")
    assert home_slot(turned, "GO") == {"front", "right"}
    assert place(turned, "GR") == {"slot", "back", "right"} and home_slot(turned, "GR") == {"front", "left"}
    assert sides(step(s, "Green and red")["alg"]) == {"R", "F"}
    later = s["steps"][3:]
    assert not any(set("xyz") & set(x["alg"]) for x in later)
    for name, pair, slot in (("Blue and orange", "BO", {"back", "right"}), ("Green and orange", "GO", {"front", "right"})):
        assert sides(step(s, name)["alg"]) == {"R", "U"} and home_slot(before(s, name), pair) == slot
        assert all("top" in place(before(s, name), c) for c in ("W" + pair, pair))

    habit = step(s, "Blue and red")["habit"]["alg"].split()
    first_left = next(i for i, m in enumerate(habit) if m[0] == "L")
    right_first = before(s, "Blue and red").apply(" ".join(habit[:first_left]))
    assert pairs(upright(right_first)) == {"BO", "GO"} and sides(" ".join(habit[:first_left])) == {"R", "U"}
    assert sides(" ".join(habit[first_left:])) == {"L", "U"}

    oll = before(s, "Yellow on top")
    assert {(p[0], p[2]) for p, c in top(oll).items() if c == "Y" and abs(p[0]) + abs(p[2]) == 2} == {(-1, 1), (1, 1)}
    assert yellow(oll, 1) == 4
    back = side(oll, (0, 0, -1))[0]
    assert back[0] == back[2] == "Y"
    ll = before(s, "The last layer")
    opposite = dict(zip("GBORYW", "BGROWY"))
    for n in AROUND:
        row = side(ll, n)[0]
        assert row[0] == row[2] and row[1] == opposite[row[0]], n
    assert sides(step(s, "The last layer")["alg"]) == {"R", "U"}


def test_words(solves):
    text = str([[s["title"], s["about"], s["rule"], [[x["t"], x["p"], (x.get("habit") or {}).get("p")] for x in s["steps"]]] for s in solves.values()])
    assert not re.search("[\u2013\u2014]|Antisune|daisy", text)


def test_the_right_hand_gets_the_mirror_image():
    """Scramble, algs, colours and names all change sides, and what comes out is still a solve that does what it says."""
    got = node((Path(__file__).parent / "example_mirror.mjs").read_text("utf-8"), None)
    swap = {"R": "O", "O": "R"}
    colour = {"G": "green", "O": "orange", "B": "blue", "R": "red"}
    for a, b in zip(got["left"], got["right"], strict=True):
        assert played(b["steps"], b["scramble"])[-1].is_solved()
        at = played(b["steps"], b["scramble"])
        for x, y, before, after in zip(a["steps"], b["steps"], at, at[1:]):
            assert not {"R", "r"} & {m[0] for m in y["alg"].split()} or {"L", "l"} & {m[0] for m in x["alg"].split()}
            if y.get("solves"):
                assert y["solves"] == "".join(swap.get(c, c) for c in x["solves"])
                assert y["solves"] in pairs(after) - pairs(before), y["t"]
                assert {w for w in ("green", "orange", "blue", "red") if w in y["t"].lower()} == {colour[c] for c in y["solves"]}, y["t"]
            if y["alg"][0] == "y" and "stuck in the back left slot" in y["p"]:       # the panel and the text are both about the turned cube
                page = node("const m = await import(web + '/example-page.js'); console.log(JSON.stringify(m.whereHtml(data)))", y)
                assert "After the turn of the cube:" in page and "in the slot, back left" in page
            named = re.search(r"OLL (\d+)|(\w+) perm", y["p"])
            if named:                                      # one of the app's algs for the right hand does the case it names
                kind, ref = ("oll", named[1]) if named[1] else ("pll", named[2].lower())
                state = oh_cases.play(y["setup"])
                assert any(oh_cases.fits(state, g["alg"], kind) for g in oh_cases.load()[f"{kind}-{ref}"]["right"]["algs"]), y["p"]
        text = str(b)
        assert "Ua perm" not in text and ("Ub perm" in text) == ("Ua perm" in str(a))
