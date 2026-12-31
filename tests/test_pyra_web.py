"""The Pyraminx on screen turns like the simulator, and every example of the lessons does what it says."""
import os, random, re, tempfile
from collections import Counter
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from pipeline import pyra
from pipeline import pyra_cases as pc
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"


def test_every_turn_moves_the_same_stickers():
    rng = random.Random(4)
    kinds = [m + k for m in "ULRBulrby" for k in ("", "'", "2", "2'")]
    algs = kinds + [" ".join(rng.choices(kinds, k=20)) for _ in range(60)]
    got = node("const m = await import(web + '/pyra3d.js'); console.log(JSON.stringify(data.map(a => [m.apply(m.solved(), a), m.isSolved(m.apply(m.solved(), a + ' ' + m.undo(a)))])))", algs)
    for alg, (net, back) in zip(algs, got):
        assert net == pyra.net(alg) and back, alg


def test_the_picture_turns_the_way_the_puzzle_does():
    """At the end of a turn on screen, every sticker is where the next state draws it."""
    got = node("""const m = await import(web + '/pyra3d.js'); const cam = { yaw: .4, tilt: .5 }, mid = s => s.pts.reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]).map(x => x.toFixed(1)).join() + s.colour;
      const look = (net, mv) => m.shapes(net, cam, 200, mv).filter(s => s.colour).map(mid).sort();
      console.log(JSON.stringify(data.map(t => { const c = t === 'y' ? 'U' : t.toUpperCase(), s = m.apply(m.solved(), "R U' l B");
        return [look(s, { m: t, c, angle: Math.PI * 2 / 3 }), look(m.turn(s, t), null)]; })))""", list("ULRBulrby"))
    for turned, still in got:
        assert turned == still and len(still) == 18


def test_words_have_no_dashes():
    for f in WEB.glob("pyra*.js"):
        assert not re.search("[\u2013\u2014]", f.read_text("utf-8")), f.name


def test_every_word_of_a_clue_is_explained():
    text = (WEB / "pyra-lib.js").read_text("utf-8")
    for word in ("bar pointing down", "full row", "block", "third"):
        assert word in text[text.index("TERMS = ["):text.index("export const P")]


def test_every_lesson_does_what_it_says():
    lessons, scramble, ways = node("const g = await import(web + '/pyra-text.js'); console.log(JSON.stringify([g.LESSONS, g.SCRAMBLE, g.WAYS]))", None)
    sets = {c["set"] for c in pc.load()["cases"]}
    assert len({x["id"] for x in lessons}) == len(lessons) >= 15
    seen = 0
    for x in lessons:
        assert x["text"] and x["about"].endswith(".") and ("list" not in x or x["list"] in sets)
        for c in x.get("cases", []):
            net = pyra.net(f"{c['setup']} {c['alg']}")
            before = pyra.net(c["setup"])
            seen += 1
            what = (x["id"], c["t"])
            if c["ends"] == "solved":
                assert all(len(set(v)) == 1 for v in net.values()), what
            elif c["ends"] == "bars":
                assert [k["case"] for k in pc.which(net) if k["corner"] == "U"] == ["l3e-lefty-bars"], what
            else:
                assert ("U", "") in pyra.done(net, c["ends"]) or c["ends"] == "v" and ("U", "LR") in pyra.done(net, "v"), what
                if c["ends"] in ("layer", "corners", "v", "top"):
                    assert ("U", "") not in pyra.done(before, c["ends"]), what
    assert seen > 20
    assert {k: sum(pyra.length(a) for a in v) for k, v in ways.items()} == {"layer": 13, "v": 11, "top": 17}


def test_the_one_alg_finishes_the_last_three_edges_in_four_rounds():
    """The rule of the lesson: two sides with a bar, the third to the left; no bar, any way."""
    alg = "R' U' L' U L R"
    bars = lambda n: {f for f in "FLR" if n[f][2] in (n[f][1], n[f][3])}
    most = 0
    for c in (c for c in pc.load()["cases"] if c["set"] == "l3e"):
        for top in pc.SPIN:
            moves, rounds = pc.join(c["setup"], top), 0
            while not any(pyra.solved(pyra.play(pc.join(moves, u))) for u in pc.SPIN):
                b = bars(pyra.net(moves))
                turn = next(y for y in pc.WHOLE if not b or "L" not in bars(pyra.net(pc.join(moves, y))))
                moves, rounds = pc.join(moves, turn, alg), rounds + 1
                assert rounds <= 4
            most = max(most, rounds)
    assert most == 4


