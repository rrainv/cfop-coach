"""Left-hand algs for OLL and PLL: each one solves its case, and the switch in Settings leaves started cases alone."""
import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import left_hand
from pipeline.oll import verify_alg
from pipeline.pll import verify_pll_alg

c = TestClient(main.app)
ALGS = left_hand.library(main.DATA["stages"])


def _case(key):
    return main.CASES[key]


def test_every_left_hand_alg_solves_its_case_and_is_led_by_the_left_hand():
    assert len(ALGS) == 57 + 21
    assert [k for k, v in ALGS.items() if not v] == ["pll:Z"]          # its algs turn only the middle and the top
    for key, algs in ALGS.items():
        for alg in algs:
            case = _case(key)
            assert (verify_alg(case["fixed_setup"], alg) if key.startswith("oll") else verify_pll_alg(case["setup"], alg)).ok, (key, alg)
            assert left_hand.lead(alg) > 0, (key, alg)


def test_the_page_gets_the_same_list():
    assert c.get("/api/left").json()["algs"] == ALGS


def _active(key):
    st = c.get("/api/state").json()[key]
    return [*[a["alg"] for a in _case(key)["algs"]], *st["custom_algs"]][st["active_alg"]]


def test_the_switch_changes_only_cases_not_started_and_can_be_taken_back():
    before = c.get("/api/state").json()
    started = "oll:33"
    assert c.post("/api/review", json={"stage": "oll", "case_id": "33", "rating": 3}).status_code == 200
    was = _active(started)
    r = c.post("/api/left", json={"use": True}).json()
    assert r["changed"] > 60 and _active(started) == was
    for key in ("oll:27", "oll:45", "pll:T"):
        if before[key]["status"] == "unseen":
            assert _active(key) == ALGS[key][0]
    assert c.post("/api/left", json={"use": True}).json()["changed"] == 0
    assert c.post("/api/left", json={"use": False}).json()["changed"] == r["changed"]
    after = c.get("/api/state").json()
    for key, st in before.items():
        if key != started:
            assert (after[key]["custom_algs"], after[key]["active_alg"]) == (st["custom_algs"], st["active_alg"]), key


def test_a_started_case_is_named_and_can_go_back_later():
    key = next(k for k in ("pll:Jb", "pll:F", "oll:45", "oll:51") if ALGS.get(k) and c.get("/api/state").json()[k]["status"] == "unseen")
    was, (stage, i) = _active(key), key.split(":")
    assert c.post("/api/left", json={"use": True}).json()["changed"] > 50
    assert _active(key) == ALGS[key][0] != was
    c.put(f"/api/state/{stage}/{i}", json={"status": "mastered"})
    assert key in c.post("/api/left", json={"use": False}).json()["stayed"] and _active(key) == ALGS[key][0]
    c.put(f"/api/state/{stage}/{i}", json={"status": "unseen"})
    r = c.post("/api/left", json={"use": False}).json()
    assert r == {"changed": 1, "stayed": []} and _active(key) == was


def _use(key, alg, add=False):
    stage, i = key.split(":")
    if add:
        assert c.post(f"/api/custom_alg/{stage}/{i}", json={"alg": alg}).status_code == 200
    have = [*[a["alg"] for a in _case(key)["algs"]], *c.get("/api/state").json()[key]["custom_algs"]]
    c.put(f"/api/state/{stage}/{i}", json={"active_alg": have.index(alg)})


def test_taking_it_back_leaves_what_you_added_and_chose_yourself():
    yours, noted, second = "oll:13", "oll:14", "oll:2"
    _use(yours, ALGS[yours][0], add=True)
    assert c.post("/api/left", json={"use": False}).json()["changed"] == 0         # the switch was never on
    assert _active(yours) == ALGS[yours][0]
    _use(second, _case(second)["algs"][1]["alg"])
    own = "R U R' U R U2 R' U"
    _use("oll:27", own, add=True)
    c.post("/api/left", json={"use": True})
    assert _active(second) == ALGS[second][0] and _active("oll:27") == ALGS["oll:27"][0]
    assert c.put("/api/notes", json={"stage": "oll", "case_id": "14", "alg": ALGS[noted][0], "text": "ring finger"}).status_code == 200
    c.post("/api/left", json={"use": False})
    assert _active(yours) == ALGS[yours][0] and _active("oll:27") == own
    assert _active(second) == _case(second)["algs"][1]["alg"]
    assert _active(noted) == _case(noted)["algs"][0]["alg"]
    assert ALGS[noted][0] in c.get("/api/state").json()[noted]["custom_algs"]       # your note hangs on it


@pytest.mark.parametrize("body", [{}, {"use": "yes"}, {"use": 1}])
def test_the_switch_needs_true_or_false(body):
    assert c.post("/api/left", json=body).status_code == 422


def test_a_new_plan_keeps_the_left_hand_algs():
    assert c.post("/api/left", json={"use": True}).json()["changed"] > 50
    try:
        before = {k: _active(k) for k, v in ALGS.items() if v}
        body = {"known": [], "prefs": {}}
        preview = c.post("/api/program/preview", json=body).json()["algs"]
        shown = {k: preview[k] if isinstance(preview[k], str) else _case(k)["algs"][preview[k]]["alg"] for k in before}
        known = {k for k in before if c.get("/api/state").json()[k]["status"] in main.queue.KNOWN}
        assert c.post("/api/program", json={**body, "known": sorted(known)}).status_code == 200
        after = {k: _active(k) for k in before}
        switched = main._setting("left_switch")
        assert switched and all(after[k] == before[k] == shown[k] for k in switched)
    finally:
        c.delete("/api/program"); c.post("/api/left", json={"use": False})
