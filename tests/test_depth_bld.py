"""The short version, the reasons and the pictures of the blindfolded and multi-blind lessons (web/depth-bld-text.js)."""
import re

import pytest

from pipeline.cube import Cube
from tests.test_depth import PAGE, words
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

AXIS = {"U": (1, 1), "D": (1, -1), "R": (0, 1), "L": (0, -1), "F": (2, 1), "B": (2, -1)}
CENTRE = {"U": "W", "D": "Y", "F": "G", "B": "B", "R": "R", "L": "O"}                        # white on top, green in front
spot = lambda name: tuple(next((AXIS[x][1] for x in name if AXIS[x][0] == i), 0) for i in range(3))


@pytest.fixture(scope="module")
def all_():
    return node(PAGE + """const d = await import(web + '/depth-bld-text.js'), f = await import(web + '/lesson-figs.js'), b = await import(web + '/bld-text.js'), m = await import(web + '/mbld-text.js');
        const figs = []; const see = (k, where, l) => l.forEach(x => figs.push([k, where, x, x.s === undefined ? f.figsHtml([x]) : f.stickersOf({ ...x, p: x.p.replace(/\{[EO]\}/, 'UR').replace('{C}', 'ULB') }).filter(s => s[2] !== 'X').length]));
        for (const [k, v] of Object.entries(d.BLIND)) { see(k, 'thumb', [v.thumb]); const parts = k.startsWith('bld:') ? Object.values(v.figs) : [v.figs]; parts.forEach(p => Object.values(p).forEach(l => see(k, 'steps', l))); v.why.forEach(y => see(k, 'why', y.f || [])); }
        const size = t => Object.fromEntries(Object.entries(t).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]));
        console.log(JSON.stringify({ depth: d.BLIND, figs, glyphs: Object.keys(f.GLYPHS), bld: b.LESSONS.map(l => [l.id, size(l.text)]), mbld: m.LESSONS.map(l => [l.id, l.text.length]) })); process.exit(0)""", None)


def colours(alg, place):
    """Which colour each side of a place shows after an alg."""
    side = {(a, s): k for k, (a, s) in AXIS.items()}
    return {side[next((i, n[i]) for i in range(3) if n[i])]: c for p, n, c in Cube.solved().apply(f"z2 {alg}".strip()).stickers if tuple(p) == spot(place)}


def wrong(setup):
    """The places that do not hold their own piece the right way round."""
    now, home = ({(tuple(p), tuple(n)): c for p, n, c in Cube.solved().apply(a).stickers} for a in (setup, "z2"))
    return {k[0] for k in home if home[k] != now[k]}


kinds = lambda places: sorted(sum(map(abs, p)) for p in places)


def fig(all_, lesson, caption):
    return next(f for l, _, f, _n in all_["figs"] if l == lesson and isinstance(f, dict) and f.get("w") == caption)


def test_every_lesson_has_three_depths_and_a_picture(all_):
    depth, taught = all_["depth"], [f"bld:{i}" for i, _ in all_["bld"]] + [f"mbld:{i}" for i, _ in all_["mbld"]]
    assert sorted(depth) == sorted(taught)
    for i, d in depth.items():
        assert d["thumb"] and 2 <= len(d["short"]) <= 4 and d["why"] and 0 <= d["level"] <= 4, i
        assert sum(len(x.split()) for x in d["short"]) < 75, i
    for i, size in all_["bld"]:
        for part, figs in depth[f"bld:{i}"]["figs"].items():
            part = part.split(":")[0]
            assert part in size and all(int(k) < size[part] for k in figs), (i, part)          # each picture stands beside a part that is there
    for i, n in all_["mbld"]:
        assert all(int(k) < n for k in depth[f"mbld:{i}"]["figs"]), i
    assert not re.search("[\u2013\u2014!]", " ".join(words([[d["short"], d["why"]] for d in depth.values()])))


def test_every_picture_shows_something(all_):
    for lesson, where, f, seen in all_["figs"]:
        assert seen, (lesson, where, f)
        if isinstance(f, dict) and "s" in f:
            Cube.solved().apply(f["s"])
            assert where == "thumb" or f["w"], lesson
        elif isinstance(f, dict):
            assert "undefined" not in seen and "NaN" not in seen and ("g" not in f or f["g"] in all_["glyphs"]), (lesson, f)
    assert node(PAGE + "const f = await import(web + '/lesson-figs.js'); console.log(JSON.stringify(data.map(p => f.stickersOf({ p }).filter(s => s[2] !== 'X').length)))",
                ["at:UR", "at:UFR", "stk:FUR", "at:UF+at:UB+at:DF+at:DB"]) == [2, 3, 1, 8]


