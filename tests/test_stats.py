from app.stats import ao, effective, summary, mean


def test_ao5_drops_best_and_worst():
    assert ao([10, 20, 30, 40, 50]) == 30
    assert ao([10, 20, 30, 40, None]) == 30           # one DNF is the dropped worst
    assert ao([10, 20, 30, None, None]) is None       # two DNFs -> DNF


def test_ao100_trims_five_each():
    v = list(range(1, 101))
    assert ao(v) == sum(range(6, 96)) / 90


def test_penalties_and_mean():
    assert effective(1000, "+2") == 3000 and effective(1000, "DNF") is None
    assert mean([1000, None, 3000]) is None


def test_summary_small_sessions_do_not_crash():
    assert summary([])["best"] is None
    s = summary([(1000, ""), (2000, "+2")])
    assert s["ao5"] is None and s["best"] == 1000 and s["worst"] == 4000
