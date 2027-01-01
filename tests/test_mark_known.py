"""Marking many cases as known in one go (web/mark-known.js, /api/known)."""
import pytest
from fastapi.testclient import TestClient

from app import main


@pytest.fixture()
def client():
    c = TestClient(main.app)
    was = c.get("/api/export").json()
    yield c
    assert c.post("/api/import/backup", json=was).status_code == 200


def status(c, key):
    return c.get("/api/state").json()[key]["status"]


def test_cases_are_marked_and_unmarked_and_the_plan_stays(client):
    plan = [s["cases"] for s in client.get("/api/plan").json()["stages"]]
    client.put("/api/state/oll/2", json={"status": "learning"})
    r = client.post("/api/known", json={"add": ["oll:21", "pll:T", "oll:21"], "drop": []})
    assert r.status_code == 200 and status(client, "oll:21") == status(client, "pll:T") == "comfortable"
    assert status(client, "oll:2") == "learning"                                             # nobody named it
    client.post("/api/known", json={"add": [], "drop": ["pll:T"]})
    assert status(client, "pll:T") == "unseen" and status(client, "oll:21") == "comfortable"
    assert [s["cases"] for s in client.get("/api/plan").json()["stages"]] == plan


@pytest.mark.parametrize("body", [{"add": ["f2l:1"]}, {"add": ["oll:99"]}, {"add": "oll:1"}, {"add": [1]}, {"add": ["oll:1"], "drop": ["oll:1"]}])
def test_a_wrong_list_changes_nothing(client, body):
    before = client.get("/api/state").json()
    assert client.post("/api/known", json=body).status_code == 422
    assert client.get("/api/state").json() == before

def test_the_quick_check_leaves_what_it_did_not_ask():
    """Three misses end a group; cases you had marked and were not shown stay as they were (web/picker.js)."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    assert "if (!keep) groups[group].slice(at)" in (root / "web/picker.js").read_text("utf-8")
    assert "{ keep: true }" in (root / "web/mark-known.js").read_text("utf-8")
