"""The 3x3 course after the first solve: cross, F2L ideas, one whole solve, look-ahead and PLL recognition.
Every picture is replayed on the simulator, and the facts in the words are counted there."""
import os, re, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest

from pipeline import eo, lessons
from pipeline.cube import Cube, parse_moves
from pipeline.scrambles import dataset
from tests.test_player import node, pytestmark  # noqa: F401

NEW = ["cross-order", "cross-plan", "cross-edges", "cross-pair", "cross-mistakes", "f2l-colours", "f2l-hide", "f2l-white", "f2l-stuck", "next-pair"]
EDGES = {c: ["W", c] for c in "GOBR"}
SLOTS = {"FR": "GO", "FL": "GR", "BR": "BO", "BL": "BR"}
F2L = {int(c["id"]): c for c in dataset()["stages"]["f2l"]}


@pytest.fixture(scope="module")
def route():
    return node("const g = await import(web + '/route-text.js'); console.log(JSON.stringify(g))", None)


@pytest.fixture(scope="module")
def guides():
    return node("const g = await import(web + '/guide-text.js'); console.log(JSON.stringify(g))", None)


def piece(cube, colours):
    """(place, {direction: colour}) of the piece with these colours."""
    at = {}
    for p, n, c in cube.stickers:
        at.setdefault(p, {})[n] = c
    return next((p, m) for p, m in at.items() if sorted(m.values()) == sorted(colours))


def name(p):
    return ["", "U", "D"][p[1]] + ["", "F", "B"][p[2]] + ["", "R", "L"][p[0]]


def home(cube, colours):
    return piece(cube, colours) == piece(Cube.solved(), colours)


def cross(cube):
    return all(home(cube, e) for e in EDGES.values())


def slot(cube, s):
    a, b = SLOTS[s]
    return home(cube, [a, b]) and home(cube, ["W", a, b])


def top_colours(cube):
    return tuple(piece(cube, c)[1].get((0, 1, 0)) for c in (["W", "G", "O"], ["G", "O"]))


def white_on_side(cube):
    p, m = piece(cube, ["W", "G", "O"])
    return p[1] == 1 and m.get((0, 1, 0)) != "W"


def closed(cube):
    """The cross and the three slots that are not being worked on are solved."""
    return cross(cube) and all(slot(cube, s) for s in ("FL", "BR", "BL"))


def test_every_new_case_is_checked_and_does_what_it_says(route):
    by = {x["id"]: x for x in route["LESSONS"]}
    assert set(NEW) <= set(by)
    for lid in NEW:
        assert by[lid].get("cases"), lid
        for case in by[lid]["cases"]:
            check, label = case["check"], (lid, case["t"])
            before = Cube.solved().apply(case["setup"])
            after = before.apply(case["alg"])
            if check == "cross":
                assert not cross(before) and cross(after), label
            elif isinstance(check, list):                     # the planning lesson: these edges are home afterwards
                assert {c for c, e in EDGES.items() if home(after, e)} == set(check), label
                assert not any(home(before, e) for e in EDGES.values()), label
            elif check in ("good", "bad"):
                p, m = piece(before, ["W", "G"])
                first = (0, p[1], 0) if p[1] else (0, 0, p[2])
                other = next(c for n, c in m.items() if n != first)
                assert eo.is_bad(m[first], other) == (check == "bad"), label
                assert any(t in ("F", "F'", "B", "B'") for t in parse_moves(case["alg"])) == (check == "bad"), label
                assert cross(after), label
            elif isinstance(check, dict) and "first" in check:          # one pair in, then the next
                mid = before.apply(parse_moves(case["alg"])[:check["first"]]); c = list(check["colours"])
                assert cross(mid) and slot(mid, "FR") and not slot(before, "FR") and not slot(mid, "BR"), label
                assert [name(piece(k, ["W", *c])[0]) for k in (before, mid)] == check["corner"], label
                assert [name(piece(k, c)[0]) for k in (before, mid)] == check["edge"], label
                assert after.f2l_solved(), label
            elif isinstance(check, dict):
                moves = parse_moves(case["alg"])
                mid = before.apply(moves[:check["cross"]])
                assert not cross(before) and cross(mid), label
                assert [name(piece(before, ["W", "G", "O"])[0]), name(piece(mid, ["W", "G", "O"])[0])] == check["corner"], label
                assert name(piece(mid, ["G", "O"])[0]) == check["edge"], label
                assert cross(after) and slot(after, "FR"), label
            elif check in ("same", "differ"):
                a, b = top_colours(before)
                assert white_on_side(before) and piece(before, ["G", "O"])[0][1] == 1 and (a == b) == (check == "same"), label
                assert after.f2l_solved(), label
            elif check == "hidden":
                assert piece(after, ["W", "G", "O"])[0][1] == -1 and piece(after, ["G", "O"])[0][1] == 1, label
            elif check == "joined":
                assert lessons.joined(after) and len(set(top_colours(after))) == 1, label
            elif check == "solved":
                assert after.f2l_solved(), label
            elif check == "side":
                assert piece(before, ["W", "G", "O"])[1][0, 1, 0] == "W" and white_on_side(after) and closed(after), label
                assert len(set(top_colours(after))) == 2, label
            else:
                assert check == "up", label
                assert piece(after, ["W", "G", "O"])[0][1] == 1 and piece(after, ["G", "O"])[0][1] == 1 and closed(after), label


