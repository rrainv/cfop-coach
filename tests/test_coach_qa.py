"""The coach's notes: each follows from the numbers, and it keeps quiet without enough of them."""
import pytest

from app import coach, steps
from tests.test_player import node, pytestmark  # noqa: F401


def run(expr, data):
    return node(f"const m = await import(web + '/coach-notes.js'); console.log(JSON.stringify(data.map(d => {expr} ?? null)))", data)


def analysed(cross, f2l, oll, pll, n=20):
    split = [cross, f2l, oll, pll]
    return steps.analyse([{"time_ms": sum(split), "penalty": "", "splits": split, "kind": "cfop"}] * n)


def known(recog=(), turn=(), status="comfortable", lapses=0):
    return {"status": status, "lapses": lapses, "telemetry": {"recog_ms": list(recog), "exec_ms": list(turn)}}


def test_the_usual_shares_follow_the_coach_targets():
    got = run("m.USUAL_SHARE", [None])[0]
    whole = coach.SHARE["cross"] + 4 * coach.SHARE["f2l"] + coach.SHARE["oll"] + coach.SHARE["pll"]
    for name, key, times in (("Cross", "cross", 1), ("F2L", "f2l", 4), ("OLL", "oll", 1), ("PLL", "pll", 1)):
        assert got[name] == pytest.approx(times * coach.SHARE[key] / whole, abs=.006)


def test_a_step_is_named_only_when_it_is_clearly_over_and_there_are_enough_solves():
    slow_oll, fine, few = run("m.stepNote(d)", [analysed(3500, 14000, 6000, 4000), analysed(3500, 14200, 3300, 4000),
                                                analysed(3500, 14000, 6000, 4000, n=5)])
    assert slow_oll["id"] == "step:OLL" and "6.0 s" in slow_oll["why"] and "below 6.0 s" in slow_oll["check"]
    assert fine is None and few is None


def test_recognition_and_turning_are_told_apart():
    states = {f"pll:{n}": known([1000] * 6, [1500] * 6) for n in ("Aa", "Ab", "T", "Y")}
    states["pll:F"] = known([3000] * 6, [1800] * 6)
    states["pll:H"] = known([1000] * 6, [4000] * 6)
    moves = {k: 14 for k in states}
    got = run("m.caseNotes(d[0], d[1])", [[states, moves]])[0]
    assert {n["id"] for n in got} == {"look:pll:F", "turn:pll:H"}
    few = {k: known([1000] * 2, [1500] * 2) for k in states}
    assert run("m.caseNotes(d[0], d[1])", [[few, moves]])[0] == []


def test_a_speed_round_is_for_known_cases_and_not_right_after_one():
    states = {f"pll:{n}": known([1000] * 6, [1500] * 6) for n in ("Aa", "Ab", "T", "Y")}
    slow = lambda status: {**states, "pll:H": known([1000] * 6, [4000] * 6, status=status)}
    moves = {k: 14 for k in slow("mastered")}
    a, b, c = run("m.caseNotes(...d)", [[slow("mastered"), moves], [slow("learning"), moves], [slow("mastered"), moves, ["pll:H"]]])
    assert a[0]["action"]["type"] == "speed" and b[0]["action"]["type"] == "open" and "speed round" not in b[0]["todo"] and c == []


def test_a_long_alg_is_not_called_slow_for_its_length():
    states = {f"pll:{n}": known([1000] * 6, [1000] * 6) for n in ("Aa", "Ab", "T", "Y")}
    states["pll:F"] = known([1000] * 6, [2000] * 6)
    moves = {k: 10 for k in states} | {"pll:F": 20}
    assert run("m.caseNotes(d[0], d[1])", [[states, moves]])[0] == []


def test_cases_that_keep_going_wrong_bring_their_lookalike_and_leave_once_learned():
    states = {"pll:Ga": known(status="shaky", lapses=4), "pll:T": known(status="mastered", lapses=9), "oll:5": known(status="learning", lapses=1)}
    got = run("m.lapseNotes(d[0], d[1])", [[states, [{"stage": "pll", "a": "Ga", "b": "Aa", "count": 2}]]])[0]
    assert [n["id"] for n in got] == ["lapse:pll:Ga"] and got[0]["action"]["other"] == "Aa"


def test_swinging_times_are_only_named_with_enough_solves():
    swing, even, few = run("m.spreadNote(d)", [[10000, 10500, 14000] * 10, [10000, 10500, 11000] * 10, [10000, 16000] * 5])
    assert swing["id"] == "spread" and "Steps" in swing["todo"] and even is None and few is None


def test_nothing_to_say_means_no_notes_and_no_plan():
    empty = {"steps": None, "times": [], "states": {"skewb:1": known(status="shaky", lapses=8)}, "confusions": []}
    assert run("m.notes(d)", [empty]) == [[]]
    assert run("m.sessionPlan(d)", [[]]) == [None]


def test_at_most_three_notes_and_a_session_that_ends_in_solves():
    states = {f"pll:{n}": known([1000] * 6, status="comfortable") for n in ("Aa", "Ab", "T", "Y")}
    states |= {"pll:F": known([3000] * 6, status="shaky", lapses=5), "pll:H": known([2500] * 6)}
    data = {"steps": analysed(3500, 14000, 6000, 4000), "times": [20000, 21000, 30000] * 10, "states": states, "confusions": []}
    got = run("m.notes(d)", [data])[0]
    assert len(got) == 3 and len({n.get("key", n["id"]) for n in got}) == 3
    plan = run("m.sessionPlan(d)", [got])[0]
    assert plan["minutes"] == sum(p["minutes"] for p in plan["parts"]) and "Steps" in plan["parts"][-1]["what"]


def test_a_round_is_summed_up_and_the_most_mixed_pair_found():
    log = [{"skill": "pll", "case_id": "T", "ms": 2000, "ok": True}, {"skill": "pll", "case_id": "F", "ms": 3000, "ok": False},
           {"skill": "pll", "case_id": "F", "ms": 2500, "ok": False}]
    got = run("m.roundSummary(d)", [log])[0]
    assert got["parts"] == [{"skill": "pll", "tries": 3, "right": 1, "ms": 2000}] and got["missed"] == [{"stage": "pll", "case_id": "F"}]
    mixed = [{"id": "1", "said": "2"}, {"id": "2", "said": "1"}, {"id": "3", "said": "1"}]
    assert run("m.mostMixed(d)", [mixed, mixed[:1]]) == [{"ids": ["1", "2"], "times": 2}, None]
