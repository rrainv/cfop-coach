"""Looking back at a fewest moves attempt: the steps it names, the ways it offers and the solutions it goes on to."""
import random

import pytest
from fastapi.testclient import TestClient

from app.main import app
from pipeline import fmc as f
from pipeline import fmc_review as r
from tests.test_fmc import EXAMPLE, SKELETON

c = TestClient(app)
WHOLE = "R' U' F R B2 U B' F2 R' D2 L' D U2 F2 R D' L2 D2 F R' U' F"          # the lesson "A whole solution, line by line"
LINES = ["(R B2 U B) // EO", "R U' B2 U' R B2 D L", "", "U2 R2 U B2 U R2 U' R2 D", "D2 F2 B2"]


def _after(scramble, x):
    return [*f.undo(x["inverse"].split()), *scramble.split(), *x["normal"].split()]


def _ways_hold(scramble, rows):
    """Every way does the step it stands at, and its moves are counted right."""
    n, i = [], []
    for x in rows:
        for b in x["best"]:
            alg = b["alg"].split()
            a = (n, [*i, *alg]) if b["inverse"] else ([*n, *alg], i)
            d = f.describe([*f.undo(a[1]), *scramble.split(), *a[0]])
            assert b["moves"] == len(f.cancel([*a[0], *f.undo(a[1])])) - len(f.cancel([*n, *f.undo(i)]))
            assert {"eo": lambda: d["eo"][b["axis"]] == 0, "dr": lambda: b["axis"] in d["dr"], "htr": lambda: d["htr"], "end": lambda: d["solved"], "block": lambda: d["best"]}[x["goal"]]()
        n, i = x["normal"].split(), x["inverse"].split()


def test_the_steps_of_the_lesson():
    a = r.steps(WHOLE, LINES)
    assert a["own"] and [(x["goal"], x["what"]) for x in a["rows"]] == [("eo", "FB"), ("dr", "UD"), ("htr", ""), ("end", "")]
    assert [x["first"] for x in a["rows"]] == [0, 1, 3, 4] and [x["total"] for x in a["rows"]] == [4, 12, 21, 22]
    assert a["rows"][1]["best"][0]["moves"] == 7 and a["rows"][3]["best"][0]["moves"] == 1
    _ways_hold(WHOLE, a["rows"])


def test_a_step_may_take_two_lines():
    a = r.steps(WHOLE, ["(R B2)", "(U B)", *LINES[1:]])["rows"]
    assert (a[0]["first"], a[0]["last"], a[0]["used"], a[0]["goal"], a[0]["text"]) == (0, 1, 4, "eo", "(R B2) (U B)")


def test_a_line_that_cannot_be_read_ends_the_review():
    assert [x["goal"] for x in r.steps(WHOLE, [LINES[0], "hello", LINES[1]])["rows"]] == ["eo"]
    assert r.steps(WHOLE, [LINES[0], "hello"])["stopped"] == 1


def test_a_solution_without_a_draft_is_cut_into_blocks():
    whole = f.insertions(EXAMPLE, SKELETON)["found"][0]["solution"]
    a = r.steps(EXAMPLE, ["", " // nothing"], whole)
    assert not a["own"] and [x["what"] for x in a["rows"]][:3] == ["2x2x2 block", "2x2x3 block", "Everything but one layer and one pair"] and len(a["rows"]) == 4
    assert " ".join(x["text"] for x in a["rows"]) == whole and a["rows"][-1]["goal"] == "end"         # no word about edges that are right by chance
    assert sum(x["used"] for x in a["rows"]) == 21
    _ways_hold(EXAMPLE, a["rows"])


def _inverse(alg):
    return " ".join(f.undo(alg.split()))


def test_the_last_turns_do_not_make_a_domino_attempt():
    cfop = "F D' R2 L B' D2 U R U' R' L' U' L U2 R' U' R U L U' L' F R U R' U' F' R2 U'"
    a = r.steps(_inverse(cfop), [], cfop)
    assert {x["goal"] for x in a["rows"]} == {"block", "end"} and a["rows"][-1]["used"] > 3


