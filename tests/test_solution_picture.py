"""Your moves kept with a solve, the Roux split, turns a second, and the picture of a result."""
import random

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import solve_split as ss
from pipeline.cube import Cube
from pipeline.scrambles import dataset, inverse
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)
CASES = dataset()["stages"]
CORNERS = ["R U R' U R U2 R'", "R U R' U' R' F R2 U' R' U' R U R' F'", "F R U R' U' F'", "R U R' U' R' F R F'"]      # leave both blocks alone


def pick(rng, kinds, n):
    out = []
    while len(out) < n:
        m = rng.choice(kinds)
        if not out or out[-1][0] != m[0]:
            out.append(m + rng.choice(["", "'", "2"]))
    return " ".join(out)


@pytest.mark.parametrize("hold", ["", "z2", "x", "y", "z y"])
def test_a_roux_solve_is_split_where_it_was_built(hold):
    """Built backwards: slices and turns of the top last, a corner alg before them, then R, r, U and M, then any face."""
    rng, split = random.Random(hold), 0
    for _ in range(12):
        parts = [pick(rng, "FBDLRU", 7), pick(rng, "RrUM", 14), rng.choice(CORNERS), pick(rng, "MU", 12)]
        solution = " ".join([hold, *parts]).strip()
        r = ss.split(inverse(solution), solution, CASES)
        assert r["solved"]
        if not r.get("roux"):
            continue                                     # by chance a cross was there early: then it is no Roux solve
        split += 1
        assert [s["kind"] for s in r["steps"]] == ["fb", "sb", "corners", "edges"]
        assert sum((s["moves"] for s in r["steps"]), []) == r["moves"] and sum(s["turns"] for s in r["steps"]) == r["turns"] == 27 + 0 * split + ss.turns(ss.read(parts[2], "x")) + 6
        built = [ss.rotations(ss.read(hold, "x")) + sum(ss.turns(ss.read(p, "x")) for p in parts[:i + 1]) for i in range(3)]
        assert all(s["to"] <= at for s, at in zip(r["steps"], built)), (solution, r["steps"])
    assert split >= 9


def test_a_random_solution_is_neither():
    rng = random.Random(8)
    moves = pick(rng, "UDRLFB", 40)
    r = ss.split(inverse(moves), moves, CASES)
    assert r["solved"] and not r["cfop"] and "steps" not in r


def test_your_moves_are_kept_with_the_solve():
    sid = c.post("/api/solves", json={"event": "3x3", "session": "moves", "scramble": "R U", "time_ms": 5000, "extra": {"steps": "cfop"}, "splits": [1, 2, 3, 4994]}).json()["id"]
    row = lambda: next(x for x in c.get("/api/solves", params={"event": "3x3", "session": "moves"}).json()["solves"] if x["id"] == sid)
    assert c.patch(f"/api/solve-list/solve/{sid}", json={"solution": "U' R'"}).status_code == 200
    assert row()["extra"] == {"steps": "cfop", "solution": "U' R'"} and row()["splits"] == [1, 2, 3, 4994]
    c.patch(f"/api/solve-list/solve/{sid}", json={"note": "x"})
    assert row()["extra"]["solution"] == "U' R'"
    c.patch(f"/api/solve-list/solve/{sid}", json={"solution": " "})
    assert row()["extra"] == {"steps": "cfop"}
    for bad in (5, "R" * 4001):
        assert c.patch(f"/api/solve-list/solve/{sid}", json={"solution": bad}).status_code == 422
    assert c.patch("/api/solve-list/solve/99999999", json={"solution": "R"}).status_code == 404


