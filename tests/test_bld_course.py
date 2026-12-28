"""The 3BLD course: exercises with exactly the situation a lesson is about, and a reason for every letter."""
import os
import random
import re
import tempfile
from pathlib import Path

import pytest

from pipeline import bld_course as course
from pipeline.bld import DEFAULT_SCHEME, LOCS, PRESETS, bld_cube, memo_for, trace
from pipeline.cross import random_scramble

HOLDS = [("W", "G", PRESETS["op"]), ("W", "G", PRESETS["m2"]), ("Y", "R", {"corner": "C", "edge": "K"})]
pos = lambda kind, letter: LOCS[kind][letter][0]


@pytest.mark.parametrize("task", sorted(course.TASKS))
@pytest.mark.parametrize("hold", HOLDS)
def test_an_exercise_has_the_situation_it_is_named_after(task, hold):
    top, front, buffers = hold
    kind, what = task.split("-")
    other = "corners" if kind == "edge" else "edges"
    for seed in range(12):
        cube = course.build(task, buffers, top, front, random.Random(seed))
        m = memo_for(cube, top, front, buffers=buffers)
        letters, cycles = (m.edges, m.edge_cycles) if kind == "edge" else (m.corners, m.corner_cycles)
        fixes = m.edge_fixes if kind == "edge" else m.corner_fixes
        assert getattr(m, other) == [] and not m.parity
        assert letters or fixes
        if what == "first":
            assert len(cycles) == 1 and not fixes and len(letters) >= 4
        elif what == "new":
            assert len(cycles) == 2 and not fixes
        else:
            assert fixes and len(cycles) == 1


@pytest.mark.parametrize("task", sorted(course.TASKS))
def test_the_state_can_be_handed_to_the_solver(task):
    from pipeline.bld_scramble import WHITE_TOP
    from pipeline.cube import Cube
    cube = course.build(task, PRESETS["op"], "W", "G", random.Random(1))
    assert Cube.from_facelets(course.facelets(cube), WHITE_TOP).net() == cube.net()


@pytest.mark.parametrize("hold", HOLDS)
@pytest.mark.parametrize("kind", ["edge", "corner"])
def test_every_step_looks_at_the_last_letter_and_names_the_piece_on_it(kind, hold):
    """You trace with your eyes, so a step must be readable from the scrambled cube itself, before any move."""
    top, front, buffers = hold
    for seed in range(15):
        cube = bld_cube(random_scramble(random.Random(seed), 25), top, front)
        colour = {(p, n): c for p, n, c in cube.stickers}
        steps = course.walk(cube, kind, buffers, top, front)
        letters = [s["letter"] for s in steps]
        assert trace(cube, kind, letters, buffers, top, front) == {"wrong": None, "state": "done", "next": []}
        begun = None
        for i, s in enumerate(steps):
            if s["why"] == "new":
                begun = pos(kind, s["letter"])
                assert s["look"] is None
                continue
            assert s["look"] == (letters[i - 1] if i else buffers[kind])
            at = LOCS[kind][s["look"]]
            assert s["colour"] == colour[at]
            assert sorted(s["others"]) == sorted(c for (p, n), c in colour.items() if p == at[0] and n != at[1])
            assert s["closes"] == (begun is not None and pos(kind, s["letter"]) == begun)


def test_a_turned_piece_is_two_letters_and_marked_as_turned():
    for task in ("edge-turned", "corner-turned"):
        kind = task.split("-")[0]
        cube = course.build(task, PRESETS["op"], "W", "G", random.Random(3))
        steps = course.walk(cube, kind, PRESETS["op"], "W", "G")
        marks = [i for i, s in enumerate(steps) if s["turned"]]
        assert marks
        for i in marks:
            assert steps[i]["why"] == "new" and pos(kind, steps[i]["letter"]) == pos(kind, steps[i + 1]["letter"])
            assert steps[i]["letter"] != steps[i + 1]["letter"]


