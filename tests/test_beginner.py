"""The beginner route: the app solves any cube the way the lessons teach it, and every step says what is true."""
import os, random, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import beginner as b, main
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401

c = TestClient(main.app)
RNG = random.Random(7)
SCRAMBLES = [" ".join(RNG.choice("RLUDFB") + RNG.choice(["", "2", "'"]) for _ in range(25)) for _ in range(90)]


def scrambled(s):
    return Cube.solved().apply(s)


def done(cube, stage):
    """What must be true once a stage is over, written without the solver's own helpers."""
    m = {(p, n): k for p, n, k in cube.stickers}
    centre = {n: k for (p, n), k in m.items() if p == n}
    sides = [n for n in centre if not n[1]]
    up = lambda p: m[p, (0, 1, 0)]
    fits = lambda ps: all(k == centre[n] for (p, n), k in m.items() if ps(p))
    row = lambda n: [m[(n[0] or i, 1, n[2] or i), n] for i in (-1, 0, 1)]
    return {
        "cross": lambda: centre[0, -1, 0] == "W" and fits(lambda p: p[1] == -1 and 0 in p),
        "corners": lambda: fits(lambda p: p[1] == -1),
        "middle": lambda: cube.f2l_solved(),
        "top-cross": lambda: cube.f2l_solved() and all(up((n[0], 1, n[2])) == "Y" for n in sides),
        "top": lambda: cube.u_layer_solved_below(),
        "last-corners": lambda: cube.u_layer_solved_below() and all(row(n)[0] == row(n)[2] for n in sides),
        "last-edges": lambda: cube.is_solved(),
    }[stage]()


@pytest.mark.parametrize("gentle", [False, True])
def test_it_solves_everything_stage_by_stage(gentle):
    for s in SCRAMBLES:
        cube, steps = scrambled(s), b.walk(scrambled(s), gentle)
        for i, step in enumerate(steps):
            cube = cube.apply(step["alg"])
            assert abs(cube._centre_normal("Y")[1]) == 1 and (step["stage"] == "cross" or cube._centre_normal("Y")[1] == 1), "yellow stays on top after the cross"
            if i + 1 == len(steps) or steps[i + 1]["stage"] != step["stage"]:
                assert done(cube, step["stage"]), (s, step)
        assert cube.is_solved()
        order = [b.STAGES.index(x["stage"]) for x in steps]
        assert order == sorted(order)


def test_the_last_layer_needs_only_the_algs_that_are_taught():
    most = {}
    for s in SCRAMBLES:
        for gentle in (False, True):
            by = {}
            for step in b.walk(scrambled(s), gentle):
                by.setdefault(step["stage"], []).append(step.get("name"))
            for stage, names in by.items():
                most[stage, gentle] = max(most.get((stage, gentle), 0), len(names))
            used = {n for st in ("top", "last-edges") for n in by.get(st, []) if n}
            assert used <= ({"Anti-Sune", "Ua"} if gentle else {"Anti-Sune", "Ua", "Ub", "H", "Z"})
    assert most["top-cross", False] <= 3 and most["top", False] <= 4 and most["last-edges", True] <= 4
    assert most["last-corners", False] <= 2 and most["last-edges", False] <= 2          # the alg, then lining up the top


def test_the_cross_is_built_edge_by_edge_with_white_on_top():
    """No daisy: every edge goes straight to its own side, and nothing that is finished gets lost."""
    longest, total = 0, 0
    for s in SCRAMBLES:
        cube, steps = scrambled(s), [x for x in b.walk(scrambled(s)) if x["stage"] == "cross"]
        assert steps[0]["alg"] == steps[-1]["alg"] == "z2"
        for step in steps:
            before = {e for e in ("WG", "WO", "WB", "WR") if b.at_home(cube, e)}
            cube = cube.apply(step["alg"])
            after = {e for e in ("WG", "WO", "WB", "WR") if b.at_home(cube, e)}
            if step.get("piece"):
                assert before < after and cube._centre_normal("W") == (0, 1, 0) and b._whole(step["alg"]) <= 4, step
            longest = max(longest, b._whole(step["alg"]))
        total += sum(b._whole(x["alg"]) for x in steps)
    assert longest <= 4 and total / len(SCRAMBLES) < 11


def test_a_cross_that_is_there_already():
    assert [x["alg"] for x in b.walk(Cube.solved().apply("R U R' U'"), last="cross")] == []
    steps = b.walk(Cube.solved().apply("D"), last="cross")               # turned one place too far
    assert [x["alg"] for x in steps] == ["z2", "U'", "z2"] and "whole white cross" in steps[1]["say"]


