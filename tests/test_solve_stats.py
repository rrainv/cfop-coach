"""web/solve-stats.js and web/solve-charts.js against numbers worked out in Python."""
import json, random, shutil, statistics, subprocess
from pathlib import Path
from xml.dom.minidom import parseString

import pytest

from app import stats as st

ROOT = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")

KINDS = {"mo3": (3, 0), "ao5": (5, 1), "ao12": (12, 1), "ao50": (50, 3), "ao100": (100, 5), "ao1000": (1000, 50)}


def node(code, data=None):
    script = ("import { readFileSync } from 'node:fs'; const web = process.argv[1]; const data = JSON.parse(readFileSync(0, 'utf8'));"
              "const S = await import(web + '/solve-stats.js'), C = await import(web + '/solve-charts.js');"
              f"{code}")
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web").as_uri()], input=json.dumps(data),
                       capture_output=True, text=True, encoding="utf-8", timeout=120)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def say(expr):
    return f"console.log(JSON.stringify({expr}));"


def some_times(n, seed, dnf=0.03):
    rng = random.Random(seed)
    return [None if rng.random() < dnf else rng.randrange(8000, 30000) for _ in range(n)]


def avg(window, trim):
    """Worked out the plain way: sort, drop `trim` at each end, DNF if one is left."""
    kept = sorted(window, key=lambda v: float("inf") if v is None else v)[trim:len(window) - trim]
    return None if any(v is None for v in kept) else sum(kept) / len(kept)


def same(got, want):
    assert (got is None) == (want is None), (got, want)
    if want is not None:
        assert got == pytest.approx(want, abs=1e-6)


def test_averages_worked_by_hand():
    got = node(say("data.map(w => S.average(w))"), [[10, 11, 12, 13, 50], [10, 11, 12, 13, None], [10, 11, 12, None, None], [None, None, 2]])
    assert got == [12, 12, None, None]
    assert node(say("S.average([3, 6, 9], 0)")) == 6
    assert node(say("[3, 5, 12, 20, 50, 100, 1000].map(S.trimOf)")) == [1, 1, 1, 1, 3, 5, 50]


def test_rolling_current_and_best_match_python_and_the_server_rule():
    times = some_times(1400, 1)
    times[200:205] = [None] * 5
    got = node(say("S.averages(data)"), times)
    for name, (n, trim) in KINDS.items():
        all_ = [avg(times[i - n + 1:i + 1], trim) for i in range(n - 1, len(times))]
        current, best = got[name]["current"], got[name]["best"]
        same(current["value"], all_[-1])
        assert (current["start"], current["end"]) == (len(times) - n, len(times) - 1)
        finite = [v for v in all_ if v is not None]
        if not finite:
            assert best is None
            continue
        same(best["value"], min(finite))
        same(avg(times[best["start"]:best["end"] + 1], trim), min(finite))
        assert best["end"] - best["start"] == n - 1
    for n in (5, 12, 100):          # the same rule as app/stats.py, which the timer already shows
        rolled = node(say(f"S.rolling(data, {n}).slice({n - 1})"), times[:300])
        for got_v, want in zip(rolled, st.rolling(times[:300], n)[n - 1:]):
            same(got_v, want)
    assert got["single"]["best"]["value"] == min(t for t in times if t is not None)


def test_not_enough_solves():
    got = node(say("[S.averages([1000, 2000]), S.possible([1,2,3], 5), S.needed([1,2,3], 5, 10), S.spread([null]), S.histogram([]), S.trend([])]"))
    assert got[0]["mo3"] == {"n": 3, "current": None, "best": None}
    assert got[0]["single"]["best"] == {"value": 1000, "start": 0, "end": 0}
    assert got[1] is None and got[2] is None
    assert got[3]["median"] is None and got[3]["dnf"] == 1
    assert got[4]["buckets"] == [] and got[5]["blocks"] == []


