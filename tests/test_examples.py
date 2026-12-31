"""Two example solves for each 3x3 level: every step, every bad habit and every claim is played on the simulator."""
import re
from pathlib import Path

import pytest

from pipeline.cube import Cube
from tests.test_course_3x3 import SLOTS, cross, home, slot
from tests.test_player import node, pytestmark  # noqa: F401

WEB = Path(__file__).parent.parent / "web"
PAIR = {v: k for k, v in SLOTS.items()}


@pytest.fixture(scope="module")
def solves():
    return node("const m = await import(web + '/example-text.js'); console.log(JSON.stringify(m.SOLVES))", None)


def upright(cube):
    """The cube as it is held at the start: yellow on top, green in front."""
    for a in ("", "z2"):
        for b in ("", "y", "y'", "y2"):
            c = cube.apply(f"{a} {b}".strip()) if a or b else cube
            if c._centre_normal("Y") == (0, 1, 0) and c._centre_normal("G") == (0, 0, 1):
                return c
    raise AssertionError("held on its side")


def pairs(cube):
    return {p for p, s in PAIR.items() if slot(cube, s)}


def edges(cube):
    return {c for c in "GOBR" if home(cube, ["W", c])}


def corners(cube):
    return {p for p in PAIR if home(cube, ["W", *p])}


def top(cube):
    return {p: c for p, n, c in cube.stickers if n == (0, 1, 0)}


def yellow(cube, kind):
    return sum(c == "Y" for p, c in top(cube).items() if abs(p[0]) + abs(p[2]) == kind)


def moves(alg):
    return sum(m[0] not in "xyz" for m in alg.split())


def played(steps, scramble):
    cube, out = Cube.solved().apply(scramble), []
    for s in steps:
        assert s["setup"] == scramble
        out.append(upright(cube))
        cube, scramble = cube.apply(s["alg"]), f"{scramble} {s['alg']}"
    return out + [upright(cube)]


def test_there_are_two_for_every_level(solves):
    assert [s["level"] for s in solves] == [0, 0, 1, 1, 2, 2, 3, 3, 4, 4] and len({s["id"] for s in solves}) == 10
    assert all(any(x.get("habit") for x in s["steps"]) for s in solves)
    ladder = (WEB / "level-text.js").read_text("utf-8")
    three = ladder[ladder.index("333: {"):ladder.index("oh: {")].split("{ goal:")[1:]
    for level, text in enumerate(three):
        assert f"guide:{solves[2 * level]['id']}'" in text


def test_every_step_does_what_its_title_says(solves):
    for s in solves:
        at = played(s["steps"], s["scramble"])
        assert at[-1].is_solved(), s["id"]
        for x, before, after in zip(s["steps"], at, at[1:]):
            what, where = x.get("shows"), (s["id"], x["t"])
            assert what or x.get("solves"), where
            if x.get("solves"):
                assert x["solves"] in pairs(after) - pairs(before) and pairs(before) <= pairs(after) and cross(after), where
            if what == "edge":
                assert len(edges(after)) > len(edges(before)), where
            if what == "corner":
                assert cross(after) and corners(before) | pairs(before) < corners(after) | pairs(after) or len(pairs(after)) > len(pairs(before)), where
            if what == "cross":
                assert cross(after) and not cross(before), where
            if what == "first":
                assert cross(after) and len(corners(after)) == 4, where
            if what in ("two", "eo", "oll", "corners"):
                assert len(pairs(after)) == 4, where
            if what in ("eo", "oll", "corners"):
                assert yellow(after, 1) == 4, where
            if what in ("oll", "corners"):
                assert after.u_layer_solved_below(), where


