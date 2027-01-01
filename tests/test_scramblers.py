"""The scramblers that run in the page: every position they write is played on the simulators in Python."""
import json, random, re, shutil, subprocess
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
    got = node("""const { nextCase, take, solved, choiceOf, keepChoice } = await import(web + '/case-choice.js'); const l = [{ id: 'a', weight: 8 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }], count = how => { const n = {}; let last = null, left = []; for (let i = 0; i < 6000; i++) { const x = nextCase(l, { how, last, left }); n[x.id] = (n[x.id] || 0) + 1; if (how !== 'real' && x.id === last) n.twice = 1; last = x.id; left = x.left; } return n; };
      const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }; keepChoice(store, 'x', { ids: ['a', 'c'], how: 'once', left: [] });
      const shown = [take(store, 'x', l).left.length, take(store, 'x', l).left.length], four = [0, 1, 2, 3].map(() => { const id = take(store, 'x', l).id; solved(store, 'x', l, id); solved(store, 'x', l, 'b'); return id; }); kept['cases:bad'] = '{"ids":5,"how":"x"'; keepChoice(store, 'gone', { ids: ['z'], how: 'equal' });
      console.log(JSON.stringify([count('real'), count('equal'), count('once'), four, choiceOf(store, 'bad'), 'abc'.includes(take(store, 'gone', l).id), nextCase([], {}).id, shown]));""")
    assert 0.76 < got[0]["a"] / 6000 < 0.84 and all(1800 < got[1][k] < 2200 for k in "abc") and "twice" not in got[1]
    assert got[2] == {"a": 2000, "b": 2000, "c": 2000}
    assert set(got[3][:2]) == {"a", "c"} == set(got[3][2:]) and got[4] == {"ids": None, "how": "real", "left": []} and got[5] and got[6] is None
    assert got[7] == [1, 1]                                  # a case that was only shown is not used up


@needs_node
def test_every_timer_event_has_a_name_and_reads_your_own_scrambles():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const { GROUPS, CASES, isPart } = await import(web + '/timer-events.js'), { EVENTS } = await import(web + '/solve-list.js'), { KINDS } = await import(web + '/random-state.js');
      const all = GROUPS.flatMap(g => g[1].map(x => x[0])); console.log(JSON.stringify([all, all.filter(k => !EVENTS[k]), GROUPS[1][1].filter(x => !CASES[x[0]]), GROUPS[2][1].map(x => x[0]).filter(k => k !== 'easycross' && !KINDS.includes(k))])); process.exit(0);""")
    assert got[1:] == [[], [], []] and set(got[0]) - {'relay'} <= set(scrambles_api.CUBES) | set(scrambles_api.OTHERS)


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


@pytest.mark.parametrize("s", ["Rw U R' F D2", "x R U F", "M U R F", "R U F2 y", "E' S2 l' b2 U z x' M2 d R u' f"])
def test_wide_turns_slices_and_rotations_are_read_as_turns_of_sides(s):
    flat = cross_colours.sides_only(s)
    assert all(m[0] in "URFDLB" for m in flat) and Cube.solved().apply(flat).normalised().facelets() == Cube.solved().apply(s).normalised().facelets()
    for path in ("cross", "pairs"):
        assert c.get(f"/api/tools/{path}", params={"scramble": s, "color": "green", **({"slot": "FR"} if path == "pairs" else {})}).status_code == 200


@needs_node
def test_the_background_does_one_job_at_a_time_and_a_quick_scramble_does_not_wait_for_a_slow_one():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const jobs = []; let workers = 0, ended = 0;
      globalThis.Worker = class { constructor() { workers++; } postMessage(m) { jobs.push([this, m]); } terminate() { ended++; } };
      const { randomState } = await import(web + '/scrambler.js'), tick = () => new Promise(r => setTimeout(r, 5)), out = [];
      const same = ['4x4-edges', '4x4-edges', '4x4-edges'].map(k => randomState(k)), quick = randomState('easy:3'); await tick();
      const first = jobs.length, kinds = jobs.map(j => j[1].kind); const say = (i, x) => jobs[i][0].onmessage({ data: { id: jobs[i][1].id, ...x } });
      say(1, { scramble: 'Q' }); say(0, { scramble: 'S' }); const all = await Promise.all([...same, quick]); await tick();
      const bad = randomState('4x4'); await tick(); jobs.filter(j => j[1].kind === '4x4-edges').at(-1)[0].onerror(); await tick(); jobs.find(j => j[1].kind === '4x4')[0].onmessage({ data: { id: jobs.find(j => j[1].kind === '4x4')[1].id, error: 'no' } });
      const end = [await bad.catch(e => e.message), workers], two = [randomState('4x4-edges', 'paper'), randomState('4x4-edges')]; two.forEach(p => p.catch(() => {}));
      console.log(JSON.stringify([first, kinds, all, ...end, two[0] !== two[1]])); process.exit(0);""")
    assert got == [2, ["4x4-edges", "easy:3"], ["S", "S", "S", "Q"], "no", 3, True]


