"""The short version, the reasons and the pictures of the 3x3 lessons (web/depth-text.js): every lesson has them, and what they claim holds."""
import json
import re
from collections import Counter
from itertools import permutations, product
from pathlib import Path

import pytest

from pipeline import lessons
from pipeline.cube import Cube
from tests.test_course_3x3 import closed, cross, name, piece, slot, top_colours, white_on_side
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
PAGE = "globalThis.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {}, style: {} } }; "
SORTED = lambda alg: Cube.solved().apply(alg)


@pytest.fixture(scope="module")
def all_():
    return node(PAGE + """const d = await import(web + '/depth-text.js'), f = await import(web + '/lesson-figs.js'), r = await import(web + '/route-text.js'), n = await import(web + '/neutral-text.js'), g = await import(web + '/guide-text.js'), x = await import(web + '/example-text.js');
        const figs = []; const see = (k, where, l) => l.forEach((x, i) => figs.push([k, where, x, x.s === undefined ? f.figsHtml([x]) : f.stickersOf(x).filter(s => s[2] !== 'X').length]));
        for (const [k, v] of Object.entries(d.DEPTH)) { see(k, 'thumb', [v.thumb]); Object.entries(v.figs || {}).forEach(([i, l]) => see(k, i, l)); (v.why || []).forEach(y => see(k, 'why', y.f || [])); }
        console.log(JSON.stringify({ depth: d.DEPTH, figs, glyphs: Object.keys(f.GLYPHS), route: [...r.LESSONS, ...n.NEUTRAL].map(l => [l.id, l.text.length]), guides: [...g.GUIDES, ...g.F2L_GUIDES].map(l => [l.id, l.steps.length]), solves: x.SOLVES.map(l => l.id) })); process.exit(0)""", None)


def words(v):
    return [v] if isinstance(v, str) else [w for x in (v.values() if isinstance(v, dict) else v if isinstance(v, list) else []) for w in words(x)]


def test_every_lesson_has_three_depths_and_a_picture(all_):
    depth = all_["depth"]
    taught = [i for i, _ in all_["route"]] + [f"guide:{i}" for i, _ in all_["guides"] if not i.startswith("solve-")] + [f"group:{x['id']}" for x in lessons.LESSONS]
    for i in taught:
        d = depth[i]
        assert d["thumb"] and 2 <= len(d["short"]) <= 4 and d["why"] and 0 <= d["level"] <= 4, i
        assert sum(len(x.split()) for x in d["short"]) < 75, i                       # in short means short
    for i in [f"guide:{x}" for x in all_["solves"]] + ["guide:words", "guide:solve-plain"]:
        assert depth[i]["thumb"] and "short" not in depth[i], i
    size = {**dict(all_["route"]), **{f"guide:{i}": n for i, n in all_["guides"]}, **{f"group:{x['id']}": 1 for x in lessons.LESSONS}}
    for i, d in depth.items():
        assert i in size or i in [f"guide:{x}" for x in all_["solves"]] + ["guide:words"], i
        assert all(int(k) < size[i] for k in d.get("figs", {})), i
    said = " ".join(words([[d.get("short", []), d.get("why", [])] for d in depth.values()]))
    assert not re.search("[\u2013\u2014!]", said)


def test_every_picture_shows_something(all_):
    for lesson, where, fig, seen in all_["figs"]:
        assert seen, (lesson, where, fig)
        if isinstance(fig, dict) and "s" in fig:
            SORTED(fig["s"])                                                          # the simulator of the algs reads it too
            assert where == "thumb" or fig["w"], (lesson, where)
        elif isinstance(fig, dict):
            assert "undefined" not in seen and "NaN" not in seen and ("g" not in fig or fig["g"] in all_["glyphs"]), (lesson, fig)
    assert node(PAGE + "const f = await import(web + '/lesson-figs.js'); console.log(JSON.stringify(data.map(p => f.stickersOf({ p }).filter(s => s[2] !== 'X').length)))",
                ["all", "centres", "edges", "corners", "layer:R", "WG", "only:Y", "centres+WG"]) == [54, 6, 24, 24, 21, 2, 9, 8]


def fig(all_, lesson, caption):
    return SORTED(next(f["s"] for l, _, f, _n in all_["figs"] if l == lesson and isinstance(f, dict) and f.get("w") == caption))


