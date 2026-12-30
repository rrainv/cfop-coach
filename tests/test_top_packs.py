"""The last layer in fewer looks: Megaminx edges and corners up in one alg, and the whole top of the FTO."""
import json
from collections import Counter
from pathlib import Path

from pipeline import fto, mega
from pipeline import fto_cases as fc
from pipeline import mega_cases as mc
from pipeline import top_packs as tp
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

DATA = Path(__file__).resolve().parent.parent / "data"
MEGA = json.loads((DATA / "mega_packs.json").read_text("utf-8"))["cases"]
FTO = json.loads((DATA / "fto_packs.json").read_text("utf-8"))["cases"]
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


def test_the_whole_fto_top():
    everything = tp.fto_all()
    assert len(everything) == 11 * 90 - 11 and len(FTO) == 73
    mine = [{fc.turned(fc._pattern(c), k, True) for k in range(3)} for c in FTO]
    assert sum(map(len, mine)) == len(set().union(*mine)) == 207 and set().union(*mine) <= everything
    assert [c["odds"] for c in FTO] == [[len(m), 1080] for m in mine]
    for c in FTO:
        s = fc._pattern(c)
        assert fc._after(c["setup"], fc.SOLVED) == s and c["clue"] == tp._fto_clue(s) and 2 <= len(c["algs"]) <= 4
        assert c["algs"][0]["moves"] <= tp.MOST and all(fc._after(a["alg"], s) == fc.SOLVED for a in c["algs"]), c["id"]
    assert len({c["clue"] for c in FTO}) == 73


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
    mine = {fc.turned(fc._pattern(c), k, True) for c in FTO for k in range(3)}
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
