"""The clock in the alg practice of the events: off unless you turn it on, and only a clean try sends its time."""
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

PAGE = """const { El, wait } = await import(web + '/../tests/page_stub.mjs'); const sent = []; Object.assign(document.documentElement.style, { setProperty() {}, removeProperty() {} });
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; } };
globalThis.fetch = async (u, o) => { if (!/drill|review/.test(u)) return new Promise(() => {}); if (o?.method === 'POST') sent.push(JSON.parse(o.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => u.includes('/drill') ? { scramble: 'R U' } : { due: null, status: 'shaky', reps: 2 } }; };
const { algDrill } = await import(web + '/event-drill.js'), { usualMs } = await import(web + '/event-data.js'), { S } = await import(web + '/core.js'), { store } = await import(web + '/store.js');
const c = { id: 'a', set: 's', name: 'Case A', clue: 'Clue.', setup: 'R', group: 'g' }, state = { status: 'shaky', reps: 2, telemetry: { exec_ms: [9000, 1000, 3000, 2000] } };
const run = async (timed, rating) => {
  store.setItem('drillClock', timed); const el = new El('host'), rates = ['1', '2', '3', '4'].map(k => { const b = new El('rate'); b.dataset.rate = k; return b; });
  el.isConnected = true; el.querySelectorAll = s => s === '[data-rate]' ? rates : []; S.xIds = ['a'];
  const D = { cases: [c], by: { a: c }, states: {}, due: () => false, state: () => state, active: () => ({ alg: 'R', turn: '', last: '' }), known: () => false };
  await algDrill(el, { event: 'x', data: D, sets: [['s', 'S']], pic: () => '', player() {}, algHtml: () => 'R', view: () => '', start: '', task: () => 'Do it.', open() {} });
  await wait(20); const first = el.innerHTML, press = { currentTarget: new El('b') };
  if (timed === '1') { el.querySelector('[data-clock]').onclick(press); await wait(60); el.querySelector('[data-clock]').onclick(press); } else el.querySelector('[data-show]').onclick(press);
  const after = el.querySelector('[data-timing]').innerHTML; rates[rating - 1].onclick(press); await wait(30);
  return { button: first.includes('Start the clock'), after, sent: sent.pop() };
};
"""


def test_the_clock_is_a_choice_and_a_missed_try_has_no_time():
    off, good, missed, usual = node(PAGE + """console.log(JSON.stringify([await run('0', 3), await run('1', 3), await run('1', 1),
        [usualMs(state), usualMs({}), usualMs({ telemetry: { exec_ms: [1, 2] } })]])); process.exit(0)""", None)
    assert not off["button"] and off["after"] == "" and off["sent"] == {"stage": "x", "case_id": "a", "rating": 3}
    assert good["button"] and good["after"].endswith("s</b>, usually 2.50 s</p>") and 50 <= good["sent"]["exec_ms"] < 2000
    assert "exec_ms" not in missed["sent"] and missed["sent"]["rating"] == 1
    assert usual == [2500, None, None]


def test_a_new_case_is_asked_once_more_in_the_same_round():
    """Five new cases: A easy, B good, C missed. B and C come back after three others, or at the end; A does not."""
    order, rules = node(PAGE + """
      const { oncemore } = await import(web + '/event-data.js'), ids = ['A', 'B', 'C', 'D', 'E'], states = {}, asked = [];
      const cases = ids.map(id => ({ ...c, id, name: id })), by = Object.fromEntries(cases.map(x => [x.id, x]));
      const el = new El('host'), rates = ['1', '2', '3', '4'].map(k => { const b = new El('rate'); b.dataset.rate = k; return b; });
      el.isConnected = true; el.querySelectorAll = s => s === '[data-rate]' ? rates : []; store.setItem('drillClock', '0'); S.xIds = [...ids];
      const D = { cases, by, states, due: () => false, known: () => false, state: id => states[id] || { status: 'unseen', reps: 0 }, active: () => ({ alg: 'R', turn: '', last: '' }) };
      const old = Math.random; Math.random = () => .5;
      await algDrill(el, { event: 'x', data: D, sets: [['s', 'S']], pic: () => '', player() {}, algHtml: () => 'R', view: () => '', start: '', task: x => { asked.push(x.id); return 'Do it.'; }, open() {} });
      const press = { currentTarget: new El('b') }, first = {};
      for (let i = 0; i < 12; i++) {
        await wait(15); if (el.innerHTML.includes('<h3>Done')) break;
        if (el.innerHTML.includes('New case')) el.querySelector('[data-try]').onclick(press);
        const id = asked.at(-1), again = first[id]; first[id] = true; el.querySelector('[data-show]').onclick(press);
        rates[{ A: 4, C: again ? 3 : 1 }[id] ? { A: 4, C: again ? 3 : 1 }[id] - 1 : 2].onclick(press);
      }
      Math.random = old;
      console.log(JSON.stringify([asked, [oncemore(1, false, 0), oncemore(3, true, 2), oncemore(4, true, 2), oncemore(3, true, 0), oncemore(3, false, 5)]])); process.exit(0)""", None)
    assert rules == [True, True, False, False, False]
    assert order.count("A") == 1 and order.count("B") == 2 and order.count("C") == 2, order
    assert order.index("B") + 4 == len(order) - 1 - order[::-1].index("B"), order