def test_what_the_pictures_of_the_pairs_claim(all_):
    F = lambda l, w: fig(all_, l, w)
    for l, w in (("pairs", "Joined"), ("f2l-hide", "Joined"), ("middle", "Joined with its corner"), ("group:side-apart", "Joined"), ("f2l-stuck", "Up, and the slot is closed"), ("group:corner-in", "Up, beside the edge")):
        assert lessons.joined(F(l, w)), (l, w)
    for l, w in (("f2l-colours", "They meet"),):
        assert lessons.joined(F(l, w)), (l, w)
    for l, w in (("pairs", "Put in"), ("f2l-colours", "In"), ("f2l-white", "In"), ("middle", "Both in"), ("guide:wrong-slot", "In"), ("guide:keyhole", "Done"), ("guide:on-the-way", "In again")):
        assert slot(F(l, w), "FR") and cross(F(l, w)), (l, w)
    assert not slot(F("guide:on-the-way", "Out"), "FR") and slot(F("guide:on-the-way", "The pair is in"), "FR")
    a, b = top_colours(F("f2l-colours", "Same: green and green")); assert a == b == "G"
    assert top_colours(F("f2l-colours", "Different: orange and green")) == ("O", "G")
    a, b = top_colours(F("f2l-hide", "Same colours, apart")); assert a == b and not lessons.joined(F("f2l-hide", "Same colours, apart"))
    assert piece(F("f2l-hide", "Corner hidden"), ["W", "G", "O"])[0][1] == -1
    up = F("f2l-white", "White on top"); assert piece(up, ["W", "G", "O"])[1][0, 1, 0] == "W"
    assert white_on_side(F("f2l-white", "White on a side")) and closed(F("f2l-white", "White on a side"))
    assert piece(F("f2l-white", "White in front"), ["W", "G", "O"])[1][0, 0, 1] == "W" and piece(F("f2l-white", "White underneath"), ["W", "G", "O"])[1][0, -1, 0] == "W"
    for w in ("Both on top",):
        for l in ("group:edge-in", "group:both-in"):
            s = F(l, w); assert piece(s, ["W", "G", "O"])[0][1] == 1 and piece(s, ["G", "O"])[0][1] == 1, l
    assert name(piece(F("guide:wrong-slot", "The corner is hidden at the back left"), ["W", "G", "O"])[0]) == "DBL"
    assert slot(F("guide:no-turns", "Before"), "BL") and not slot(F("guide:no-turns", "Before"), "FR")
    touching = SORTED(all_["depth"]["group:side-touching"]["thumb"]["s"]); (cp, _), (ep, _) = piece(touching, ["W", "G", "O"]), piece(touching, ["G", "O"])
    assert sum(abs(a - b) for a, b in zip(cp, ep)) == 1 and cp[1] == ep[1] == 1 and white_on_side(touching) and not lessons.joined(touching)


def test_what_the_pictures_of_the_cross_claim(all_):
    F = lambda l, w: fig(all_, l, w)
    for l, w in (("real-cross", "One turn of the bottom"), ("cross-order", "Lined up"), ("cross-plan", "All four"), ("cross-pair", "Cross done"), ("cross-mistakes", "Turned back")):
        assert cross(F(l, w)), (l, w)
    assert not cross(F("real-cross", "In order, one place off")) and not cross(F("cross-order", "In order, but turned"))


def test_the_reasons_for_the_first_solve():
    from app import beginner as b
    solved, four = Cube.solved(), b.INSERT
    corner = lambda n: piece(solved.apply(" ".join([four] * n)), ["W", "G", "O"])
    home = corner(0)
    assert [corner(n)[0][1] for n in range(7)] == [-1, 1, -1, 1, -1, 1, -1]                # in, out, in: every second round
    assert corner(2)[0] == corner(4)[0] == home[0] and len({str(sorted(corner(n)[1].items())) for n in (0, 2, 4)}) == 3
    assert solved.apply(" ".join([four] * 6)).f2l_solved() and corner(6) == home
    assert str(solved.apply(f"{b.EDGES['Ua']} {b.EDGES['Ua']}").stickers) is not None
    twice, once = (sorted(map(str, solved.apply(a).stickers)) for a in (f"{b.EDGES['Ua']} {b.EDGES['Ua']}", b.EDGES["Ub"]))
    assert twice == once
    # one corner keeps its yellow, three are twisted the same way
    yellow = [n for p, n, c in solved.apply(b.ANTI).stickers if c == "Y" and p[0] and p[2]]
    assert sum(n == (0, 1, 0) for n in yellow) == 1
    way = Counter((p[0] * p[2] * (1 if n[0] else -1)) for p, n, c in solved.apply(b.ANTI).stickers if c == "Y" and p[0] and p[2] and n != (0, 1, 0))
    assert list(way.values()) == [3]