def test_three_pieces_left_by_chance_are_no_domino():
    lines = ["F D' R2 L B' D2 U R U' R'", "L' U' L U2 R' U' R U L U' L'"]
    a = r.steps(_inverse(" ".join([*lines, "R' L D2 L' R F2"])), lines)
    assert [(x["goal"], x["what"]) for x in a["rows"]] == [("skeleton", "Left: 3 edges in a cycle")] and a["rows"][0]["last"] == 1


@pytest.mark.parametrize("seed", range(3))
def test_a_domino_solution_is_cut_on_its_own_side(seed):
    s = f.scramble(random.Random(seed), False)["scramble"]
    whole = f.chain(s)
    a = r.steps(s, [], whole["solution"])
    assert a["inverse"] == whole["inverse"] and a["rows"][-1]["goal"] == "end"
    assert {"eo", "dr"} <= {x["goal"] for x in a["rows"]} <= {"eo", "dr", "htr", "end"}
    assert a["end"] == {"moves": whole["moves"], "solution": whole["solution"], "from": len(a["rows"]) - 1}
    _ways_hold(s, a["rows"])


def test_your_own_solution_counts_from_the_lines_it_goes_on_from():
    whole = "D F' D' L' U F U R' F' R' U R2 F' B' U F U' B F' U F"
    assert r.steps(EXAMPLE, ["D F' D' L'", "U F U R' F'"], whole)["end"] == {"moves": 21, "solution": whole, "from": 1}
    assert r.steps(EXAMPLE, ["D F' D' L'", "U2 R2 F2 B L2 D"], whole)["end"]["from"] == 0
    assert r.steps(EXAMPLE, ["R2 B2 L2"], whole)["end"]["from"] == -1
    assert r.steps(EXAMPLE, ["D F' D' L'"], "R U")["end"] is None


def test_turned_cubes_and_long_drafts():
    assert r.steps("F", [], "y L'")["turned"] and not r.steps("F", [], "F'")["turned"]
    long = r.steps(EXAMPLE, ["R U F B D L " * 5] * 300)
    assert long["stopped"] == 2 and all(x["total"] <= 80 for x in long["rows"])


def test_a_skeleton_leads_to_its_insertion():
    row = r.steps(EXAMPLE, [SKELETON])["rows"][0]
    assert row["goal"] == "skeleton" and "3 corners" in row["what"]
    on = r.onward(EXAMPLE, SKELETON)
    assert on["moves"] == 21 and on["insert"] and f.check(EXAMPLE, on["solution"])["moves"] == 21


@pytest.mark.parametrize("n", range(3))
def test_going_on_keeps_what_was_done(n):
    normal, inverse = [("", "R B2 U B"), ("R U' B2 U' R B2 D L", "R B2 U B"), ("U L2", "")][n]
    on = r.onward(WHOLE, normal, inverse)
    v = f.check(WHOLE, on["solution"])
    assert v["ok"] and v["moves"] == on["moves"] <= 26
    if n == 1:
        assert on["moves"] <= 22                                             # the lesson itself goes on to 22


def test_without_moves_it_is_the_whole_solution():
    s = f.scramble(random.Random(4), False)["scramble"]
    assert r.onward(s)["solution"] == f.chain(s)["solution"]


def test_over_the_api():
    a = c.post("/api/fmc/steps", json={"scramble": WHOLE, "draft": "\n".join(LINES), "solution": ""}).json()
    assert len(a["rows"]) == 4
    assert c.post("/api/fmc/steps", json={"scramble": WHOLE, "draft": "", "solution": "hello"}).json()["rows"] == []
    assert c.post("/api/fmc/steps", json={"scramble": WHOLE}).json()["rows"] == []
    x = a["rows"][2]
    assert c.post("/api/fmc/onward", json={"scramble": WHOLE, "normal": x["normal"], "inverse": x["inverse"]}).json()["moves"] == 22
    assert c.post("/api/fmc/onward", json={"scramble": WHOLE, "normal": "hello"}).status_code == 422
