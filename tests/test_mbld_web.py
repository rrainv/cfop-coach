"""Multi-blind on screen: the lessons say what the rules do, and the clock reads right."""
import random

from fastapi.testclient import TestClient

from app import mbld
from app.main import app
from pipeline.cross import random_scramble
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)


def lessons():
    return node("const m = await import(web + '/mbld-text.js'); console.log(JSON.stringify([m.LESSONS, m.CHECKS]))", None)


def test_eight_plain_lessons():
    ls, _ = lessons()
    assert len(ls) == 8 and len({l["id"] for l in ls}) == 8
    text = " ".join(t for l in ls for t in [l["title"], l["about"], *l["text"]])
    assert "\u2013" not in text and "\u2014" not in text


def test_the_examples_and_rules_of_the_last_lesson():
    ls, checks = lessons()
    for c in checks:
        r = mbld.result([{"ok": i < c["solved"]} for i in range(c["tried"])], 1000)
        assert (r["points"], r["dnf"]) == (c["points"], c["dnf"]), c
    score = " ".join(ls[-1]["text"])
    assert "10 minutes for each cube below 6" in score and "60 minutes from 6" in score
    assert f"2 cubes get {mbld.limit_ms(2) // 60000} minutes and 5 cubes get {mbld.limit_ms(5) // 60000}" in score


def test_a_cube_is_about_twenty_letters():
    client, rng = TestClient(app), random.Random(3)
    sizes = []
    for _ in range(60):
        m = client.get("/api/bld/memo", params={"scramble": random_scramble(rng, 25)}).json()
        sizes.append(len(m["corners"]) + len(m["edges"]))
    assert 17 <= sum(sizes) / len(sizes) <= 23