def test_best_and_worst_possible():
    rng = random.Random(3)
    cases = [some_times(rng.choice([4, 11, 30]), i, dnf=0.15) for i in range(40)]
    for n in (5, 12):
        got = node(say(f"data.map(t => S.possible(t, {n}))"), cases)
        for times, p in zip(cases, got):
            if len(times) < n - 1:
                assert p is None
                continue
            window = times[-(n - 1):]
            same(p["best"], avg(window + [0], 1))
            same(p["worst"], avg(window + [None], 1))


def test_time_needed_is_the_slowest_that_still_makes_the_average():
    rng = random.Random(5)
    jobs = []
    for i in range(120):
        n = rng.choice([3, 5, 12, 100])
        times = some_times(n - 1 + rng.randrange(3), i, dnf=0.08)
        jobs.append([times, n, rng.randrange(10000, 27000, 500)])
    got = node(say("data.map(([t, n, goal]) => S.needed(t, n, goal))"), jobs)
    seen = set()
    for (times, n, goal), r in zip(jobs, got):
        window, trim = times[len(times) - (n - 1):], dict(KINDS.values())[n]
        ok = lambda x: (v := avg(window + [x], trim)) is not None and v <= goal + 1e-6
        seen.add(r["kind"])
        if r["kind"] == "any":
            assert ok(None)
        elif r["kind"] == "none":
            assert not ok(0)
        else:
            assert not ok(None) and ok(r["ms"]) and not ok(r["ms"] + 10) and r["ms"] % 10 == 0
    assert seen == {"any", "none", "time"}
    # ao5 of 10, 11, 12, 13 and the next: 11.50 or under needs the next to be 11.50 or faster; 12 is safe whatever happens
    assert node(say("[11500, 12000, 10900].map(g => S.needed([10000, 11000, 12000, 13000], 5, g))")) == [{"kind": "time", "ms": 11500}, {"kind": "any"}, {"kind": "none"}]


def test_record_history_with_dates():
    times = [15000, 16000, None, 14000, 14000, 13000, 18000, 12000]
    ts = [f"2026-01-0{i + 1}" for i in range(len(times))]
    got = node(say("[S.records(data[0], 1, data[1]), S.records(data[0], 3)]"), [times, ts])
    assert [(r["index"], r["value"], r["ts"]) for r in got[0]] == [(0, 15000, ts[0]), (3, 14000, ts[3]), (5, 13000, ts[5]), (7, 12000, ts[7])]
    best, want = None, []
    for i in range(2, len(times)):
        v = avg(times[i - 2:i + 1], 0)
        if v is not None and (best is None or v < best):
            best = v
            want.append((i, v))
    assert [(r["index"], r["value"]) for r in got[1]] == [(i, pytest.approx(v)) for i, v in want]


def test_spread_uses_median_and_quartiles():
    times = some_times(501, 7)
    ok = [t for t in times[-100:] if t is not None]
    got = node(say("S.spread(data, 100)"), times)
    q1, median, q3 = statistics.quantiles(ok, n=4, method="inclusive")
    for k, want in {"q1": q1, "median": median, "q3": q3, "iqr": q3 - q1, "mean": statistics.mean(ok), "sd": statistics.stdev(ok),
                    "relative": (q3 - q1) / median, "best": min(ok), "worst": max(ok)}.items():
        same(got[k], want)
    assert (got["count"], got["ok"], got["dnf"]) == (100, len(ok), 100 - len(ok))


def test_histogram_buckets_are_round_and_keep_every_solve():
    rng = random.Random(11)
    close = [rng.randrange(11000, 17000) for _ in range(300)]
    cases = [close, close + [240000, 300, None], [12340, 12350], [9000] * 20, [rng.randrange(120000, 400000) for _ in range(50)]]
    got = node(say("data.map(t => S.histogram(t))"), cases)
    for times, h in zip(cases, got):
        ok = [t for t in times if t is not None]
        assert h["dnf"] == len(times) - len(ok)
        assert sum(b["count"] for b in h["buckets"]) == len(ok)
        for b in h["buckets"]:
            lo, hi = b["from"], b["to"]
            assert b["count"] == sum((lo is None or t >= lo) and (hi is None or t < hi) for t in ok)
            if lo is not None and hi is not None:
                assert hi - lo == h["width"] and lo % h["width"] == 0
        assert len(h["buckets"]) <= 18
    assert got[0]["width"] == 500
    assert got[1]["width"] == 500, "a five-minute solve must not widen the others"
    assert got[1]["buckets"][0]["from"] is None and got[1]["buckets"][-1]["to"] is None


