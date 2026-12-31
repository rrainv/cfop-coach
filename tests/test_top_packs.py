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
MEGA, LAST = ([c for c in _MEGA if c["set"] == s] for s in ("top", "last"))
FTO = json.loads((DATA / "fto_packs.json").read_text("utf-8"))["cases"]
SHORT, LONGER = FTO[:73], FTO[73:]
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
    assert {c["set"] for c in _MEGA} == {"top", "last"}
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


def test_the_whole_fto_top():
    everything = tp.fto_all()
    assert len(everything) == 11 * 90 - 11 and len(SHORT) == 73 and len(LONGER) == 37
    mine = [{fc.turned(fc._pattern(c), k, True) for k in range(3)} for c in FTO]
    assert sum(map(len, mine)) == len(set().union(*mine)) and sum(map(len, mine[:73])) == 207 and set().union(*mine) <= everything
    assert [c["id"] for c in FTO] == [f"whole-{n}" for n in range(1, 111)]
    assert [c["odds"] for c in FTO] == [[len(m), 1080] for m in mine]
    for c in FTO:
        s = fc._pattern(c)
        assert fc._after(c["setup"], fc.SOLVED) == s and c["clue"] == tp._fto_clue(s) and 2 <= len(c["algs"]) <= 4
        assert all(fc._after(a["alg"], s) == fc.SOLVED and a["moves"] == fto.length(a["alg"]) for a in c["algs"]), c["id"]
    assert all(c["algs"][0]["moves"] <= tp.MOST and not c["group"].startswith("Longer") for c in SHORT)
    assert len({c["clue"] for c in FTO}) == 110


def test_a_longer_whole_top_is_worth_its_moves():
    main = json.loads(fc.OUT.read_text("utf-8"))["cases"]
    for c in LONGER:
        first = c["algs"][0]["moves"]
        assert c["group"].startswith("Longer: ") and tp.MOST < first <= tp.LONGEST, c["id"]
        assert tp.two_steps(fc._pattern(c), main) - first >= tp.SAVING, c["id"]
        # nothing as short as MOST is among them, and nothing past it is called shortest
        assert all(a["moves"] > tp.MOST and not a["shortest"] for a in c["algs"]), c["id"]


def test_no_whole_top_of_eight_moves_or_fewer_is_missing():
    """Read again another way: five turns from the solved puzzle and three from each top."""
    *_, (_, back) = fc._reach(fc.SOLVED, tuple(fto.FACES), 5)
    have = {fc.turned(fc._pattern(c), k, True) for c in FTO for k in range(3)}
    left = tp.fto_all() - have
    # held another way it is the same top with the same number of turns, so one of the three ways is enough
    left = {s for s in left if s == min(fc.turned(s, k, True) for k in range(3))}
    for s in left:
        for front, _ in fc._reach(s, tuple(fto.FACES), 3):
            assert not any(t in back for t, *_ in front)


def test_the_fto_lesson():
    mine = {fc.turned(fc._pattern(c), k, True) for c in SHORT for k in range(3)}
    every, short = Counter(), Counter()
    for s in tp.fto_all():
        n = len(tp.loose(s))
        every[n] += 1
        short[n] += s in mine
    share = {n: short[n] / every[n] for n in every}
    assert set(share) == {2, 3, 4, 5, 6} and share[2] > .5 and round(share[3], 1) == .3 and share[6] < .02
    assert round((short[4] + short[5]) / (every[4] + every[5]), 2) == .15
    assert .18 < 207 / 1080 < .2
    for k in lesson("fto", "whole-top")["cases"]:
        assert fto.length(k["alg"]) == 8 and fto.play(k["alg"], fto.play(k["setup"])) == fto.SOLVED
        assert len(tp.loose(fc._after(k["setup"], fc.SOLVED))) == 2


def test_the_mega_finder_still_names_the_next_step():
    for c in MEGA[::12]:
        assert mc.by_id()[mc.which(mega.play(c["setup"]))]["set"] == "eo"
