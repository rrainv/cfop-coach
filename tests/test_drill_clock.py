"""The clock in the alg practice of the events: off unless you turn it on, and only a clean try sends its time."""
import json
from tests.test_player import ROOT, node, pytestmark  # noqa: F401  (needs node)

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


EVENTS = {"oh": "oh-data.js OH", "two": "two-data.js S2", "four": "", "five": "", "six": "", "seven": "", "pyra": "pyra-data.js SP", "skewb": "skewb-data.js SK", "mega": "mega-data.js MG", "sq": "sq-data.js SQ", "fto": "fto-data.js FT"}


def test_practice_goes_through_the_whole_study_plan_in_every_event(tmp_path):
    """Nothing picked: the first new cases are those of the real plan, whatever set they are in, also where the plan goes on to another set."""
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as client:
        cases = {e: client.get(f"/api/{e}/cases").json() for e in EVENTS}
    (tmp_path / "cases.json").write_text(json.dumps(cases), encoding="utf-8")
    got = node(PAGE.replace("if (!/drill|review/", "const lib = u.match(/^\\/api\\/(\\w+)\\/(cases|states)/); if (lib) return { ok: true, status: 200, headers: { get: () => null }, json: async () => lib[2] === 'cases' ? all[lib[1]] : {} }; if (!/drill|review/")
               + f"const all = JSON.parse((await import('fs')).readFileSync({json.dumps(str(tmp_path / 'cases.json'))}, 'utf8')), names = {json.dumps(EVENTS)};" + """
      const { planFor } = await import(web + '/today-event.js'), out = {}; store.setItem('drillClock', '0');
      for (const event in names) {
        const plan = (await planFor(event)).stages().flatMap(s => s.cases), [file, name] = names[event].split(' ');
        const D = file ? (await import(`${web}/${file}`))[name] : (await import(web + '/big-data.js')).BIG[event].D, asked = [], el = new El('host');
        el.isConnected = true; el.querySelectorAll = () => []; S[`${event}Ids`] = null;
        const sets = [...new Set(D.cases.map(x => x.set))].map(x => [x, x]);
        await algDrill(el, { event, data: D, sets, pic: () => '', player() {}, algHtml: x => { asked.push(x); return 'R'; }, view: () => '', start: '', task: () => '', open: id => asked.push(id) });
        for (let i = 0; i < 40; i++) { await wait(1); if (el.innerHTML.includes('data-open')) { el.querySelector('[data-open]').onclick(); el.querySelector('[data-skip]').onclick(); el.innerHTML = ''; } }
        const ids = asked.filter(x => typeof x === 'string'); out[event] = [ids.slice(0, 30), plan.slice(0, 30), ids.length];
      }
      console.log(JSON.stringify(out)); process.exit(0)""", None)
    for event, (asked, plan, n) in got.items():
        assert n >= 10 and asked == plan[:len(asked)], (event, n, asked[:6], plan[:6])


def test_a_new_case_skipped_after_trying_it_does_not_return_at_once():
    got = node(PAGE + RANDOM + """const d = make(5); await d.run();
      for (let i = 0; i < 16; i++) { await wait(8); d.el.querySelector('[data-try]').onclick(press); d.el.querySelector('[data-skip]').onclick(press); }
      await wait(8); console.log(JSON.stringify(d.asked)); process.exit(0)""", None)
    assert sorted(got[:5]) == list("ABCDE") and got[5:10] == got[10:15] == got[:5], got