def test_trend_blocks_count_back_from_the_newest():
    times = some_times(1234, 13)
    got = node(say("S.trend(data)"), times)
    assert got["size"] == 50 and got["blocks"][0]["count"] == 34 and all(b["count"] == 50 for b in got["blocks"][1:])
    assert got["blocks"][0]["from"] == 0 and got["blocks"][-1]["to"] == 1233
    med = lambda b: statistics.median(t for t in times[b["from"]:b["to"] + 1] if t is not None)
    for b in got["blocks"]:
        same(b["median"], med(b))
    same(got["change"], med(got["blocks"][-1]) - med(got["blocks"][-2]))


def test_charts_are_well_formed_labelled_and_themed():
    cases = [some_times(3000, 17), [12000, 13000], [15000], [None, None], []]
    got = node(say("""data.map(t => [C.histogramSvg(S.histogram(t)), C.trendSvg(S.trend(t), S.records(t, 1, t.map(() => '2026-01-02T10:00:00')))])"""), cases)
    for svg in (s for pair in got for s in pair):
        if not svg.startswith("<svg"):
            assert 'class="muted"' in svg
            continue
        root = parseString(svg).documentElement
        assert root.getAttribute("role") == "img" and root.getAttribute("aria-label")
        assert "NaN" not in svg and "Infinity" not in svg and "undefined" not in svg
        assert not any(d in svg for d in "\u2013\u2014") and "#" not in svg
    assert got[0][0].startswith("<svg") and "2026-01-02" in got[0][1]
    assert got[2][1].startswith("<svg") and not got[3][1].startswith("<svg")


def test_quick_with_50000_solves():
    ms = node("""let seed = 1; const t = Array.from({ length: 50000 }, () => (seed = (seed * 48271) % 2147483647) % 50 ? 9000 + seed % 20000 : null);
        const out = {}; const timed = (k, f) => { const a = performance.now(); f(); out[k] = performance.now() - a; };
        timed('averages', () => S.averages(t));
        timed('rest', () => { for (const n of [5, 12]) { S.possible(t, n); S.needed(t, n, 18000); } S.needed(t, 1000, 19000);
          S.spread(t); C.histogramSvg(S.histogram(t)); C.trendSvg(S.trend(t), S.records(t)); S.records(t, 5); S.records(t, 12); });
        console.log(JSON.stringify(out));""")
    print(ms)
    assert ms["averages"] + ms["rest"] < 3000


def test_one_odd_time_does_not_flatten_the_graph():
    """It stands at the edge as an arrow with its time. Steady progress and a short session keep their whole range."""
    got = node("""const { scaleOf, trendChart } = await import(web + '/charts.js');
        const usual = [13000, 13200, 13400, 13600, 13800, 14000, 14200, 14400, 14600, 12800, 15100, 13900], odd = [...usual, 300, 61000, null];
        const svg = trendChart({ times: odd, ao5: [], ao12: [], ao100: [], pbs: [] }), progress = Array.from({ length: 40 }, (_, i) => 60000 - i * 1000);
        console.log(JSON.stringify([scaleOf(odd), scaleOf(usual), scaleOf(progress), scaleOf([9000, 60000]), scaleOf([]), svg.split('class="offscale"').length - 1, svg.includes('<title>61.00</title>'), svg.includes('NaN')]));""")
    assert got[:4] == [[12800, 15100], [12800, 15100], [21000, 60000], [9000, 60000]] and got[5:] == [2, True, False]
