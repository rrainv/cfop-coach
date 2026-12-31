"""HLS (the 3x3) and LEG-1 (the 2x2): the cases are counted again, every alg is played on the simulator, clues tell them apart."""
import json
import re
from collections import Counter

from pipeline import handcost, hls_cases as h, leg1_cases as leg, more_sets as m, sets, two, two_cases as tc
from pipeline.cube import Cube

HLS = json.loads((m.ROOT / "data" / "hls_cases.json").read_text("utf-8"))["cases"]
LEG = leg.load()["cases"]


def _clean(c):
    text = c["clue"] + c["name"] + c["group"]
    assert not re.search("[\u2013\u2014]", text) and len(c["clue"].split()) < 45, c["id"]
    assert not re.search(r"(sticker|one|colours) (at the back|on the left)\b|\b(back|left) side\b", c["clue"]), c["id"]


def test_hls_is_every_case_but_summer_variation_once():
    every = h.every()
    assert len(set(every.values())) == 216 and len(h.cases()) == 189
    mine = {m.apply(m.VLS_GOAL, c["setup"]): c["id"] for c in HLS}
    assert len(mine) == len(HLS) == 189 and set(mine) == set(h.cases().values())
    slot = json.loads((m.ROOT / "data" / "slot_cases.json").read_text("utf-8"))["cases"]
    summer = {m.apply(m.VLS_GOAL, c["setup"]) for c in slot if c["set"] == "sv"}
    assert len(summer) == 27 and summer | set(mine) == set(every.values())
    assert sorted(Counter(c["set"] for c in HLS).values()) == [27] * 7
    assert len({c["id"] for c in HLS}) == len({c["name"] for c in HLS}) == 189


def test_every_hls_alg_does_its_case():
    for c in HLS:
        start = m.apply(m.VLS_GOAL, c["setup"])
        assert 2 <= len(c["algs"]) <= 4 and c["algs"] == handcost.order(c["algs"]), c["id"]
        for a in c["algs"]:
            assert m.apply(start, m.join(a["turn"], a["alg"], a["last"])) in {m.apply(m.VLS_GOAL, t) for t in m.TURNS}, (c["id"], a)
        assert sets.check(c["id"], c["algs"][0]["alg"]), c["id"]
        _clean(c)


def test_hls_clues():
    assert len({(c["set"], c["group"], c["clue"]) for c in HLS}) == len(HLS)


def test_leg1_is_eg1_with_the_bar_on_the_left():
    eg1 = {c["id"]: c for c in tc.load()["cases"] if c["set"] == "eg1"}
    assert len(LEG) == 40 == len(eg1)
    for c in LEG:
        other = eg1["eg1" + c["id"][4:]]
        assert two.bars(c["net"], 1) == ["L"] and two.net(c["setup"]) == c["net"] and c["odds"] == other["odds"], c["id"]
        assert tc.top_key(c["net"]) == tc.top_key(other["net"]) and two._twists(c["net"]) == two._twists(other["net"])


def test_every_leg1_alg_starts_as_the_cube_is_held():
    for c in LEG:
        assert 2 <= len(c["algs"]) <= 4 and c["algs"] == handcost.order(c["algs"]), c["id"]
        for a in c["algs"]:
            assert set(x[0] for x in a["alg"].split()) <= set("RUF") and "y" not in a["turn"], (c["id"], a)
            assert two.solved(Cube.solved().apply(tc.join(c["setup"], a["turn"], a["alg"], a["last"]))), (c["id"], a)
        assert tc.check(c["id"], c["algs"][0]["alg"]) and tc.drill(c["id"], __import__("random").Random(1))["scramble"]


def test_leg1_clues():
    for c in LEG:
        others = [o for o in LEG if o["shape"] == c["shape"] and o is not c]
        assert c["clue"] not in {o["clue"] for o in others}, c["id"]
        assert c["clue"] == tc.clue(c["net"], [n for o in others for n in tc._twins(c["net"], o["net"])])
        _clean(c)
