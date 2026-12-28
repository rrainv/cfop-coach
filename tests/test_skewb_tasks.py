"""Skewb exercises, and everything the app serves for the event."""
import random

from fastapi.testclient import TestClient

from app import main
from pipeline import skewb
from pipeline import skewb_cases as sc
from pipeline import skewb_tasks as st

c = TestClient(main.app)


def test_short_layers_are_the_shortest():
    rng = random.Random(2)
    for _ in range(25):
        net = skewb.net(skewb.scramble(rng))
        ways = st.starts(net, 1)
        least = min(w["moves"] for w in ways)
        assert least <= 6
        for w in ways:
            end = skewb.after(net, w["alg"], "scdb")
            assert w["side"] in st.layers(end) and end[w["side"]][2] == w["colour"] and skewb.length(w["alg"], "scdb") == w["moves"]
        if least <= 3:                                                      # try every shorter one by hand
            seen = [net]
            for _ in range(least - 1):
                seen = [skewb.after(n, m, "scdb") for n in seen for m in ("r", "r'", "B", "B'", "l", "l'", "b", "b'")]
                assert not any(st.layers(n) for n in seen)


def test_what_a_layer_leaves():
    rng, seen = random.Random(3), set()
    for _ in range(40):
        t = st.make("next", rng)
        end = skewb.after(t["net"], t["alg"], "scdb")
        side = next(f for f in st.layers(end) if end[f][2] == t["colour"])
        got = st.left(end, side)
        assert (got["corners"] is None) == (t["answer"] == "done") and got["case"] == t["case"]
        if got["case"]:
            assert (sc.by_id()[got["case"]]["set"] == "centres") == (t["answer"] == "done")
        seen.add(t["answer"])
    assert {"pi", "peanut"} <= seen


def test_the_app_serves_it():
    lib = c.get("/api/skewb/cases").json()
    first = lib["cases"][0]["id"]
    assert c.get("/api/skewb/states").json() == {}
    assert c.put(f"/api/state/skewb/{first}", json={"status": "learning"}).status_code == 200
    assert c.get("/api/skewb/states").json()[first]["status"] == "learning"
    assert c.post("/api/skewb/known", json={"ids": [lib["cases"][1]["id"]]}).status_code == 200
    assert c.post("/api/skewb/known", json={"ids": ["nothing"]}).status_code == 404
    assert c.post("/api/review", json={"stage": "skewb", "case_id": first, "rating": 3}).json()["reps"] >= 1
    d = c.get(f"/api/skewb/drill?case={first}").json()
    assert any(w["case"] == first for w in sc.which(skewb.net(d["scramble"])))
    assert c.get("/api/skewb/drill?case=no").status_code == 404
    s = c.get("/api/scramble?event=skewb").json()["scramble"]
    r = c.post("/api/skewb/solve", json={"scramble": s}).json()
    assert skewb.solved(skewb.play(r["solutions"][0], skewb.state(r["net"]), "scdb")) and r["ways"]
    again = c.post("/api/skewb/solve", json={"faces": r["net"]}).json()
    assert again["solutions"] == r["solutions"]
    bad = dict(r["net"], U="WWWWW")
    assert c.post("/api/skewb/solve", json={"faces": bad}).status_code == 422
    assert c.post("/api/skewb/solve", json={"scramble": "R U x9"}).status_code == 422
    t = c.get("/api/skewb/task?kind=layer").json()
    best = c.post("/api/skewb/task", json={"kind": "layer", "scramble": t["scramble"], "text": ""}).json()["best"][0]
    assert c.post("/api/skewb/task", json={"kind": "layer", "scramble": t["scramble"], "text": best["alg"]}).json()["ok"] is (best["moves"] > 0)


def test_your_own_algs_are_checked():
    x = next(k for k in sc.load()["cases"] if len(k["algs"]) > 1)
    url = f"/api/custom_alg/skewb/{x['id']}"
    r = c.post(url, json={"alg": "y " + x["algs"][1]["alg"]})
    assert r.status_code == 200, r.text
    own = r.json()["alg"]
    assert c.get("/api/skewb/states").json()[x["id"]]["custom_info"][0]["moves"] > 0
    assert c.post(url, json={"alg": "R B R"}).status_code == 422
    assert c.request("DELETE", url, json={"alg": own}).status_code == 200
