"""Your own things: setups you type (checked on the simulator) and your letter-pair words."""
import os
import tempfile

import pytest

from pipeline import bld_moves
from pipeline.bld import CORNER_LOC, EDGE_LOC

os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))


def client():
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


@pytest.mark.parametrize("kind", ["corner", "edge"])
def test_default_setups_use_no_wide_turns(kind):
    wide = {k: v["setup"] for k, v in bld_moves.tables("op")[kind].items() if any(t[0].islower() and t[0] not in "xyz" for t in v["setup"].split())}
    assert not wide, wide


@pytest.mark.parametrize("kind", ["corner", "edge"])
def test_every_generated_setup_passes_the_same_check_as_yours(kind):
    for letter, row in bld_moves.tables("op")[kind].items():
        assert bld_moves.check_setup(kind, letter, row["setup"]) == row["alg"], letter


def test_a_setup_that_would_not_work_is_refused_with_the_reason():
    with pytest.raises(ValueError, match="buffer"):
        bld_moves.check_setup("edge", "A", "R")          # R moves UR, the edge buffer
    with pytest.raises(ValueError, match="swap spot"):
        bld_moves.check_setup("edge", "A", "D")          # leaves the target where it was
    with pytest.raises(ValueError):
        bld_moves.check_setup("edge", "B", "")           # the buffer itself


def test_your_setup_replaces_the_default_in_the_table_and_the_solution():
    c = client()
    row = lambda: next(r for r in c.get("/api/bld/table", params={"method": "op"}).json()["edge"] if r["letter"] == "D")
    assert row()["setup"] == "" and not row()["mine"]
    r = c.put("/api/bld/setup", json={"kind": "edge", "letter": "D", "setup": "D D'"})
    assert r.status_code == 200 and row()["setup"] == "D D'" and row()["mine"] and row()["alg"].startswith("D D' R U R'")
    assert c.put("/api/bld/setup", json={"kind": "edge", "letter": "D", "setup": "R"}).status_code == 422
    assert c.put("/api/bld/setup", json={"kind": "edge", "letter": "D", "setup": "hello"}).status_code == 422
    assert c.put("/api/bld/setup", json={"kind": "edge", "letter": "D", "setup": None}).status_code == 200      # back to default
    assert row()["setup"] == "" and not row()["mine"]


def test_words_for_any_pair_of_letters_survive_a_round_trip_through_csv():
    c = client()
    assert c.put("/api/bld/word/ZZ", json={"word": "zig zag"}).status_code == 200
    assert c.put("/api/bld/word/A1", json={"word": "no"}).status_code == 422
    out = c.get("/api/bld/words.csv")
    assert out.status_code == 200 and "ZZ,zig zag" in out.text
    r = c.post("/api/bld/words/import", json={"text": "pair,word\nZZ,other\nQX,\"quick, fox\"\n??,bad\n", "replace": False}).json()
    assert r == {"added": 1, "kept": 1, "skipped": 1}
    assert c.get("/api/bld/words").json()["QX"] == "quick, fox" and c.get("/api/bld/words").json()["ZZ"] == "zig zag"
    c.post("/api/bld/words/import", json={"text": "ZZ,other", "replace": True})
    assert c.get("/api/bld/words").json()["ZZ"] == "other"


def test_a_grid_shaped_csv_is_read_too():
    c = client()
    r = c.post("/api/bld/words/import", json={"text": ",A,B\nJ,jaw,jab\nK,,kebab\n", "replace": True}).json()
    words = c.get("/api/bld/words").json()
    assert r["added"] == 3 and words["JA"] == "jaw" and words["JB"] == "jab" and words["KB"] == "kebab"


def test_a_grid_with_a_language_tag_and_an_extra_column_is_still_a_grid():
    c = client()
    r = c.post("/api/bld/words/import", json={"text": 'en,A,B,ʧ,\nM,"may","""yes""",cha,\nʧ,"x","y",z,\n', "replace": True}).json()
    words = c.get("/api/bld/words").json()
    assert r["added"] == 2 and words["MA"] == "may" and words["MB"] == '"yes"'


def test_a_file_with_several_words_per_pair_keeps_them_as_ideas():
    c = client()
    c.put("/api/bld/word/NA", json={"word": "mine"})
    r = c.post("/api/bld/words/import", json={"text": 'NA\tNAIL<br>"NAH"<br>NAIL\nNB\tNOTEBOOK<br>NOSE BLEED\nʧA\tX<br>Y\n', "replace": False}).json()
    assert r == {"added": 1, "kept": 1, "skipped": 1}
    words = c.get("/api/bld/words").json()
    assert words["NA"] == "mine" and words["NB"] == "NOTEBOOK"                     # the first idea fills an empty pair
    assert c.get("/api/bld/ideas/NA").json() == ["NAIL", '"NAH"']
    assert c.get("/api/bld/ideas/QQ").json() == []
