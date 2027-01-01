"""Memorise, hide, recall: letters from real scrambles, and what became of each pair."""
import os
import random
import tempfile

import pytest

from pipeline import bld_recall as recall
from pipeline.bld import PRESETS


@pytest.mark.parametrize("size", recall.SIZES)
def test_a_set_has_the_asked_number_of_pairs(size):
    for seed in range(10):
        parts = recall.build(size, PRESETS["op"], "W", "G", random.Random(seed))
        assert [p["kind"] for p in parts] == ["edge"]
        assert len(parts[0]["letters"]) == 2 * size


def test_a_whole_scramble_has_corners_and_edges_that_are_both_even_or_both_odd():
    odd = 0
    for seed in range(30):
        corners, edges = recall.build("whole", PRESETS["op"], "W", "G", random.Random(seed))
        assert (corners["kind"], edges["kind"]) == ("corner", "edge")           # the order you memorise them in
        assert len(corners["letters"]) % 2 == len(edges["letters"]) % 2         # flips and twists are in the letters too
        odd += len(edges["letters"]) % 2
    assert 0 < odd < 30


def test_a_whole_memo_really_solves_the_cube():
    from pipeline.bld import bld_cube, trace
    from pipeline.cross import random_scramble
    for seed in range(15):
        parts = recall.build("whole", PRESETS["m2"], "Y", "R", random.Random(seed))
        cube = bld_cube(random_scramble(random.Random(seed), 25), "Y", "R")
        for p in parts:
            assert trace(cube, p["kind"], p["letters"], PRESETS["m2"], "Y", "R")["state"] == "done"


def test_each_pair_says_what_became_of_it():
    got = recall.compare(["AB", "CD", "EF", "GH", "IJ", "K"], ["AB", "DC", "GH", "", "XY", "K"])
    assert [x["status"] for x in got] == ["right", "turned", "moved", "missing", "wrong", "right"]
    assert got[1] == {"pair": "CD", "got": "DC", "status": "turned"}


def test_too_few_or_too_many_answers_do_not_break_the_check():
    assert [x["status"] for x in recall.compare(["AB", "CD"], [])] == ["missing", "missing"]
    assert [x["status"] for x in recall.compare(["AB"], ["ab", "CD"])] == ["right"]


def test_a_pair_already_recalled_in_its_own_place_is_not_called_moved():
    assert [x["status"] for x in recall.compare(["AB", "CD"], ["AB", "AB"])] == ["right", "wrong"]


@pytest.fixture(scope="module")
def client():
    os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
    from fastapi.testclient import TestClient
    import app.main as m
    return TestClient(m.app)


def test_the_letters_are_your_own(client):
    s = client.get("/api/bld/methods").json()["setup"]
    before = {k: s[k] for k in ("bld_edge_scheme", "bld_edge_buffer")}
    mine = "BCDEFGHIJKLMNOPQRSTUVWXZ"                                          # no A, and a Z
    assert client.put("/api/settings", json={"bld_edge_scheme": mine, "bld_edge_buffer": "C"}).status_code == 200
    try:
        seen = {x for _ in range(25) for p in client.get("/api/bld/recall?size=6").json()["parts"] for x in "".join(p["pairs"])}
        assert "A" not in seen and "Z" in seen and "C" not in seen              # the buffer is never a letter
    finally:
        client.put("/api/settings", json=before)


def test_the_endpoint_checks_and_refuses_nonsense(client):
    r = client.post("/api/bld/recall", json={"want": ["AB", "CD"], "got": ["ab", "dc"]}).json()
    assert [x["status"] for x in r] == ["right", "turned"]
    assert client.get("/api/bld/recall?size=7").status_code == 422
    assert client.post("/api/bld/recall", json={"want": "AB"}).status_code == 422
    assert client.post("/api/bld/recall", json={"want": ["AB"], "got": [None]}).status_code == 422


def test_every_number_of_pairs_a_round_asks_for_is_offered():
    import re
    from pathlib import Path
    web = Path(__file__).resolve().parents[1] / "web"
    asked = {int(n) for n in re.findall(r"\bsize: (\d+)", (web / "bld-rounds.js").read_text(encoding="utf-8"))}
    assert asked and asked <= set(recall.SIZES)
