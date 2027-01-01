"""One-handed on screen: every example of the lessons does what it says, for either hand, and the finder and the plan are right."""
import re
from pathlib import Path

from pipeline import oh_cases as oh
from pipeline.algs import mirror_alg
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
STUB = "globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} }; "


def cross_done(c: Cube) -> bool:
    home = {(p, n): x for p, n, x in Cube.solved().stickers}
    return all(home[p, n] == x for p, n, x in c.held().stickers if p[1] == -1 and sum(map(abs, p)) == 2)


def slots(c: Cube) -> int:
    """How many pairs are in."""
    home = {(p, n): x for p, n, x in Cube.solved().stickers}
    now = [(p, home[p, n] == x) for p, n, x in c.held().stickers]
    return sum(all(ok for p, ok in now if p in ((x, -1, z), (x, 0, z))) for x in (1, -1) for z in (1, -1))


def test_every_lesson_does_what_it_says():
    lessons = node("const g = await import(web + '/oh-text.js'); console.log(JSON.stringify(g.LESSONS))", None)
    assert len({x["id"] for x in lessons}) == len(lessons) == 17
    ends = {"cross": cross_done, "pair": None, "f2l": lambda c: c.held().f2l_solved(), "oll": lambda c: c.held().u_layer_solved_below(), "pll": lambda c: c.held().is_solved()}
    for x in lessons:
        assert x["text"] and x["about"].endswith(".")
        assert all(i in oh.by_id() for i in x.get("list", [])), x["id"]
        for c in x.get("cases", []):
            for turn in (str, mirror_alg):
                start = Cube.solved().apply(turn(c["setup"])) if c["setup"] else Cube.solved()
                if c["ends"] == "pair":                                    # one more slot is filled, and the cross stays
                    assert slots(start.apply(turn(c["alg"]))) == slots(start) + 1 and cross_done(start.apply(turn(c["alg"])))
                    continue
                assert not c["setup"] or not ends[c["ends"]](start), (x["id"], c["t"])
                assert c["ends"] in ("cross", "f2l") or start.held().f2l_solved(), (x["id"], c["t"])
                assert ends[c["ends"]](start.apply(turn(c["alg"]))), (x["id"], c["t"])


def test_what_the_lessons_claim():
    lessons = {x["id"]: x for x in node("const g = await import(web + '/oh-text.js'); console.log(JSON.stringify(g.LESSONS))", None)}
    easy, hard = lessons["cross"]["cases"]
    assert len(easy["alg"].split()) == len(hard["alg"].split()) == 6 and not set("FBL") & set(easy["alg"]) and oh.cost(easy["alg"]) < oh.cost(hard["alg"])
    only = lambda c: set(c["left"]["algs"][0]["alg"]) <= set("RU'2 ")
    load = oh.load()
    assert sorted(lessons["pll"]["list"]) == sorted(k for k, c in load.items() if c["set"] == "pll" and only(c))
    cross = [c["id"] for c in oh.library() if c["group"] == "OCLL"]
    assert len(cross) == 7 and sorted(lessons["oll"]["list"]) == sorted(k for k in cross if only(load[k]))
    for hand, ids in (("left", lessons["pairs"]["list"]), ("right", lessons["pairs"]["other"])):
        assert len(ids) == 5 and all(oh._only_two(load[k][hand]["algs"][0]["alg"], hand) for k in ids), hand
    for k in lessons["pll"]["list"] + lessons["oll"]["list"]:
        assert oh._only_two(load[k]["right"]["algs"][0]["alg"], "right"), k
    both = lessons["sides"]["cases"]                                      # two algs for the same case, as long as each other
    assert all(oh.fits(oh.play(load["oll-27"]["left"]["setup"]), c["alg"], "oll") for c in both) and len({len(c["alg"].split()) for c in both}) == 1
    from fractions import Fraction
    often = {c["ref"]: Fraction(c["prob"]) for c in oh.library() if c["set"] == "pll"}
    assert 6 < 1 / sum(often[x] for x in ("Ua", "Ub", "H", "Z")) < 7
    assert {k for k, v in often.items() if v != Fraction(1, 18)} == {"E", "Na", "Nb", "H", "Z"}
    a, b = lessons["right"]["cases"]                                      # Sune, and its mirror image is Anti-Sune
    assert mirror_alg(a["alg"]) == b["alg"]
    assert oh.fits(oh.play(load["oll-27"]["left"]["setup"]), a["alg"], "oll") and oh.fits(oh.play(load["oll-26"]["left"]["setup"]), b["alg"], "oll")


