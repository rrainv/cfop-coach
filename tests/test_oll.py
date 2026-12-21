import json
from fractions import Fraction
from pathlib import Path

import pytest

from pipeline.algs import etm, qtm, slice_equivalents, stm, strip_leading_rotations
from pipeline.oll import canonical_mask, case_weight, verify_alg

SEED = json.loads((Path(__file__).parent.parent / "data/seed/oll_dataset_57_v4.json").read_text("utf-8"))
CASES = SEED["cases"]
PAIRS = [(c["id"], c["fixed_setup"], a["alg"], a["pre_auf"], a["exec_mask"]) for c in CASES for a in c["algs"]]


def test_57_unique_canonical_masks():
    assert len(CASES) == 57
    assert len({canonical_mask(c["canonical_mask"]) for c in CASES}) == 57


def test_weights_sum_to_215_over_216():
    # OLL 57 cases: 215/216 (the solved/skip state is the remaining 1/216)
    assert sum(case_weight(c["canonical_mask"]) for c in CASES) == Fraction(215, 216)


def test_233_algs():
    assert len(PAIRS) == 233


@pytest.mark.parametrize("cid,setup,alg,pre,mask", PAIRS)
def test_seed_alg_verifies(cid, setup, alg, pre, mask):
    r = verify_alg(setup, alg)
    assert r.ok, f"OLL {cid}: {alg}: {r.reason}"
    assert r.pre_auf == pre, f"OLL {cid}: {alg} pre-AUF {r.pre_auf!r} != {pre!r}"
    assert r.exec_mask == mask, f"OLL {cid}: {alg} exec_mask mismatch"


def test_normalizer():
    assert strip_leading_rotations("y2 R U R'") == ("R U R'", "y2")
    assert stm("R U2 R'") == 3 and qtm("R U2 R'") == 4
    assert etm("f R U R' U' f' y2 F") == 8
    assert "M'" in slice_equivalents("r' U' r R' U' R U r' U r")[0] or "M" in slice_equivalents("r' U' r R' U' R U r' U r")[0]
    assert slice_equivalents("") == []
    assert strip_leading_rotations("  ") == ("", "")


def test_rotate_mask_matches_a_real_U_turn():
    """The UI shows a rotated diagram and asks for the AUF; that only works if rotate_mask == a clockwise U."""
    from pipeline.cube import Cube
    from pipeline.oll import rotate_mask
    for c in CASES[:20]:
        a = c["algs"][0]
        base = Cube.solved().apply(c["fixed_setup"]).apply(a["pre_auf"] or "")
        assert base.u_layer_mask() == a["exec_mask"]
        for k, turn in enumerate(["", "U", "U2", "U'"]):
            got = (base.apply(turn) if turn else base).u_layer_mask()
            assert got == rotate_mask(a["exec_mask"], k), (c["id"], turn)