def test_a_solved_cube_needs_nothing():
    assert b.walk(Cube.solved()) == [] and b.walk(Cube.solved().apply("U"))[0]["alg"] == "U'"


def test_the_words_name_the_piece_that_goes_in():
    for s in SCRAMBLES[:40]:
        cube = scrambled(s)
        for step in b.walk(scrambled(s)):
            after = cube.apply(step["alg"])
            if step.get("piece") and not step.get("stuck"):
                assert not b.at_home(cube, step["piece"]) and b.at_home(after, step["piece"]), step
                assert all(b.COLOUR[k] in step["say"] for k in step["piece"]), step
            cube = after


def test_your_own_colours():
    for s in SCRAMBLES[:30]:
        faces = scrambled(s).net()
        r = c.post("/api/beginner/walk", json={"faces": faces}).json()
        assert not r.get("problem")
        cube = Cube.solved().apply(r["setup"])
        assert cube.net() == faces                                   # the picture starts as your cube
        assert cube.apply(" ".join(x["alg"] for x in r["steps"])).is_solved()


def change(faces, *spots):
    out = {k: list(v) for k, v in faces.items()}
    for (f, i), k in spots:
        out[f][i] = k
    return {k: "".join(v) for k, v in out.items()}


def test_a_wrong_sticker_is_explained():
    good = Cube.solved().net()
    problem = lambda faces: c.post("/api/beginner/walk", json={"faces": faces}).json()
    r = problem(change(good, (("F", 0), "R")))
    assert "9" in r["problem"] and "Red: 10" in r["problem"]
    r = problem(change(good, (("F", 1), "B"), (("B", 7), "G")))      # the counts are right, but two pieces are there twice
    assert set(r["marks"]) == {"F1", "U7", "B1", "U1", "B7", "D7", "F7", "D1"}
    r = problem(change(good, (("F", 1), "Y"), (("U", 7), "G")))
    assert "edge" in r["problem"] and "flipped" in r["problem"]
    r = problem(change(good, (("U", 8), "G"), (("F", 2), "O"), (("R", 0), "Y")))
    assert "corner" in r["problem"] and "twisted" in r["problem"]
    r = problem(change(good, (("U", 8), "O"), (("F", 2), "G"), (("R", 0), "Y")))
    assert r["marks"]                                                # a mirrored corner does not exist
    assert "swapped" in problem(change(good, (("F", 1), "O"), (("R", 1), "G")))["problem"]
    assert problem(change(good, (("F", 1), "B"), (("B", 1), "G")))["problem"].count("swapped") == 1
    for bad in ({}, {"faces": {"U": "YYY"}}, {"scramble": "hello"}, {"faces": change(good, (("F", 4), "R"))}):
        assert c.post("/api/beginner/walk", json=bad).status_code == 422, bad


@pytest.mark.parametrize("stage", b.STAGES)
def test_practising_one_stage(stage):
    r = c.get("/api/beginner/practice", params={"stage": stage}).json()
    cube, i = Cube.solved().apply(r["setup"]), b.STAGES.index(stage)
    assert i == 0 or done(cube, b.STAGES[i - 1])
    assert not done(cube, stage) and r["steps"] and {x["stage"] for x in r["steps"]} == {stage}
    for step in r["steps"]:
        cube = cube.apply(step["alg"])
    assert done(cube, stage)
    assert c.get("/api/beginner/practice", params={"stage": "nope"}).status_code == 404


# ---------------- what the lessons say ----------------
@pytest.fixture(scope="module")
def text():
    return node("const g = await import(web + '/route-text.js'); console.log(JSON.stringify(g))", None)


def test_the_lessons_and_the_solver_use_the_same_algs(text):
    assert [text[k] for k in ("INSERT", "TO_RIGHT", "TO_LEFT", "CROSS", "ANTI", "AB")] == [b.INSERT, b.TO_RIGHT, b.TO_LEFT, b.CROSS, b.ANTI, b.AB]
    assert {"Ua": text["UA"], "Ub": text["UB"], "H": text["H"], "Z": text["Z"]} == b.EDGES
    assert [x["stage"] for x in text["FIRST"] if x.get("stage")] == b.STAGES
    assert {a for _, _, a, *_ in text["SHEET"]} == {b.INSERT, b.TO_RIGHT, b.TO_LEFT, b.CROSS, b.ANTI, b.AB, *b.EDGES.values()}


