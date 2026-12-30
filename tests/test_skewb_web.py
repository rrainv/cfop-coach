"""The Skewb on screen turns like the simulator, and every example of the lessons does what it says."""
import random, re
from pathlib import Path

from pipeline import skewb
from pipeline import skewb_cases as sc
from pipeline import skewb_tasks as st
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"


def test_every_turn_moves_the_same_stickers():
    rng = random.Random(4)
    kinds = [m + k for m in "RrBbLlFfSHxyz" for k in ("", "'", "2", "2'")]
    algs = kinds + [" ".join(rng.choices(kinds, k=20)) for _ in range(60)]
    got = node("const m = await import(web + '/skewb3d.js'); console.log(JSON.stringify(data.map(a => [m.apply(m.solved(), a), m.isSolved(m.apply(m.solved(), a + ' ' + m.undo(a)))])))", algs)
    for alg, (net, back) in zip(algs, got):
        assert net == skewb.net(alg, "scdb") and back, alg


def test_a_scramble_is_the_same_in_the_letters_of_the_algs():
    rng = random.Random(6)
    scrambles = [" ".join(m + rng.choice(("", "'")) for m in rng.choices("RULB", k=11)) for _ in range(30)]
    got = node("const m = await import(web + '/skewb3d.js'); console.log(JSON.stringify(data.map(a => m.apply(m.solved(), m.fromWca(a)))))", scrambles)
    assert got == [skewb.net(s) for s in scrambles]


def test_the_picture_turns_the_way_the_puzzle_does():
    """At the end of a turn on screen, every sticker is where the next state draws it."""
    got = node("""const m = await import(web + '/skewb3d.js'); const mid = s => s.pts.reduce((a, p) => [a[0] + p[0] / s.pts.length, a[1] + p[1] / s.pts.length], [0, 0]).map(x => (x + .001).toFixed(1)).join() + s.colour;
      console.log(JSON.stringify([{ yaw: .6, tilt: .6 }, { yaw: 2.4, tilt: -.5 }].flatMap(cam => { const look = (net, mv) => m.shapes(net, cam, 200, mv).filter(s => s.colour).map(mid).sort();
        return data.map(t => { const s = m.apply(m.solved(), "R L' b f"); return [look(s, { m: t, angle: 'xyz'.includes(t) ? Math.PI / 2 : Math.PI * 2 / 3 }), look(m.turn(s, t), null)]; }); })))""", list("RrBbLlFfxyz"))
    for turned, still in got:
        assert turned == still and len(still) == 15


def test_words_have_no_dashes():
    for f in WEB.glob("skewb*.js"):
        assert not re.search("[\u2013\u2014]", f.read_text("utf-8")), f.name


P = lambda s, moves: skewb.play(moves, s, "scdb")
AT = lambda f, i: 5 * skewb.FACES.index(f) + i
corners_right = lambda s: all(len({s[AT(f, i)] for i in (0, 1, 3, 4)}) == 1 for f in skewb.FACES)
layer = lambda s: any(sc.layer(s, f) for f in skewb.FACES)


