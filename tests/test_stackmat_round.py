"""web/round.js with a Stackmat: the attempt gets the time of the mat, once, and only during an attempt."""
import pytest

from tests.test_player import node

RUN = """
await import(web + '/../tests/page_stub.mjs');
globalThis.fetch = (u, o) => o?.method === 'POST' ? Promise.resolve(new Response('{}', { headers: { 'content-type': 'application/json' } })) : new Promise(() => {});      // the rest of the app stays quiet
const { mountRound } = await import(web + '/round.js'), { El } = await import(web + '/../tests/page_stub.mjs'), { store } = await import(web + '/store.js');
const w = ms => new Promise(r => setTimeout(r, ms)); let alive = true;
const live = () => JSON.parse(store.getItem('roundLive'));
const mount = (event = '3x3', limit = 600000) => { store.setItem('roundLive', JSON.stringify({ id: 'a', event, limit, wait: 0, cutoff: null, scrambles: ['R', 'U', 'F', 'L', 'D'], results: [], phase: 'scramble', until: 0 }));
  const root = new El('root'), m = mountRound(root); m.root = root; m.mat().alive = () => alive; return m; };
const see = (m, ...lines) => lines.forEach(l => m.mat().see({ state: l[0], ms: +l.slice(1) }));
const clock = m => m.root.querySelector('#rClock').ls, press = m => clock(m).pointerdown[0]({ preventDefault() {} }), let_go = m => clock(m).pointerup[0]({});
const out = () => { const r = live(); return [r.phase, r.pending && (r.pending.time > 1000 ? r.pending.time : 'short'), r.pending?.over ?? null, r.pending?.insp ?? null]; };
"""
CASES = {
    "after inspection": ("const m = mount(); press(m); see(m, 'I0', 'A0', ' 100', ' 200', 'S9876', 'I9876');", ["pending", 9870, False, ""]),
    "blindfolded, no inspection": ("const m = mount('3bld'); see(m, 'I0', ' 100', 'S65430');", ["pending", 65430, False, ""]),
    "Space does not end it": ("const m = mount(); press(m); see(m, 'I0', ' 100'); press(m); see(m, ' 200', 'S9870');", ["pending", 9870, False, ""]),
    "cable out": ("const m = mount(); press(m); see(m, 'I0', ' 100'); alive = false; press(m); see(m, 'S9870');", ["pending", "short", False, ""]),
    "reset by accident": ("const m = mount(); press(m); see(m, 'I0', ' 100', 'I0'); press(m);", ["pending", "short", False, ""]),
    "over the limit": ("const m = mount('3x3', 9000); press(m); see(m, 'I0', ' 100', 'S9870');", ["pending", 9000, True, ""]),
    "already running": ("const m = mount(); press(m); see(m, ' 5000', ' 5100', 'S9870');", ["attempt", None, None, None]),
}


@pytest.mark.parametrize("name", CASES)
def test_an_attempt_gets_the_time_of_the_mat(name):
    code, want = CASES[name]
    assert node(f"{RUN}{code} await w(20); console.log(JSON.stringify(out())); process.exit(0)", None) == want


def test_a_run_between_attempts_is_not_the_next_one():
    """A solve started on the penalty page goes on while the next attempt is shown."""
    got = node(RUN + """const m = mount(); press(m); see(m, 'I0', ' 100', 'S9870'); see(m, 'I0', ' 100'); await m.root.querySelector('#rOk').onclick(); await w(20);
      m.root.querySelector('#rShow').onclick(); const phase = live().phase; see(m, ' 300', ' 400', 'S5000'); const after = out(), n = live().results.length; see(m, 'I0', ' 100', 'S7000');
      console.log(JSON.stringify([phase, after, n, out()])); process.exit(0)""", None)
    assert got == ["scramble", ["scramble", None, None, None], 1, ["pending", 7000, False, ""]]