def test_what_the_pictures_say_about_colours(route):
    by = {x["id"]: x for x in route["LESSONS"]}
    end = lambda lid, i: Cube.solved().apply(by[lid]["cases"][i]["setup"]).apply(by[lid]["cases"][i]["alg"])
    start = lambda lid, i: Cube.solved().apply(by[lid]["cases"][i]["setup"])
    assert [top_colours(start("f2l-colours", i)) for i in range(3)] == [("G", "G"), ("O", "G"), ("G", "O")]
    assert lessons.joined(start("f2l-colours", 0))
    assert top_colours(end("f2l-white", 0)) == ("O", "G")
    half = start("f2l-white", 2).apply("U R U2 R'")
    assert top_colours(half) == ("G", "G") and lessons.joined(half)
    for i, joined in ((0, True), (2, False)):                      # stuck: joined, or apart, green on top of both
        assert top_colours(end("f2l-stuck", i)) == ("G", "G") and lessons.joined(end("f2l-stuck", i)) == joined
    assert lessons.joined(end("f2l-stuck", 1))
    assert not lessons.joined(start("f2l-hide", 3).apply("U' R U R'"))


def test_turning_the_top_never_changes_the_top_colours_and_a_joined_pair_shares_one():
    seen = set()
    for case in F2L.values():
        cube = Cube.solved().apply(case["setup"])
        for u in ("", "U", "U2", "U'"):
            now = cube.apply(u)
            if all(piece(now, c)[0][1] == 1 for c in (["W", "G", "O"], ["G", "O"])):
                assert top_colours(now) == top_colours(cube)
                if lessons.joined(now) and white_on_side(now):
                    a, b = top_colours(now)
                    assert a == b
                    seen.add(a)
    assert seen


@pytest.mark.parametrize("s,algs", [("FR", ["R U R'", "R U' R'"]), ("FL", ["L' U L", "L' U' L"]), ("BR", ["R' U R", "R' U' R"]), ("BL", ["L U L'", "L U' L'"])])
def test_the_ways_out_of_a_slot(route, s, algs):
    words = " ".join(route["THEN"][[x["id"] for x in route["THEN"]].index("f2l-stuck")]["text"][1])
    a, b = SLOTS[s]
    for alg in algs:
        assert alg in words
        out = Cube.solved().apply(alg)
        assert piece(out, [a, b])[0][1] == 1 and piece(out, ["W", a, b])[0][1] == 1
        assert cross(out) and all(slot(out, o) for o in SLOTS if o != s)


def test_the_cross_facts():
    ring = [piece(Cube.solved(), EDGES[c])[0] for c in "GOBR"]
    assert ring == [(0, -1, 1), (1, -1, 0), (0, -1, -1), (-1, -1, 0)]          # front, right, back, left
    moves = [f + m for f in "RLUDFB" for m in ("", "2", "'")]
    key = lambda cube: repr((piece(cube, EDGES["G"])[0], sorted(piece(cube, EDGES["G"])[1].items())))
    seen, now, depth = {key(Cube.solved())}, [Cube.solved()], 0
    while now:
        fresh = []
        for cube in now:
            for m in moves:
                nxt = cube.apply([m])
                if key(nxt) not in seen:
                    seen.add(key(nxt)); fresh.append(nxt)
        now, depth = fresh, depth + bool(fresh)
    assert depth == 3 and len(seen) == 24                                       # "one edge alone never more than three"