def test_the_swaps(all_):
    t = fig(all_, "bld:swap", "Two edges traded places")["s"]
    assert wrong(t) == {spot(x) for x in ("UR", "UL", "UFR", "UBR")}
    for caption, lesson in (("After the second", "bld:hands"), ("After the second", "bld:m2-middle")):
        assert not wrong(fig(all_, lesson, caption)["s"])
    assert set(colours("M2", "UB").values()) == {"Y", "G"} and set(colours("M2", "DF").values()) == {"W", "B"}
    assert set(colours("M2", "UF").values()) == {"Y", "B"} and set(colours("M2", "DB").values()) == {"W", "G"}
    assert len(t.split()) - 1 == 14 == dict(next(f["scale"] for l, _, f, _n in all_["figs"] if l == "bld:m2" and isinstance(f, dict) and "scale" in f))["The T perm"]


def test_what_is_wrong_on_the_cube(all_):
    w = lambda lesson, caption: kinds(wrong(fig(all_, lesson, caption)["s"]))
    assert set(w("bld:edges-only", "Only edges are mixed")) == {2} and len(w("bld:edges-only", "Only edges are mixed")) > 3
    assert set(w("bld:corners-only", "Only corners are mixed")) == {3} and len(w("bld:corners-only", "Only corners are mixed")) > 3
    assert w("bld:after", "Three pieces of one kind") == [2, 2, 2] and w("bld:after", "Two only turned") == [3, 3]
    assert w("bld:after", "Four and four") == [2] * 4 + [3] * 4 and w("bld:after", "Two edges and two corners") == [2, 2, 3, 3]
    assert w("bld:comm-idea", "At the end only three pieces have moved") == [3, 3, 3]
    for lesson, n in (("bld:three-setup", 3), ("bld:comm-mix", 3)):
        assert kinds(wrong(all_["depth"][lesson]["thumb"]["s"])) == [3] * n


def test_turned_pieces(all_):
    alg = lambda lesson, caption: fig(all_, lesson, caption)["s"].removeprefix("z2").strip()
    flip = colours(alg("bld:turned", "A flipped edge"), "UF")
    assert flip == {"U": "G", "F": "W"}
    plus, minus = (colours(alg("bld:twist-ways", c), "UFR") for c in ("White in front: clockwise, plus", "White on the right: the other way, minus"))
    assert plus == {"F": "W", "R": "G", "U": "R"} and minus == {"R": "W", "F": "R", "U": "G"}        # U, R, F is clockwise, so white goes from F up
    both = alg("bld:turned-algs", "The two corners at the end")
    assert wrong(f"z2 {both}") == {spot("UFR"), spot("UBR")}
    assert {c for x in ("UFR", "UBR") for c in colours(both, x).values()} == {"W", "G", "R", "B"}
    assert sorted(x for x in colours(alg("bld:turned-algs", "The next corner is brought here"), "UFR").values()) == ["B", "R", "W"]


def test_the_places_the_words_name(all_):
    assert colours("R", "UR") == {"U": "G", "R": "R"}                                      # green on top, red beside it: home is FR
    assert set(colours("U", "UBR").values()) == {"W", "O", "B"}                            # LUB goes to BUR
    assert colours("U", "UBR")["B"] == "O" and set(colours("R", "UR").values()) == {"G", "R"}
    for caption, place in (("Your buffer for edges", "{E}"), ("Your buffer for corners", "{C}")):
        assert place in fig(all_, "bld:swap", caption)["p"]


def test_the_numbers(all_):
    d = all_["depth"]
    rows = lambda lesson: [r for l, _, f, _n in all_["figs"] if l == lesson and isinstance(f, dict) and "scale" in f for r in f["scale"]]
    for name, n, _ in rows("bld:full"):
        assert round(100 * (int(name.split()[0]) / 100) ** 20) == n
    for name, n, _ in rows("bld:pace"):
        assert round(100 * (1 - (1 - int(name.split()[0]) / 10) ** 3)) == n
    for name, n, _ in rows("mbld:risk"):
        cubes, rate = int(name.split()[0]), int(name.split(", ")[1].split()[0])
        assert cubes * (2 * rate - 10) / 10 == pytest.approx(n)
    for name, n, _ in rows("mbld:count") + rows("mbld:score"):
        assert min(10 * int(name.split()[0]), 60) == n
    assert all(sum(map(int, re.findall(r"\d+", c))) == t for c, t in (("8 + 1 + 2", 11), ("3 + 1", 4))) and "8 + 1 + 2" in str(d["bld:mixed"]) and "3 + 1" in str(d["bld:new"])


