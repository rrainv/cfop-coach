"""Flash recognition: the time a case is shown finds the threshold of a simulated user, and the other rules of web/flash-rules.js."""
import json, math, random

from tests.test_player import node, pytestmark  # noqa: F401


def js(expr, data=None):
    return node(f"const m = await import(web + '/flash-rules.js'); console.log(JSON.stringify({expr}))", data)


# A user: right with the chance logistic(ln time), made so that the chance is 4 in 5 at `threshold`, and 1 in 6 by guessing.
USER = """
const chance = (t, threshold, slope) => { const g = 1 / 6, at = Math.log((0.8 - g) / 0.2); return g + (1 - g) / (1 + Math.exp(-(Math.log(t / threshold) / slope + at))); };
let seed = 1; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const run = (threshold, slope, trials, runs) => { let sum = 0; for (let r = 0; r < runs; r++) { let c = m.newCase(); for (let i = 0; i < trials; i++) c = m.step(c, rnd() < chance(c[0], threshold, slope)); sum += Math.log(m.need(c)); } return Math.exp(sum / runs); };
"""


def test_the_staircase_finds_the_time_of_a_user_who_is_sharp():
    got = node("""const m = await import(web + '/flash-rules.js'); const out = data.map(T => { let c = m.newCase(), seen = [];
        for (let i = 0; i < 60; i++) { c = m.step(c, c[0] >= T); if (i >= 40) seen.push(c[0]); } return [m.need(c), m.typical(seen)]; });
        console.log(JSON.stringify(out))""", [300, 900, 2500, 5000])
    for threshold, (need, usual) in zip([300, 900, 2500, 5000], got):
        assert 0.85 * threshold < need < 1.25 * threshold, (threshold, need)
        assert 0.9 * threshold < usual < 1.3 * threshold, (threshold, usual)


def test_the_staircase_finds_the_four_in_five_time_of_a_user_who_guesses():
    got = node("const m = await import(web + '/flash-rules.js');" + USER + "console.log(JSON.stringify(data.map(([T, s]) => run(T, s, 80, 300))))",
               [[t, s] for t in (400, 1000, 3000) for s in (0.15, 0.3)])
    for (threshold, _), need in zip([(t, s) for t in (400, 1000, 3000) for s in (0.15, 0.3)], got):
        assert 0.8 * threshold < need < 1.25 * threshold, (threshold, need)


def test_times_stay_in_bounds():
    low, high = js("[Array(50).fill(true), Array(20).fill(false)].map(a => a.reduce(m.step, m.newCase())[0])")
    assert (low, high) == (100, 8000)


def test_mix_ups_are_counted_and_bring_the_pair_up_more_often():
    m = js("m.confuse(m.confuse({}, 'b', 'a'), 'a', 'b')")
    assert m == {"a~b": [2, 2]}
    assert js("m.settle(data, 'a')", m) == {"a~b": [2, 1.75]}
    assert js("m.partners(data, 'b')", m) == ["a"]
    picks = node("""const m = await import(web + '/flash-rules.js'); let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
        const out = {}; let last = null; for (let i = 0; i < 3000; i++) { const x = m.nextCase(['a', 'b', 'c', 'd', 'e'], data, {}, last, rnd); if (x === last) throw new Error('twice'); out[x] = (out[x] || 0) + 1; last = x; }
        console.log(JSON.stringify(out))""", m)
    assert min(picks["a"], picks["b"]) > 1.3 * max(picks[x] for x in "cde")


def test_the_buttons_hold_the_right_case_and_its_mix_ups():
    ids = [str(i) for i in range(30)]
    got = node("""const m = await import(web + '/flash-rules.js'); const out = [];
        for (let i = 0; i < 100; i++) out.push(m.choices('7', data, { '22~7': [1, 1] }, id => Math.floor(id / 5), 6));
        console.log(JSON.stringify(out))""", ids)
    for row in got:
        assert len(row) == 6 == len(set(row)) and "7" in row and "22" in row and row == sorted(row, key=int)
    assert js("m.choices('b', ['a', 'b', 'c'], {}, () => 0)") == ["a", "b", "c"]


def test_typing_a_name():
    items = [["1", ["OLL 1 Runway", "Runway", "1"]], ["10", ["OLL 10 Anti-Kite", "Anti-Kite", "10"]], ["t", ["PLL T", "T"]], ["p", ["T perm"]], ["k", ["OLL 9 Kite", "Kite", "9"]]]
    got = js("data[1].map(q => m.match(q, data[0]))", [items, ["1", "antikite", "run", "oll", "t", "t-perm", "nothing", ""]])
    assert got == [{"id": "1"}, {"id": "10"}, {"id": "1"}, {"many": 3}, {"many": 2}, {"many": 2}, {}, {}]


