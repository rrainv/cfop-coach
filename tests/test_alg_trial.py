"""Which alg is faster: the order of the tries, and when a difference may be called one (web/trial-rules.js)."""
import json
import subprocess
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"


def node(body: str):
    code = f"import * as t from {json.dumps((WEB / 'trial-rules.js').as_uri())};\n{body}"
    r = subprocess.run(["node", "--input-type=module"], input=code, capture_output=True, text=True, encoding="utf-8", timeout=30)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_every_round_has_each_alg_once_and_neither_of_two_always_comes_second():
    got = node("const out = []; let last = -1; for (let i = 0; i < 300; i++) { const r = t.dealRound(2 + i % 3, last < 2 + i % 3 ? last : -1); out.push([last, r]); last = r.at(-1); } console.log(JSON.stringify(out));")
    for last, r in got:
        assert sorted(r) == list(range(len(r))) and (len(r) == 2 or r[0] != last)
    pairs = [tuple(r) for _, r in got if len(r) == 2]
    assert 25 < pairs.count((0, 1)) < 75 and len(pairs) == 100
    assert {tuple(r) for _, r in got if len(r) == 3} == {(0, 1, 2), (0, 2, 1), (1, 0, 2), (1, 2, 0), (2, 0, 1), (2, 1, 0)}


def test_luck_is_not_called_a_difference():
    got = node("""const v = x => t.verdict(x); console.log(JSON.stringify([
      v([[1500, 1510, 1490, 1520, 1500, 1500], [1400, 1390, 1410, 1380, 1400, 1400]]),     // six of six
      v([[1500, 1510, 1490, 1520, 1500, 1500], [1400, 1390, 1410, 1380, 1400, 1600]]),     // five of six
      v([[1500, 1500, 1500, 1500, 1500], [1500, 1500, 1500, 1500, 1500]]),
      v([[1000, 1000, 1000, 1000, 1000], [1100, 1100, 1100, 1100, 1100], [990, 1200, 1200, 1200, 1200]]),       // clear against one, not the other
      v([[9, 9, 9, 9, 9, 9, 9, 9, 9, 9], [8, 8, 8, 8, 8, 8, 8, 8, 8, 10]]),                // nine of ten
      t.byChance(5, 5), t.byChance(8, 10), t.byChance(0, 7)]));""")
    assert got[0] == {"mid": [1500, 1400], "order": [1, 0], "rounds": 6, "won": 6, "clear": True, "behind": []}
    assert (got[1]["clear"], got[1]["won"]) == (False, 5)
    assert not got[2]["clear"] and got[2]["won"] == 0
    assert got[3]["order"] == [0, 1, 2] and not got[3]["clear"]
    assert got[4]["clear"] and got[4]["won"] == 9
    assert got[5:] == [0.03125, 0.0546875, 1]


def test_an_alg_that_always_loses_is_named_even_without_a_winner():
    got = node("""const near = Array.from({ length: 12 }, (_, i) => 1000 + i % 2 * 20), also = near.map((x, i) => x + (i % 4 < 2 ? 5 : -5)), slow = near.map(x => x + 500);
      console.log(JSON.stringify([t.verdict([slow, near, also]), t.verdict([near, also])]));""")
    assert not got[0]["clear"] and got[0]["behind"] == [0] and got[1]["behind"] == []


def test_old_results_make_room():
    got = node("""let all = {}; for (let i = 0; i < 70; i++) all = t.keepResult(all, `oll:${i}`, { rows: [[i]] }); all = t.keepResult(all, 'oll:20', { rows: [['new']] });
      console.log(JSON.stringify([Object.keys(all), all['oll:20'], Object.keys(t.keepResult('broken', 'a', 1)), Object.keys(t.keepResult([1], 'a', 1))]));""")
    assert len(got[0]) == 60 and got[0][-1] == "oll:20" and "oll:0" not in got[0] and got[1] == {"rows": [["new"]]}
    assert got[2:] == [["a"], ["a"]]


def test_two_equal_algs_get_a_winner_no_more_than_one_time_in_twenty():
    got = node("""let seed = 11; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, out = [];
      for (const n of [2, 3, 4]) { let clear = 0; for (let i = 0; i < 4000; i++) clear += t.verdict(Array.from({ length: n }, () => Array.from({ length: t.ROUNDS }, () => 1000 + 300 * rnd()))).clear; out.push(clear / 4000); }
      console.log(JSON.stringify(out));""")
    assert all(x < 0.05 for x in got)