def test_every_lesson_does_what_it_says():
    lessons, scramble, ways = node("const g = await import(web + '/skewb-text.js'), m = await import(web + '/skewb3d.js'); console.log(JSON.stringify([g.LESSONS.map(l => ({ ...l, cases: (l.cases || []).map(c => ({ ...c, setup: `${m.fromWca(c.scramble || '')} ${c.setup}` })) })), g.SCRAMBLE, g.WAYS]))", None)
    sets, seen = {c["set"] for c in sc.load()["cases"]}, 0
    assert len({x["id"] for x in lessons}) == len(lessons) == 17
    for x in lessons:
        assert x["text"] and x["about"].endswith(".") and ("list" not in x or x["list"] in sets)
        for c in x["cases"]:
            before = P(skewb.play(""), c["setup"])
            after, what = P(before, c["alg"]), (x["id"], c["t"])
            seen += 1
            assert {"solved": skewb.solved, "corners": corners_right, "layer": layer, "second": lambda s: s != before, "top": lambda s: s != before}[c["ends"]](after), what
            if c["ends"] in ("second", "top"):
                base = P(skewb.play(""), "z2")
                home = lambda s, x: all(s[i] == base[i] for i in skewb.SLOTS[x])
                mine = {base[i] for i in skewb.SLOTS["DFR"]}
                if c["ends"] == "second":
                    assert home(before, "DFL") and not home(before, "DBL") and not home(before, "DBR"), what
                    assert home(after, "DFR") and home(after, "DFL"), what
                else:
                    assert {before[i] for i in skewb.SLOTS["DBL"]} == mine and {after[i] for i in skewb.SLOTS["UBR"]} == mine, what
                    assert home(after, "DFL") and home(after, "DBR"), what
                    assert any(after[i] == "W" for i in skewb.SLOTS["UBR"] if i // 5 == skewb.FACES.index("U")), what
            if c["ends"] == "corners":
                assert not corners_right(before) and layer(before) and (sc.layer(before, "B") or sc.layer(before, "D")), what
            if c["ends"] == "layer":
                assert not layer(before), what
    assert seen >= 19
    assert {k: sum(skewb.length(a, "scdb") for a in v) for k, v in ways.items()} == {"steps": 20, "algs": 20, "one": 12}
    assert P(skewb.state(skewb.net(scramble)), "z2 " + ways["one"][0]) != skewb.play("")


def test_the_fourth_corner_goes_in_the_way_the_lesson_says():
    """The open place is at the front right. The words of the four pictures, and every other start turns into one of the long two."""
    base = P(skewb.play(""), "z2")
    where = {("UBR", "B"): "F", ("UFL", "L"): "F'", ("UBR", "R"): "R' F R", ("UFL", "F"): "L F' L'"}
    mine = {base[i] for i in skewb.SLOTS["DFR"]}

    def look(s):
        c = next(c for c in skewb.CORNERS if {s[i] for i in skewb.SLOTS[c]} == mine)
        return c, next(skewb.FACES[i // 5] for i in skewb.SLOTS[c] if s[i] == "W")
    others = {}
    for at, fix in where.items():
        s = P(base, skewb.undo(fix, "scdb"))
        assert look(s) == at
        others |= {look(P(s, turn)): P(s, turn) for turn in ("F", "F'") if len(fix) > 2}
    assert set(others) == {("UBR", "U"), ("UFL", "U"), ("DFR", "F"), ("DFR", "R")}   # white up, or twisted in its place
    for k, s in others.items():
        assert any(sc.layer(P(P(s, turn), where.get(look(P(s, turn)), "")), "D") for turn in ("F", "F'")), k


def test_one_trigger_brings_the_corners_right():
    """Two yellow stickers next to each other: hold them on the left. Two in front: one on the right, none on the left."""
    base = P(skewb.play(""), "z2 x'")
    states = {}
    for w in (a + t + b for a in ("S", "H", "") for t in (" ", " z ", " z' ", " z2 ") for b in ("S", "H", "")):
        for z in ("", "z", "z'", "z2"):
            s = P(P(base, w), z)
            states[s] = True

    def yellow(s, f, n):                                                   # the stickers of a side that touch the front
        return sum(s[AT(f, i)] == "Y" for i in n)
    left, right = lambda s: yellow(s, "L", (1, 4)), lambda s: yellow(s, "R", (0, 3))
    front = lambda s: yellow(s, "F", (0, 1, 3, 4))
    turned = lambda s: [P(s, z) for z in ("", "z", "z'", "z2")]
    kinds = set()
    for s in states:
        f = front(s)
        kinds.add(f)
        if f == 4:
            assert corners_right(s)
        elif f == 0:
            ok = [t for t in turned(s) if left(t) == 2]
            assert ok and all(corners_right(P(t, "S")) for t in ok)
        else:
            assert f == 2
            ok = [t for t in turned(s) if right(t) == 1 and left(t) == 0]
            assert ok and all(front(P(t, "S")) == 0 for t in ok)
    assert kinds == {0, 2, 4}


def test_the_rule_for_the_centres_always_finishes():
    """The words of the lesson, tried in every way they allow, from all 60 places the centres can take."""
    from itertools import permutations
    across, F = dict(zip("UFRBLD", "DBLFRU")), "UFRBLD"
    start = P(skewb.play(""), "z2 x' H z2 H")                                # first: what one round moves, on the simulator itself
    home = lambda s, f: next(g for g in F if s[AT(g, 0)] == s[AT(f, 2)])
    assert {f: home(start, f) for f in F} == {"F": "U", "U": "D", "D": "F", "R": "R", "B": "B", "L": "L"} and skewb.solved(P(start, "S z2 S"))

    def rounds(m, left=5):
        wrong = {f for f in F if m[f] != f}
        if not wrong:
            return 0
        assert left, m
        holds = [(a, b) for a in F for b in F if b not in (a, across[a])]    # front, top
        rule = [(a, b) for a, b in holds if m[a] == b and across[b] in wrong]
        rule = [(a, b) for a, b in rule if m[b] == across[b]] or rule
        rule = rule or [(a, b) for a, b in holds if m[b] == b and m[across[b]] == a]
        rule = rule or [(a, b) for a, b in holds if m[a] == across[a] and m[b] == across[b]]
        return 1 + max(rounds({**m, b: m[a], across[b]: m[b], a: m[across[b]]}, left - 1) for a, b in rule)
    even = lambda p: sum(p[i] > p[j] for i in range(5) for j in range(i + 1, 5)) % 2 == 0
    most = [rounds({**{f: F[i] for f, i in zip("UFRBL", p)}, "D": "D"}) for p in permutations(range(5)) if even(p)]
    assert len(most) == 60 and max(most) == 4


def test_the_numbers_the_lessons_name():
    cases = sc.load()["cases"]
    of = lambda s: [c for c in cases if c["set"] == s]
    assert [len(of(s)) for s in ("corners", "centres", "all")] == [2, 14, 120] and sum(c["odds"] for c in of("centres")) == 59
    assert [sum(c["group"] == g for c in of("centres")) for g in ("L4C", "L5C")] == [8, 6]
    best = lambda cs: sum(c["odds"] * min(a["moves"] for a in c["algs"]) for c in cs) / sum(c["odds"] for c in cs)
    assert 8 < best(of("all")) < 9 and next(c for c in cases if c["id"] == "centres-u-perm")["odds"] == 12
    for c in of("corners"):                                                 # Pi: nothing yellow on top. Peanut: two, across from each other
        assert [i for i in (0, 1, 3, 4) if c["net"]["U"][i] == "Y"] in ([[]] if c["name"] == "Pi" else [[0, 4], [1, 3]])
    ends = st._ends()                                                       # how long the best layer is, in any colour and in white alone
    _, centres, _, _ = skewb._tables()
    white = {k: v for v, k in centres.items()}
    for only, average, four in ((None, 3.88, .795), ("W", 4.93, .25)):
        far = skewb._spread(sorted(n for n, fs in ends.items() if not only or any(white[n % 360][skewb.FACES.index(f)] == "W" for f in fs)))
        count = [far.count(d) for d in range(max(far) + 1)]
        assert abs(sum(i * x for i, x in enumerate(count)) / sum(count) - average) < .01 and abs(sum(count[:5]) / sum(count) - four) < .01


def test_a_corner_tells_you_about_the_one_across_from_it():
    """Same group, same layer: when one of a pair is right the other is too, otherwise they are turned opposite ways."""
    spin = lambda s, c: [s[i] for i in skewb.SLOTS[c]].index("Y")             # the sticker on top comes first
    for c in (c for c in sc.load()["cases"] if c["set"] not in sc.TWIST):
        s = P(skewb.play(""), c["setup"])
        assert sc.layer(s, "D")
        for a, b in (("UFR", "UBL"), ("UFL", "UBR")):
            assert (spin(s, a) + spin(s, b)) % 3 == 0, c["id"]


def test_what_the_lesson_on_the_twisted_corner_claims():
    cases = sc.load()["cases"]
    corners, full = ([c for c in cases if c["set"] == s] for s in ("twist-corners", "twist"))
    assert len(corners) == 18 and len(full) == 36
    assert {min(a["moves"] for a in c["algs"]) for c in corners} == {4, 5, 6, 7}
    assert {min(a["moves"] for a in c["algs"]) for c in full} == {4, 5, 6}
    assert sum(c["odds"] for c in corners) == 1080 and 1080 // len(full) == 30
    assert len({sc.twist_kind(skewb.state(c["net"])) for c in corners}) == 18          # nine for each side of the white
    assert all(sc.corners_done(sc.play(sc.join(c["setup"], a["turn"], a["alg"]))) for c in corners for a in c["algs"])


def test_the_steps_of_the_first_layer_work_for_every_corner():
    """The pictures move no other corner of the layer, so they serve the second and third as well as the fourth; a corner in
    the other open place of its group comes to the top with y2 F y2."""
    base = P(skewb.play(""), "z2")
    others = [i for c in ("DFL", "DBL", "DBR") for i in skewb.SLOTS[c]] + [AT("D", 2)]
    for alg in ("F", "F'", "R' F R", "L F' L'"):
        for start in (skewb.play(""), base):
            assert all(P(start, alg)[i] == start[i] for i in others), alg
    after = P(base, "y2 F y2")
    assert all(after[i] == base[i] for c in ("DFR", "DFL", "DBR") for i in skewb.SLOTS[c]) and after[AT("D", 2)] == "W"
    mine = {base[i] for i in skewb.SLOTS["DBL"]}
    assert any({after[i] for i in skewb.SLOTS[c]} == mine for c in ("UBL", "UBR", "UFL", "UFR"))


def test_first_solve_lessons_say_what_went_wrong_and_link_real_pages():
    """Every lesson of the first solve has `slips` and `doit`, no lesson keeps a second kind of link, every page exists."""
    lessons = node("const g = await import(web + '/skewb-text.js'); console.log(JSON.stringify(g.LESSONS))", None)
    pages = {"atlas:read-skewb", "solver", "plan", "lesson:whole", *(f"library:{c['set']}" for c in sc.load()["cases"]), *(f"practice:{m}" for m in ("alg", "name", *st.KINDS))}
    for x in lessons:
        assert "link" not in x and all(d[0] in pages for d in x.get("doit", [])), x["id"]
        if x["level"] == "Your first solve":
            assert x.get("slips") and x.get("doit"), x["id"]