def test_a_long_choice_of_cases_is_kept_and_old_imports_are_known_again():
    ids = json.dumps({"ids": ["ZBLL T " + "x" * 6 + str(i) for i in range(471)], "how": "once"})
    assert c.put("/api/prefs", json={"cases:zbll": ids}).status_code == 200 and c.put("/api/prefs", json={"other": ids}).status_code == 422
    c.put("/api/prefs", json={"cases:zbll": None})
    with main.con:
        main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,ts) VALUES('free','cs:my oll','R U',1230,'','2026-01-01T00:00:00+00:00')")
    data = {"session1": [[[0, 1230], "R U", "", 1767225600]], "properties": {"sessionData": json.dumps({"1": {"name": "my oll", "opt": {"scrType": "oll"}}})}}
    r = c.post("/api/import/cstimer", json={"data": data}).json()
    assert r["skipped"] == 1 and sum(x["count"] for x in r["imported"]) == 0
    # times alone: two came in as "free", the third is new, and the same file again brings nothing
    with main.con:
        for ms in (1100, 1200):
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,ts) VALUES('free','cs:bare','',?,'','2026-01-01T00:00:00+00:00')", (ms,))
    bare = {"session1": [[[0, ms], "", ""] for ms in (1100, 1200, 1300)], "properties": {"sessionData": json.dumps({"1": {"name": "bare", "opt": {"scrType": "oll"}}})}}
    assert [c.post("/api/import/cstimer", json={"data": bare}).json()["skipped"] for _ in range(2)] == [2, 3]


def test_a_cross_with_a_pair_works_for_a_side_colour():
    s = "R U R' F D2"
    r = c.get("/api/tools/pairs", params={"scramble": s, "color": "red", "slot": "FR"}).json()
    f = cross_colours.frame("red")
    net = Cube.solved().apply("z2").apply(s).apply(f["turn"]).apply(r["slots"][0]["solutions"][0]).net()
    assert net["D"][2] == "R" and net["F"][8] == net["F"][5] == net["F"][4] and net["R"][6] == net["R"][3] == net["R"][4]
    assert r["slots"][0]["colours"] == "-".join(sorted((cross_colours.NAME[net["F"][4]], cross_colours.NAME[net["R"][4]]), key=["green", "blue", "white", "yellow"].index))
    white, yellow = (c.get("/api/tools/pairs", params={"scramble": "R", "color": k, "slot": "FR"}).json()["slots"][0]["colours"] for k in ("white", "yellow"))
    assert (white, yellow) == ("green-orange", "green-red")


# the tables of solver4.js, as first 16 letters of their SHA-256: a faster way to build them must give the very same bytes
TABLES = {"m1": "d50d6df9e7940545", "one": "7be85f7bd69e79f3", "n3": "4523540f1504cd17", "axis": "8b385dd037978c1c", "swap": "24c85116ba6b8bfc",
          "centre": "2b46519938380c1b", "setTo": "f0cfe8fa7c090337", "order": "93e0aa1a52c1b6d6", "moved": "0a98d7cde48950a0", "edge": "f0851917e58f3446", "n2": "535fa30d7e25dd8a", "m2": "c15dcda0ab08a8ae", "side": "bdd4230a7be9034e", "odd": "cec065530f9acfcb", "two": "f07e2137e738fa64"}


@needs_node
def test_the_tables_of_the_4x4_solver_are_the_known_ones():
    got = node("""const { createHash } = await import('node:crypto'), { tables } = await import(web + '/solver4.js'), out = {};
      for (const [k, v] of Object.entries(tables())) {
        const list = ArrayBuffer.isView(v) ? [v] : Array.isArray(v) && ArrayBuffer.isView(v[0]) ? v : null, h = createHash('sha256');
        if (list) for (const x of list) { h.update(x.constructor.name + x.length); h.update(Buffer.from(x.buffer, x.byteOffset, x.byteLength)); } else h.update(JSON.stringify(v));
        out[k] = h.digest('hex').slice(0, 16);
      }
      console.log(JSON.stringify(out));""")
    assert got == TABLES


def reached(scramble, held):
    """What a scramble leads to. A whole cube may end up with its colours named from another side."""
    return {nxn.play(f"{a} {b} {scramble}", 4) for a in ([""] if held else ["x", "x2", "x'", "z", "z'", ""]) for b in ([""] if held else ["", "y", "y2", "y'"])}


