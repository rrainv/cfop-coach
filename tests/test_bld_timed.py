"""Timed blindfolded algs: which cases a round takes, what comes once more, and which ones are slow."""
from fastapi.testclient import TestClient

from app.main import app
from tests.test_player import node, pytestmark  # noqa: F401

c = TestClient(app)


def run(expr, data=None):
    return node(f"const m = await import(web + '/bld-timed-rules.js'); console.log(JSON.stringify({expr}))", data)


def tried(case, ms, wrong=0):
    return {"ids": [case], "tries": 1, "wrong": wrong, "ms": ms}


def test_the_time_of_a_case_is_the_middle_of_its_last_three_good_tries():
    t = run("m.timesOf(data)", [tried("a", 9000), tried("a", 3000), tried("b", 1, 1), tried("a", 2000), tried("a", 500, 1), tried("a", 4000)])
    assert t["a"] == {"ms": 3000, "tries": 5, "wrong": 1, "at": 5, "failed": False}
    assert t["b"]["ms"] is None and t["b"]["failed"]


def test_a_round_has_the_slowest_some_new_and_some_old():
    ids = [f"c{i}" for i in range(30)]
    rounds = [tried(f"c{i}", 1000 + 100 * i) for i in range(20)] + [tried("c0", 1000, 1)]
    for deal in run("Array.from({ length: 200 }, () => m.dealTimed(data.ids, m.timesOf(data.rounds)))", {"ids": ids, "rounds": rounds}):
        assert len(deal) == len(set(deal)) == 10
        assert {"c0", "c19", "c18", "c17", "c16"} <= set(deal)                  # wrong last time, then the slowest
        assert sum(int(x[1:]) >= 20 for x in deal) == 3 and {"c1", "c2"} <= set(deal)
    assert sorted(run("m.dealTimed(data, {})", ids[:5])) == ids[:5] and len(run("m.dealTimed(data, {})", ids)) == 10


def test_what_comes_once_more():
    tries = [{"id": "a", "ok": True, "ms": 5000}, {"id": "b", "ok": False, "ms": 100}, {"id": "c", "ok": True, "ms": 900}, {"id": "d", "ok": True, "ms": 9000}]
    assert run("m.onceMore(data)", tries) == ["b", "d"]
    assert run("m.onceMore(data)", [*tries[:1], *tries[2:], tries[1]]) == ["d", "b"]      # b was the last one, so it waits one case
    assert run("m.onceMore(data, { a: 5, c: 1, d: 60 })", tries) == ["b", "a"]            # d is slow only because it is long
    assert run("m.onceMore(data)", tries[:3]) == []


def test_slow_needs_five_times():
    rounds = [tried(x, ms) for x, ms in zip("abcde", (1000, 1100, 1200, 1300, 2000))]
    assert run("m.slowOnes([...'abcdef'], m.timesOf(data))", rounds) == {"usual": 1200, "moves": 0, "timed": 5, "slow": ["e"]}
    assert run("m.slowOnes([...'abcdef'], m.timesOf(data))", rounds[:4]) is None


def test_a_long_alg_is_not_slow_for_its_length():
    moves = {**{f"e{i}": 7 for i in range(20)}, **{f"c{i}": 17 for i in range(10)}}
    even = [tried(x, 1000 + 150 * n) for x, n in moves.items()]                 # the same speed for all of them
    data = {"moves": moves, "rounds": even}
    assert run("m.slowOnes(Object.keys(data.moves), m.timesOf(data.rounds), data.moves).slow", data) == []
    data["rounds"] = [*even, *[tried("e3", 4000)] * 3]
    assert run("m.slowOnes(Object.keys(data.moves), m.timesOf(data.rounds), data.moves)", data) == {"usual": 2050, "moves": 7, "timed": 30, "slow": ["e3"]}
    assert "e3" in run("m.dealTimed(Object.keys(data.moves), m.timesOf(data.rounds), data.moves)", data)


def test_a_timed_try_is_kept_and_changes_no_review():
    case = next(x["id"] for x in c.get("/api/bld/library").json()["cases"] if x["set"] == "corner")
    before = c.get("/api/bld/states").json()
    body = {"kind": "timed", "stage": "bldalg", "ids": [case], "tries": 1, "wrong": 0, "ms": 2345.6}
    assert c.post("/api/rounds", json=body).status_code == 200
    assert c.get("/api/rounds?kind=timed").json()[-1]["ids"] == [case] and c.get("/api/bld/states").json() == before
    assert c.get("/api/rounds?kind=speed").json() == []
    assert c.post("/api/rounds", json={**body, "ids": [case, case]}).status_code == 422
    assert c.post("/api/rounds", json={**body, "ids": ["nothing"]}).status_code == 404


def test_every_set_has_a_line_above_its_letters():
    """Parity and LTCT had none, and a round against the clock stopped before it began."""
    got = node("""const d = await import(web + '/bld-data.js'); d.SB.buffers = { edge: 'B', corner: 'E' };
        console.log(JSON.stringify(d.SETS.map(([set]) => d.kindLine({ set, kind: set === 'edge' ? 'edge' : 'corner', turn: 'twist' }))))""", None)
    assert got == ["Corners, from your buffer E", "Corners, from your buffer E", "Edges, from your buffer B", "Two twisted corners", "Parity", "LTCT"]
