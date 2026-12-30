"""The first guides of the other events: every step does on the simulators what Atlas says, with the buttons that are there."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parent.parent / "web"
TEXT = (WEB / "event-guide-text.js").read_text(encoding="utf-8")
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")

RUN = r"""
globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { documentElement: { dataset: {}, style: {} }, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }; globalThis.window = globalThis;
const at = f => import(`${process.argv[1]}/${f}`);
const { EVENT_GUIDES, follow, pathOf } = await at('event-guide-text.js'), { EVENT_NAMES, guideFor } = await at('event-names.js'), { createTry, opposite } = await at('turner.js');
const cube = await at('cube3d.js'), big = await at('big3d.js'), P = { big: big.puzzle(4), bigbld: big.puzzle(4) }, solvedOf = {};
for (const [id, file] of [['pyra', 'pyra3d.js'], ['skewb', 'skewb3d.js'], ['sq', 'sq3d.js'], ['mega', 'mega3d.js'], ['fto', 'fto3d.js']]) { const m = await at(file); P[id] = m.PUZZLE; solvedOf[id] = m.isSolved; }
const isSolved = (id, s) => P[id] ? id === 'big' || id === 'bigbld' ? /^(.)\1{15}(.)\2{15}(.)\3{15}(.)\4{15}(.)\5{15}(.)\6{15}$/.test(s) : solvedOf[id](s) : cube.isSolved(s);
const press = m => m === '6,0' ? ['3,0', '3,0'] : m.endsWith("2'") ? [m.replace('2', ''), m.replace('2', '')] : m.endsWith('2') ? [m.slice(0, -1), m.slice(0, -1)] : [m];
const out = { names: EVENT_NAMES, guides: {}, pages: {} };
for (const [id, steps] of Object.entries(EVENT_GUIDES)) {
  out.guides[id] = steps.map(s => {
    const r = { id: s.id, words: [s.title, s.say, s.done].filter(Boolean), big: !!s.big, kind: ['turn', 'watch', 'ask', 'trace'].find(k => s[k]) || '' };
    if (s.ask) { r.right = s.ask.filter(o => !o[1]).length; r.words.push(...s.ask.flat().filter(Boolean)); if (s.equal) r.equal = s.ask.map(([a, why]) => [JSON.stringify(cube.apply(cube.solved(), a).map(String).sort()) === JSON.stringify(cube.apply(cube.solved(), s.equal).map(String).sort()), !why]); }
    const m = s.turn || s.watch; if (!m) return r;
    const puzzle = P[id] || cube.CUBE, start = puzzle.apply(puzzle.start(m.two), m.setup), moves = puzzle.parse(m.alg);
    r.moves = moves; r.start = JSON.stringify(start); r.after = JSON.stringify(puzzle.apply(start, m.alg)); r.solved = isSolved(id, puzzle.apply(start, m.alg));
    if (s.watch) return r;
    r.keys = [...s.keys].flatMap(k => Array.isArray(k) ? k : [k, `${k}'`]);
    const t = createTry({ setup: m.setup, alg: m.alg, two: m.two, puzzle });
    r.kinds = moves.flatMap(press).map(k => { if (!r.keys.includes(k)) return `no button ${k}`; return t.turn(k).kind; });
    const wrong = createTry({ setup: m.setup, alg: m.alg, two: m.two, puzzle }), other = opposite(press(moves[0])[0]);
    if (id === 'two' || id === 'skewb') r.sides = id === 'two' ? Object.fromEntries([['R', 0, 1], ['U', 1, 1], ['D', 1, -1]].map(([f, axis, v]) => [f, [...new Set(puzzle.apply(start, m.alg).filter(x => x[1][axis] === v).map(x => x[2]))].join('')])) : {};
    r.undo = (() => { const u = createTry({ setup: m.setup, alg: m.alg, two: m.two, puzzle }), bad = []; for (const k of moves.flatMap(press)) { const before = u.at ?? 0; const a = u.turn(k); if (a.kind === 'done') break; const b = u.back(); if (b.kind === 'done' || b.at > a.at) bad.push(k); u.turn(k); } return bad; })();
    r.wrong = other === press(moves[0])[0] ? 'none' : wrong.turn(other).kind; r.back = other === press(moves[0])[0] ? 'start' : wrong.back().kind;
    return r;
  });
}
for (const p of ['two', 'four', 'five', 'six', 'seven', 'oh', 'pyra', 'skewb', 'mega', 'sq', 'fto', 'bld', 'mbld', 'fourbld', 'fivebld', 'fmc']) out.pages[p] = guideFor(p) || null;
const s = createTry({ setup: '-1,0', alg: '1,0 / /', puzzle: P.sq }); out.stuck = [s.turn('/').kind, s.turn('1,0').kind, s.turn('/').kind, s.turn('/').kind];
const three = () => createTry({ setup: '', alg: '3,0 -3,0', puzzle: P.sq }); out.numbers = [three().turn('1,0').kind, three().turn('-3,0').kind];
const { readFileSync } = await import('node:fs'); const pll = JSON.parse(readFileSync(process.argv[2], 'utf8')).stages.pll;
out.ways = ['Ua', 'Ub'].map(id => pll.find(c => c.id === id)).map(c => follow(pathOf(c.view, c.bl), 'right'));
console.log(JSON.stringify(out)); process.exit(0);
"""


@pytest.fixture(scope="module")
def ran():
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", RUN, WEB.as_uri(), str(WEB.parent / "data/cfop_dataset.json")], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr[-2000:]
    return json.loads(r.stdout)


def test_every_event_has_its_guide_and_every_guide_a_name(ran):
    assert all(ran["pages"].values()), ran["pages"]
    assert set(ran["names"]) == set(ran["guides"]) == set(ran["pages"].values())
    for id_, steps in ran["guides"].items():
        assert steps[0]["id"] == "hello" and steps[-1]["id"] == "end" and len({s["id"] for s in steps}) == len(steps), id_
        assert any(s["kind"] in ("turn", "ask") for s in steps), id_


def test_every_step_can_be_done_with_its_buttons(ran):
    for id_, steps in ran["guides"].items():
        for s in steps:
            if s["kind"] == "turn":
                assert s["kinds"][-1] == "done" and set(s["kinds"][:-1]) <= {"on", "half"}, (id_, s["id"], s["kinds"])
                assert s["wrong"] in ("none", "way", "layer", "half", "blocked") and s["back"] == "start", (id_, s["id"], s["wrong"], s["back"])


def test_taking_a_move_back_never_brings_you_further(ran):
    assert all(not s.get("undo") for steps in ran["guides"].values() for s in steps)


def test_the_colours_he_names_on_the_2x2(ran):
    step = lambda s: next(x for x in ran["guides"]["two"] if x["id"] == s)["sides"]
    assert step("side")["R"] == "W" and step("top")["U"] == "Y" and step("top")["D"] == "W"


def test_another_number_on_a_square_1_is_not_the_other_way(ran):
    assert ran["numbers"] == ["amount", "way"]


def test_the_three_whole_solves_go_on_where_the_last_step_ended(ran):
    for id_, chain in (("two", ["side", "top", "both"]), ("pyra", ["v", "edge", "last"]), ("skewb", ["layer", "one", "two", "three", "four"])):
        steps = [next(s for s in ran["guides"][id_] if s["id"] == c) for c in chain]
        assert not any(s["solved"] for s in steps[:-1]) and steps[-1]["solved"], id_


def test_the_steps_that_should_end_on_a_solved_puzzle_do(ran):
    done = {id_: [s["id"] for s in steps if s.get("solved")] for id_, steps in ran["guides"].items()}
    assert {"slice", "numbers", "stuck", "square", "middle"} <= set(done["sq"]) and {"fifth", "two", "star", "flip", "pair"} <= set(done["mega"])
    assert {"third", "in", "corners"} <= set(done["fto"]) and "whole" not in done["fto"]
    assert {"wide", "bars", "open", "edges"} <= set(done["big"]) and "whole" in done["bigbld"] and "part" not in done["bigbld"]
    assert "check" in done["fmc"] and {"sune", "try"} & set(done["oh"])


def test_the_numbers_he_names(ran):
    step = lambda g, s: next(x for x in ran["guides"][g] if x["id"] == s)
    assert len(step("two", "side")["moves"]) == 3 and len(step("skewb", "one")["moves"]) == 4 and len(step("pyra", "last")["moves"]) == 6
    assert sum(len(step("pyra", s)["moves"]) for s in ("v", "edge", "last")) < 15
    assert len(step("bigbld", "whole")["moves"]) == 8 and len(step("fto", "corners")["moves"]) == 4 and len(step("oh", "sune")["moves"]) == 7
    assert len(step("oh", "try")["moves"]) == 24 and step("skewb", "layer")["moves"] == ["r'", "B'", "r", "B'"]


def test_the_slice_is_stuck_first(ran):
    assert ran["stuck"] == ["blocked", "on", "on", "done"]


def test_one_answer_is_right_and_it_is_true(ran):
    for id_, steps in ran["guides"].items():
        for s in steps:
            if s["kind"] == "ask":
                assert s["right"] == 1, (id_, s["id"])
            for same, right in s.get("equal", []):
                assert same == right, (id_, s["id"])
    assert sum("equal" in s for s in ran["guides"]["fmc"]) == 2


def test_the_way_through_the_edges_is_a_circle_of_three(ran):
    way = next(w for w in ran["ways"] if len(w) == 3)
    assert way[0][0] == "right" and way[-1][1] == "right" and len({a for a, _ in way}) == 3 and all(a[1] == b[0] for a, b in zip(way, way[1:]))


def test_the_words_are_plain_and_no_alg_is_typed_in(ran):
    for steps in ran["guides"].values():
        for s in steps:
            for w in s["words"]:
                assert not re.search(r"[\u2013\u2014!]", w) and w == w.strip(), w
    assert not re.search(r"alg: [\"']", TEXT.replace("alg: \"R U F F' U' R'\"", ""))
