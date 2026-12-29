"""The Square-1 on screen moves like the model in pipeline/sq1.py, and its pictures are whole."""
import random, re
import xml.etree.ElementTree as ET
from pathlib import Path

from pipeline import sq1
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
LOAD = "const m = await import(web + '/sq3d.js'); "
ODD = ["", "/", "1,0", "1,0 / 3,0 /", "0,-1 / 1,1 /", *[sq1.scramble(random.Random(i)) for i in range(8)]]


def state(alg):
    t, b, m = sq1.play(alg)
    return {"t": list(t), "b": list(b), "m": m}


def layers(s):
    """The pieces of each layer as sqLayers should draw them: (layer, first place) -> number of outer faces."""
    out = {}
    for key in ("t", "b"):
        ids = [sq1.PIECE[u] for u in s[key]]
        for i in range(12):
            if ids[i] != ids[i - 1]:
                out[key, i] = 2 if ids[(i + 1) % 12] == ids[i] else 1
    return out


def test_scrambles_move_the_same_pieces():
    algs = [sq1.scramble(random.Random(i)) for i in range(40)]
    got = node(LOAD + """console.log(JSON.stringify(data.map(a => { const s = m.apply(m.solved(), a);
      return [s, m.parse(a), m.clean(a), m.undo(a), m.slices(a), m.isSolved(s), m.isSolved(m.apply(s, m.undo(a))), m.shape(s.t), m.shape(s.b)]; })))""", algs)
    for alg, (s, moves, clean, back, n, done, undone, top, low) in zip(algs, got):
        assert s == state(alg), alg
        assert moves == [x if x == "/" else f"{x[0]},{x[1]}" for x in sq1.parse(alg)], alg
        assert clean == sq1.clean(alg) and back == sq1.undo(alg) and n == sq1.slices(alg), alg
        assert done == (sq1.play(alg) == sq1.SOLVED) and undone, alg
        t, b, _ = sq1.play(alg)
        assert top == sq1.shape(t) and low == sq1.shape(b), alg


def test_other_ways_of_writing_read_the_same():
    algs = ["(1,0)/ (3, 0)", "1,0/-1,-1", "1,0 \\ -1,-1", "/ / 2,0 -2,0 /", "[+1,\u22122] / 6,6/", "0,0 / 0,0 / 1,0"]
    got = node(LOAD + "console.log(JSON.stringify(data.map(a => [m.parse(a).length, m.clean(a), m.undo(a), m.slices(a)])))", algs)
    for alg, (n, clean, back, count) in zip(algs, got):
        assert [n, clean, back, count] == [len(sq1.parse(alg)), sq1.clean(alg), sq1.undo(alg), sq1.slices(alg)], alg
    assert node(LOAD + "console.log(JSON.stringify(m.parse(data)))", "R 1,0 nope 12,0 / U' 3,3") == ["1,0", "/", "3,3"]


def test_a_blocked_cut_throws_and_the_player_stops_before_it():
    got = node(LOAD + """let said = ''; try { m.apply(m.solved(), '2,0 /'); } catch (e) { said = e.message; }
      console.log(JSON.stringify([said, m.PUZZLE.apply(m.solved(), '2,0 / 3,0')]))""", None)
    assert got[0] == "A corner is in the way of the cut"
    assert got[1] == state("2,0")


def test_the_layer_pictures_have_every_piece():
    states = [state(a) for a in ODD]
    got = node(LOAD + "console.log(JSON.stringify(data.map(s => [m.sqLayers(s), m.sqLayers(s, { which: 'top' }), m.sqLayers(s, { which: 'bottom' })])))", states)
    for alg, s, (both, top, low) in zip(ODD, states, got):
        want = layers(s)
        for text, keys in ((both, "tb"), (top, "t"), (low, "b")):
            root = ET.fromstring(text)
            assert root.get("aria-hidden") == "true"
            faces = [(p.get("data-layer"), int(p.get("data-at"))) for p in root.iter("polygon") if p.get("data-at")]
            assert sorted(faces) == sorted(k for k in want if k[0] in keys), alg
            strips = [p.get("data-of") for p in root.iter("polygon") if p.get("class") == "sqrim"]
            assert {k: strips.count(f"{k[0]}{k[1]}") for k in faces} == {k: want[k] for k in faces}, alg
            assert len(strips) == sum(want[k] for k in faces) and len(root.findall("line")) == len(keys)
    # solved: the front is at the bottom of the top picture and at the top of the bottom picture
    root = ET.fromstring(got[0][0])
    for layer, low in (("t", True), ("b", False)):
        ys = [float(q.split(",")[1]) for p in root.iter("polygon") if p.get("data-layer") == layer and p.get("data-at") == "0"
              for q in p.get("points").split()]
        assert (max(ys) > 50) == low and (min(ys) < 50) != low


def test_paint_changes_what_a_piece_shows():
    got = node(LOAD + """const grey = s => ({ t: s.t.map(u => ({ top: u < 12 ? 'U' : 'D', side: 'X' })), b: s.b.map(() => ({ top: 'X', side: 'X' })) });
      console.log(JSON.stringify(m.sqLayers(m.solved(), { paint: grey })))""", None)
    for p in ET.fromstring(got).iter("polygon"):
        top = p.get("data-layer") == "t"
        assert p.get("fill") == ("#f2c31a" if top else "var(--sq-X, var(--c-X))")