def test_every_case_does_what_it_says(text):
    home = lambda q: sum(b.at_home(q, "W" + k) for k in "GOBR")
    shape = lambda q: (b._next(q, "top-cross", False) or {}).get("say", "")
    n = 0
    for lesson in text["LESSONS"]:
        for case in lesson.get("cases", []):
            if "check" in case:                                  # the cross and F2L courses: tests/test_course_3x3.py
                continue
            stage, n = case.get("stage") or lesson["stage"], n + 1
            before = Cube.solved().apply(case["setup"]); after = before.apply(case["alg"])
            good = {"done": lambda: done(after, stage) and not done(before, stage),
                    "edge": lambda: home(after) == home(before) + 1 and b._next(before, "cross", False)["alg"] == case["alg"],
                    "up": lambda: b._next(before, "corners", False).get("stuck") and "corner" in b._next(after, "corners", False)["say"] and not b._next(after, "corners", False).get("stuck"),
                    "out": lambda: b._next(before, "middle", False).get("stuck") and not b._next(after, "middle", False).get("stuck"),
                    "line": lambda: "yellow L" in shape(before) and "line" in shape(after),
                    "ell": lambda: "Only the yellow centre" in shape(before) and "yellow L" in shape(after),
                    "round": lambda: len(b._yellow(before, True)) == (0 if case["t"].startswith("No") else 2) and len(b._yellow(after, True)) == (2 if case["t"].startswith("No") else 1),
                    "headlights": lambda: "No side" in b._next(before, "last-corners", False)["say"] and "headlights" in b._next(after, "last-corners", False)["say"]}[case["ends"]]
            assert good(), (lesson["id"], case["t"])
            if case["ends"] in ("line", "ell", "round", "done") and stage in b.STAGES[3:]:
                assert b._next(before, stage, False)["alg"] == case["alg"], case["t"]       # shown in the hold the text asks for
    assert n >= 28


def test_the_numbers_in_the_second_half(text):
    from statistics import mean
    from pipeline.cross import _table
    flat = lambda t: [s for p in t for s in (p if isinstance(p, list) else [" ".join(c for r in p["table"] for c in r)] if isinstance(p, dict) else [p])]
    say = {x["id"]: " ".join([x["about"], *flat(x["text"])]) for x in text["THEN"]}
    turns = [sum(sum(m[0] not in "xyz" for m in x["alg"].split()) for x in b.walk(scrambled(s)) if x["stage"] in ("corners", "middle")) for s in SCRAMBLES]
    assert 74 < mean(turns) < 87 and "about 80 turns" in say["pairs"]
    far = [d for d in _table() if d != 255]
    assert max(far) == 8 and round(mean(far)) == 6 and "eight turns" in say["real-cross"]
    from app.presets import CROSS_ALGS, CROSS_CASES, TWO_LOOK_PLL
    known = {"oll:45", "oll:26", "pll:Ua", "pll:Ub", "pll:H", "pll:Z"}
    two = set(CROSS_ALGS + CROSS_CASES + TWO_LOOK_PLL)
    assert known < two and len(two) == 16 and "6 of the 16" in say["two-look"] and "Ten" in say["two-look"]


def test_grey_stickers_follow_the_step():
    got = node("globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} }; const c = await import(web + '/cube3d.js'), r = await import(web + '/step-paint.js'); "
               "console.log(JSON.stringify(data.map(s => r.only(s)(c.solved()).filter(x => x[2] !== 'X').length)))", b.STAGES)
    assert got == [14, 26, 34, 38, 42, 50, 54]


def test_the_antisune_rounds_and_what_shows_the_last_one(text):
    """Counts every one of the 27 ways the top corners can lie, held by the back right corner as the lesson says."""
    seen, todo = {}, [Cube.solved()]
    key = lambda q: tuple(sorted((p, n) for p, n, k in q.stickers if k == "Y" and 0 not in p))
    while todo:
        q = todo.pop()
        for h in b.HOLD.values():
            r = q.apply(h).apply(b.ANTI)
            if key(r) not in seen:
                seen[key(r)] = r; todo.append(r)
    rounds = []
    for q in seen.values():
        n = 0
        while (step := b._top(q)):
            held = q.apply(step["alg"][:step["alg"].index("R")])
            count = len(b._yellow(q, True))
            q, n = q.apply(step["alg"]), n + 1
            assert len(b._yellow(q, True)) in {0: (2,), 2: (1,), 1: (1, 4)}[count]      # none, two, one, done
            last = len(b._yellow(held, True)) == 1 and ((-1, 1, 1), (0, 0, 1)) in key(held)
            assert last == (b._top(q) is None)                       # the clue in "The last round"
        rounds.append(n)
    assert len(rounds) == 27 and max(rounds) == 4 and rounds.count(2) + rounds.count(3) > 13
    assert "four rounds at most" in " ".join(next(x for x in text["FIRST"] if x["id"] == "top")["text"])