def test_the_numbers_the_lessons_name():
    l4e = [c for c in pc.load()["cases"] if c["set"] in ("l3e", "l4e")]
    assert len(l4e) == 35 and sum(c["odds"] for c in l4e) == 95
    assert sum(c["odds"] for c in l4e if c["yellow"] in ("left", "right")) == 72
    assert [sum(c["yellow"] == k for c in l4e) for k in ("left", "right", "done", "flipped")] == [12, 12, 5, 6]
    assert 6 < sum(c["odds"] * c["algs"][0]["moves"] for c in l4e) / 95 < 6.5
    flip = lambda a: " ".join({"R": "L", "L": "R"}.get(m[0], m[0]) + ("" if m.endswith("'") else "'") for m in a.split())
    by = {c["id"]: c for c in l4e}
    for right in (c for c in l4e if c["yellow"] == "right"):                  # its mirror image is a case of the other side
        w = [k for k in pc.which(pyra.net(flip(right["setup"]))) if k["corner"] == "U"]
        assert any(by[k["case"]]["yellow"] == "left" for k in w if k["case"] in by), right["id"]


def test_what_the_lesson_on_the_extra_sets_claims():
    cases = pc.load()["cases"]
    flip = [c for c in cases if c["set"] == "flip"]
    best = lambda c: min(a["moves"] for a in c["algs"])
    mean = sum(c["odds"] * best(c) for c in flip) / sum(c["odds"] for c in flip)
    assert (len(flip), min(map(best, flip)), max(map(best, flip)), round(mean)) == (30, 6, 9, 7)
    for c in flip:                                                           # the front bottom edge is not solved: no V
        assert c["net"]["F"][6] != c["net"]["F"][7] or c["net"]["D"][1] != "Y" or ("U", "LR") not in pyra.done(c["net"], "v")
    assert all(c["net"]["R"][6] == "Y" for c in flip)


def test_what_the_lesson_on_one_good_edge_claims():
    size = lambda *s: [c for c in pc.load()["cases"] if c["set"] in s]
    best = lambda c: min(a["moves"] for a in c["algs"])
    assert (len(size("vright")), len(size("vtop"))) == (48, 96) and set(Counter(c["group"] for c in size("vtop")).values()) == {24}
    for s in ("vfront", "vright", "vtop"):
        assert 4 <= min(map(best, size(s))) <= max(map(best, size(s))) <= 8
        assert 6 < sum(c["odds"] * best(c) for c in size(s)) / sum(c["odds"] for c in size(s)) < 7
    assert sum(any("look again" in t for t in [c["clue"], *[a["clue"] for a in c["angles"]]]) for c in size("vfront")) == 6      # the lesson before it says so


def test_the_names_of_the_last_three_edges_are_read_as_the_lesson_says():
    """The list of the lesson against the simulator: which side of the top corner each bar is on, and the two without a bar."""
    seen = {}
    for c in (c for c in pc.load()["cases"] if c["set"] == "l3e"):
        n = pyra.net(c["setup"])
        bars = sorted((f, "left" if n[f][1] == n[f][2] else "right") for f in "FLR" if n[f][2] in (n[f][1], n[f][3]))
        seen[c["id"]] = [side for _, side in bars]
        if c["id"] in ("l3e-sune", "l3e-anti-sune"):
            front, right = n["F"][2], n["R"][2]
            third = ({front, right, n["L"][2]} - {front, right}).pop()
            assert n["F"][1] == n["F"][3] == (right if c["id"] == "l3e-sune" else third), c["id"]
    assert seen == {"l3e-lefty-bars": ["left", "left"], "l3e-righty-bars": ["right", "right"], "l3e-2-flip": ["left", "right"],
                    "l3e-sune": [], "l3e-anti-sune": []}


def test_the_four_looks_are_in_their_pictures():
    """Each picture of the lesson shows the thing its look is about."""
    lessons = node("const g = await import(web + '/pyra-text.js'); console.log(JSON.stringify(g.LESSONS))", None)
    look = [pyra.net(c["setup"]) for c in next(x for x in lessons if x["id"] == "yellow")["cases"]]
    yellow, bar, down, block = look
    assert yellow["F"][3] == "Y"
    assert bar["F"][1] == bar["F"][2] and down["F"][6] == down["F"][2]
    assert block["F"][3] == block["F"][2] and block["R"][1] == block["R"][2]


def test_first_solve_lessons_say_what_went_wrong_and_link_real_pages():
    """Every lesson of the first solve has `slips` and `doit`, no lesson keeps a second kind of link, every page exists."""
    from pipeline import pyra_tasks as pt
    lessons = node("const g = await import(web + '/pyra-text.js'); console.log(JSON.stringify(g.LESSONS))", None)
    pages = {"solver", "plan", *(f"library:{c['set']}" for c in pc.load()["cases"]), *(f"practice:{m}" for m in ("alg", "name", *pt.KINDS))}
    pages |= {f"atlas:{i}" for i in node("await import(web + '/../tests/page_stub.mjs'); const g = await import(web + '/guide-list.js'); console.log(JSON.stringify([...g.LEARNING, ...g.EVENTS].map(l => l[0]))); process.exit(0)", None)}
    for x in lessons:
        assert "link" not in x and all(d[0] in pages for d in x.get("doit", [])), x["id"]
        if x["level"] == "Your first solve":
            assert x.get("slips") and x.get("doit"), x["id"]