def test_the_chances(all_):
    depth = all_["depth"]
    # which of the four yellow edges lie right: an even number is wrong
    flips = [f for f in product((0, 1), repeat=4) if sum(f) % 2 == 0]
    shape = lambda f: {0: "Cross", 4: "Dot"}.get(sum(f)) or ("Line" if f[0] == f[2] else "L")
    assert dict(Counter(map(shape, flips))) == {n: k for n, k in next(y["f"][0]["scale"] for y in depth["top-cross"]["why"] if isinstance(y, dict) and "scale" in y["f"][0])}
    twists = [t for t in product(range(3), repeat=4) if sum(t) % 3 == 0]
    assert len(twists) == 27 and not any(sum(x == 0 for x in t) == 3 for t in twists)
    spin = lambda t: min(tuple(t[i:] + t[:i]) for i in range(4))
    assert len({spin(t) for t in twists}) - 1 == 7
    # corners and edges going round the top, turns of the top left out
    lined = lambda p: tuple((x - p[0]) % 4 for x in p)
    headlights = lambda p: sum((p[(i + 1) % 4] - p[i]) % 4 == 1 for i in range(4))
    corners = Counter({4: "Done", 1: "Headlights", 0: "None"}[headlights(p)] for p in {lined(p) for p in permutations(range(4))})
    assert dict(corners) == dict(depth["last-corners"]["why"][1]["f"][0]["scale"])
    even = [p for p in permutations(range(4)) if sum(p[i] > p[j] for i in range(4) for j in range(i + 1, 4)) % 2 == 0]
    kind = lambda p: {4: "Done", 1: "Ua or Ub"}.get(sum(i == x for i, x in enumerate(p))) or ("H" if all((x - i) % 4 == 2 for i, x in enumerate(p)) else "Z")
    assert dict(Counter(map(kind, even))) == dict(depth["last-edges"]["why"][1]["f"][0]["scale"])
    assert 12 * 11 * 10 * 9 * 16 == 190080 and "190,080" in json.dumps(depth["real-cross"])
    from math import factorial
    assert 43 * 10 ** 18 < factorial(8) * 3 ** 7 * factorial(12) * 2 ** 10 < 44 * 10 ** 18


def test_the_rings_and_averages_are_those_of_the_lessons(all_):
    from tests.test_neutral import node as run
    rings = run("const n = await import(web + '/neutral-text.js'); console.log(JSON.stringify(Object.fromEntries(n.RINGS.map(([a, ...r]) => [a[0], r.map(x => x[0]).join('')]))))", None)
    shown = [f for _, _, f, _n in all_["figs"] if isinstance(f, dict) and "ring" in f]
    assert len(shown) >= 7 and all(rings[f["mid"]] == f["ring"] for f in shown)
    guides = node("const g = await import(web + '/guide-text.js'); console.log(JSON.stringify(Object.fromEntries(g.F2L_GUIDES.map(x => [x.id, JSON.stringify(x.steps.map(s => s.p))]))))", None)
    for g in ("next-pair", "wrong-slot"):                                              # the numbers of the diagrams stand in the text beside them
        for fs in all_["depth"][f"guide:{g}"]["figs"].values():
            assert all(str(row[1]) in guides[g] for f in fs if isinstance(f, dict) and "scale" in f for row in f["scale"]), g


def test_your_level_decides_until_you_do():
    got = node("""const kept = {}; globalThis.localStorage = { getItem: k => kept[k] ?? null, setItem(k, v) { kept[k] = String(v); }, removeItem(k) { delete kept[k]; } };
        globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); globalThis.addEventListener = () => {}; globalThis.window = globalThis;
        globalThis.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {}, style: {} }, body: {} };
        const { store } = await import(web + '/store.js'), d = await import(web + '/lesson-depth.js'), out = [], say = () => out.push(['cross', 'pairs', 'guide:next-pair'].map(i => d.wayFor(i).way));
        say(); store.setItem('avg:333', '45'); say(); store.setItem('avg:333', '12'); say(); store.setItem('depth:cross', 'why'); say(); store.setItem('lessonDepth', 'steps'); say(); store.setItem('depth:cross', 'nonsense'); say();
        console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert got == [["steps"] * 3, ["short", "steps", "steps"], ["short", "short", "steps"], ["why", "short", "steps"], ["why", "steps", "steps"], ["steps"] * 3]
