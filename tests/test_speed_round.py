"""Speed rounds: what the timed part deals, which other cases join it, and what the end page is told."""
from tests.test_player import node, pytestmark  # noqa: F401


def run(expr, data=None):
    return node(f"const m = await import(web + '/speed-rules.js'); console.log(JSON.stringify({expr}))", data)


def state(status="comfortable", turn=()):
    return {"status": status, "telemetry": {"exec_ms": list(turn)}}


def test_the_timed_part_is_the_case_four_times_among_three_others_and_never_opens_with_it():
    deals = run("Array.from({ length: 2000 }, () => m.dealSpeed(5, ['1', '2', '3']))")
    assert all(sorted(d) == ["1", "2", "3", "5", "5", "5", "5"] and d[0] != "5" for d in deals)
    assert {d[0] for d in deals} == {"1", "2", "3"}
    for place in range(1, 7):
        assert {d[place] for d in deals} == {"1", "2", "3", "5"}
    assert any(d[1] == d[2] == "5" for d in deals)           # repeats in a row give nothing away


def test_fewer_others_make_a_shorter_part():
    two, none = run("[Array.from({ length: 200 }, () => m.dealSpeed('5', ['1'])), m.dealSpeed('5', [])]")
    assert all(sorted(d) == ["1", "5", "5", "5", "5"] and d[0] == "1" for d in two)
    assert none == ["5"] * 4


def test_the_others_are_known_cases_slowest_first_and_untimed_ones_last():
    states = {
        "oll:1": state(turn=[5000] * 3), "oll:2": state("mastered", [1000]), "oll:3": state(turn=[9000] * 10 + [2000] * 10),
        "oll:4": state(), "oll:5": state(turn=[99000]), "oll:6": state("suspended", [8000]), "oll:7": state("unseen", [8000]),
        "oll:8": state("shaky", [7000]), "pll:9": state(turn=[50000]),
    }
    got = run("m.pickOthers('oll', 5, [1, 2, 3, 4, 5, 6, 7, 8, 9], data)", states)
    assert got == ["1", "3", "2"]


def test_cases_still_being_learned_only_fill_the_gap():
    states = {"oll:1": state(), "oll:2": state("learning", [3000]), "oll:3": state("shaky", [6000]), "oll:4": state("learning")}
    assert run("m.pickOthers('oll', 9, [1, 2, 3, 4], data)", states) == ["1", "3", "2"]
    assert run("m.pickOthers('oll', 1, [1, 5], data)", states) == []


def test_the_summary_gives_a_time_only_when_two_tries_worked():
    def tries(*worked):
        ms = [4000, 1000, 2000, 1500]
        return [{"ok": i < len(worked) and worked[i], "ms": ms[i]} for i in range(4)]
    none, one, two, four = run("data.map(t => m.speedSummary(t))", [tries(), tries(1), tries(1, 1), tries(1, 1, 1, 1)])
    assert none == {"tries": 4, "worked": 0, "wrong": 4, "ms": None, "usual": None}
    assert (one["worked"], one["wrong"], one["ms"]) == (1, 3, None)
    assert (two["worked"], two["wrong"], two["ms"]) == (2, 2, 2500)
    assert (four["worked"], four["wrong"], four["ms"]) == (4, 0, 1750)


def test_the_usual_drill_time_needs_five_and_takes_the_last_ten():
    few, some, many = run("data.map(d => m.speedSummary([], d).usual)", [[1800] * 4, [1000, 1800, 1800, 2000, 2000], [9000] * 20 + [1800] * 10])
    assert few is None and some == 1800 and many == 1800
