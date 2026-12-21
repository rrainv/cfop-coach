import json
from fractions import Fraction
from pathlib import Path

D = json.loads((Path(__file__).parent.parent / "data/cfop_dataset.json").read_text("utf-8"))
S = D["stages"]


def test_counts_and_weights():
    assert (len(S["oll"]), len(S["pll"]), len(S["f2l"])) == (57, 21, 41)
    assert sum(Fraction(c["prob"]) for c in S["oll"]) == Fraction(215, 216)
    assert sum(Fraction(c["prob"]) for c in S["pll"]) == Fraction(71, 72)
    assert len({c["fingerprint"] for c in S["pll"]}) == 21


def test_all_algs_verified_and_no_leading_y():
    for stage in ("oll", "pll"):
        for c in S[stage]:
            for a in c["algs"]:
                assert a["verified"], (stage, c["id"], a["alg"])
                assert not a["alg"].split()[0].startswith("y"), (stage, c["id"], a["alg"])
    assert all(a["verified"] for c in S["f2l"] for a in c["algs"])


def test_tier_is_metadata_only():
    assert all("suggested_tier" in c for c in S["oll"])