def test_mirrored_like_the_simulator():
    algs = [a["alg"] for c in oh.library() for a in c["algs"]] + ["M E S x y z M' E' S' x' y' z'", "f b d u' l r2"]
    got = node(STUB + "const m = await import(web + '/oh-rules.js'); console.log(JSON.stringify(data.map(m.mirror)))", algs)
    assert got == [mirror_alg(a) for a in algs]


def test_lessons_for_the_other_hand():
    """Mirrored twice, a lesson is itself again, and the moves named in the words are those of the mirrored examples."""
    say = lambda texts: node(STUB + "const m = await import(web + '/oh-rules.js'); console.log(JSON.stringify(data.map(m.mirrorWords)))", texts)
    lessons = [x for x in node("const g = await import(web + '/oh-text.js'); console.log(JSON.stringify(g.LESSONS))", None) if not x.get("both")]
    words = [t for x in lessons for t in (x["title"], x["about"], *x["text"], *(w for c in x.get("cases", []) for w in (c["t"], c["p"])))]
    words = [s for w in words for s in (w if isinstance(w, list) else [w])]                # numbered steps, one by one
    once = say(words)
    assert say(once) == words and sum(a != b for a, b in zip(words, once)) > 20
    got = say(["y brings it to the back right, and R' U' R fills it.", "Only R and U, or F.", "Sune: seven moves.", "I use F R U R' U' F'. A turn, r, is close."])
    assert got == ["y' brings it to the back left, and L U L' fills it.", "Only L and U, or F.", "Anti-Sune: seven moves.", "I use F' L' U' L U F. A turn, l, is close."]


def test_the_finder_names_every_case():
    got = node(STUB + """const f = await import(web + '/oh-rules.js'), { rotateMask } = await import(web + '/svg.js'), { turnFace } = await import(web + '/practice.js'), T = ['', 'U', 'U2', "U'"];
      const of = s => data.filter(c => c.set === s), out = {};
      for (const hand of ['left', 'right']) out[hand] = {
        oll: of('oll').flatMap(c => [0, 1, 2, 3].map(r => { const m = rotateMask(c[hand].pic.mask, r); return [c.id, of('oll').filter(x => f.ollFits(x[hand].pic.mask, m.slice(0, 9), m.slice(9)).length).map(x => [x.id, f.ollFits(x[hand].pic.mask, m.slice(0, 9), m.slice(9))]), r]; })),
        pll: of('pll').flatMap(c => [0, 1, 2, 3].map(r => { const v = turnFace(c[hand].pic.view, c[hand].pic.bl, r, 3 - r).view; return [c.id, of('pll').filter(x => f.pllFits(x[hand].pic, v.slice(9, 12) + v.slice(18, 21)).length).map(x => [x.id, f.pllFits(x[hand].pic, v.slice(9, 12) + v.slice(18, 21))]), r]; })),
        f2l: of('f2l').flatMap(c => T.map(t => [c.id, f.pairAt(`${c[hand].setup} ${t}`, hand).join('|')])) };
      console.log(JSON.stringify(out))""", list(oh.library()))
    for hand in oh.HANDS:
        for kind in ("oll", "pll"):
            for cid, found, r in got[hand][kind]:
                assert [x[0] for x in found] == [cid], (hand, cid, found)
                seen = oh.play(f"{oh.load()[cid][hand]['setup']} {oh.TURNS[r]}")
                for t in found[0][1]:                                     # after each turn it names, the first alg does the case
                    assert oh.top_done(oh.play(f"{oh.TURNS[t]} {oh.load()[cid][hand]['algs'][0]['alg']}", seen)), (hand, cid, r, t)
        spots: dict = {}
        for cid, where in got[hand]["f2l"]:
            spots.setdefault(where, set()).add(cid)
        assert len(spots) == 149 and all(len(x) == 1 for x in spots.values())      # 150 ways to place a pair, and one of them is solved