def test_the_slowest_cases_go_by_the_time_for_a_move():
    """Six known cases of 1 s a move, but one: a long alg is not slow because it is long, and half of them at most are named."""
    few, got, none = node("""const { slowest } = await import(web + '/event-data.js');
      const make = rows => { const by = Object.fromEntries(rows.map(r => [r[0], r])); return { cases: rows.map(r => ({ id: r[0] })), active: c => ({ alg: 'R', moves: by[c.id][1] }),
        state: id => ({ status: by[id][3] || 'shaky', telemetry: { exec_ms: Array(3).fill(by[id][2]) } }) }; };
      const rows = [['long', 20, 20000], ['short', 4, 4000], ['stuck', 5, 9000], ['quick', 10, 5000], ['fair', 10, 11000], ['away', 5, 50000, 'suspended'], ['plain', 10, 10000]];
      console.log(JSON.stringify([slowest(make(rows.slice(0, 4))), slowest(make(rows)), slowest(make(rows), 1)]))""", None)
    assert few == [] and [x[0] for x in got] == ["stuck", "fair", "long"] and none == [["stuck", 9000]]


RANDOM = """const { oncemore } = await import(web + '/event-data.js');
  const make = (n, due = () => false) => { const ids = 'ABCDEFGH'.slice(0, n).split(''), states = {}, asked = [], cases = ids.map(id => ({ ...c, id, name: id }));
    const el = new El('host'), rates = ['1', '2', '3', '4'].map(k => { const b = new El('rate'); b.dataset.rate = k; return b; });
    el.isConnected = true; el.querySelectorAll = s => s === '[data-rate]' ? rates : []; store.setItem('drillClock', '0'); S.xIds = null;
    const D = { cases, by: Object.fromEntries(cases.map(x => [x.id, x])), states, due: id => due(id, asked), known: () => false, state: id => states[id] || { status: 'unseen', reps: 0 }, active: () => ({ alg: 'R', turn: '', last: '' }) };
    return { el, rates, asked, run: () => algDrill(el, { event: 'x', data: D, sets: [['s', 'S']], pic: () => '', player() {}, algHtml: () => 'R', view: () => '', start: '', task: x => { asked.push(x.id); return 'Do it.'; }, open() {} }) }; };
  const press = { currentTarget: new El('b') };
"""


def test_a_small_set_never_runs_out():
    """One, two or three cases in random practice, each rated Good or missed: there is always a next one."""
    got = node(PAGE + RANDOM + """const out = [];
      for (const [n, rating] of [[1, 3], [1, 1], [2, 3], [3, 3], [3, 1]]) {
        const d = make(n); await d.run();
        for (let i = 0; i < 9; i++) { await wait(8); if (d.el.innerHTML.includes('New case')) d.el.querySelector('[data-try]').onclick(press); d.el.querySelector('[data-show]').onclick(press); d.rates[rating - 1].onclick(press); }
        await wait(8); out.push(d.asked.length);
      }
      console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert all(n >= 9 for n in got), got


def test_two_quick_clicks_on_skip_leave_out_one_case():
    got = node(PAGE + RANDOM + """const d = make(4); S.xIds = ['A', 'B', 'C', 'D']; await d.run(); await wait(8);
      const skip = d.el.querySelector('[data-skip]').onclick; skip(press); skip(press); await wait(20);
      const second = d.el.innerHTML.match(/New case, (\\d) of (\\d)/).slice(1); console.log(JSON.stringify(second)); process.exit(0)""", None)
    assert got == ["2", "4"]


def test_random_practice_teaches_in_the_order_of_the_plan():
    """Nothing due: the first new case is the first of the plan, then mostly what was begun, and never one that was put away."""
    first, skipped, all_known, mix, none = node("""const { onward } = await import(web + '/case-choice.js');
      const c = (id, status = 'unseen') => ({ id, status }), order = ['c', 'a', 'b'], list = [c('a'), c('b'), c('c'), c('z', 'suspended')];
      const many = (l, o) => { const n = {}; for (let i = 0; i < 4000; i++) { const id = onward(l, o); n[id] = (n[id] || 0) + 1; } return n; };
      console.log(JSON.stringify([many(list, { order }), onward(list, { order, passed: new Set(['c']) }), many([c('a', 'mastered'), c('b', 'learning')]),
        [many([c('a', 'learning'), c('b'), c('c')], { order }), many([c('a', 'learning'), c('b', 'shaky'), c('d', 'learning'), c('c')], { order })], onward([c('z', 'suspended')])])); process.exit(0)""", None)
    assert first == {"c": 4000} and skipped == "a" and none is None
    assert .7 < all_known["b"] / 4000 < .8 and set(all_known) == {"a", "b"}
    assert set(mix[0]) == {"a", "c"} and .28 < mix[0]["c"] / 4000 < .39 and .09 < mix[1]["c"] / 4000 < .16