def test_cells_put_each_letter_on_its_own_sticker_of_the_picture():
    cells = course.cells()
    assert cells["corner"]["A"] == "U0" and cells["edge"]["B"] == "U5" and cells["corner"]["E"] == "L0" and cells["corner"]["V"] == "D2"
    for kind, want in (("corner", {0, 2, 6, 8}), ("edge", {1, 3, 5, 7})):
        assert sorted(cells[kind]) == list(DEFAULT_SCHEME) and len(set(cells[kind].values())) == 24
        assert {int(c[1]) for c in cells[kind].values()} == want


@pytest.mark.parametrize("seed", range(40))
def test_edges_and_corners_are_both_even_or_both_odd(seed):
    """The last lesson offers the letter count as a check, with two letters for every turned piece."""
    cube = bld_cube(random_scramble(random.Random(seed), 25))
    m = memo_for(cube, buffers=PRESETS["op"])
    n = [len(course.walk(cube, kind, PRESETS["op"], "W", "G")) for kind in ("edge", "corner")]
    assert n[0] % 2 == n[1] % 2 == int(m.parity)


def test_the_lessons_only_ask_for_exercises_that_exist_and_keep_to_the_apps_wording():
    text = (Path(__file__).parent.parent / "web/bld-text.js").read_text("utf-8")
    tasks = {t for group in re.findall(r"tasks: \[(.*?)\]", text) for t in re.findall(r"'([\w-]+)'", group)}
    assert tasks - {"whole"} == set(course.TASKS)
    assert set(re.findall(r"\{(\w+)\}", text)) <= {"eb", "cb", "ebp", "cbp", "parity"}
    for name in ("bld-text.js", "bld-course.js", "bld-trace.js", "bld.js"):
        assert not re.search("[\u2013\u2014]", (Path(__file__).parent.parent / "web" / name).read_text("utf-8")), name


@pytest.fixture(scope="module")
def client():
    os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
    from fastapi.testclient import TestClient
    import app.main as m
    before = {k: m._settings()[k] for k in ("bld_method", "bld_corner_scheme", "bld_edge_scheme", "bld_corner_buffer", "bld_edge_buffer")}
    yield TestClient(m.app)
    m.put_settings(before)                 # other test files share this app


@pytest.mark.parametrize("task", sorted(course.TASKS))
def test_the_exercise_can_be_traced_through_the_api_in_your_letters(client, task):
    mine = DEFAULT_SCHEME[::-1]
    client.put("/api/settings", json={"bld_corner_scheme": mine, "bld_edge_scheme": mine, "bld_corner_buffer": "T", "bld_edge_buffer": "W"})
    r = client.get(f"/api/bld/exercise?task={task}").json()
    kind = task.split("-")[0]
    assert r["kind"] == kind and set(r["net"]) == set("URFDLB")
    letters = ""
    for s in r["walk"]:
        now = client.post("/api/bld/trace", json={"scramble": r["scramble"], "kind": kind, "letters": letters}).json()
        assert s["letter"] in now["next"]
        if s["why"] != "new":
            assert now["look"] == {k: s[k] for k in ("look", "colour", "others")}
        letters += s["letter"]
    assert client.post("/api/bld/trace", json={"scramble": r["scramble"], "kind": kind, "letters": letters}).json()["state"] == "done"


def test_the_tracer_says_which_pieces_only_need_turning(client):
    r = client.get("/api/bld/exercise?task=corner-turned").json()
    first = "".join(s["letter"] for s in r["walk"][:next(i for i, s in enumerate(r["walk"]) if s["turned"])])
    now = client.post("/api/bld/trace", json={"scramble": r["scramble"], "kind": "corner", "letters": first}).json()
    assert now["state"] == "new cycle" and now["turned"]
    assert client.get("/api/bld/exercise?task=nonsense").status_code == 422
