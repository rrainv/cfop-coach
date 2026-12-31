"""The scramblers that run in the page: every position they write is played on the simulators in Python."""
import json, random, shutil, subprocess
from collections import Counter
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main, scrambles_api
from pipeline import cross, cross_colours, nxn
from pipeline.cube import Cube

ROOT = Path(__file__).resolve().parent.parent
c = TestClient(main.app)
needs_node = pytest.mark.skipif(not shutil.which("node"), reason="Node is missing")


def node(code, seconds=170):
    r = subprocess.run(["node", "--input-type=module", "-e", f"const web = 'file:///{(ROOT / 'web').as_posix()}'; {code}"], capture_output=True, text=True, encoding="utf-8", timeout=seconds)
    assert r.returncode == 0, r.stderr[-1500:]
    return json.loads(r.stdout.strip().splitlines()[-1])


def made(kind, n=6):
    return node(f"const {{ make }} = await import(web + '/random-state.js'); console.log(JSON.stringify(Array.from({{ length: {n} }}, () => make('{kind}'))));")


@needs_node
def test_whole_3x3_scrambles_are_short_and_all_different():
    got = made("3x3", 30)
    assert len({Cube.solved().apply(s).facelets() for s in got}) == 30 and all(14 <= len(s.split()) <= 23 for s in got)
    assert all(m[0] in "URFDLB" and len(m) <= 2 for s in got for m in s.split())


def open_pieces(s, n=3):
    """The places whose piece is not the right one, as sets of sides."""
    now, home, by = nxn.play(s, n), nxn.solved(n), {}
    for i, (p, nrm) in enumerate(nxn.places(n)):
        by.setdefault(p, []).append((i, nrm))
    side = {v: k for k, v in nxn._NORMAL.items()}
    return {frozenset(side[nrm] for _, nrm in ids) for ids in by.values() if any(now[i] != home[i] for i, _ in ids)}


@needs_node
@pytest.mark.parametrize("kind,fits", [
    ("corners", lambda p: len(p) == 3), ("edges", lambda p: len(p) == 2), ("ll", lambda p: "U" in p),
    ("lsll", lambda p: "U" in p or p in (frozenset("FR"), frozenset("DFR")))])
def test_only_the_open_part_is_scrambled(kind, fits):
    seen = [open_pieces(s) for s in made(kind, 25)]
    assert all(fits(p) for x in seen for p in x) and max(map(len, seen)) >= 6


@needs_node
def test_two_layer_scrambles_turn_only_their_two_layers():
    assert {m[0] for s in made("rug") for m in s.split()} == {"R", "U"} and {m[0] for s in made("lse") for m in s.split()} == {"M", "U"}


@needs_node
@pytest.mark.parametrize("n", [1, 3, 5])
def test_an_easy_cross_needs_no_more_moves_than_chosen(n):
    for s in made(f"easy:{n}", 12):
        f = cross_colours.frame("white", "W")
        assert cross.cross_length(cross_colours.renamed(s, f)) <= n


@needs_node
def test_a_4x4_solver_finds_any_position_and_the_scramble_makes_it():
    got = made("4x4", 3)
    assert all(35 <= len(s.split()) <= 60 for s in got)
    for s in got:                                            # the centres are well mixed and the count of every colour stays right
        now = nxn.play(s, 4)
        assert set(Counter(now).values()) == {16} and sum(a != b for a, b in zip(now, nxn.solved(4))) > 50


@needs_node
@pytest.mark.parametrize("kind", ["4x4-three", "4x4-ll"])
def test_a_4x4_with_finished_parts_is_held_as_it_says(kind):
    for s in made(kind, 6):
        now, home = nxn.faces(nxn.play(s, 4)), nxn.faces(nxn.solved(4))
        assert all(now[f][i] == home[f][i] for f in "URFDLB" for i in (5, 6, 9, 10)), s
        assert nxn.edges_done(nxn.play(s, 4), 4) == 12
        if kind == "4x4-ll":
            assert now["D"] == home["D"] and all(now[f][4:] == home[f][4:] for f in "RFLB")


