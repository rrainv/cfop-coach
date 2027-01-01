"""How a sitting goes: which solves belong together, and whether the first or the last ones are really slower."""
from datetime import datetime, timedelta, timezone

from tests.test_calendar import c, clean, needs_node, solve  # noqa: F401  (clean runs by itself)
from tests.test_player import node


def sit(days_ago, n=20, gap=40, ms=15_000, **more):
    begin = datetime.now(timezone.utc) - timedelta(days=days_ago)
    for i in range(n):
        solve(ms + i, (begin + timedelta(seconds=i * gap)).isoformat(), **more)


def got(event="3x3"):
    return c.get("/api/solve-list/sittings", params={"event": event}).json()["sittings"]


def test_half_an_hour_without_a_solve_ends_a_sitting():
    sit(5), sit(3, n=14), sit(2, n=16)
    assert [len(s) for s in got()] == [20, 16]                                 # 14 solves are too few to tell
    assert got()[0][:2] == [15_000, 15_001]


def test_only_solves_done_one_after_the_other_count():
    sit(5, gap=0), sit(4, gap=2)                                               # an import without dates, and times typed in
    sit(3, session="on-screen cube"), sit(400), sit(2, event="2x2")
    solve(1000, "not a date"), solve(1000, None)
    assert got() == [] and len(got("2x2")) == 1


def test_warm_up_solves_belong_to_it_and_two_kinds_of_solves_do_not_mix():
    now = datetime.now(timezone.utc) - timedelta(days=2)
    for i in range(20):
        solve(20_000, (now + timedelta(seconds=40 * i)).isoformat(), session="warm-up" if i < 5 else "main", penalty="DNF" if i == 7 else "")
    assert [len(s) for s in got()] == [20] and got()[0][7] is None
    solve(5_000, (now + timedelta(seconds=40 * 20)).isoformat(), session="cross only")
    assert got() == []


@needs_node
def test_a_slow_start_is_told_from_chance():
    """A fixed row of random numbers, so the result is the same each time."""
    out = node("""const L = await import(web + '/sitting-rules.js'); let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
      const make = (k, n, first, late) => Array.from({ length: k }, () => { const mine = 15000 * Math.exp(.1 * g()); return Array.from({ length: n }, (_, i) => rnd() < .03 ? null : mine * Math.exp(.1 * g()) * (i < 5 ? 1 + first : i >= 50 ? 1 + late : 1)); });
      let wrong = 0; for (let i = 0; i < 200; i++) { const r = L.look(make(15, 70, 0, 0)); wrong += !!r.start.clear + !!r.late.clear; }
      const found = L.look(make(40, 70, .06, .04)), few = L.look(make(7, 70, .06, 0));
      console.log(JSON.stringify({ wrong, found, few, none: L.look([]), dnf: L.look(Array(9).fill(Array(20).fill(null))) }));""", [])
    assert out["wrong"] < 32                                                    # of 400 questions about nothing, about one in twenty
    f = out["found"]
    assert f["start"]["clear"] and 0.03 < f["start"]["part"] < 0.09 and 400 < f["start"]["ms"] < 1400
    assert f["late"]["clear"] and 0.02 < f["late"]["part"] < 0.06
    assert [(p["from"], p["to"]) for p in f["parts"]] == [(1, 5), (6, 10), (11, 20), (21, 30), (31, 50), (51, 75)]
    assert out["few"]["start"] == {"have": 7} and out["none"]["start"] == {"have": 0} and out["dnf"]["parts"] == []
