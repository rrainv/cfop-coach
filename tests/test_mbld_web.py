"""Multi-blind on screen: the lessons say what the rules do, and the clock reads right."""
import random

from fastapi.testclient import TestClient

from app import mbld
from app.main import app
from pipeline.cross import random_scramble
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)


def lessons():
    return node("const m = await import(web + '/mbld-text.js'); console.log(JSON.stringify([m.LESSONS, m.CHECKS]))", None)


def words(text):
    """Every string of a lesson's text: paragraphs, numbered steps and table cells."""
    for p in text:
        if isinstance(p, str):
            yield p
        elif isinstance(p, list):
            yield from p
        else:
            yield from (x for row in p["table"] for x in row)


def test_nine_plain_lessons_that_lead_somewhere():
    ls, _ = lessons()
    assert len(ls) == 9 and len({l["id"] for l in ls}) == 9
    assert {"ready", "two", "words", "places", "review", "order", "count", "score"} <= {l["id"] for l in ls}
    for l in ls:
        assert l["doit"], l["id"]
        for page, button, what in l["doit"]:
            assert page in ("attempt", "results", *(f"practice:{m}" for m in ("recall", "memo", "delayed", "places"))) and button and what.endswith("."), (l["id"], page)
    text = " ".join(t for l in ls for t in [l["title"], l["about"], *words(l["text"]), *l.get("slips", []), *(x for d in l["doit"] for x in d)])
    assert "\u2013" not in text and "\u2014" not in text


def test_the_examples_and_rules_of_the_last_lesson():
    ls, checks = lessons()
    for c in checks:
        r = mbld.result([{"ok": i < c["solved"]} for i in range(c["tried"])], 1000)
        assert (r["points"], r["dnf"]) == (c["points"], c["dnf"]), c
    score = " ".join(words(ls[-1]["text"]))
    assert [r[:3] for r in next(p for p in ls[-1]["text"] if isinstance(p, dict))["table"][1:]] == [[str(c[k]) for k in ("solved", "tried", "points")] for c in checks]
    assert "10 minutes for each cube below 6" in score and "60 minutes from 6" in score
    assert f"2 cubes get {mbld.limit_ms(2) // 60000} minutes and 5 cubes get {mbld.limit_ms(5) // 60000}" in score


def test_the_worked_memo_is_what_the_tracer_reads():
    worked, route, ls = node("const m = await import(web + '/mbld-text.js'); console.log(JSON.stringify([m.WORKED, m.ROUTE, m.LESSONS]))", None)
    client = TestClient(app)
    for n, cube in enumerate(worked, 1):
        m = client.get("/api/bld/memo", params={"scramble": cube["scramble"]}).json()
        assert (" ".join(m["edge_pairs"]), " ".join(m["corner_pairs"])) == (cube["edges"], cube["corners"])
        assert not m["edge_flips"] and not m["corner_twists"] and not m["parity"]                     # "no flips, twists or parity"
        assert (m["scheme"]["edge_buffer"], m["scheme"]["corner_buffer"], m["scheme"]["top"], m["scheme"]["front"]) == ("B", "E", "W", "G")
        for kind in ("edges", "corners"):                                                            # the route holds every pair, in order
            assert " ".join(r[3] for r in route if r[1] == n and r[2] == kind) == cube[kind]
    for place, _, _, pairs, pictures in route:                                                       # a picture begins with its pair's first letter
        for pair, word in zip(pairs.split(), pictures.split(", "), strict=True):
            assert word[0].upper() == pair[0] and pair[1] in word[1:].upper(), (place, pair, word)
    shown = " ".join(words(next(l for l in ls if l["id"] == "worked")["text"]))
    assert all(c["scramble"] in shown for c in worked)


def test_a_cube_is_about_twenty_letters():
    client, rng = TestClient(app), random.Random(3)
    sizes = []
    for _ in range(60):
        m = client.get("/api/bld/memo", params={"scramble": random_scramble(rng, 25)}).json()
        sizes.append(len(m["corners"]) + len(m["edges"]))
    assert 17 <= sum(sizes) / len(sizes) <= 23