@needs_node
def test_turns_a_second_by_step():
    got = node("""const { stepTimes, speed } = await import(web + '/solution-times.js'), s = (kind, turns) => ({ kind, turns });
      const steps = [s('cross', 6), s('pair', 7), s('pair', 8), s('pair', 7), s('pair', 8), s('oll', 9), s('pll', 13), s('last', 1)], r = { turns: 59, cfop: true, steps };
      const run = (kind, splits, q = r) => stepTimes(q, { time_ms: 10000, splits, extra: { steps: kind } }).map(x => [x.name, x.turns, x.ms, speed(x)]);
      console.log(JSON.stringify([run('cfop', [1000, 5000, 2000, 2000]), run('pairs', [1, 2, 3, 4, 5, 6, 7]).map(x => x[1]), run('roux', [1, 2, 3, 4]), run('halves', [6000, 4000]).map(x => x[1]), run(undefined, [])]));""", None)
    assert got[0] == [["Cross", 6, 1000, "6.00"], ["F2L", 30, 5000, "6.00"], ["OLL", 9, 2000, "4.50"], ["PLL", 14, 2000, "7.00"], ["Whole solve", 59, 10000, "5.90"]]
    assert got[1] == [6, 7, 8, 7, 8, 9, 14, 59] and got[2] == got[4] == [["Whole solve", 59, 10000, "5.90"]] and got[3] == [36, 23, 59]


@needs_node
def test_the_picture_holds_what_was_chosen_and_nothing_runs_out_of_it():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const { S } = await import(web + '/core.js'); S.settings = { time_digits: 3 };
      const P = await import(web + '/result-picture.js'), c = { bg: '#000', surface: '#111', fg: '#fff', muted: '#888' };
      const none = {}, row = (ms, scramble = "R U R' F2", more = {}) => ({ time_ms: ms, penalty: '', scramble, splits: [], extra: {}, ts: '2026-12-31T12:00:00Z', ...more });
      const all = { scramble: true, picture: true, steps: true, date: true, session: true };
      const one = P.model({ event: '3x3', session: '<b>x</b>', rows: [row(12345, undefined, { splits: [1000, 6000, 2345, 3000], extra: { steps: 'cfop' } })] }, all, 'Me & you');
      const five = P.model({ key: 'ao5', event: '3x3', session: 'main', rows: [9001, 10002, 11003, 12004, 13005].map(t => row(t)) }, all);
      const hundred = P.model({ key: 'ao100', event: '3x3', session: 'main', rows: Array.from({ length: 100 }, (_, i) => row(10000 + i)) }, all), many = P.model({ key: 'ao1000', event: '3x3', session: 'main', rows: Array.from({ length: 1000 }, (_, i) => row(10000 + i)) }, all);
      const long = Array.from({ length: 100 }, () => "3Rw2").join(' ');
      const svgs = [one, five, hundred, many, P.model({ event: '7x7', session: 'main', rows: [row(3723456, long)] }, all)].map(m => P.pictureSvg(m, c, m.pictured ? [{ svg: '<g/>', w: 260, h: 200 }] : []));
      const places = svgs.map(s => [...s.matchAll(/<text x="([\\d.-]+)" y="([\\d.]+)" font-size="([\\d.]+)"[^>]*Mono[^>]*>([^<]*)</g)].map(m => [+m[1], +m[2], +m[3], m[4].replace(/&\\w+;/g, '-').length]));
      console.log(JSON.stringify({ one, bare: P.model({ event: '3x3', session: 's', rows: [row(1)] }, none), five, svg: svgs[0], places, listed: svgs.map(s => (s.match(/<text/g) || []).length), scramble: P.fitText(long, 1048, 170) }));
      process.exit(0);""", None)
    assert got["one"]["time"] == "12.345" and got["one"]["steps"][1] == ["F2L", "6.000"] and got["one"]["under"] == "Me & you  \u00b7  <b>x</b>  \u00b7  2026-12-31"
    assert got["bare"]["under"] == got["bare"]["scramble"] == "" and not got["bare"].get("pictured") and got["bare"]["steps"] == []
    assert got["five"]["title"] == "3x3, ao5" and got["five"]["time"] == "11.003" and got["five"]["times"] == ["(9.001)", "10.002", "11.003", "12.004", "(13.005)"]
    assert "&lt;b&gt;" in got["svg"] and "<b>" not in got["svg"]
    for places in got["places"]:
        for x, y, size, n in places:
            assert x >= 40 and x + n * size * .6 <= 1200 - 40 and y <= 630 - 40, (x, y, size, n)
    assert got["listed"][2] > 100 and got["listed"][3] < 10                    # a hundred times are listed, a thousand are not
    assert len(" ".join(got["scramble"]["lines"]).split()) == 100
