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
        elif what == "mixed":
            assert len(fixes) == 1 and len(cycles) >= 2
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


@pytest.mark.parametrize("task", sorted(course.TASKS))
@pytest.mark.parametrize("hold", HOLDS)
def test_the_piece_view_shows_why_a_cycle_ends(task, hold):
    """The lessons say: the buffer's own piece in the buffer is what ends a cycle, a group left over never leads to the
    buffer, and a new cycle ends on the place where the buffer's piece was put down."""
    top, front, buffers = hold
    kind = task.split("-")[0]
    for seed in range(10):
        cube = course.build(task, buffers, top, front, random.Random(seed))
        steps, view = course.walk(cube, kind, buffers, top, front), course.pieces(cube, kind, buffers, top, front)
        frames, groups = view["frames"], view["groups"]
        assert len(frames) == len(steps) + 1 and all(p["status"] == "home" for p in frames[-1])
        assert sorted(i for g in groups for i in g["places"]) == list(range(len(frames[0]))) and groups[0]["places"][0] == 0
        place = {x: i for i, p in enumerate(frames[0]) for x in p["letters"]}
        group = {i: n for n, g in enumerate(groups) for i in g["places"]}
        parked = None
        for s, now, then in zip(steps, frames, frames[1:]):
            buf, at = now[0], place[s["letter"]]
            if s["why"] == "new":
                assert buf["status"] != "away"
                mine = [i for i in group if group[i] == group[at]]
                assert all(group[place[now[i]["to"]]] == group[at] for i in mine)        # nobody here leads to the buffer
                assert groups[group[at]]["what"] == ("turned" if s["turned"] else "new")
                parked = at
            else:
                assert buf["status"] == "away" and buf["to"] == s["letter"]
                assert then[at]["status"] == "home"
                assert (at == parked) == s["closes"]
            if s["closes"]:
                assert then[0]["status"] != "away"
            assert sorted(map(sorted, (now[0]["colours"], now[at]["colours"]))) == sorted(map(sorted, (then[0]["colours"], then[at]["colours"])))
            assert all(now[i] == then[i] for i in range(1, len(now)) if i != at)


@pytest.mark.parametrize("task", sorted(course.EXAMPLES))
def test_an_example_is_short_enough_to_follow(task):
    cube = course.build(task, PRESETS["op"], "W", "G", random.Random(2), example=True)
    assert len(course.walk(cube, task.split("-")[0], PRESETS["op"], "W", "G")) <= 6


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
    for name in ("bld-text.js", "bld-course.js", "bld-trace.js", "bld-pieces.js", "bld-suggest.js", "bld-recall.js", "bld-solve.js", "bld.js"):
        assert not re.search("[\u2013\u2014]", (Path(__file__).parent.parent / "web" / name).read_text("utf-8")), name


@pytest.mark.parametrize("hold", HOLDS)
@pytest.mark.parametrize("shape", sorted(course.WHOLE))
def test_a_whole_scramble_has_its_shape_and_can_exist(shape, hold):
    top, front, buffers = hold
    for seed in range(12):
        cube = course.build_whole(shape, buffers, top, front, random.Random(seed))
        assert course.shape_of(cube, buffers, top, front) == shape
        n = [len(course.walk(cube, k, buffers, top, front)) for k in ("edge", "corner")]
        assert n[0] % 2 == n[1] % 2 == int(shape != "plain")


@pytest.mark.parametrize("hold", HOLDS)
@pytest.mark.parametrize("kind", ["edge", "corner"])
def test_turned_pieces_only_and_the_number_of_algs(kind, hold):
    """The lesson: the signs add up to a multiple of three, flipped edges are an even number, the buffer counted."""
    top, front, buffers = hold
    for seed in range(40):
        rng = random.Random(seed)
        cube = course.only_turned(kind, rng.randint(2, 4) if kind == "corner" else rng.randint(1, 5), buffers, top, front, rng)
        ways = [w for _, _, w in course.ways(cube, kind, top, front)]
        assert ways and (sum(ways) % 3 == 0 if kind == "corner" else len(ways) % 2 == 0)
        assert 1 <= course.pair_algs(kind, ways) <= 3
    assert [course.pair_algs("corner", w) for w in ([1, -1], [1, 1, 1], [1, -1, 1, -1], [1, 1, 1, 1, -1])] == [1, 2, 2, 3]


