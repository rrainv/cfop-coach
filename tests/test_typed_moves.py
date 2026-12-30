"""Moves that somebody types or pastes: nothing is dropped in silence, and the apostrophes of web pages count."""
import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline.cube import typed_moves

SUNE = "R U R' U R U2 R'"


@pytest.fixture()
def client():
    with TestClient(main.app) as c:
        yield c


def test_curly_apostrophes_and_brackets_are_read():
    for text in (SUNE, SUNE.replace("'", "\u2019"), "(R U R\u00b4) [U] R U2 R`", "RUR'URU2R'"):
        assert typed_moves(text) == SUNE
    assert typed_moves("Rw U2' M\u2018") == "r U2 M'"


@pytest.mark.parametrize("text, odd", [(SUNE + " Q", "Q"), ("R U hello", "hello"), ("R U R' U R 7", "7"), ("R, U", "R,")])
def test_what_is_no_move_is_named(text, odd):
    with pytest.raises(ValueError, match=f"cannot read \u201c{odd}\u201d"):
        typed_moves(text)


@pytest.mark.parametrize("stage, case", [("oll", "27"), ("two", "sune"), ("sets", "coll-sune-1")])
def test_an_alg_of_your_own(client, stage, case):
    url = f"/api/custom_alg/{stage}/{case}"
    bad = client.post(url, json={"alg": SUNE + " Q"})
    assert bad.status_code == 422 and "cannot read \u201cQ\u201d" in bad.json()["detail"]
    assert "does not solve the case" in client.post(url, json={"alg": "R U R'"}).json()["detail"]
    assert client.post(url, json={"alg": " "}).status_code == 422
    good = client.post(url, json={"alg": SUNE.replace("'", "\u2019")})
    assert good.status_code == 200 and good.json()["alg"] == SUNE


def test_a_pasted_scramble(client):
    for text in ("R U\u2019 F2", "R U' F2"):
        assert client.get("/api/tools/draw", params={"scramble": text}).status_code == 200
