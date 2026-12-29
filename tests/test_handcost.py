"""The cost that orders the algs (pipeline/handcost.py) and the lists of 2x2, COLL, OLLCP and CLS in that order."""
import json
import subprocess
from pathlib import Path

import pytest

from pipeline import handcost as h
from pipeline import old_lists

ROOT = Path(__file__).resolve().parent.parent


def data(name):
    return json.loads((ROOT / "data" / f"{name}.json").read_text("utf-8"))


def then(name):
    got = subprocess.run(["git", "show", f"{old_lists.BEFORE_ORDER}:data/{name}.json"], cwd=ROOT, capture_output=True)
    if got.returncode:
        pytest.skip("no git history here")
    return json.loads(got.stdout.decode("utf-8"))


@pytest.mark.parametrize("name", h.FILES)
def test_only_the_order_of_the_algs_changed(name):
    """Catches an alg lost, added or rewritten, and any other field of a case touched."""
    now, was = data(name), then(name)
    text = lambda a: json.dumps(a, sort_keys=True)
    assert [c["id"] for c in now["cases"]] == [c["id"] for c in was["cases"]]
    for new, old in zip(now["cases"], was["cases"]):
        assert sorted(map(text, new["algs"])) == sorted(map(text, old["algs"])), new["id"]
        assert {**new, "algs": 0} == {**old, "algs": 0}, new["id"]
    assert {**now, "cases": 0} == {**was, "cases": 0}


@pytest.mark.parametrize("name", h.FILES)
def test_the_files_are_in_order_of_cost(name):
    """Catches a builder that no longer orders its lists."""
    for c in data(name)["cases"]:
        assert c["algs"] == h.order(c["algs"]), c["id"]


def test_the_3x3_lists_picked_by_hand_are_as_they_were():
    for name in ("cfop_dataset", "oh_cases"):
        assert data(name) == then(name)


def test_what_makes_an_alg_dear():
    """Catches a cost that stops counting one of the things it is for."""
    assert h.cost("R U R'") < h.cost("R U R' U")                       # one more move
    assert h.cost("R U R' U'") < h.cost("R U B' U'")                   # a turn of the back
    assert h.cost("R U R' F U F'") < h.cost("R U R' y U F'")           # turning the cube on the way
    assert h.cost("y R U R'") < h.cost("R y U R'")                     # how you hold it first is cheaper
    assert h.cost("R U R' U'") < h.cost("R U' R U")                    # a known trigger
    assert h.cost("R U R' U R U'") < h.cost("R U L' U R U'")           # from one hand to the other
    assert h.cost("r U R' U'") < h.cost("r U R' F'") and h.cost("F2 U F2") > h.cost("R2 U R2")


def test_regrips():
    assert h.regrips("R U R' U'".split()) == 0
    assert h.regrips("R U R U R U R".split()) >= 1                     # the wrist only goes so far
    assert h.regrips("R2 U R2 U R2".split()) == 0                      # a half turn goes back the way it came


def test_order_is_stable_and_done_once():
    algs = [{"alg": "R U R'", "n": 1}, {"alg": "L' U' L", "n": 2}, {"alg": "R U' R'", "n": 3}]
    once = h.order(algs)
    assert [a["n"] for a in once] == [1, 3, 2] and h.order(once) == once


def test_it_agrees_with_the_hand_picked_oll_and_pll():
    """Catches a change of weights that reads hand picked algs worse than now."""
    assert h.agreement("oll")[0] >= 39 and h.agreement("pll")[0] >= 15


def test_the_long_first_algs_of_2x2_are_gone():
    first = {c["id"]: c["algs"][0]["alg"] for c in data("two_cases")["cases"]}
    assert len(first["eg2-sune-1"].split()) <= 12
    assert "B" not in first["eg2-antisune-4"] and "L" not in first["eg1-sune-1"]