def test_a_twist_is_named_the_way_the_corner_has_to_turn():
    """R' D' R D twice turns the corner at the front right of the top; turning it back is the other way."""
    from pipeline.cube import Cube
    once = {p: w for p, _, w in course.ways(bld_cube("R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'"), "corner", "W", "G")}
    assert sorted(once.values()) == [-1, 1]
    front_right = LOCS["corner"]["C"][0]
    colour = {(p, n): c for p, n, c in bld_cube("R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'").stickers}
    # white of the corner UFR is on its right side: seen from the corner the order clockwise is top, right, front, so it goes back against the clock
    x = next(n for (p, n), c in colour.items() if p == front_right and c == "W")
    assert once[front_right] == {LOCS["corner"]["M"][1]: -1}.get(x, 1)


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


def test_a_pair_offers_your_word_first_and_then_the_ideas(client):
    client.post("/api/bld/words/import", json={"text": "QJ\tfirst idea<br>second idea", "replace": False})
    client.put("/api/bld/word/QK", json={"word": "own"})
    r = client.get("/api/bld/options?pairs=QJ,QK,QL,nonsense").json()
    assert r["QK"] == {"mine": "own", "ideas": []} and r["QL"] == {"mine": "", "ideas": []} and "nonsense" not in r
    assert r["QJ"] == {"mine": "first idea", "ideas": ["second idea"]}


def test_the_example_comes_with_its_piece_view_in_your_letters(client):
    r = client.get("/api/bld/exercise?task=edge-new&example=1").json()
    assert len(r["pieces"]["frames"]) == len(r["walk"]) + 1
    for s, now in zip(r["walk"], r["pieces"]["frames"]):
        assert s["why"] == "new" or now[0]["to"] == s["letter"]


def test_the_tracer_says_which_pieces_only_need_turning(client):
    r = client.get("/api/bld/exercise?task=corner-turned").json()
    first = "".join(s["letter"] for s in r["walk"][:next(i for i, s in enumerate(r["walk"]) if s["turned"])])
    now = client.post("/api/bld/trace", json={"scramble": r["scramble"], "kind": "corner", "letters": first}).json()
    assert now["state"] == "new cycle" and now["turned"]
    assert client.get("/api/bld/exercise?task=nonsense").status_code == 422


def test_a_whole_solve_comes_with_moves_that_solve_it(client):
    from pipeline.cube import Cube
    for shape in course.WHOLE:
        r = client.get(f"/api/bld/commented?shape={shape}").json()
        assert r["parity"] == (shape != "plain") and r["walks"]["edge"] and r["walks"]["corner"]
        if r["steps"]:
            letters = [s["letter"] for s in r["steps"] if s["kind"] != "parity"]
            assert letters == [s["letter"] for k in ("edge", "corner") for s in r["walks"][k]]
            alg = " ".join(s["alg"] for s in r["steps"])
            assert Cube.solved().apply(f"z2 {r['scramble']} {alg}").is_solved()
    assert client.get("/api/bld/commented?shape=x").status_code == 422


def test_the_twist_question_agrees_with_its_picture(client):
    for kind in ("corner", "edge"):
        for _ in range(5):
            r = client.get("/api/bld/turned-count?kind=" + kind).json()
            assert r["algs"] in (1, 2, 3) and len({p["letter"] for p in r["pieces"]}) == len(r["pieces"])
            assert sum(p["buffer"] for p in r["pieces"]) <= 1
