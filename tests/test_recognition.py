import json
from pathlib import Path

from pipeline.recognition import pll_text

S = json.loads((Path(__file__).parent.parent / "data/cfop_dataset.json").read_text("utf-8"))["stages"]
PLL = {c["id"]: c for c in S["pll"]}


def test_every_case_has_three_parts():
    texts = [a["recog"] for c in S["oll"] for a in c["algs"]] + [c["recog"] for c in S["pll"] + S["f2l"]]
    assert all(t["spot"] and t["apart"] and t["hold"] for t in texts)


def test_descriptions_identify_exactly_one_case():
    for stage in ("pll", "f2l"):
        seen = {}
        for c in S[stage]:
            key = c["recog"]["spot"]
            assert key not in seen, f"{stage} {c['id']} reads the same as {seen.get(key)}: {key}"
            seen[key] = c["id"]
    oll = {(c["algs"][0]["recog"]["spot"], c["algs"][0]["recog"]["hold"]) for c in S["oll"]}
    assert len(oll) == 57


def test_pll_wording_does_not_depend_on_the_viewing_side():
    """Turning the whole layer must not change the 'what to look for' sentence."""
    for c in S["pll"]:
        v, bl = c["view"], c["bl"]
        front, right, back, left = v[9:12], v[18:21], bl[:3][::-1], bl[3:]
        turned_view = v[:9] + right + v[12:18] + back + v[21:]
        turned_bl = left[::-1] + front
        assert pll_text(turned_view, turned_bl)["spot"] == c["recog"]["spot"], c["id"]


def test_known_cases_say_the_right_thing():
    assert "diagonal corners" in PLL["Y"]["recog"]["spot"] and "far ends" in PLL["Y"]["recog"]["spot"]
    assert "wrap around the same corner" in PLL["V"]["recog"]["spot"]
    assert "only edges move" in PLL["H"]["recog"]["spot"] and "opposite" in PLL["H"]["recog"]["spot"]
    assert "neighbouring" in PLL["Z"]["recog"]["spot"]
    assert "neighbouring corners" in PLL["T"]["recog"]["spot"]
    assert PLL["Ua"]["recog"]["spot"] != PLL["Ub"]["recog"]["spot"]