def cases_of(group):
    for i in lessons.cases_of(group):
        case = F2L[int(i)]
        alg = next(a for a in case["algs"] if a["slot_rot"] == 0)
        states = [Cube.solved().apply(case["setup"])]
        for m in parse_moves(f"{alg.get('pre_auf', '')} {alg['alg']}"):
            states.append(states[-1].apply([m]))
        yield int(i), [s.normalised() for s in states]


def on_top(s, colours):
    return piece(s, colours)[0][1] == 1


def test_every_group_has_two_or_three_steps_and_they_hold():
    assert all(2 <= len(l["how"]) <= 3 and "idea" not in l for l in lessons.LESSONS)
    C, E = ["W", "G", "O"], ["G", "O"]
    touching = lambda s: sum(abs(a - b) for a, b in zip(piece(s, C)[0], piece(s, E)[0])) == 1
    for i, s in cases_of("basic"):
        a, b = top_colours(s[0])
        assert (a == b) == lessons.joined(s[0]), i
    same = [len(set(top_colours(s[0]))) == 1 for _, s in cases_of("side-apart")]
    assert (sum(same), len(same) - sum(same)) == (4, 2)
    for i, s in cases_of("side-apart"):
        if len(set(top_colours(s[0]))) == 2:
            assert not lessons.joined(s[-4]), i                  # the last three moves bring them together
    for i, s in cases_of("side-touching"):
        assert not lessons.joined(s[0]) and any(not touching(x) for x in s), i
    for i, s in cases_of("white-up"):
        assert any(white_on_side(x) for x in s), i
    for group in ("corner-in", "both-in", "edge-in"):
        for i, s in cases_of(group):
            assert any(on_top(x, C) and on_top(x, E) for x in s[:-1]), (group, i)
    down = {"down": (0, -1, 0), "front": (0, 0, 1), "right": (1, 0, 0)}
    faces = {next(k for k, v in down.items() if piece(s[0], C)[1].get(v) == "W") for _, s in cases_of("corner-in")}
    assert faces == set(down)


# ---------------- one whole solve and looking ahead ----------------
def guide(guides, gid):
    return next(g for g in guides["GUIDES"] if g["id"] == gid)


def test_the_whole_solve_solves_and_every_step_starts_where_the_last_ended(guides):
    g = guide(guides, "whole-solve")
    assert g["scramble"] == guides["SOLVE"] and len(g["steps"]) == 9 and all(len(s["p"]) == 2 for s in g["steps"])
    assert all(s["p"][0].startswith("Hands:") and s["p"][1].startswith("Eyes:") for s in g["steps"])
    cube, states = Cube.solved().apply(g["scramble"]), []
    for s in g["steps"][1:]:
        assert Cube.solved().apply(s["setup"]).stickers == cube.stickers, s["t"]
        cube = cube.apply(s["alg"])
        states.append(cube)
    cross_done, br, bo, go, gr, oll, pll, last = states
    assert cube.is_solved() and cross(cross_done) and cross_done.f2l_solved() is False
    assert [slot(br, "BL"), slot(bo, "BR"), slot(go, "FR"), slot(gr, "FL")] == [True] * 4 and gr.f2l_solved()
    assert oll.u_layer_solved_below() and oll.u_layer_mask().startswith("1" * 9)
    # what the words say: blue and red on top, and their places
    assert name(piece(cross_done, ["W", "B", "R"])[0]) == "UBL" and name(piece(cross_done, ["B", "R"])[0]) == "UF"
    for colours, place in (("WBO", "DFL"), ("BO", "UL")):
        assert name(piece(cross_done, list(colours))[0]) == place == name(piece(br, list(colours))[0])
    assert piece(go, ["G", "R"]) == piece(bo, ["G", "R"])


