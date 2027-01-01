"""What to expect at a competition (web/expect-rules.js, /api/solve-list/latest)."""
from fastapi.testclient import TestClient

from app import main
from tests.test_player import node, pytestmark  # noqa: F401

c = TestClient(main.app)


def run(code, data=None):
    return node("const m = await import(web + '/expect-rules.js'); " + code, data)


def test_even_solves_give_an_even_round():
    got = run("const e = m.expect('3x3', Array(30).fill(20000)); console.log(JSON.stringify([e.low, e.mid, e.high, e.lucky, e.dnf, m.under(e, 20000), m.under(e, 20001), m.expect('3x3', Array(19).fill(20000))]))")
    assert got == [20000, 20000, 20000, 20000, 0, 0, 1, None]


def test_the_chances_agree_with_what_can_be_worked_out():
    """Half of the solves are 10 s and half a DNF: an average of 5 stands with at most one DNF (6 of 32), a best of 3 with any success (7 of 8)."""
    got = run("const t = Array.from({ length: 50 }, (_, i) => i % 2 ? 10000 : null);"
              "console.log(JSON.stringify([1 - m.expect('3x3', t).dnf, 1 - m.expect('4bld', t).dnf, 1 - m.expect('6x6', t).dnf, m.makesCutoff(t, { attempts: 2, time: 10001 }), m.makesCutoff(t, { attempts: 2, time: 10000 })]))")
    for have, want in zip(got, (6 / 32, 7 / 8, 1 / 8, 3 / 4, 0)):
        assert abs(have - want) < .015, (have, want)


def test_the_same_solves_give_the_same_numbers_and_the_order_is_right():
    got = run("const t = Array.from({ length: 50 }, (_, i) => 15000 + 137 * i), a = m.expect('3x3', t), b = m.expect('3x3', t); console.log(JSON.stringify([a.mid === b.mid, a.lucky < a.low && a.low < a.mid && a.mid < a.high, Math.abs(a.mid - 18356) < 150]))")
    assert got == [True, True, True]


def test_a_chance_is_never_a_promise():
    assert run("console.log(JSON.stringify([0, .004, .5, .996, 1].map(m.percent)))") == ["less than 1%", "less than 1%", "about 50%", "more than 99%", "more than 99%"]


def test_only_practice_counts():
    for session, ms, penalty in (("a", 1000, ""), ("warm-up", 2000, ""), ("competition rounds", 3000, ""), ("b", 4000, "+2"), ("b", 5000, "DNF")):
        assert c.post("/api/solves", json={"event": "fto", "session": session, "time_ms": ms, "penalty": penalty}).status_code == 200
    assert c.get("/api/solve-list/latest", params={"event": "fto"}).json()["times"] == [None, 6000, 1000]
    assert c.get("/api/solve-list/latest", params={"event": "fto", "n": 1}).json()["times"] == [None]

def test_the_time_limit_makes_a_dnf():
    got = run("const t = Array.from({ length: 30 }, (_, i) => 590000 + 2000 * i); console.log(JSON.stringify([m.within(t, 600000).filter(x => x !== null).length, m.expect('6x6', m.within(t, 600000)).dnf > .95, m.within([null, 5], 0), m.within([600000, 599990], 600000)]))")
    assert got == [5, True, [None, 5], [None, 599990]]
