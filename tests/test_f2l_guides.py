"""The F2L lessons: every rule is tried on all 1,532 positions, and every example solve is recomputed."""
import os, re, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from statistics import mean

import pytest

from app import lookahead
from pipeline import f2l_finder as ff
from pipeline.algs import _inv
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401

PAIR = {"FR": "GO", "FL": "GR", "BR": "BO", "BL": "BR"}
CENTRE = {p: c for p, n, c in Cube.solved().stickers if p == n}
FINDER = lookahead._finder()
inverse = lambda alg: " ".join(_inv(m) for m in reversed(alg.split()))
short = lambda e: min(len(s["alg"].split()) for s in e["solutions"] if ff.comfortable(s["alg"]))


@pytest.fixture(scope="module")
def text():
    return node("const g = await import(web + '/guide-text.js'); console.log(JSON.stringify(g))", None)


def guide(text, gid):
    return next(g for g in text["F2L_GUIDES"] if g["id"] == gid)


def step(text, gid, start):
    return next(s for s in guide(text, gid)["steps"] if s["t"].startswith(start))


def as_held(cube):
    """The cube in the colours of the usual hold, and what those colours really are: for after a cube turn."""
    now = {p: c for p, n, c in cube.stickers if p == n}
    to = {now[p]: CENTRE[p] for p in now}
    return Cube([(p, n, to[c]) for p, n, c in cube.stickers]), {v: k for k, v in to.items()}


def open_pairs(cube):
    """{colours: (slot, usual alg, edge the right way up)} for every pair still open."""
    held, real = as_held(cube)
    out = {}
    for slot in set(ff.SLOTS) - ff.finished(held):
        key = ff.position(held, slot)
        out["".join(sorted((real[c] for c in PAIR[slot]), key="GBOR".index))] = (slot, lookahead._usual(ff.state_of(held), slot), right_way(key))
    return out


def right_way(key):
    """The rule in the lesson: on top, the front or back colour looks up; in a slot, it looks to the front or back.
    (A single L or R can also bring it to the bottom, where it looks down.)"""
    place, face = key.split(".")[1].split("-")
    return face == place[0] if place[0] in "UD" else face in "FB"


def test_the_edge_rule_holds_for_every_position():
    n = 0
    for slot, keys in FINDER.items():
        for key, e in keys.items():
            n += 1
            can = any({m[0] for m in s["alg"].split()} <= set("RUL") for s in e["solutions"])
            assert not (can and not right_way(key)), (slot, key)
    assert n == 1532
    # and the other way round: R, L and U never change it, so nothing else can be hiding
    for slot in ff.SLOTS:
        for key in FINDER[slot]:
            cube = Cube.solved().apply(FINDER[slot][key]["setup"])
            for m in "RLU":
                assert right_way(ff.position(cube.apply(m), slot)) == right_way(key)


def test_the_averages_in_the_text(text):
    both = [(s, k, short(e)) for s, ks in FINDER.items() for k, e in ks.items() if all(p[0] == "U" for p in k.split("."))]
    stuck = [short(e) for s, ks in FINDER.items() for k, e in ks.items() if ff.stuck(s, k)]
    avg = lambda f: f"{mean(n for s, k, n in both if f(s, k)):.1f}"
    up = lambda k: k.split(".")[0].endswith("-U")
    words = {g["id"]: " ".join(s["p"] if isinstance(s["p"], str) else " ".join(s["p"]) for s in g["steps"]) for g in text["F2L_GUIDES"]}
    for a, b in ((avg(lambda s, k: True), f"{mean(stuck):.1f}"), (avg(lambda s, k: not up(k)), avg(lambda s, k: up(k))),
                 (avg(lambda s, k: s[0] == "B" and right_way(k)), avg(lambda s, k: s[0] == "B" and not right_way(k)))):
        assert f"{a} moves" in words["next-pair"] and f"{b}" in words["next-pair"], (a, b)
    front = avg(lambda s, k: s[0] == "F" and right_way(k)), avg(lambda s, k: s[0] == "F" and not right_way(k))
    assert f"{front[1]} moves on average instead of {front[0]}" in words["no-turns"]