def view(cube):
    at = {(p, n): c for p, n, c in cube.stickers}
    return "".join(at[(x, 1, 1), (0, 0, 1)] for x in (-1, 0, 1)), "".join(at[(1, 1, z), (1, 0, 0)] for z in (1, 0, -1))


def pattern(side):
    a, b, c = side
    return "bar" if a == b == c else "headlights" if a == c else "left block" if a == b else "right block" if b == c else "nothing"


def test_what_the_eyes_see_before_the_pll_and_the_last_turn(guides):
    steps = guide(guides, "whole-solve")["steps"]
    held = Cube.solved().apply(steps[-2]["setup"]).apply("U'")
    assert [pattern(x) for x in view(held)] == ["left block", "nothing"]
    end = Cube.solved().apply(steps[-1]["setup"])
    assert view(end)[0] == "OOO" and end.apply("U'").is_solved()


def test_the_look_ahead_examples(guides):
    g = guide(guides, "look-ahead")
    cube = Cube.solved().apply(g["scramble"]).apply(guides["SOLVE_CROSS"])
    for s in g["steps"]:
        assert Cube.solved().apply(s["setup"]).stickers == cube.stickers, s["t"]
        cube = cube.apply(s["alg"])
    assert cube.is_solved()
    third = Cube.solved().apply(g["steps"][2]["setup"])
    assert piece(third, ["G", "R"]) == piece(third.apply(g["steps"][2]["alg"]), ["G", "R"])


# ---------------- PLL recognition and learning an alg ----------------
def test_the_pll_tables_are_exactly_what_the_front_and_right_can_show(guides):
    got = {}
    for case in dataset()["stages"]["pll"]:
        for u in ("", "U", "U2", "U'"):
            f, r = view(Cube.solved().apply(case["fixed_setup"]).apply(u))
            got.setdefault((pattern(f), pattern(r)), set()).add(case["id"])
    said = {(f, r): set(n.split(", ")) for _, rows in guides["PLL_TABLES"] for f, r, n in rows}
    assert said == got
    assert sum(len(rows) for _, rows in guides["PLL_TABLES"]) == len(said)


def test_the_pll_pictures_show_their_pattern_on_the_front(guides):
    for kind, _, _, setup in guides["PLL_LOOKS"]:
        cube = Cube.solved().apply(setup)
        assert cube.u_layer_solved_below() and pattern(view(cube)[0]) == kind, kind


def test_the_t_perm_is_cut_into_three_groups_that_add_up(guides):
    s = guide(guides, "learn-alg")["steps"][0]
    groups = re.findall(r"(?:: |then )([RUF][RUF'2 ]+[RUF'2])", s["p"][1])
    assert len(groups) == 3 and parse_moves(" ".join(groups)) == parse_moves(s["alg"])
    cube = Cube.solved().apply(s["alg"])
    assert cube.u_layer_solved_below() and not cube.is_solved() and cube.apply(s["alg"]).is_solved()


# ---------------- where the buttons lead ----------------
def test_every_button_leads_somewhere(route, guides):
    ids = {x["id"] for x in route["LESSONS"]}
    gids = {g["id"] for g in guides["GUIDES"] + guides["F2L_GUIDES"]} | {"words"}
    modes = node("globalThis.document = { querySelector: () => null, addEventListener() {} }; console.log(JSON.stringify(data))", ["", "inspect", "eo", "lesson", "plus1"])
    links = re.search(r"const LINKS = \{(.*)\};", (Path(__file__).resolve().parent.parent / "web/route.js").read_text("utf-8")).group(1)
    plain = set(re.findall(r"(\w+): \[", links))
    assert len(plain) >= 9
    buttons = [d[0] for x in route["LESSONS"] + guides["GUIDES"] for d in x.get("doit", [])]
    assert len(buttons) >= 12
    for to in buttons:
        kind, _, arg = to.partition(":")
        ok = {"route": arg in ids, "guide": arg in gids, "lesson": arg in {l["id"] for l in lessons.LESSONS}, "cross": arg in modes,
              "flash": arg == "333:pll", "lookalikes": arg == "pll", "ahead": arg in ("follow", "stays"), "atlas": arg in ("first-pair", "plan-cross")}.get(kind, to in plain)
        assert ok, to