def inside(text):
    root = ET.fromstring(text)
    w, h = [float(x) for x in root.get("viewBox").split()[2:]]
    pts = [tuple(map(float, q.split(","))) for p in root.iter("polygon") for q in p.get("points").split()]
    pts += [(float(e.get(a)), float(e.get(b))) for e in root.iter("line") for a, b in (("x1", "y1"), ("x2", "y2"))]
    assert pts and all(0 <= x <= w and 0 <= y <= h for x, y in pts)


def test_everything_fits_in_the_picture():
    corner_over_the_cut = ["1,0", "0,1", "-2,0", "4,-4"]
    got = node(LOAD + "console.log(JSON.stringify(data.flatMap(s => [m.sqPic(s), m.sqPic(s, 92, '3d')])))", [state(a) for a in ODD + corner_over_the_cut])
    for text in got:
        inside(text)


def test_the_player_draws_every_frame():
    """Stands in for the canvas, and draws half-way states of a "/" and of a turn, both ways and from several sides."""
    got = node(LOAD + """const seen = [];
      globalThis.window = {}; globalThis.document = {}; globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#444' });
      const g = new Proxy({}, { get: (_, k) => (...a) => seen.push(...a.filter(x => typeof x === 'number')), set: () => true });
      const canvas = { clientWidth: 200, getContext: () => g };
      let bad = 0, outside = 0, frames = 0;
      for (const alg of data) for (const move of ['/', '3,-2']) for (const on of [true, false]) for (const t of [0, .25, .5, .75, 1])
        for (const cam of [{ yaw: .6, tilt: .55 }, { yaw: -2.2, tilt: -.6 }, { yaw: 1.3, tilt: 1.3 }, { yaw: 3, tilt: 0 }]) {
          const s = m.apply(m.solved(), alg); seen.length = 0; frames++;
          m.PUZZLE.draw(canvas, s, cam, m.PUZZLE.move(move, on).at(t));
          if (!seen.length || !seen.every(Number.isFinite)) bad++;
          if (seen.slice(6).some(x => x < -1 || x > 201)) outside++;
        }
      console.log(JSON.stringify([frames, bad, outside]))""", ["", "/", "1,0 / 3,0 /"])
    assert got == [240, 0, 0]


def test_a_move_on_screen_ends_where_the_next_state_is():
    """At the end of a move every coloured face is where the next state draws it; at the start, where the state does."""
    got = node(LOAD + """const mid = s => s.pts.reduce((a, p) => [a[0] + p[0] / s.pts.length, a[1] + p[1] / s.pts.length], [0, 0]).map(x => (x + .0137).toFixed(1)).join() + s.colour;
      const look = (s, cam, mv) => m.shapes(s, cam, 400, mv).filter(x => x.colour).map(mid).sort();
      console.log(JSON.stringify([{ yaw: .6, tilt: .55 }, { yaw: -2.2, tilt: -.6 }].flatMap(cam => ['', '1,0 / 3,0', '/ 3,0'].flatMap(alg => ['/', '3,-3', '-4,6'].map(move => {
        const s = m.apply(m.solved(), alg), next = m.turn(s, move);
        return [alg + ' ' + move, look(next, cam, null), look(s, cam, m.PUZZLE.move(move, true).at(1)),
          look(s, cam, null), look(next, cam, m.PUZZLE.move(move, false).at(1))]; })))))""", None)
    # the two are drawn part by part in another order (and a face may come twice), so only the sets are compared
    for name, after, moved, before, back in got:
        assert set(after) == set(moved), name
        assert set(before) == set(back), name


def test_mounting_the_player():
    """Stands in for the page: the alg ends before a blocked "/", and `paint` colours what the player draws."""
    got = node(LOAD + """const fills = []; let style;
      globalThis.window = {}; globalThis.document = {}; globalThis.getComputedStyle = () => ({ getPropertyValue: () => 'grey' });
      globalThis.matchMedia = () => ({ matches: true });
      const g = new Proxy({}, { get: (_, k) => k === 'fill' ? () => fills.push(style) : () => {}, set: (_, k, v) => { if (k === 'fillStyle') style = v; return true; } });
      const stub = { getContext: () => g, clientWidth: 200, classList: { toggle() {} } };
      const host = { querySelector: () => stub, querySelectorAll: () => [], contains: () => true, set innerHTML(v) { this.html = v; } };
      const paint = s => ({ t: s.t.map(() => ({ top: 'U', side: 'X' })), b: s.b.map(() => ({ top: 'X', side: 'X' })) });
      const player = m.mountSq(host, { setup: '3,0', alg: '1,0 / -1,0 / 2,0 / 3,0', paint });
      const moves = [...host.html.matchAll(/data-at="\\d+">([^<]*)</g)].map(x => x[1]), shown = [...new Set(fills)].sort();
      fills.length = 0; player.cover(true);
      console.log(JSON.stringify([moves, shown, [...new Set(fills)].sort(), ['play', 'restart', 'cover', 'look'].every(k => typeof player[k] === 'function')]))""", None)
    moves, shown, covered, whole = got
    assert moves == ["1,0", "/", "-1,0", "/", "2,0"] and whole
    # the body, the painted top, grey, and the sides of the middle layer, which `paint` leaves alone
    assert "#f2c31a" in shown and "grey" in shown and "#eeeef0" not in shown
    assert set(covered) == {"#111113", "grey"}


def test_words_have_no_dashes():
    assert not re.search("[\u2013\u2014]", (WEB / "sq3d.js").read_text("utf-8"))