def test_the_habit_gets_to_the_same_place_and_costs_more(solves):
    for s in solves:
        at = played(s["steps"], s["scramble"])
        for i, x in enumerate(s["steps"]):
            h = x.get("habit")
            if not h:
                continue
            where = (s["id"], x["t"])
            end, bad = at[i + h["over"]], upright(Cube.solved().apply(f"{x['setup']} {h['alg']}"))
            good = " ".join(y["alg"] for y in s["steps"][i:i + h["over"]])
            if s["id"] == "ex-sides":                              # the one habit that is wrong, not slow
                assert "B" in edges(end) and "B" not in edges(bad)
                turned = Cube.solved().apply(f"{x['setup']} {h['alg']}")
                p = next(p for p in {p for p, _, _ in turned.stickers} if {c for q, _, c in turned.stickers if q == p} == {"W", "B"})
                assert p[1] == 1 and ("W" == next(c for q, n, c in turned.stickers if q == p and n == (0, 1, 0)))
                continue
            assert moves(h["alg"]) > moves(good) or set("xyz") & set(h["alg"]) and moves(h["alg"]) == moves(good), where
            if h.get("same"):
                assert cross(bad) and len(pairs(bad)) == len(pairs(end)), where
            else:
                assert edges(bad) == edges(end) and pairs(bad) == pairs(end), where
            if end.is_solved() or x.get("shows") == "oll":
                assert bad.is_solved() == end.is_solved() and bad.u_layer_solved_below() == end.u_layer_solved_below(), where


def test_the_last_layer_looks_as_described(solves):
    seen = 0
    for s in solves:
        at = played(s["steps"], s["scramble"])
        for x, before in zip(s["steps"], at):
            t = top(before)
            if "small L at the front and right." in x["p"]:
                assert {p for p, c in t.items() if c == "Y" and abs(p[0]) + abs(p[2]) == 1} == {(0, 1, 1), (1, 1, 0)}, s["id"]
            for words, kind, n in (("Two yellow corners", 2, 2), ("wo yellow corners are on top", 2, 2), ("ne yellow corner", 2, 1), ("no corner is yellow on top", 2, 0), ("small L", 1, 2), ("yellow line", 1, 2)):
                if words in x["p"] and x.get("shows") in ("eo", "oll"):
                    seen += 1
                    assert yellow(before, kind) == n, (s["id"], x["t"], words)
            if "across from each other" in x["p"]:
                a, b = [p for p, c in t.items() if c == "Y" and abs(p[0]) + abs(p[2]) == 2]
                assert a[0] == -b[0] and a[2] == -b[2]
    assert seen >= 13


def test_where_the_pieces_of_a_pair_are(solves):
    """What the page writes above a pair comes from the cube, not from the text."""
    jobs = [[x["setup"], x["solves"]] for s in solves for x in s["steps"] if x.get("solves") and not x.get("shows")]
    got = node("const m = await import(web + '/example-page.js'); console.log(JSON.stringify(data.map(([s, p]) => m.whereIs(s, p))))", jobs)
    for (setup, pair), (corner, edge) in zip(jobs, got):
        c = Cube.solved().apply(setup)
        for piece, words in ((["W", *pair], corner), (list(pair), edge)):
            p = next(p for p in {p for p, _, _ in c.stickers} if sorted(k for q, _, k in c.stickers if q == p) == sorted(piece))
            name = [w for w, yes in (("on top", p[1] == 1), ("in the slot", p[1] < 1), ("back", p[2] < 0), ("front", p[2] > 0), ("left", p[0] < 0), ("right", p[0] > 0)) if yes]
            assert set(re.findall("on top|in the slot|back|front|left|right", words)) == set(name), (setup, pair, words)


def test_no_side_is_turned_twice_in_a_row(solves):
    for s in solves:
        for x in s["steps"]:
            for alg in (x["alg"], (x.get("habit") or {}).get("alg", "")):
                m = [t[0] for t in alg.split()]
                assert all(a != b for a, b in zip(m, m[1:])), (s["id"], x["t"], alg)


def test_words(solves):
    text = str([[s["title"], s["about"], s["rule"], [[x["t"], x["p"], (x.get("habit") or {}).get("p")] for x in s["steps"]]] for s in solves])
    assert not re.search("[\u2013\u2014]|Antisune|daisy", text)
