"""4x4 and 5x5 blindfolded: the library's addresses, and the page modules that need no page."""
import random
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.bigbld_api import exists, make_router
from app.db import connect
from pipeline import bigbld as bb
from pipeline import nxn
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
ALPHA = bb.ALPHA


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    app = FastAPI()
    app.include_router(make_router(connect(tmp_path_factory.mktemp("bigbld") / "t.db"), lambda: datetime.now(timezone.utc)))
    return TestClient(app)


@pytest.fixture(scope="module")
def libs(client):
    return {e: client.get(f"/api/{e}/cases").json() for e in ("fourbld", "fivebld")}


@pytest.fixture(scope="module")
def setup(client):
    return client.get("/api/bigbld/setup").json()


def test_every_set_is_whole(libs):
    count = lambda e: {s["id"]: sum(c["set"] == s["id"] for c in libs[e]["cases"]) for s in libs[e]["sets"]}
    assert count("fourbld") == {"r2": 23, "wing": 506, "x": 506, "corner": 378, "parity": 24}
    assert count("fivebld") == {"r2": 23, "wing": 506, "x": 506, "t": 506, "corner": 378, "edge": 440, "turned": 122, "parity": 23}
    for e in libs:
        assert all(c["algs"] and exists(c["id"]) == (c["stage"] == "bigbld") for c in libs[e]["cases"])


@pytest.mark.parametrize("event", ["fourbld", "fivebld"])
def test_a_drill_starts_from_a_cube_its_alg_solves(client, libs, event):
    rng, n = random.Random(2), 4 if event == "fourbld" else 5
    by_set: dict = {}
    for c in libs[event]["cases"]:
        by_set.setdefault(c["set"], []).append(c["id"])
    for ids in by_set.values():
        for cid in rng.sample(ids, 5):
            d = client.get(f"/api/{event}/drill", params={"case": cid}).json()
            assert nxn.play(d["alg"], n, d["state"]) == bb.target(n), cid


def test_four_has_no_five_cases(client):
    for cid in ("t-CAB", "edge-BCD", "flip-AB"):
        assert client.get("/api/fourbld/drill", params={"case": cid}).status_code == 404
    assert client.get("/api/fivebld/drill", params={"case": "cpar-4"}).status_code == 404
    assert client.get("/api/bigbld/case", params={"id": "wing-KKA"}).status_code == 404


@pytest.mark.parametrize("event", ["fourbld", "fivebld"])
def test_the_memo_the_app_gives_is_traced_and_recalled(client, event):
    rng, n = random.Random(5), 4 if event == "fourbld" else 5
    odd_midges = 0
    for _ in range(12):
        sc = bb.scramble(n, rng)
        m = client.get(f"/api/{event}/memo", params={"scramble": sc}).json()
        odd_midges += bool(m["parity"].get("midge"))
        letters = {o: "".join(v["letters"]) for o, v in m["orbits"].items()}
        turned = {o: "".join(v["turned"]) for o, v in m["orbits"].items() if o in ("corner", "midge")}
        for orbit, text in letters.items():
            t = client.post(f"/api/{event}/trace", json={"scramble": sc, "orbit": orbit, "letters": text}).json()
            assert t["correct"], (sc, orbit, t)
        body = {"scramble": sc, "orbits": letters, "turned": turned}
        assert client.post(f"/api/{event}/recall", json=body).json()["all_correct"], sc
        assert client.post(f"/api/{event}/recall", json={**body, "memo": letters}).json()["all_correct"], sc
    assert odd_midges or n == 4