def test_the_plan_has_every_case_once():
    got = node(STUB + "const m = await import(web + '/oh-rules.js'); console.log(JSON.stringify([['left', 'R'], ['right', 'L']].map(([h, s]) => m.stagesOf(data, h, s))))", list(oh.library()))
    ids = [x["id"] for x in node("const g = await import(web + '/oh-text.js'); console.log(JSON.stringify(g.LESSONS))", None)]
    for stages in got:
        cases = [c for s in stages for c in s["cases"]]
        assert sorted(cases) == sorted(oh.load()) and len(cases) == 119
        assert all(s["cases"] and s["lesson"] in ids for s in stages)
        assert len(stages[0]["cases"]) == 4 and len(stages[2]["cases"]) == 7


def test_words_have_no_dashes():
    for f in WEB.glob("oh*.js"):
        assert not re.search("[\u2013\u2014]", f.read_text("utf-8")), f.name


def test_the_solve_chosen_for_one_hand():
    """47 turns, no L and no B, two turns of the whole cube between the pairs' slots, solved at the end."""
    solve = next(x for x in node("const g = await import(web + '/oh-text.js'); console.log(JSON.stringify(g.LESSONS))", None) if x["id"] == "commented")
    algs = [c["alg"] for c in solve["cases"]]
    turns = [t for a in algs for t in a.split() if t[0] not in "xyz"]
    assert len(turns) == 47 and not {t[0] for t in turns} & set("LBMESlrb")
    assert sum(t[0] == "y" for a in algs for t in a.split()) == 2
    assert Cube.solved().apply(" ".join([solve["cases"][0]["setup"], *algs])).held().is_solved()
    assert solve["cases"][0]["setup"] in solve["text"] and set("".join(algs[0].split())) <= set("RD2'") and set(algs[3][3:]) <= set("RU2' ")


def test_the_depths_follow_the_hand():
    """The short versions, the reasons and the pictures of a lesson are those of the hand that holds the cube."""
    got = node("await import(web.replace(/web$/, 'tests') + '/page_stub.mjs'); " + """const { store } = await import(web + '/store.js'); store.setItem('ohHand', 'right');
        const d = await import(web + '/oh-data.js'), { ONEHAND } = await import(web + '/depth-oh-text.js'), { LESSONS } = await import(web + '/oh-text.js'), f = await import(web + '/lesson-figs.js');
        const seen = x => f.stickersOf(x).filter(s => s[2] !== 'X').length, left = Object.values(ONEHAND).flatMap(e => [e.thumb, ...Object.values(e.figs).flat()]).filter(x => 's' in Object(x));
        const all = d.depthForHand(ONEHAND, LESSONS), right = Object.values(all).flatMap(e => [e.thumb, ...Object.values(e.figs).flat()]).filter(x => 's' in Object(x));
        console.log(JSON.stringify({ pairs: all['oh:pairs'], hand: all['oh:hand'].short, was: ONEHAND['oh:hand'].short, left: left.map(seen), right: right.map(seen) })); process.exit(0)""", 0)
    assert got["pairs"]["short"][:2] == ["The two slots on the left are your best ones: L and U are enough.", "Front: L' U' L. Back: L U L'."]
    assert got["pairs"]["thumb"]["left"] is True and "GR+WGR" in got["pairs"]["thumb"]["p"]
    assert got["hand"] == got["was"] and got["left"] == got["right"] and min(got["right"]) > 0
