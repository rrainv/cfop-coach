"""The default words for letter pairs. The real list is never fetched here: a made-up one stands in for it."""
import string

import pytest

from app import colpi, main
from fastapi.testclient import TestClient


@pytest.fixture()
def client(monkeypatch):
    c = TestClient(main.app)
    grid = ["en," + ",".join(string.ascii_uppercase) + ",ʧ,"] + [a + "," + ",".join(f'"{a}{b} THING"' for b in string.ascii_uppercase) + ',"SOUND",' for a in string.ascii_uppercase]
    grid[1] = grid[1].replace("AB THING", "FUCK IT").replace("AC THING", '""AWW""')
    monkeypatch.setattr(colpi, "fetch", lambda: "\n".join(grid))
    c.delete("/api/bld/defaults")
    yield c
    c.delete("/api/bld/defaults")
    for p in ("AD", "AE"):
        c.put("/api/bld/word/" + p, json={"word": ""})


def test_the_list_is_read_and_crude_words_are_left_out(client):
    r = client.post("/api/bld/defaults", json={}).json()
    got = client.get("/api/bld/defaults").json()
    assert r["left_out"] == 1 and len(got) == r["words"] == 675
    assert got["AD"] == "ad thing" and got["ZY"] == "zy thing" and got["AC"] == "aww" and "AB" not in got
    assert client.post("/api/bld/defaults", json={"all": True}).json()["words"] == 676


def test_your_own_word_comes_first_and_only_it_is_yours(client):
    client.put("/api/bld/word/AD", json={"word": "advert"})
    client.post("/api/bld/defaults", json={})
    o = client.get("/api/bld/options?pairs=AD,AE").json()
    assert o["AD"] == {"mine": "advert", "ideas": ["ad thing"]} and o["AE"] == {"mine": "", "ideas": ["ae thing"]}
    assert client.get("/api/bld/words").json().get("AE") is None and "ae thing" not in client.get("/api/bld/words.csv").text


def test_a_page_that_is_not_the_list_changes_nothing(client, monkeypatch):
    client.post("/api/bld/defaults", json={})
    monkeypatch.setattr(colpi, "fetch", lambda: "<html>moved</html>")
    assert client.post("/api/bld/defaults", json={}).status_code == 502
    monkeypatch.setattr(colpi, "fetch", lambda: (_ for _ in ()).throw(OSError("offline")))
    assert client.post("/api/bld/defaults", json={}).status_code == 502
    assert len(client.get("/api/bld/defaults").json()) == 675
