"""The FTO pages: the modules load, the case finder names every case of the top, and the addresses answer."""
import random

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import fto_api, main
from pipeline import fto, fto_cases, fto_tasks
from tests.test_fto_cases import solved_when_held
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

# the addresses on their own, so that this works before and after app/main.py includes the router
app = FastAPI()
app.include_router(fto_api.router)
c = TestClient(app)
CASES = fto_cases.load()["cases"]


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        main.con.execute("DELETE FROM case_state WHERE stage='fto'")
    yield
    with main.con:
        main.con.execute("DELETE FROM case_state WHERE stage='fto'")


def test_the_modules_parse_and_the_pictures_draw():
    stub = "globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: { dataset: {} } };"
    got = node(stub + """const r = await import(web + '/fto-rules.js'), t = await import(web + '/fto-text.js'), m = await import(web + '/fto3d.js');
        const { execFileSync } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
        for (const f of ['fto', 'fto-data', 'fto-lib', 'fto-plan', 'fto-text', 'fto-tasks', 'fto-find', 'fto-rules'])
          execFileSync(process.execPath, ['--check', fileURLToPath(new URL(web + '/' + f + '.js'))]);
        console.log(JSON.stringify(data.map(c => [m.ftoNet(c.pic).startsWith('<svg'), m.ftoPic(c.pic, 100, 'flat').startsWith('<svg')])))""", CASES[::7])
    assert all(a and b for a, b in got)


def test_the_case_data_is_what_the_pages_expect():
    assert {x["set"] for x in CASES} <= {*fto_cases.SETS, "whole"}
    for x in CASES:
        assert len(x["pic"]) == 72 and x["view"] in ("net", "flat") and x["clue"] and x["name"] and x["algs"], x["id"]


def test_the_finder_finds_every_case_of_the_top():
    for x in CASES:
        mode = next((m for m, sets in fto_api.FINDER.items() if x["set"] in sets), None)
        if not mode:
            continue
        for turn in fto_cases.TURNS:
            alg = x["algs"][0]
            s = fto.play(fto.undo(fto_cases.join(turn, alg["turn"], alg["alg"], alg["last"], fto.undo(turn))))
            if mode == "whole":                              # the puzzle itself held another way
                s = fto.play(fto.undo(fto_cases._relabel(alg["alg"], fto_cases.TURNS.index(turn))))
            given = {i: s[i] for i in fto_cases.FREE_TOP if mode == "whole" or (fto.KEYS[i][0][0] == "corner") == (mode == "formed")}
            r = c.post("/api/fto/finder", json={"mode": mode, "stickers": given}).json()
            hit = next((h for h in r["cases"] if h["case"] == x["id"]), None)
            assert hit and hit["sure"] and not r["solved"], (x["id"], turn)
            # what it says to do solves it
            if mode == "whole":
                assert solved_when_held(s, hit["hold"], alg["alg"]) and not hit["turn"], (x["id"], turn)
                continue
            way = fto_cases.join(hit["turn"], alg["turn"], alg["alg"], alg["last"], hit["last"])
            assert fto.solved(fto.play(way, s)), (x["id"], turn)


def test_the_finder_gives_a_turn_only_when_it_is_sure():
    """One sticker leaves one case, but two ways it can lie. With all stickers given it is sure, as the test above asks."""
    r = c.post("/api/fto/finder", json={"mode": "formed", "stickers": {"0": "BR"}}).json()["cases"]
    assert [x["case"] for x in r] == ["triple-1"] and not r[0]["sure"]


def test_the_finder_refuses_nonsense():
    assert c.post("/api/fto/finder", json={"mode": "x", "stickers": {}}).status_code == 422
    assert c.post("/api/fto/finder", json={"mode": "formed", "stickers": {"0": "Q"}}).status_code == 422
    assert c.post("/api/fto/finder", json={"mode": "formed", "stickers": {"a": "U"}}).status_code == 422


def test_cases_states_and_known():
    assert [x["id"] for x in c.get("/api/fto/cases").json()["cases"]] == [x["id"] for x in CASES]
    assert c.get("/api/fto/states").json() == {}
    ids = [x["id"] for x in CASES if x["set"] == "insert"]
    got = c.post("/api/fto/known", json={"ids": ids}).json()
    assert set(got) == set(ids) and all(s["status"] == "comfortable" and s["due"] for s in got.values())
    assert c.post("/api/fto/known", json={"ids": ["no-such"]}).status_code == 404


def test_an_alg_of_your_own_is_checked():
    x = next(k for k in CASES if k["set"] == "triple")
    a = x["algs"][0]
    alg = fto_cases.join(a["turn"], a["alg"], a["last"])
    assert fto_api.own(x["id"], alg)
    for bad, status in (("R", 422), ("", 422), ("Q", 422)):
        with pytest.raises(Exception) as e:
            fto_api.own(x["id"], bad)
        assert e.value.status_code == status
    assert fto_api.custom_info({"case_id": x["id"], "custom_algs": [alg]})[0]["moves"] == fto.length(alg)


def test_the_drill_leaves_the_case():
    for x in random.Random(2).sample(CASES, 12):
        r = c.get("/api/fto/drill", params={"case": x["id"]}).json()
        assert any(m["case"] == x["id"] for m in fto_cases.matches(fto.play(r["scramble"]))), x["id"]
    assert c.get("/api/fto/drill", params={"case": "no-such"}).status_code == 404


def test_the_exercises_over_the_addresses():
    for kind in fto_tasks.KINDS:
        x = c.get("/api/fto/task", params={"kind": kind}).json()
        r = c.post("/api/fto/task", json={"kind": kind, "scramble": x["scramble"], "text": x["ways"][0]["alg"]}).json()
        assert r["ok"] and r["moves"] == x["ways"][0]["moves"]
    assert c.get("/api/fto/task", params={"kind": "x"}).status_code == 404
    assert c.post("/api/fto/task", json={"kind": "centre", "scramble": "R", "text": "nonsense"}).status_code == 422
