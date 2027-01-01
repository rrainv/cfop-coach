"""The last layer in fewer looks: Megaminx edges and corners up in one alg, and the whole top of the FTO."""
import random
import json
from collections import Counter
from pathlib import Path

from pipeline import fto, mega
from pipeline import fto_cases as fc
from pipeline import mega_cases as mc
from pipeline import mega_last as ml
from pipeline import top_packs as tp
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

DATA = Path(__file__).resolve().parent.parent / "data"
_MEGA = json.loads((DATA / "mega_packs.json").read_text("utf-8"))["cases"]
MEGA, LAST, KEPT = ([c for c in _MEGA if c["set"] == s] for s in ("top", "last", "keep"))
FTO = json.loads((DATA / "fto_packs.json").read_text("utf-8"))["cases"]
SHORT, LONGER = FTO[:101], FTO[101:]
lesson = lambda event, name: node("globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} };"
                                  f"const g = await import(web + '/{event}-text.js'); console.log(JSON.stringify(g.LESSONS.find(l => l.id === '{name}')))", None)


def test_every_megaminx_case_is_there_once():
    want = tp.mega_all()
    assert len(MEGA) == len(want) == 240 and sum(want.values()) == 1200
    assert {tp._key(mega.play(c["setup"])): c["odds"] for c in MEGA} == {k: [n, 1296] for k, n in want.items()}


def test_every_megaminx_alg_turns_the_top_up():
    for c in MEGA:
        s = mega.play(c["setup"])
        assert mega.below_done(s) and 2 <= len(c["algs"]) <= 4 and len({a["alg"] for a in c["algs"]}) == len(c["algs"]), c["id"]
        for a in c["algs"]:
            end = mega.play(mc.join(a["turn"], a["alg"]), s)
            assert mega.below_done(end) and not any(mc.read(end)[1]) and not any(mc.read(end)[3]), (c["id"], a)
            sides = [mega.split(m)[0] for m in a["alg"].split()]
            assert a["moves"] == mega.length(a["alg"]) and all(x != y for x, y in zip(sides, sides[1:])) and sides[0] != "U" != sides[-1]


def test_a_megaminx_clue_fits_one_case_only():
    """What it names, the edges on top and the corners on top, in front and on the right, is not seen on any other case, however it is turned."""
    seen = {}
    for c in MEGA:
        s = mega.play(c["setup"])
        assert c["clue"] == tp._mega_clue(s) and c["group"] == tp._mega_group(tp._key(s))[2]
        for t in mc.TURNS:
            seen.setdefault(tp.view(mega.play(t, s)), set()).add(c["id"])
    assert all(seen[tp.view(mega.play(c["setup"]))] == {c["id"]} for c in MEGA) and len({c["clue"] for c in MEGA}) == 240


def test_the_megaminx_lesson():
    mine = lesson("mega", "top-in-one")
    assert mine["list"] == [c["id"] for c in MEGA if c["algs"][0]["moves"] <= 7] and len(mine["list"]) == 11
    assert 1200 / 1296 == 25 / 27 and Counter(Counter(c["group"] for c in MEGA).keys()).total() == 12
    by, one, two = mc.by_id(), 0, 0
    for c in MEGA:                                                           # one alg against the two steps
        s = mega.play(c["setup"])
        first = by[mc.which(s)]
        turn, _ = mc.fits("eo", s, first["algs"][0]["alg"])
        then = mc.which(mega.play(mc.join(turn, first["algs"][0]["alg"]), s))
        one += c["odds"][0] * c["algs"][0]["moves"]
        two += c["odds"][0] * (first["algs"][0]["moves"] + (by[then]["algs"][0]["moves"] if then and by[then]["set"] == "co" else 0))
    assert round(one / 1200) == 11 and round(two / 1200) == 16