@needs_node
def test_a_case_choice_follows_the_odds_asks_all_equally_or_each_once():
    got = node("""const { nextCase, take, choiceOf, keepChoice } = await import(web + '/case-choice.js'); const l = [{ id: 'a', weight: 8 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }], count = how => { const n = {}; let last = null, left = []; for (let i = 0; i < 6000; i++) { const x = nextCase(l, { how, last, left }); n[x.id] = (n[x.id] || 0) + 1; if (how !== 'real' && x.id === last) n.twice = 1; last = x.id; left = x.left; } return n; };
      const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }; keepChoice(store, 'x', { ids: ['a', 'c'], how: 'once', left: [] });
      const four = [0, 1, 2, 3].map(() => take(store, 'x', l).id); kept['cases:bad'] = '{"ids":5,"how":"x"'; keepChoice(store, 'gone', { ids: ['z'], how: 'equal' });
      console.log(JSON.stringify([count('real'), count('equal'), count('once'), four, choiceOf(store, 'bad'), 'abc'.includes(take(store, 'gone', l).id), nextCase([], {}).id]));""")
    assert 0.76 < got[0]["a"] / 6000 < 0.84 and all(1800 < got[1][k] < 2200 for k in "abc") and "twice" not in got[1]
    assert got[2] == {"a": 2000, "b": 2000, "c": 2000}
    assert set(got[3][:2]) == {"a", "c"} == set(got[3][2:]) and got[4] == {"ids": None, "how": "real", "left": []} and got[5] and got[6] is None


@needs_node
def test_every_timer_event_has_a_name_and_reads_your_own_scrambles():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const { GROUPS, CASES, isPart } = await import(web + '/timer-events.js'), { EVENTS } = await import(web + '/solve-list.js'), { KINDS } = await import(web + '/random-state.js');
      const all = GROUPS.flatMap(g => g[1].map(x => x[0])); console.log(JSON.stringify([all, all.filter(k => !EVENTS[k]), GROUPS[1][1].filter(x => !CASES[x[0]]), GROUPS[2][1].map(x => x[0]).filter(k => k !== 'easycross' && !KINDS.includes(k))])); process.exit(0);""")
    assert got[1:] == [[], [], []] and set(got[0]) <= set(scrambles_api.CUBES) | set(scrambles_api.OTHERS)


@pytest.mark.parametrize("held", ["W", "Y"])
@pytest.mark.parametrize("color", list(cross_colours.COLOURS))
def test_the_cross_of_every_colour_is_solved_the_way_the_answer_says(color, held):
    s = cross.random_scramble(random.Random(color + held), 20)
    r = c.get("/api/tools/cross", params={"scramble": s, "color": color, "held": held}).json()
    f = cross_colours.frame(color, held)
    cube = Cube.solved().apply("z2" if held == "W" else "").apply(s).apply(f["turn"])
    net = cube.apply(r["solutions"][0]).net()
    assert [net["D"][i] for i in (1, 3, 5, 7)] == [cross_colours.COLOURS[color]] * 4 and all(net[x][7] == net[x][4] for x in "FRBL")
    assert r["length"] == r["all"][color] == len(r["solutions"][0].split()) and len(r["all"]) == 6
    front = cross_colours.NAME[cube.net()["F"][4]]
    assert r["hold"].endswith(f"({color} on the bottom, {front} in front)")
    assert c.get("/api/tools/cross", params={"scramble": s, "color": "pink"}).status_code == 422


def test_a_cross_with_a_pair_works_for_a_side_colour():
    s = "R U R' F D2"
    r = c.get("/api/tools/pairs", params={"scramble": s, "color": "red", "slot": "FR"}).json()
    f = cross_colours.frame("red")
    net = Cube.solved().apply("z2").apply(s).apply(f["turn"]).apply(r["slots"][0]["solutions"][0]).net()
    assert net["D"][2] == "R" and net["F"][8] == net["F"][5] == net["F"][4] and net["R"][6] == net["R"][3] == net["R"][4]
    assert r["slots"][0]["colours"] == "-".join(sorted((cross_colours.NAME[net["F"][4]], cross_colours.NAME[net["R"][4]]), key=["green", "blue", "white", "yellow"].index))
    white, yellow = (c.get("/api/tools/pairs", params={"scramble": "R", "color": k, "slot": "FR"}).json()["slots"][0]["colours"] for k in ("white", "yellow"))
    assert (white, yellow) == ("green-orange", "green-red")
