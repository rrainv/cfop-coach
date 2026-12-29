"""Parity of the 4x4 with the OLL or PLL after it: every side leaves what the page says, and the lesson counts right."""
import json
import re
from pathlib import Path

import pytest

from pipeline import big_cases as bc
from pipeline import nxn
from pipeline import parity_join as pj
from pipeline.handcost import cost

FOUR = bc.load()["four"]
CASES = [c for c in FOUR if c["set"] == "ollp"]
PARITY = [a["alg"] for a in bc.by_id("four")["oll-front"]["algs"]]
DATA = json.loads((Path(__file__).parent.parent / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
FIRST = {k: {str(c["id"]): c["algs"][0]["alg"] for c in DATA[k]} for k in ("oll", "pll")}


def turned(s, t):
    return nxn.play(t, 4, s) if t else s


def front_dark(s):
    return pj.mask(s)[7] == "0"


def test_there_are_54_tops_and_none_twice():
    tops = {min(pj.mask(turned(nxn.play(c["setup"], 4), t)) for t in bc.TOP) for c in CASES}
    assert len(CASES) == len(tops) == 54 and all(sum(t[i] == "1" for i in pj.EDGE) % 2 for t in tops)
    assert all(c["id"] == f"ollp-{int(min(pj.mask(turned(nxn.play(c['setup'], 4), t)) for t in bc.TOP), 2):06x}" for c in CASES)      # saved progress hangs on it
    assert [sum(c["group"] == g for c in CASES) for g in ("One flipped edge", "Three flipped edges")] == [27, 27]


@pytest.mark.parametrize("part", range(3))
def test_each_side_leaves_the_oll_it_names(part):
    for c in CASES[part::3]:
        start = nxn.play(c["setup"], 4)
        said = {x["turn"]: x["clue"] for x in c["angles"]}
        assert {a["turn"] for a in c["algs"]} == set(bc.TOP) == {"", *said} and c["algs"][0]["turn"] == ""
        for a in c["algs"]:
            name, rest = a["then"]
            assert a["alg"] == f"{PARITY[0]} {rest}".strip()
            left = nxn.play(PARITY[0], 4, turned(start, a["turn"]))
            assert not a["turn"] or f"leaves {name or 'nothing'}" in said[a["turn"]]
            if name:                                                         # the first alg of that OLL makes this top yellow, after a turn of it
                alg = pj.lift(FIRST["oll"][name[4:]])
                assert any(bc.GOAL["oll"](nxn.play(alg, 4, turned(left, t)), 4) for t in bc.TOP)
            assert bc.GOAL["ollp"](nxn.play(a["alg"], 4, turned(start, a["turn"])), 4)
            for other in PARITY[1:3]:                                        # the page says that these leave the same
                assert pj.mask(nxn.play(other, 4, turned(start, a["turn"]))) == pj.mask(left)


def test_the_first_side_is_the_easiest():
    price = lambda a: cost(FIRST["oll"][a["then"][0][4:]]) if a["then"][0] else 0
    for c in CASES:
        assert price(c["algs"][0]) <= min(map(price, c["algs"])) + pj.TURN + .5, c["id"]


def test_what_the_lesson_counts():
    text = re.search(r"\{ id: 'parity-side'.*?\n  \{ id: ", (Path(__file__).parent.parent / "web" / "big-text.js").read_text("utf-8"), re.S)[0]
    one, three = ([front_dark(nxn.play(c["setup"], 4)) for c in CASES if c["group"] == g] for g in ("One flipped edge", "Three flipped edges"))
    assert all(three) and sum(one) == 16 and "best side in 16 of the 27 cases" in text and "other 11" in text
    size = lambda a: nxn.length(a["then"][1], 4) if a["then"][1] else 0
    mean = lambda x: sum(x) / len(x)
    assert round(mean([size(c["algs"][0]) for c in CASES])) == 9 and round(mean([size(a) for c in CASES for a in c["algs"]])) == 11
    assert [f"'{c['id']}'" in text for c in CASES if not c["algs"][0]["then"][0]] == [True]
    shown = re.findall(r"'(ollp-\w+)'", text)
    assert sorted(front_dark(nxn.play(c["setup"], 4)) for c in CASES if c["id"] in shown) == [False, True, True, True]          # one with a yellow edge in front
    assert PARITY[0] in text.replace("\\'", "'") and len({c["algs"][0]["then"][0] for c in CASES} - {""}) == 26
    for c in CASES:                                                          # a flipped edge in front leaves a cross when it is the only one
        if c["group"] == "One flipped edge":
            for a in c["algs"]:
                s = turned(nxn.play(c["setup"], 4), a["turn"])
                cross = all(pj.mask(nxn.play(PARITY[0], 4, s))[i] == "1" for i in pj.EDGE)
                assert cross == front_dark(s)


def test_a_pll_parity_without_an_alg_leaves_the_pll_it_names():
    swap = bc.by_id("four")["pll-opposite-edges"]["algs"][0]["alg"]
    some = [c for c in FOUR if c["set"] == "pll"]
    assert sum("way" in c for c in some) == 21 and "way" not in bc.by_id("four")["pll-opposite-edges"]
    for c in some:
        if "way" not in c:
            continue
        turn, name = re.fullmatch(r"(?:Turn the top (U2|U'|U), then do|Do) the alg for opposite edges\. It leaves the (\w+) perm\.", c["way"]).groups()
        left = nxn.play(swap, 4, turned(nxn.play(c["setup"], 4), turn))
        assert any(nxn.is_solved(turned(nxn.play(pj.lift(FIRST["pll"][name]), 4, turned(left, t)), u)) for t in bc.TOP for u in bc.TOP), c["name"]