@needs_node
@pytest.mark.parametrize("kind", ["", "most", "edges"])
def test_a_4x4_that_takes_too_long_is_begun_another_way_and_is_still_the_same_position(kind):
    # a solver that gives up four times, and then does its work: no beginning comes twice, and the position asked for does not change
    start = "Rw U2 F' Rw D B2 Uw' R"
    got = node("""const { write4 } = await import(web + '/random-state.js'), four = await import(web + '/solver4.js'), asked = [];
      const solver = (state, options) => { asked.push(JSON.stringify(state)); return asked.length < 5 ? null : four.solveFour(state, { ...options, patience: 60000 }); };
      const state = four.play(four.SOLVED, `""" + start + """`.split(' '));
      console.log(JSON.stringify([write4(state, '""" + kind + """', solver), asked, JSON.stringify(state)]));""")
    text, asked, state = got
    assert len(asked) >= 5 and len(set(asked)) == len(asked)
    assert (asked[0] == state) == (not kind), "a whole cube is first tried as it is, which makes the shortest scramble"
    assert reached(text, kind) & reached(start, kind)


@needs_node
@pytest.mark.parametrize("kind", ["", "most", "edges"])
def test_the_scramble_makes_exactly_the_4x4_that_was_asked_for(kind):
    """With the real solver: the stickers of the position asked for, against the scramble played on the simulator here."""
    want, text = node("""const { write4, below } = await import(web + '/random-state.js'), four = await import(web + '/solver4.js');
      const mixed = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }, S = four.SOLVED;
      const some = four.play(S, `R U F2 L D' B R2 U2 F D L2 B'`.split(' '));
      const state = { '': { ...some, centres: mixed(S.centres), wings: mixed(S.wings) }, most: some, edges: { ...some, wings: mixed(S.wings) } }['""" + kind + """'];
      console.log(JSON.stringify([four.facesOf(state), write4(state, '""" + kind + """')]));""")
    home = nxn.faces(nxn.solved(4))
    name = {home[f][0]: f for f in "URFDLB"}
    shown = lambda state: "".join(name[x] for f in "URFDLB" for x in nxn.faces(state)[f])
    assert sorted(want) == sorted("URFDLB" * 16) and want in {shown(x) for x in reached(text, kind)}


@needs_node
def test_a_worker_has_time_for_many_beginnings():
    """The worker is stopped after PATIENCE. A try must be far shorter, or a hard position would be thrown away with it."""
    tries = node("const r = await import(web + '/random-state.js'); console.log(JSON.stringify(Object.values(r.TRY).map(x => x.ms)))")
    patience = int(re.search(r"PATIENCE = (\d+)", (ROOT / "web" / "scrambler.js").read_text("utf-8"))[1])
    assert all(patience / ms >= 40 for ms in tries)


@needs_node
def test_five_4x4_scrambles_are_kept_and_none_are_made_until_one_is_asked_for():
    got = node("""await import(web + '/../tests/page_stub.mjs'); let workers = 0, made = 0;
      globalThis.Worker = class { constructor() { workers++; } postMessage(m) { made++; setTimeout(() => this.onmessage({ data: { id: m.id, scramble: 'S' + made } })); } terminate() {} };
      const { randomState } = await import(web + '/scrambler.js'), { store } = await import(web + '/store.js'), wait = () => new Promise(r => setTimeout(r, 100));
      await wait(); const before = workers; const first = await randomState('4x4'), kept = () => JSON.parse(store.getItem('ahead:4x4') || '[]');
      for (let i = 0; i < 100 && kept().length < 5; i++) await wait();
      await wait();
      console.log(JSON.stringify([before, first, made, kept()])); process.exit(0);""")
    assert got == [0, "S1", 6, ["S2", "S3", "S4", "S5", "S6"]]


@needs_node
def test_a_blindfolded_scramble_made_here_never_ends_in_two_turns_of_one_axis():
    """The server has no tables yet: the position comes from the worker, and the turns that hide the centres from the server."""
    got = node("""await import(web + '/../tests/page_stub.mjs'); const made = ["U F R'", 'D B L2', 'R U F2', 'L2 R U'], sent = [];
      globalThis.Worker = class { postMessage(j) { const s = made[sent.length % made.length]; sent.push(s); setTimeout(() => this.onmessage({ data: { id: j.id, scramble: s } }), 1); } terminate() {} };
      globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ scramble: 'F2 D Rw Uw2', random_state: false }) });
      const { officialScramble } = await import(web + '/timer-events.js'), out = []; for (let i = 0; i < 6; i++) out.push((await officialScramble('3bld')).scramble);
      console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert all(x.endswith((" F2 Rw Uw2", " U Rw Uw2")) for x in got) and len(got) == 6, got