def test_one_cube_turn_flips_every_edge_on_top_and_none_in_a_slot():
    for slot in ff.SLOTS:
        for key in FINDER[slot]:
            cube = Cube.solved().apply(FINDER[slot][key]["setup"])
            colours = "".join(sorted(PAIR[slot], key="GBOR".index))
            for y in ("y", "y'"):
                now = open_pairs(cube.apply(y))[colours][2]
                assert now == (right_way(key) != (key.split(".")[1][0] == "U")), (slot, key, y)


def test_every_step_does_what_it_says(text):
    for g in text["F2L_GUIDES"]:
        for s in g["steps"]:
            if not s.get("alg"):
                continue
            cube = Cube.solved().apply(s.get("setup", ""))
            before, after = set(open_pairs(cube)) if ff.cross_done(as_held(cube)[0]) else None, cube.apply(s["alg"])
            assert ff.cross_done(as_held(after)[0]), s["t"]
            if s.get("solves"):
                assert before - set(open_pairs(after)) == {s["solves"]} and set(open_pairs(after)) < before, s["t"]
            assert s.get("solves") or s.get("shows"), s["t"]            # nothing is left unchecked


def test_the_four_plain_inserts_close_one_slot_each(text):
    s = step(text, "no-turns", "All four")
    cube, left = Cube.solved().apply(s["setup"]), 4
    toks = s["alg"].split()
    for i, slot in enumerate(("FR", "BR", "FL", "BL")):
        assert len(open_pairs(cube)) == left - i
        cube = cube.apply(" ".join(toks[3 * i:3 * i + 3]))
        assert slot in ff.finished(cube)


def test_the_examples_for_the_edge_rule(text):
    for start, slot, good in (("The colour on top", "FR", True), ("Wrong colour, front", "FR", False), ("Wrong colour, back", "BR", False)):
        assert right_way(ff.position(Cube.solved().apply(step(text, "no-turns", start)["setup"]), slot)) == good
    s = step(text, "no-turns", "One turn")
    a = Cube.solved().apply(s["setup"]); b = a.apply(s["alg"])
    assert sum(not o[2] for o in open_pairs(a).values()) == 3 and sum(not o[2] for o in open_pairs(b).values()) == 0


def test_the_pair_that_stays_does_stay(text):
    s = step(text, "next-pair", "Look for the pair")
    a = Cube.solved().apply(s["setup"])
    assert ff.position(a, "FL") == ff.position(a.apply(s["alg"]), "FL")


@pytest.mark.parametrize("gid,total,turns", [("solve-plain", 15, 0), ("solve-f", 13, 0), ("solve-turn", 19, 1)])
def test_example_solves(text, gid, total, turns):
    g = guide(text, gid)
    cube, moves, seen = Cube.solved().apply(g["scramble"]), 0, 0
    for s in g["steps"]:
        if not s.get("alg"):
            continue
        assert Cube.solved().apply(s["setup"]).stickers == cube.stickers, s["t"]       # each step starts where the last one ended
        if s.get("open"):
            now = open_pairs(cube)
            assert {k: len(v[1].split()) for k, v in now.items()} == s["open"], s["t"]
            slot, alg, good = now[s["solves"]]
            assert alg == s["alg"] and good == ("F" not in alg), s["t"]
            best = min(s["open"].values())
            ties = [now[k][0] for k, n in s["open"].items() if n == best]
            assert s["open"][s["solves"]] == best and (slot[0] == "B" or not any(t[0] == "B" for t in ties)), s["t"]
            assert re.search({"FR": "front right", "FL": "front left", "BR": "back right", "BL": "back left"}[slot], s["p"]), s["t"]
            moves += len(alg.split())
        seen += sum(m[0] == "y" for m in s["alg"].split())
        cube = cube.apply(s["alg"])
    assert cube.f2l_solved() and (moves, seen) == (total, turns) and f"{total} moves" in g["about"]