def test_a_wrong_letter_and_an_unknown_one(client):
    sc = bb.scramble(4, random.Random(1))
    m = client.get("/api/fourbld/memo", params={"scramble": sc}).json()
    right = m["orbits"]["wing"]["letters"]
    ok = client.post("/api/fourbld/trace", json={"scramble": sc, "orbit": "wing", "letters": right[:1]}).json()
    bad = next(x for x in ALPHA if x not in ok["next"])
    got = client.post("/api/fourbld/trace", json={"scramble": sc, "orbit": "wing", "letters": right[:1] + [bad]}).json()
    assert got["wrong"] == 1 and not got["correct"]
    assert client.post("/api/fourbld/trace", json={"scramble": sc, "orbit": "wing", "letters": "Z"}).status_code == 422
    assert client.post("/api/fourbld/trace", json={"scramble": sc, "orbit": "t", "letters": ""}).status_code == 422
    assert client.get("/api/fourbld/memo", params={"scramble": sc, "turn": "R"}).status_code == 422


def test_holds(client):
    four = client.get("/api/fourbld/holds", params={"scramble": client.get("/api/fourbld/scramble").json()["scramble"]}).json()
    assert not four["fixed"] and len(four["holds"]) == 24
    assert client.get("/api/fivebld/holds", params={"scramble": bb.scramble(5, random.Random(1))}).json()["fixed"]


def test_own_algs_are_checked_on_the_big_cube(client, libs):
    case = next(c for c in libs["fourbld"]["cases"] if c["id"] == "wing-KAB")
    post = lambda alg, cid="wing-KAB": client.post("/api/fourbld/alg", json={"case": cid, "alg": alg})
    assert post(case["algs"][0]["notation"]).status_code == 409
    assert post("R U R'").status_code == 422
    assert post("[2R, ").status_code == 422
    other = case["algs"][0]["alg"] + " U U'"
    assert post(other).json()["custom_algs"] == [other]
    state = client.get("/api/fivebld/states").json()["wing-KAB"]          # shared by both events
    assert state["custom_info"] == [{"alg": other, "clean": True}]
    assert client.request("DELETE", "/api/fourbld/alg", json={"case": "wing-KAB", "alg": other}).json() == {"custom_algs": []}


def test_known_keeps_what_you_know_better(client):
    ids = ["x-CAB", "corner-EBC", "cpar-4"]
    states = client.post("/api/fourbld/known", json={"ids": ids}).json()
    assert {states[i]["status"] for i in ids} == {"comfortable"} and states["x-CAB"]["stage"] == "bigbld"
    assert states["corner-EBC"]["stage"] == "bldalg"
    assert client.post("/api/fourbld/known", json={"ids": ["t-CAB"]}).status_code == 404


def test_parity_of_the_five(client):
    r = client.get("/api/fivebld/parity", params={"midge": "A", "corner": "B"}).json()
    assert r["alg"] and r["length"] == len(r["alg"].split())
    assert client.get("/api/fivebld/parity", params={"midge": "B", "corner": "B"}).status_code == 422


def test_other_letters_and_buffer(tmp_path):
    app = FastAPI()
    app.include_router(make_router(connect(tmp_path / "t.db"), lambda: datetime.now(timezone.utc)))
    c = TestClient(app)
    scheme = ALPHA[::-1]
    got = c.put("/api/bigbld/setup", json={"wing_scheme": scheme, "wing_buffer": scheme[0]}).json()
    assert got["orbits"]["wing"]["buffer"] == "A"
    cases = [x for x in c.get("/api/fourbld/cases").json()["cases"] if x["set"] == "wing"]
    assert len(cases) == 506 and all(x["id"].startswith("wing-A") for x in cases)
    assert cases[0]["letters"] == [scheme[ALPHA.index(x)] for x in cases[0]["targets"]]
    assert c.put("/api/bigbld/setup", json={"wing_scheme": "AB"}).status_code == 422


# ---------------- the page modules ----------------
def test_the_modules_parse():
    for f in ("bigbld.js", "bigbld-data.js", "bigbld-lib.js", "bigbld-plan.js", "bigbld-find.js"):
        r = subprocess.run([shutil.which("node"), "--check", str(WEB / f)], capture_output=True, text=True)
        assert r.returncode == 0, r.stderr
        assert "\u2013" not in (WEB / f).read_text("utf-8") and "\u2014" not in (WEB / f).read_text("utf-8")