def test_practice_of_blindfolded_and_fewest_moves_keeps_the_order_you_gave_your_plan():
    got = node("""await import(web + '/../tests/page_stub.mjs'); process.removeAllListeners('unhandledRejection'); process.on('unhandledRejection', () => {});
      globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) });
      const { store } = await import(web + '/store.js'), { inYourOrder } = await import(web + '/event-plan.js'), all = ['a', 'b', 'c', 'd'].map(id => ({ id })), now = () => inYourOrder('fmcPlan', all).map(s => s.id).join('');
      const out = [now()]; store.setItem('fmcPlan', 'c,a,gone'); out.push(now()); console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert got == ["abcd", "cabd"]
    for file, key in (("bld-algs.js", "bldPlan"), ("fmc-practice.js", "fmcPlan")):
        assert f"inYourOrder('{key}', stages())" in (ROOT / "web" / file).read_text(encoding="utf-8")
        assert f"key: '{key}'" in (ROOT / "web" / file.replace("algs", "plan").replace("practice", "plan")).read_text(encoding="utf-8")


def test_a_set_of_blindfolded_or_fewest_moves_cases_goes_on_to_new_ones():
    """Two cases begun used to come back for ever, and a single due case was passed over."""
    due, seen, twice, one = node("""const { comesNext } = await import(web + '/case-choice.js');
      const list = ['a', 'b', 'c', 'd'].map(id => ({ id })), st = { a: 'learning', b: 'comfortable' }, status = id => st[id] || 'unseen', order = ['d', 'c'], seen = new Set(); let last = null, twice = 0;
      for (let i = 0; i < 300; i++) { const c = comesNext(list, { due: () => false, status, last, order }); twice += c === last; last = c; seen.add(c.id); }
      console.log(JSON.stringify([comesNext(list, { due: id => id === 'b', status, order }).id, [...seen].sort(), twice, comesNext([list[0]], { due: () => true, status, last: list[0] }).id])); process.exit(0)""", None)
    assert due == "b" and seen == ["a", "b", "c", "d"] and twice == 0 and one == "a"


def test_a_case_named_wrongly_comes_back_after_three_others():
    got = node(PAGE + """const { nameDrill } = await import(web + '/event-drill.js'), asked = [], press = { currentTarget: new El('b') };
      const list = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(id => ({ ...c, id, name: id })), el = new El('host'), says = list.map(x => { const b = new El('say'); b.dataset.say = x.id; return b; });
      el.isConnected = true; el.querySelectorAll = () => []; const find = el.querySelector.bind(el); el.querySelector = s => { const x = find(s); if (s === '[data-ans]') x.querySelectorAll = () => says; return x; };
      nameDrill(el, { event: 'x', data: { active: () => ({}) }, algHtml: () => '', pic: () => '', home: 'x', views: [['x']], open() {}, player: (_, o) => { asked.push(o.case.id); return {}; }, quiz: { groups: () => [['g', 'G', list]], turned: () => '', ask: 'Which?' } });
      for (let i = 0; i < 12; i++) { const at = asked.at(-1), miss = i === 0 || i === 4; (miss ? says.find(b => b.dataset.say !== at) : says.find(b => b.dataset.say === at)).onclick(press); el.querySelector('[data-next]').onclick(press); }
      console.log(JSON.stringify(asked)); process.exit(0)""", None)
    assert len(got) == 13 and got[4] == got[0] == got[8], got


def test_what_you_missed_comes_back_in_every_quiz():
    """Also in a pool so small that there are not three others, and only once when it is right then."""
    got, small, one = node("""const { comeback } = await import(web + '/case-choice.js');
      const run = (n, miss, m) => { const t = comeback(), list = [...Array(n).keys()], out = []; let x = null; for (let i = 0; i < m; i++) { x = t.next(list, x); out.push(x); t.judged(x, !miss(i)); } return out; };
      console.log(JSON.stringify([Array.from({ length: 50 }, () => run(30, i => i < 2, 12)), Array.from({ length: 50 }, () => run(3, () => true, 20)), run(1, () => true, 3)])); process.exit(0)""", None)
    assert all(r[4] == r[0] and r[5] == r[1] for r in got)
    assert all(a != b for r in small for a, b in zip(r, r[1:])) and all(set(r) == {0, 1, 2} for r in small) and one == [0, 0, 0]
