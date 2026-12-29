"""The FTO on screen moves like the model in pipeline/fto.py, and its pictures are whole."""
import random, re
import xml.etree.ElementTree as ET
from pathlib import Path

from pipeline import fto
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
LOAD = "const m = await import(web + '/fto3d.js'); "
MOVES = [f + w + p for f in fto.FACES for w in ("", "w") for p in ("", "'")]


def test_the_same_stickers_move():
    rng = random.Random(3)
    algs = MOVES + [fto.scramble(random.Random(i)) for i in range(40)] + [" ".join(rng.choices(MOVES, k=20)) for _ in range(20)]
    got = node(LOAD + """console.log(JSON.stringify(data.map(a => { const s = m.apply(m.solved(), a);
      return [s, m.parse(a), m.undo(a), m.isSolved(s), m.isSolved(m.apply(s, m.undo(a)))]; })))""", algs)
    for alg, (s, moves, back, done, undone) in zip(algs, got):
        assert s == list(fto.play(alg)), alg
        assert moves == fto.parse(alg) and back == fto.undo(alg), alg
        assert done == fto.solved(fto.play(alg)) and undone, alg


def test_a_turned_puzzle_counts_as_solved():
    got = node(LOAD + "console.log(JSON.stringify(data.map(a => m.isSolved(m.apply(m.solved(), a)))))",
               [f"{f}w {fto.OPPOSITE[f]}'" for f in fto.FACES] + ["R"])
    assert got == [True] * 8 + [False]


def inside(text):
    assert "NaN" not in text and "undefined" not in text
    root = ET.fromstring(text)
    w, h = [float(x) for x in root.get("viewBox").split()[2:]]
    pts = [tuple(map(float, q.split(","))) for p in root.iter("polygon") for q in p.get("points").split()]
    assert pts and all(0 <= x <= w and 0 <= y <= h for x, y in pts)
    return root


def test_the_pictures_are_whole():
    states = [list(fto.play(a)) for a in ("", "R", fto.scramble(random.Random(5)))]
    got = node(LOAD + "console.log(JSON.stringify(data.map(s => [m.ftoNet(s), m.ftoPic(s), m.ftoPic(s, 92, '3d')])))", states)
    for s, (net, top, solid) in zip(states, got):
        cells = inside(net).findall("polygon")
        assert [p.get("fill") for p in cells] == [p.get("fill") for p in sorted(cells, key=lambda p: int(p.get("data-at")))]
        assert len({p.get("fill") for p in cells}) == 8
        assert sorted(int(p.get("data-at")) for p in cells) == list(range(72))
        layer = inside(top).findall("polygon")
        # the layer of U: exactly the stickers that a turn of U moves
        want = {i for i, j in enumerate(fto._GO["U"]) if i != j}
        assert len(layer) == 27 and {int(p.get("data-at")) for p in layer} == want
        inside(solid)


def test_paint_changes_the_net():
    got = node(LOAD + "console.log(JSON.stringify(m.ftoNet(m.solved(), { paint: s => s.map(() => 'X') })))", None)
    assert {p.get("fill") for p in ET.fromstring(got).iter("polygon")} == {"var(--c-X2)"}


def test_the_player_draws_every_frame():
    """Stands in for the canvas, and draws half-way states of every kind of turn from several sides."""
    got = node(LOAD + """const seen = [];
      globalThis.window = {}; globalThis.document = {}; globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#444' });
      const g = new Proxy({}, { get: (_, k) => (...a) => seen.push(...a.filter(x => typeof x === 'number')), set: () => true });
      const canvas = { clientWidth: 200, getContext: () => g };
      let bad = 0, outside = 0, frames = 0;
      for (const move of data) for (const on of [true, false]) for (const t of [0, .5, 1])
        for (const cam of [m.PUZZLE.cam, { yaw: -2.2, tilt: -.6 }, { yaw: .8, tilt: 1.3 }, { yaw: 3, tilt: 0 }]) {
          seen.length = 0; frames++;
          m.PUZZLE.draw(canvas, m.apply(m.solved(), 'R U'), cam, m.PUZZLE.move(move, on).at(t));
          if (!seen.length || !seen.every(Number.isFinite)) bad++;
          if (seen.slice(6).some(x => x < -1 || x > 201)) outside++;
        }
      console.log(JSON.stringify([frames, bad, outside]))""", MOVES)
    assert got == [len(MOVES) * 24, 0, 0]


def test_a_move_on_screen_ends_where_the_next_state_is():
    """At the end of a move every coloured sticker is where the next state draws it; at the start, where the state does."""
    got = node(LOAD + """const mid = s => s.pts.reduce((a, p) => [a[0] + p[0] / s.pts.length, a[1] + p[1] / s.pts.length], [0, 0]).map(x => (x + .0137).toFixed(1)).join() + s.colour;
      const look = (s, cam, mv) => m.shapes(s, cam, 400, mv).filter(x => x.colour).map(mid).sort();
      console.log(JSON.stringify([m.PUZZLE.cam, { yaw: -2.2, tilt: -.6 }].flatMap(cam => data.map(move => {
        const s = m.apply(m.solved(), "R U' BL F"), next = m.turn(s, move);
        return [move, look(next, cam, null), look(s, cam, m.PUZZLE.move(move, true).at(1)),
          look(s, cam, null), look(next, cam, m.PUZZLE.move(move, false).at(1))]; }))))""", MOVES)
    for name, after, moved, before, back in got:
        assert after == moved and before == back, name


def test_mounting_the_player():
    got = node(LOAD + """globalThis.window = {}; globalThis.document = {}; globalThis.getComputedStyle = () => ({ getPropertyValue: () => 'grey' });
      globalThis.matchMedia = () => ({ matches: true });
      const g = new Proxy({}, { get: () => () => {}, set: () => true });
      const stub = { getContext: () => g, clientWidth: 200, classList: { toggle() {} } };
      const host = { querySelector: () => stub, querySelectorAll: () => [], contains: () => true, set innerHTML(v) { this.html = v; } };
      const player = m.mountFto(host, { setup: 'R', alg: "R' U BRw'" });
      console.log(JSON.stringify([[...host.html.matchAll(/data-at="\\d+">([^<]*)</g)].map(x => x[1]), ['play', 'restart', 'cover', 'look'].every(k => typeof player[k] === 'function')]))""", None)
    assert got == [["R'", "U", "BRw'"], True]


def test_words_have_no_dashes():
    assert not re.search("[\u2013\u2014]", (WEB / "fto3d.js").read_text("utf-8"))
