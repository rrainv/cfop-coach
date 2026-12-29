"""The Megaminx on screen has the stickers of the simulator, turns like it, and its shape agrees with the names."""
import random, re
import xml.etree.ElementTree as ET
from pathlib import Path

from pipeline import mega
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
MOVES = [f + k for f in [*mega.FACES, "y"] for k in ("", "2", "2'", "'")] + ["R++", "R--", "D++", "D--"]
LOAD = "const m = await import(web + '/mega3d.js'); "


def mixed(seed=1):
    return " ".join(random.Random(seed).choices(MOVES, k=60))


def test_the_stickers_are_in_the_order_of_the_simulator():
    sides, pieces, start, colours = node(LOAD + "console.log(JSON.stringify([m.SIDES, m.PIECES, m.solved(), m.COLOURS]))", None)
    assert sides == mega.FACES and start == list(mega.SOLVED)
    assert [(frozenset(p), f) for f in sides for p in pieces[f]] == mega.KEYS
    assert set(colours) == {*mega.FACES, "X"} and len(set(colours.values())) == 13


def test_every_turn_moves_the_same_stickers():
    rng = random.Random(4)
    algs = MOVES + [" ".join(rng.choices(MOVES, k=30)) for _ in range(40)] + [mega.scramble(rng), "(R U’ BR'2) [DBL, DB]"]
    got = node(LOAD + """console.log(JSON.stringify(data.map(a => { const s = m.apply(m.solved(), a);
      return [s, m.parse(a), m.undo(a), m.isSolved(m.apply(s, m.undo(a))), m.isSolved(s)]; })))""", algs)
    for alg, (state, moves, back, done, still) in zip(algs, got):
        assert state == list(mega.play(alg)), alg
        assert moves == mega.parse(alg) and back == mega.undo(alg) and done, alg
        assert still == mega.solved(mega.play(alg)), alg


def test_what_is_not_a_move_is_passed_over():
    got = node(LOAD + "console.log(JSON.stringify(m.parse(data)))", "R U++ B q R++ M U'")
    assert got == ["R", "R++", "U'"]


def test_the_shape_agrees_with_the_names():
    """Seen from above, F R BR BL L run against the clock, and the sides around each side run clockwise as AROUND says."""
    normals, around = node(LOAD + "console.log(JSON.stringify([m.NORMALS, m.AROUND]))", None)
    assert around == mega.AROUND
    dot = lambda a, b: sum(x * y for x, y in zip(a, b))
    cross = lambda a, b: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    assert normals["U"] == [0, 1, 0] and normals["F"][0] == 0 and normals["F"][2] > 0 and normals["R"][0] > 0 > normals["L"][0]
    for f, a in mega.AROUND.items():
        assert abs(dot(normals[f], normals[mega.OPPOSITE[f]]) + 1) < 1e-9, f
        for i in range(5):
            assert abs(dot(normals[f], normals[a[i]]) - 5 ** -.5) < 1e-9, (f, a[i])
            assert dot(cross(normals[a[i - 1]], normals[a[i]]), normals[f]) < 0, (f, a[i])    # clockwise seen from outside
    for i in range(5):
        assert cross(normals[mega.RING[i]], normals[mega.RING[(i + 1) % 5]])[1] > 0


def test_the_picture_turns_the_way_the_puzzle_does():
    """At the end of a turn on screen, every sticker is where the next state draws it; before it, where the state does."""
    got = node(LOAD + """const mid = s => s.pts.reduce((a, p) => [a[0] + p[0] / s.pts.length, a[1] + p[1] / s.pts.length], [0, 0]).map(x => (x + .0137).toFixed(1)).join() + s.colour;
      const start = m.apply(m.solved(), data.alg);
      console.log(JSON.stringify([{ yaw: 0, tilt: .62 }, { yaw: .6, tilt: .9 }, { yaw: 2.5, tilt: -.7 }, { yaw: -1.9, tilt: .1 }].flatMap(cam => {
        const look = (s, mv) => m.shapes(s, cam, 400, mv).filter(x => x.colour).map(mid).sort();
        return data.moves.map(t => { const full = m.PUZZLE.move(t, true).at(1);
          return [t, look(start, full), look(m.turn(start, t), null), look(start, { m: t, angle: 0 }), look(start, null)]; }); })))""", {"moves": MOVES, "alg": mixed()})
    assert len(got) == 4 * len(MOVES)
    for move, turned, after, unturned, before in got:
        assert turned == after and unturned == before and len(after) % 11 == 0 and len(after) >= 44, move


def test_the_last_layer_picture():
    state = list(mega.play(mixed(3)))
    got = node(LOAD + "console.log(JSON.stringify([undefined, 'edges', 'corners', 'yellow'].map(only => m.megaTop(data, { only }))))", state)
    around_top = [i for i, (p, f) in enumerate(mega.KEYS) if "U" in p and f != "U"]
    for only, text in zip((None, "edges", "corners", "yellow"), got):
        root = ET.fromstring(text)
        shown = {int(p.get("data-at")): p.get("fill") for p in root.iter("polygon")}
        assert root.tag == "svg" and len(shown) == len(root) == 26 and sorted(shown) == [*range(11), *around_top]
        for i, fill in shown.items():
            size = len(mega.KEYS[i][0])
            grey = (only == "edges" and size == 3) or (only == "corners" and size == 2) or (only == "yellow" and state[i] != "U")
            assert (fill == "var(--mega-X, var(--c-X2))") == grey, (only, i)
        low = max(root, key=lambda p: max(float(q.split(",")[1]) for q in p.get("points").split()))
        assert mega.KEYS[int(low.get("data-at"))][1] == "F"                       # the front is at the bottom


def test_the_other_pictures_are_whole():
    got = node(LOAD + "const s = m.solved(); console.log(JSON.stringify([m.megaNet(s), m.sideView(s, 'DBR'), m.megaPic(s), m.megaPic(s, 92, '3d')]))", None)
    net, one, flat, solid = map(ET.fromstring, got)
    assert len(net) == 132 and len(one) == 11 and len(flat) == 26 and len(solid) > 0
    assert len({p.get("data-at") for p in net}) == 132
    mids = [[sum(float(q.split(",")[k]) for q in p.get("points").split()) / len(p.get("points").split()) for k in (0, 1)] for p in net]
    assert all(abs(a[0] - b[0]) + abs(a[1] - b[1]) > 2 for i, a in enumerate(mids) for b in mids[:i])   # nothing lies on top of another


def test_words_have_no_dashes():
    assert not re.search("[\u2013\u2014]", (WEB / "mega3d.js").read_text("utf-8"))


def test_does_not_matter_is_not_the_real_grey_in_the_light_theme():
    """The Megaminx top and one FTO side are grey, so their "does not matter" has a lighter grey of its own."""
    import re
    from pathlib import Path
    web = Path(__file__).resolve().parent.parent / "web"
    css = (web / "style.css").read_text("utf-8")
    light = css[css.index("[data-theme=light]{"):]
    assert "--c-X2:#d5d5da" in light[:light.index("}")] and "--c-X2:#4b4b51" in css[:css.index("[data-theme=light]{")]
    for name in ("mega3d.js", "fto3d.js"):
        assert not re.search(r"--c-X(?!2)", (web / name).read_text("utf-8")), name