def test_every_way_the_edges_are_not_home_is_there_once():
    assert {c["set"] for c in _MEGA} == {"top", "last", "keep"}
    want = ml.every()
    assert len(LAST) == len(want) == 136 and sum(want.values()) == 3600 * 11 // 12
    assert {ml._key_of(mega.play(c["setup"])): c["odds"] for c in LAST} == {k: [n // 5, 720] for k, n in want.items()} and all(n % 5 == 0 for n in want.values())
    for c in LAST:
        assert mc.which(mega.play(c["setup"])).startswith("ep-") and ml.group(ml._key_of(mega.play(c["setup"])))[1] == c["group"], c["id"]
    assert len({c["name"] for c in LAST}) == 136 and len({c["group"] for c in LAST}) == 11


def test_every_alg_brings_edges_and_corners_home():
    for c in LAST:
        s = mega.play(c["setup"])
        assert 2 <= len(c["algs"]) <= 4 and len({a["alg"] for a in c["algs"]}) == len(c["algs"]), c["id"]
        for a in c["algs"]:
            assert mega.play(mc.join(a["turn"], a["alg"], a["last"]), s) == mega.SOLVED, (c["id"], a)
            sides = [mega.split(m)[0] for m in a["alg"].split()]
            assert a["moves"] == mega.length(a["alg"]) and all(x != y for x, y in zip(sides, sides[1:])) and sides[0] != "U" != sides[-1]


def test_a_clue_with_the_front_edge_home_fits_one_case_only():
    """Read apart from the code that writes it, against every position with the top grey and the front edge home."""
    pieces = {"right edge": (0, 1), "left edge": (0, 4), "front left corner": (1, 4), "front right corner": (1, 0), "right corner": (1, 1)}
    places = {0: ["in front", "on the right", "at the back right", "at the back left", "on the left"],
              1: ["at the front right", "on the right", "at the back", "on the left", "at the front left"]}
    every = [(e, k) for e in ml.EVEN if e[0] == 0 for k in ml.EVEN]
    names = [(s, ml.key(*s)) for s in every]
    for c in LAST:
        ep, eo, cp, co = mc.read(mega.play(c["setup"]))
        assert ep[0] == 0 and c["hold"] == ml.HOLD
        want = {}
        for line in c["clue"].rstrip(".").split(". "):
            if " home" in line:
                for name in line.lower().replace(" are home", "").replace(" is home", "").replace(" and ", ", ").split(", "):
                    kind, at = pieces[name.removeprefix("the ")]
                    want[kind, at] = at
            else:
                name, to = line.lower().removeprefix("the ").split(" belongs ")
                want[pieces[name]] = places[pieces[name][0]].index(to)
        assert len(want) == 5 and all((ep, cp)[kind][at] == to for (kind, at), to in want.items()), c["id"]
        assert {k for s, k in names if all(s[kind][at] == to for (kind, at), to in want.items())} == {ml.key(ep, cp)}, c["id"]


def test_the_drill_names_the_side_to_hold_in_front():
    rng, sides = random.Random(8), ["F", "R", "BR", "BL", "L"]
    seen = set()
    for c in LAST * 2:
        got = mc.drill(c["id"], rng)
        k = sides.index(got["front"])
        s = mega.play(mc.join(got["scramble"], *["y"] * k))                    # y brings the side on the right to the front
        a = c["algs"][0]
        ends = [mega.play(mc.join(u, a["turn"], a["alg"], a["last"]), s) for u in mc.TURNS]
        assert mega.play(mc.join(*["y"] * k)) in ends, c["id"]
        seen.add(k)
    assert seen == set(range(5)) and "front" not in mc.drill("ep-1", rng)


def test_the_megaminx_lesson_on_going_home():
    mine, by = lesson("mega", "home-in-one"), mc.by_id()
    picked = [by[i] for i in mine["list"]]
    assert {c["algs"][0]["moves"] for c in picked} == {7, 10, 11} and all(set(m[0] for m in c["algs"][0]["alg"].split()) <= {"R", "U"} for c in picked[:6])
    assert all(mega.undo(a["algs"][0]["alg"]) == b["algs"][0]["alg"] for a, b in (picked[:2], picked[2:4]))
    one = two = 0
    for c in LAST:
        s = mega.play(c["setup"])
        first = by[mc.which(s)]["algs"][0]
        turn, _ = mc.fits("ep", s, first["alg"])
        then = mc.which(mega.play(mc.join(turn, first["alg"]), s))
        one += c["odds"][0] * c["algs"][0]["moves"]
        two += c["odds"][0] * (first["moves"] + (by[then]["algs"][0]["moves"] if then else 0))
    assert (round(one / 660), round(two / 660)) == (16, 24)


def test_every_case_of_the_last_pair_with_the_edges():
    """The fifteen other ways the edges can lie, for each of the four shapes; every alg puts the pair in and turns the edges up."""
    from pipeline import mega_insert as mi
    assert len(KEPT) == 60 and {mi.key(mega.play(c["setup"])) for c in KEPT} == set(mi.every()) and len(set(mi.every())) == 60
    shapes = {name: way for way, name in mi.SHAPES}
    by, two = mc.by_id(), 0
    for c in KEPT:
        s = mega.play(c["setup"])
        assert mc._pair_at(s) == mc._pair_at(mega.play(mega.undo(shapes[c["group"]]))), c["id"]           # held as the group says
        after = mega.play(shapes[c["group"]], s)
        assert mega.below_done(after) and any(mc.read(after)[1])                                          # three turns alone leave edges wrong
        two += 3 + by[mc.which(after)]["algs"][0]["moves"]
        assert 2 <= len(c["algs"]) <= mi.KEEP and c["clue"] == mi.clue(s)
        for a in c["algs"]:
            end = mega.play(mc.join(a["turn"], a["alg"]), s)
            assert mega.below_done(end) and not any(mc.read(end)[1]) and a["moves"] == mega.length(a["alg"]), c["id"]
    assert len({(c["group"], c["clue"]) for c in KEPT}) == 60
    assert (round(sum(c["algs"][0]["moves"] for c in KEPT) / 60), round(two / 60)) == (7, 10)
    picked = [by[i] for i in lesson("mega", "pair-and-edges")["list"]]
    assert [c["algs"][0]["moves"] for c in picked[:2]] == [4, 4] and mi.mirrored(picked[0]["algs"][0]["alg"]) == picked[1]["algs"][0]["alg"]
    firsts = {n: {mi.key(mega.play(mega.undo(mi.mirrored(a["alg"])))) for c in KEPT if c["group"].startswith("Right") for a in c["algs"]} for n in (0,)}
    assert {k for k in mi.every() if k[0] > 1} <= firsts[0]                                               # the left hand mirrors the right
    rng = random.Random(3)
    for c in KEPT:
        s = mega.play(mc.drill(c["id"], rng)["scramble"])
        assert mi.key(s) == mi.key(mega.play(c["setup"])), c["id"]


def test_the_whole_fto_top():
    """Every top is there once, whichever way it is held, and every alg does its case."""
    everything = tp.fto_all()
    assert len(everything) == 11 * 90 - 11 and len(FTO) == 337 and (len(SHORT), len(LONGER)) == (101, 236)
    mine = [{fc.turned(fc._pattern(c), k, True) for k in range(3)} for c in FTO]
    assert sum(map(len, mine)) == len(set().union(*mine)) and set().union(*mine) == everything
    assert sorted(int(c["id"].split("-")[1]) for c in FTO) == list(range(1, 338)) and all(c["name"] == f"Whole top {c['id'][6:]}" for c in FTO)
    assert [c["odds"] for c in FTO] == [[len(m), 1080] for m in mine]
    for c in FTO:
        s = fc._pattern(c)
        assert fc._after(c["setup"], fc.SOLVED) == s and c["clue"] == tp._fto_clue(s) and 1 <= len(c["algs"]) <= 4
        assert all(fc._after(a["alg"], s) == fc.SOLVED and a["moves"] == fto.length(a["alg"]) for a in c["algs"]), c["id"]
    assert all(c["algs"][0]["moves"] <= tp.MOST for c in SHORT) and all(tp.MOST < min(a["moves"] for a in c["algs"]) <= tp.LONGEST for c in LONGER)
    assert len({c["clue"] for c in FTO}) == 337 and sum(len(c["algs"]) < 2 for c in FTO) == 2


def test_the_first_73_whole_tops_are_the_ones_they_were():
    """Your progress is kept by the number of a case, and your own algs fit how it is held."""
    by = {c["id"]: c for c in FTO}
    old = json.loads(tp.FIRST.read_text("utf-8"))
    assert len(old) == 73
    for n, (setup, algs) in enumerate(old, 1):
        c = by[f"whole-{n}"]
        assert fc._after(setup, fc.SOLVED) == fc._pattern(c) and not c["group"].startswith("Longer")
        assert c.get("was", [a["alg"] for a in c["algs"]]) == algs
    assert not any("was" in c for c in FTO if int(c["id"][6:]) > 73)


def test_what_is_called_shortest_for_a_whole_top_is():
    """Read again another way, by colours only: five turns from the solved puzzle and four from each top. Nine turns or fewer are
    proven here, the rest by the search of pipeline/fto_whole.py."""
    *_, (_, back) = fc._reach(fc.SOLVED, tuple(fto.FACES), 5)
    known = {s: n for s, (n, _) in tp.fto_whole.read().items()}
    held = {fc.turned(s, k, True): n for s, n in known.items() for k in range(3)}
    for c in FTO:
        least = held[fc._pattern(c)]
        assert [a["moves"] for a in c["algs"] if a["shortest"]] and all(a["shortest"] == (a["moves"] == least) and a["moves"] >= least for a in c["algs"]), c["id"]
    for i, c in enumerate(FTO):
        least = held[fc._pattern(c)]
        if least > 9 and i % 3:                          # a third of the longer ones is enough here
            continue
        n = min((level + len(back[t]) for level, (front, _) in enumerate(fc._reach(fc._pattern(c), tuple(fto.FACES), 4)) for t, *_ in front if t in back), default=99)
        assert n == least if least <= 9 else n > 9, c["id"]


def test_the_algs_of_the_search_do_their_tops():
    known = tp.fto_whole.read()
    assert len(known) == 337 and all(least == min(map(fto.length, algs)) for least, algs in known.values())
    assert all(fc._after(a, s) == fc.SOLVED for s, (_, algs) in known.items() for a in algs)


def test_the_fto_lesson():
    main = json.loads(fc.OUT.read_text("utf-8"))["cases"]
    every, short, one, two = Counter(), Counter(), 0, 0
    for c in FTO:
        s, ways = fc._pattern(c), c["odds"][0]
        n = len(tp.loose(s))
        every[n] += ways
        short[n] += ways * (c in SHORT)
        one += ways * c["algs"][0]["moves"]
        two += ways * tp.two_steps(s, main)
    share = {n: short[n] / every[n] for n in every}
    assert set(share) == {2, 3, 4, 5, 6} and round(share[2], 1) == .6 and round(share[3], 2) == .33 and round(1 / share[6]) == 14
    assert abs((short[4] + short[5]) / (every[4] + every[5]) - .25) < .02
    assert .25 < sum(short.values()) / 1080 < .3 and (round(one / 979), round(two / 979)) == (12, 22)
    for k in lesson("fto", "whole-top")["cases"]:
        assert fto.length(k["alg"]) == 8 and fto.play(k["alg"], fto.play(k["setup"])) == fto.SOLVED
        assert len(tp.loose(fc._after(k["setup"], fc.SOLVED))) == 2


def test_the_mega_finder_still_names_the_next_step():
    for c in MEGA[::12]:
        assert mc.by_id()[mc.which(mega.play(c["setup"]))]["set"] == "eo"
