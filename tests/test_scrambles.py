import random
import pytest
from pipeline.cube import Cube
from pipeline.scrambles import dataset, f2l_scramble, ll_scramble, oll_scramble, pll_scramble, inverse

OLL = [c["id"] for c in dataset()["stages"]["oll"]]
PLL = [c["id"] for c in dataset()["stages"]["pll"]]
F2L = [c["id"] for c in dataset()["stages"]["f2l"]]


@pytest.mark.parametrize("cid", OLL)
def test_every_oll_scramble_is_that_case(cid):
    from pipeline.oll import canonical_mask
    r = oll_scramble(cid, random.Random(cid))
    mask = Cube.solved().apply(r["scramble"]).u_layer_mask()
    want = next(c for c in dataset()["stages"]["oll"] if c["id"] == cid)["canonical_mask"]
    assert canonical_mask(mask) == canonical_mask(want)
    assert not any(t[0] in "xyz" for t in r["scramble"].split())


@pytest.mark.parametrize("cid", PLL)
def test_every_pll_scramble_solves(cid):
    r = pll_scramble(cid, random.Random(1))
    assert Cube.solved().apply(r["scramble"]).apply(r["solution"]).is_solved()
    assert not any(t[0] in "xyz" for t in r["scramble"].split())


@pytest.mark.parametrize("cid", F2L)
def test_every_f2l_scramble_is_solvable_by_catalogue(cid):
    for seed in range(3):
        f2l_scramble(cid, random.Random(seed))


def test_ll_scramble_has_requested_oll_case_and_is_fully_solvable():
    from pipeline.oll import canonical_mask
    for o, p in [(27, "T"), (57, "Y"), (1, "Ga"), (21, "H")]:
        r = ll_scramble(o, p, random.Random(5))
        st = Cube.solved().apply(r["scramble"])
        want = next(c for c in dataset()["stages"]["oll"] if c["id"] == o)["canonical_mask"]
        assert canonical_mask(st.u_layer_mask()) == canonical_mask(want)
        assert st.apply(r["solution"]).is_solved()


def test_inverse_roundtrip():
    assert inverse("R U2 F'") == "F U2 R'" and inverse("") == ""
