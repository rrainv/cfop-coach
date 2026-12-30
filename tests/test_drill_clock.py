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
