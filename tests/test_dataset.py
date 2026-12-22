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


def test_pll_f2l_have_back_and_left_stickers_for_top_down_diagrams():
    for stage in ("pll", "f2l"):
        for case in S[stage]:
            assert len(case["bl"]) == 6 and set(case["bl"]) <= set("YWGBROX"), case["id"]


def test_f2l_diagrams_blank_the_last_layer_but_keep_the_pair():
    from pipeline.cube import Cube
    grey = Cube.solved().without_last_layer()
    assert grey.view27()[:9] == "XXXXYXXXX" and grey.back_left() == "XXXXXX" and grey.view27()[12:18] == "GGGGGG"
    for case in S["f2l"]:
        stickers = case["view"] + case["bl"]
        assert "X" in stickers and set("GO") <= set(stickers), case["id"]


def test_every_f2l_slot_has_a_setup_that_builds_the_case_shown():
    import json
    from pathlib import Path
    from pipeline.cube import Cube
    cases = json.loads(Path("data/cfop_dataset.json").read_text(encoding="utf-8"))["stages"]["f2l"]
    for case in cases:
        for name, slot in case["slots"].items():
            assert not any(t[0] in "xyz" for t in slot["setup"].split()), slot["setup"]
            assert Cube.solved().apply(slot["setup"]).without_last_layer().view27() == slot["view"], (case["id"], name)
