import pytest
from pipeline import randstate
from pipeline.cube import Cube


def test_invert_handles_solver_notation():
    assert randstate._invert("R1 U2 F3") == "F U2 R'"


@pytest.mark.skipif(not (randstate._TABLES / "co_rep").exists(), reason="two-phase tables not built yet")
def test_random_state_scrambles_reproduce_their_state():
    for _ in range(4):
        r = randstate.random_state_scramble()
        assert randstate.verify(r["scramble"], r["facelets"])
        assert 15 <= r["length"] <= 22 and not Cube.solved().apply(r["scramble"]).is_solved()