def test_the_plan_holds_every_case_once_in_small_stages(libs):
    for event, lib in libs.items():
        stages = node("const m = await import(web + '/bigbld-data.js'); console.log(JSON.stringify(m.stagesOf(data[0], data[1])))", [event, lib["cases"]])
        ids = [i for s in stages for i in s["cases"]]
        assert len(ids) == len(set(ids)) and max(len(s["cases"]) for s in stages) <= 100
        assert len({s["id"] for s in stages}) == len(stages)
        want = {c["id"] for c in lib["cases"] if c["set"] in ("r2", "wing", "x", "t", "edge", "parity")}
        assert set(ids) == want
        lessons = node("const m = await import(web + '/bigbld-text.js'); console.log(JSON.stringify(m.LESSONS))", None)
        assert all(1 <= s["n"] <= len(lessons[event]) for s in stages)
        # a stage goes by the number of its lesson, so a course in another order has to move the numbers with it
        lead = {"r2": "r2", "parity": "parity", "x-direct": "commutator", "x-setup": "centre-setups", "wing": "wing-commutators", "own": "centre-setups"} if event == "fourbld" \
            else {"t": "t-commutators", "edge": "midges", "parity": "parity", "r2": "from-four", "x": "from-four", "wing": "from-four", "own": "t-commutators"}
        for s in stages:
            key = next(k for k in sorted(lead, key=len, reverse=True) if s["id"] == k or s["id"].startswith(k + "-"))
            assert lessons[event][s["n"] - 1]["id"] == lead[key], (event, s["id"])


def test_no_long_page(libs):
    for event, lib in libs.items():
        sizes = node("""const m = await import(web + '/bigbld-data.js');
          console.log(JSON.stringify([...new Set(data.map(c => c.set))].flatMap(set => (m.partsOf(data, set).length ? m.partsOf(data, set) : ['']).map(part =>
            m.shown(data, { set, part }, () => ({ status: 'unseen' })).length))))""", lib["cases"])
        assert sum(sizes) == len(lib["cases"]) and max(sizes) <= 100, event


def test_search_and_own_alg_keys(libs):
    out = node("""const m = await import(web + '/bigbld-data.js');
      const find = q => m.shown(data, { set: 'r2', q }, () => ({ status: 'unseen' })).map(c => c.id);
      const c = data.find(c => c.id === 'corner-EBC');
      const algs = m.algsOf(c, { custom_algs: ['R U', 'F'], custom_info: [{ alg: 'R U', clean: false }, { alg: 'F', clean: true }] });
      console.log(JSON.stringify([find('AB'), find(data.find(c => c.id === 'wing-KAB').places.join(' ')), algs.filter(a => a.custom).map(a => a.key - c.own_from)]))""",
      libs["fourbld"]["cases"])
    assert {"wing-KAB", "x-CAB"} <= set(out[0]) and "wing-KAB" in out[1] and out[2] == [1]


def test_the_finder_and_the_net(setup):
    out = node("""const m = await import(web + '/bigbld-data.js'), out = {};
      for (const [orbit, o] of Object.entries(data.orbits)) for (const n of Object.keys(o.places[0].cells)) {
        const taps = m.taps(o.places, orbit, n);
        out[`${orbit} ${n}`] = [taps.size, new Set([...taps.values()].map(p => p.speffz)).size];
      }
      const c = { orbit: 'wing', buffer: 'K', targets: ['A', 'B'] };
      const net = m.markedNet(data.solved['4'], { marks: m.marksOf(c, data, 4) });
      const grey = m.only(m.cellsOf(c, data, 4))(data.solved['4']);
      console.log(JSON.stringify([out, (net.match(/<rect x/g) || []).length, (net.match(/<text/g) || []).length, [...grey].filter(x => x !== 'X').length,
        m.caseId('midge', [{ speffz: 'B' }, { speffz: 'C' }, { speffz: 'D' }])]))""", setup)
    for key, (cells, letters) in out[0].items():
        assert letters == 24 and cells == (48 if key.startswith("wing") else 24), key
    assert out[1:] == [96, 3, 6, "edge-BCD"]
