import random
import pytest
from pipeline.cube import Cube
from pipeline.scrambles import dataset, f2l_scramble, ll_scramble, oll_scramble, pll_scramble, held_still, inverse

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
def test_an_f2l_scramble_says_how_to_turn_the_top_first(cid):
    case = next(c for c in dataset()["stages"]["f2l"] if c["id"] == cid)
    for slot in case["slots"].values():
        for seed in range(3):
            r = f2l_scramble(cid, random.Random(seed), slot["k"])
            fits = [a for a in case["algs"] if a["slot_rot"] == slot["k"]]
            state = Cube.solved().apply(r["scramble"]).held()
            assert all(state.apply(f"{r['first']} {a['pre_auf']} {a['alg']}".split()).f2l_solved() for a in fits), (cid, r)


def test_your_own_f2l_alg_says_which_turn_of_the_top_it_needs():
    from fastapi.testclient import TestClient
    from app import main
    c = TestClient(main.app)
    for cid, alg in (("1", "R U' R'"), ("2", "F' U F"), ("5", "R U R' U2 R U' R'")):
        assert c.post(f"/api/custom_alg/f2l/{cid}", json={"alg": alg}).status_code == 200
        try:
            st = c.get("/api/state").json()[f"f2l:{cid}"]
            at = st["custom_algs"].index(alg)
            pre, slot = st["custom_info"][at]["pre_auf"], st["custom_slots"][at]
            case = main.CASES[f"f2l:{cid}"]
            for seed in range(4):
                r = f2l_scramble(case["id"], random.Random(seed), case["slots"][slot]["k"])
                assert Cube.solved().apply(r["scramble"]).held().apply(f"{r['first']} {pre} {alg}".split()).f2l_solved(), (cid, pre, r)
        finally:
            assert c.request("DELETE", f"/api/custom_alg/f2l/{cid}", json={"alg": alg}).status_code == 200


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


def test_a_scramble_really_shows_its_case():
    """The first two layers are done and yellow is on top, whatever alg and turn it was made from."""
    for stage, make in (("oll", oll_scramble), ("pll", pll_scramble)):
        for c in dataset()["stages"][stage]:
            for seed in range(6):
                state = Cube.solved().apply(make(c["id"], random.Random(seed))["scramble"])
                assert state.u_layer_solved_below() if stage == "pll" else state.f2l_solved(), (stage, c["id"], seed)
                assert any(p == (0, 1, 0) and x == "Y" for p, _, x in state.stickers), (stage, c["id"], seed)


def test_an_alg_without_tilts_does_the_same():
    for stage in ("oll", "pll"):
        for c in dataset()["stages"][stage]:
            for a in c["algs"]:
                still = held_still(a["alg"])
                assert set(still) <= set("URFDLB'2 ")
                assert sorted(Cube.solved().apply(still).held().stickers) == sorted(Cube.solved().apply(a["alg"]).held().stickers), a["alg"]