def test_turns_keep_the_shape_each_puzzle_reads():
    for event, set_ in [("333", "f2l"), ("two", "cll"), ("four", "pll"), ("pyra", "l3e"), ("skewb", "all"), ("mega", "co"), ("sq", "cs")]:
        got = js("Array.from({ length: 40 }, () => m.turns(data[0], data[1]))", [event, set_])
        assert len({(g["before"], g["after"]) for g in got}) > 1, event


def test_cases_that_are_read_from_one_side_are_not_turned():
    assert js("[m.turns('skewb', 'twist'), m.turns('skewb', 'twist-corners'), m.turns('pyra', 'insert')]") == [{"before": "", "after": ""}] * 3
    assert {g["after"] for g in js("Array.from({ length: 60 }, () => m.turns('pyra', 'flip'))")} == {"", "U", "U'"}


def test_more_sets_keep_the_slot_in_front():
    assert {g["after"] for g in js("Array.from({ length: 60 }, () => m.turns('sets', 'zbll.2'))")} == {"", "U", "U2", "U'"}
    assert {(g["before"], g["after"]) for x in ("vls.0", "sbls") for g in js("Array.from({ length: 20 }, () => m.turns('sets', data))", x)} == {("", "")}


def test_the_first_difference_between_two_last_layers():
    from app import main
    oll = {str(x["id"]): x["canonical_mask"] for x in main.DATA["stages"]["oll"]}
    got = node("""const m = await import(web + '/flash-rules.js'); const [a, b] = data, seen = ['F', 'R', 'U'];
        const shown = m.ollFaces(a, 1), ways = [0, 1, 2, 3].map(k => m.ollFaces(b, k)), k = m.closest(shown, ways, seen);
        console.log(JSON.stringify([m.difference(shown, ways[k], seen), m.difference(shown, shown, seen)]))""", [oll["33"], oll["45"]])
    assert got[0]["count"] >= 1 and got[0]["a"] != got[0]["b"] and got[0]["place"] and got[1] is None


def test_two_oll_cases_never_look_the_same_without_the_back():
    from app import main
    masks = [x["canonical_mask"] for x in main.DATA["stages"]["oll"]]
    got = node("""const m = await import(web + '/flash-rules.js'); const seen = new Map();
        data.forEach((mask, i) => [0, 1, 2, 3].forEach(k => { const f = m.ollFaces(mask, k), look = f.U + f.F + f.R; (seen.get(look) || seen.set(look, new Set()).get(look)).add(i); }));
        console.log(JSON.stringify([...seen.values()].filter(s => s.size > 1).length))""", masks)
    assert got == 0


def test_what_is_kept_fits_the_preference_store():
    data = {"c": {f"case-{i}": [1234, 12, 1100, -1] for i in range(400)}, "m": {f"case-{i}~case-{i + 1}": [3, 2] for i in range(30)}}
    parts = js("m.pack(data)", data)
    assert 1 < len(parts) <= 4 and all(len(p) <= 1900 for p in parts)
    back = js("m.unpack(data)", parts)
    assert back["m"] == data["m"] and list(back["c"])[-1] == "case-399" and "case-0" not in back["c"]
    small = {"c": {"1": [900, 2, 0, 1]}, "m": {"1~2": [1, 1]}}
    assert js("m.unpack(m.pack(data))", small) == small
    assert js("m.unpack(['not json'])") == {"c": {}, "m": {}}


def test_a_case_you_name_slowly_is_asked_more_often():
    got = node("""const m = await import(web + '/flash-rules.js');
      let c = m.newCase(); const old = m.step(c, true); c = m.timed(old, 4000); const kept = m.step(c, false), odd = m.timed(c, 60000);
      const cases = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => [id, [900, 5, 0, 1, [1000, 1000, 1000, 2000, 9000][i]]]));
      let seed = 1; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, slow = m.slowness(cases), out = {}; let last = null;
      for (let i = 0; i < 6000; i++) { last = m.nextCase(Object.keys(cases), {}, Object.fromEntries(Object.keys(cases).map(k => [k, 1])), last, rnd, slow); out[last] = (out[last] || 0) + 1; }
      console.log(JSON.stringify([old.length, c[4], kept[4], odd[4], m.timed(c, 2000)[4], slow, out, m.slowness({ a: cases.a, b: cases.e, x: undefined })]))""", None)
    assert got[:5] == [4, 4000, 4000, 4000, 3400]                      # an old record has no time, a wrong answer and a long pause change none
    assert got[5] == {"a": 1, "b": 1, "c": 1, "d": 2, "e": 3} and got[7] == {}
    assert got[6]["e"] > got[6]["d"] > 1.3 * got[6]["a"] and got[6]["f"] > 500
