"""The course in colour neutrality and the cross on any colour: every colour, ring and move is checked on the simulator."""
import json
import os
import random
import re
import tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import neutral
from pipeline.cube import Cube
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)


@needs_node
def test_the_averages_and_rings_in_the_lessons_are_those_of_the_simulator():
    average, rings, lessons = node("const m = await import(web + '/neutral-text.js'); console.log(JSON.stringify([m.AVERAGE, m.RINGS, m.NEUTRAL]))", None)
    got = neutral.averages(1500, seed=7)
    assert all(abs(got[k] - average[k]) < .12 for k in average), got
    assert [r[0].lower() for r in rings] == list(neutral.ALL)
    for row in rings:
        assert [x.lower() for x in row[1:]] == neutral.ring(row[0].lower()), row
    words = json.dumps(lessons)
    assert "—" not in words and "–" not in words


def test_the_cube_held_by_a_colour_has_the_ring_of_that_colour():
    for colour in neutral.ALL:
        sides = neutral.ring(colour)
        for i, front in enumerate(sides):
            at = neutral.held(colour, front)
            assert (at["D"], at["F"], at["R"], at["B"], at["L"]) == (colour, *[sides[(i + k) % 4] for k in range(4)])
            assert at["U"] == neutral.opposite(colour)


def test_the_questions_about_colours_have_the_right_answer():
    rng = random.Random(3)
    for _ in range(80):
        t = neutral.make("around", rng)
        at = neutral.held(t["cross"], t["front"])
        want = neutral.opposite(t["of"]) if t["ask"] == "opposite" else at["R" if t["ask"] == "right" else "L"]
        assert t["answer"] == want and t["answer"] in t["choices"] and t["of"] not in t["choices"]


@pytest.mark.parametrize("kind", list(neutral.CROSSES))
def test_the_crosses_asked_for_are_solved_by_the_answers(kind):
    rng = random.Random(5)
    for _ in range(12):
        t = neutral.make(kind, rng)
        r = c.post("/api/neutral/task", json={"kind": kind, "colour": t["colour"], "setup": t["setup"], "text": ""}).json()
        assert t["colour"] in neutral.CROSSES[kind] and 2 <= r["short"] <= 4 and r["best"]
        for way in r["best"]:
            cube = Cube.solved().apply(t["setup"]).apply(t["turn"]).apply(way)
            assert neutral.cross_done(cube, t["colour"]), (t, way)
            assert c.post("/api/neutral/task", json={"kind": kind, "colour": t["colour"], "setup": t["setup"], "text": way}).json()["ok"]
        assert not neutral.check(kind, t["colour"], t["setup"], "U")["ok"]


def test_compare_picks_the_shorter_cross_and_shows_it():
    rng = random.Random(9)
    for _ in range(10):
        t = neutral.make("compare", rng, "white,green,red")
        a, b = t["both"]
        assert a["length"] != b["length"] and {a["colour"], b["colour"]} <= {"white", "green", "red"}
        assert t["answer"] == min(t["both"], key=lambda x: x["length"])["colour"]
        for x in t["both"]:
            assert neutral.cross_done(Cube.solved().apply(t["setup"]).apply(x["turn"]).apply(x["solutions"][0]), x["colour"])


def test_the_trainer_gives_the_colour_and_length_asked_for():
    for mode, colours, n in [("green", "", 4), ("any", "red,orange", 3), ("best", "white,yellow,blue", 4)]:
        r = c.get("/api/neutral/scramble", params={"mode": mode, "colours": colours, "n": n}).json()
        cube = Cube.solved().apply(r["scramble"]).apply(r["turn"]).apply(r["solutions"][0])
        assert neutral.cross_done(cube, r["colour"])
        if mode == "best":
            assert r["length"] == min(neutral.length(r["scramble"], x) for x in colours.split(","))
        else:
            assert r["length"] == n and r["colour"] in (colours or mode).split(",")
    assert c.get("/api/neutral/scramble?mode=pink").status_code == 422


def test_usual_times_are_kept_for_each_colour():
    with main.con:
        main.con.execute("DELETE FROM solves")
    for ms, penalty, extra in [(3000, "", {"colour": "green"}), (5000, "+2", {"colour": "green"}), (9000, "DNF", {"colour": "green"}),
                               (4000, "", {"face": "U"}), (20000, "", {"colour": "green", "plus1": "FR"}), (6000, "", {"colour": "red", "mode": "best"})]:
        assert c.post("/api/solves", json={"event": "cross", "time_ms": ms, "penalty": penalty, "extra": extra}).status_code == 200
    t = c.get("/api/neutral/times").json()
    assert t["green"] == {"solves": 2, "usual": 5000} and t["yellow"]["usual"] == 4000 and t["best"]["usual"] == 6000 and t["red"]["solves"] == 0


@needs_node
def test_the_lessons_are_part_of_the_3x3_course_and_the_route_can_show_them():
    ids, listed = node("const m = await import(web + '/neutral-text.js'), r = await import(web + '/route-text.js'); console.log(JSON.stringify([m.NEUTRAL_IDS, r.LESSONS.map(l => l.id)]))", None)
    assert len(ids) == 5 and not set(ids) & set(listed)
    text = (Path(__file__).resolve().parent.parent / "web" / "start-course.js").read_text("utf-8")
    for i in ids:
        assert re.search(rf"'{i}': \{{ do:", text) and re.search(rf"'{i}': '", text), i