def test_the_turn_really_saves_what_it_says(text):
    """The same way of choosing, with and without the cube turn."""
    g = guide(text, "solve-turn")
    cube, moves = Cube.solved().apply(g["steps"][0]["setup"]).apply(g["steps"][0]["alg"]), 0
    while now := open_pairs(cube):
        slot, alg, _ = min(now.values(), key=lambda v: (len(v[1].split()), v[0][0] != "B"))
        moves += len(alg.split()); cube = cube.apply(alg)
    assert moves == 31 and "31" in g["about"]


def test_the_cost_of_a_stuck_piece(text):
    """The averages in "A piece in the wrong slot", over every position with one or both pieces in another slot."""
    kinds = {"top": [], "edge": [], "corner": [], "apart": [], "same": []}
    for slot, ks in FINDER.items():
        for k, e in ks.items():
            c, d = (p.split("-")[0] for p in k.split("."))
            other = lambda p: p[0] != "U" and set(p[-2:]) != set(slot)
            up = lambda p: p[0] == "U"
            kind = ("top" if up(c) and up(d) else "edge" if up(c) and other(d) else "corner" if other(c) and up(d)
                    else None if not (other(c) and other(d)) else "same" if set(c[-2:]) == set(d) else "apart")
            if kind:
                kinds[kind].append(short(e))
    words = step(text, "wrong-slot", "An edge costs")["p"]
    assert re.findall(r"\d\.\d", words) == [f"{mean(kinds[k]):.1f}" for k in ("top", "edge", "corner", "apart", "same")]


def test_the_stuck_pieces_are_where_the_text_says(text):
    at = lambda s, slot="FR": ff.position(Cube.solved().apply(s["setup"]), slot).split(".")
    corner, edge = at(step(text, "wrong-slot", "Bring it out"))
    assert corner.startswith("DBL") and edge[0] == "U"
    corner, edge = at(step(text, "wrong-slot", "Out and in"))
    assert corner[0] == "U" and edge.startswith("BR")
    assert at(step(text, "wrong-slot", "Both in"))[0][:3] == "DBL" and at(step(text, "wrong-slot", "Both in"))[1][:2] == "BL"


def test_the_back_inserts_are_the_front_ones_in_a_mirror(text):
    mirror = lambda alg: " ".join({"R": "R'", "R'": "R", "U": "U'", "U'": "U"}[m] for m in alg.split())
    assert step(text, "back-slots", "The joined pair")["alg"] == mirror("U R U' R'")
    s = step(text, "back-slots", "The pair that joins")
    assert s["alg"] == mirror("R U R'")
    for cube, piece in ((Cube.solved().apply(s["setup"]), "BR"), (Cube.solved().apply(inverse("R U R'")), "FR")):
        assert ff.position(cube, piece).split(".")[0].endswith("-R")                  # white looks to the right in both


def test_keyhole_leaves_the_half_that_is_in(text):
    usual = {"The edge": [], "The corner": []}
    for k, e in FINDER["FR"].items():
        c, d = k.split(".")
        if c == "DFR-D" and d[0] == "U":
            usual["The edge"].append(short(e))
    assert set(usual["The edge"]) == {7, 8} and "7 or 8 moves" in step(text, "keyhole", "The problem")["p"]
    for start, half, place in (("The edge", 0, "DFR-D"), ("The corner", 1, "FR-F")):
        s = step(text, "keyhole", start)
        cube = Cube.solved().apply(s["setup"])
        assert ff.position(cube, "FR").split(".")[half] == place and len(s["alg"].split()) == 5
        assert set(open_pairs(cube)) == {"GO", "BO"}