def test_the_level_of_each_event_decides():
    got = node("""const kept = {}; globalThis.localStorage = { getItem: k => kept[k] ?? null, setItem(k, v) { kept[k] = String(v); }, removeItem(k) { delete kept[k]; } };
        globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); globalThis.addEventListener = () => {}; globalThis.window = globalThis;
        globalThis.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {}, style: {} }, body: {} };
        const { store } = await import(web + '/store.js'), d = await import(web + '/lesson-depth.js'), t = await import(web + '/depth-bld-text.js'); d.addDepth(t.BLIND);
        const out = [], say = () => out.push(['cross', 'bld:swap', 'bld:m2', 'mbld:two', 'mbld:score'].map(i => d.wayFor(i).way));
        store.setItem('avg:333', '12'); say(); store.setItem('avg:bld', '120'); say(); store.setItem('avg:bld', '20'); say(); store.setItem('seen:mbld', '4'); say(); store.setItem('seen:mbld', '8'); say();
        store.setItem('start:two', 'cll'); store.setItem('start:mega', 'new'); out.push([d.myLevel('two'), d.myLevel('mega'), d.myLevel('sq')]);
        console.log(JSON.stringify(out)); process.exit(0)""", None)
    steps, short = "steps", "short"
    assert got[0] == [short, steps, steps, steps, steps]                                     # a fast 3x3 says nothing about blindfolded
    assert got[1] == [short, short, steps, steps, steps] and got[2] == [short, short, short, steps, steps]
    assert got[5] == [3, 0, None]                                                            # without times: what you said when you started
    assert got[3] == [short, short, short, short, steps] and got[4] == [short, short, short, short, short]


def test_the_example_setups_are_real_ones(all_):
    """Setup, swap, setup undone: only the buffer, its partners and the target change, and all else is as it was."""
    alg = {"op": fig(all_, "bld:swap", "Two edges traded places")["s"].removeprefix("z2 "), "m2": "M2"}
    figs = all_["depth"]["bld:edges-only"]["figs"]
    for method, key, buffer, partners in (("op", "all", "UR", {"UFR", "UBR"}), ("m2", "all:m2", "DF", None)):
        moves = [alg[method] if x in ("Swap", "M2") else x for x in figs[key]["2"][0]["flow"]]
        got = wrong("z2 " + " ".join(moves))
        assert spot(buffer) in got
        if partners:
            assert len(got) == 4 and {spot(x) for x in partners} < got and spot("UL") not in got
        else:                                                                                  # the middle layer is off, and one edge outside it has gone to the buffer
            outside = [p for p in got if p[0]]
            assert len(outside) == 1


def test_no_caption_stays_english():
    left = node(PAGE + """await import(web.replace(/web$/, 'tests') + '/page_stub.mjs'); const fs = await import('node:fs'), url = await import('node:url'), L = await import(web + '/lang.js');
        L.useWords(JSON.parse(fs.readFileSync(url.fileURLToPath(web + '/lang/ru.json'), 'utf8')));
        const { BLIND } = await import(web + '/depth-bld-text.js'), { DEPTH } = await import(web + '/depth-text.js'), out = new Set(), KINDS = ['wait', 'eye', 'go', 'a', 'b', 'none'];
        const see = s => { const m = (L.t(s).match(/[a-z]{3,}/gi) || []).filter(x => !/^(perm|sune|anti|dnf|oll|pll|cat|box|lemon|nurse|sauce)$/i.test(x)); if (m.length) out.add(`${s} => ${L.t(s)}`); };
        const walk = (v, k) => typeof v === 'string' ? ['s', 'p', 'g', 'ring', 'mid', 'face'].includes(k) || KINDS.includes(v) || see(v) : v && typeof v === 'object' && Object.entries(v).forEach(([a, b]) => walk(b, Array.isArray(v) ? '' : a));
        for (const d of [...Object.values(BLIND), ...Object.values(DEPTH)]) { walk(d.figs, ''); (d.why || []).forEach(y => y.f && walk(y.f, '')); }
        console.log(JSON.stringify([...out])); process.exit(0)""", None)
    assert left == []


def test_paragraphs_with_your_letters_are_translated():
    """A letter in bold splits a paragraph on the page, so the list needs it, or each of its sentences, with {0}, {1} for the letters."""
    missing = node(r"""const fs = await import('node:fs'), url = await import('node:url'), { LESSONS } = await import(web + '/bld-text.js'), words = JSON.parse(fs.readFileSync(url.fileURLToPath(web + '/lang/ru.json'), 'utf8')), out = [];
        const key = s => { let n = 0; return s.replace('{ebp}', 'UR').replace('{cbp}', 'UBL').replace(/\{(eb|cb|e:[A-X])\}/g, () => `{${n++}}`); };
        for (const l of LESSONS) for (const s of Object.values(l.text).filter(Array.isArray).flat(2)) if (typeof s === 'string' && /\{(eb|cb|e:[A-X])\}/.test(s) && !(key(s) in words))
          out.push(...s.split(/(?<=[.?]) (?=[A-Z{])/).map(key).filter(x => !(x in words)).map(x => [l.id, x]));
        console.log(JSON.stringify(out))""", None)
    assert missing == []
