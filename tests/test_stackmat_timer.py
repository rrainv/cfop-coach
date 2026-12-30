"""web/timer.js with a Stackmat: what is saved when mat and keyboard, dialogs and lost cables come together."""
import pytest

from tests.test_player import node

RUN = """
await import(web + '/../tests/page_stub.mjs');
const saved = []; let slow = 0;
globalThis.fetch = async (u, o) => { u = String(u); if (o?.method === 'POST' && u.endsWith('/api/solves')) { if (slow) await new Promise(r => setTimeout(r, slow)); saved.push(JSON.parse(o.body)); }
  return new Response(JSON.stringify(o?.method === 'POST' ? { id: saved.length } : { solves: [], stats: { count: 0 } }), { headers: { 'content-type': 'application/json' } }); };
const { mountTimer } = await import(web + '/timer.js'), { El } = await import(web + '/../tests/page_stub.mjs');
const w = ms => new Promise(r => setTimeout(r, ms)); let n = 0, alive = true;
const mount = (more = {}) => { const root = new El('root'), m = mountTimer(root, { event: '3x3', scramble: async () => ({ scramble: `S${++n}`, extra: {} }), ...more }); m.timer.mat.alive = () => alive; m.root = root; m.root.querySelector('#tInsp').checked = false; return m; };
const see = (m, ...lines) => lines.forEach(l => m.timer.mat.see({ state: l[0], ms: +l.slice(1) }));
const space = async (m, hold) => { m.timer.press(); if (hold) { await w(30); m.root.querySelector('#tClock').ls.pointerup[0](); } };
const out = () => saved.map(s => [s.scramble, s.time_ms > 1000 ? s.time_ms : 'short', s.splits.length]);
"""
CASES = {
    "plain": ("const m = mount(); await w(20); see(m, 'I0', 'A0', ' 100', ' 200', 'S9870', 'S9870', 'I9870', 'I0'); await w(40);", [["S1", 9870, 0]]),
    "opened in the middle of a run": ("const m = mount(); await w(20); see(m, ' 9000', ' 9100', ' 9200', 'S9870', 'I9870'); await w(40);", []),
    "a misread line after the stop": ("const m = mount(); await w(20); see(m, 'I0', ' 100', 'S9870', 'I9870'); await w(40); see(m, 'I9960', 'I9870', 'I9870'); await w(40);", [["S1", 9870, 0]]),
    "keyboard and mat together": ("const m = mount({ hold: 1 }); await w(20); see(m, 'I0'); await space(m, true); see(m, ' 100', ' 200'); await space(m); await w(40); see(m, ' 300', 'S9870', 'I9870'); await w(40);", [["S1", "short", 0]]),
    "Space while the mat runs": ("const m = mount(); await w(20); see(m, 'I0', ' 100'); await space(m); see(m, ' 200', 'S9870'); await w(40);", [["S1", 9870, 0]]),
    "cable out, stopped by hand, cable in during the next": ("const m = mount({ hold: 1 }); await w(20); see(m, 'I0', ' 100'); alive = false; await space(m); await w(40); await space(m, true); alive = true; see(m, 'S9870', 'S9870'); await w(20); await space(m); await w(40);", [["S1", "short", 0], ["S2", "short", 0]]),
    "stopped by hand, then a reset during the next": ("const m = mount({ hold: 1 }); await w(20); see(m, 'I0', ' 100'); alive = false; await space(m); await w(40); await space(m, true); see(m, 'I0'); await w(20); await space(m); await w(40);", [["S1", "short", 0], ["S2", "short", 0]]),
    "memo pressed, the mat stops": ("const m = mount({ event: '3bld', steps: { names: ['Memo', 'Execution'] } }); await w(20); see(m, 'I0', ' 100'); await space(m); see(m, 'S9870'); await w(40);", [["S1", 9870, 2]]),
    "memo not pressed": ("const m = mount({ event: '3bld', steps: { names: ['Memo', 'Execution'] } }); await w(20); see(m, 'I0', ' 100', 'S9870'); await w(40);", [["S1", 9870, 0]]),
    "memo and one press too many": ("const m = mount({ event: '3bld', steps: { names: ['Memo', 'Execution'] } }); await w(20); see(m, 'I0', ' 100'); await space(m); await space(m); see(m, 'S9870'); await w(40);", [["S1", 9870, 2]]),
    "a timer that always sends S": ("const m = mount(); await w(20); see(m, 'S0', 'S100', 'S200', 'S9870', 'S9870'); await w(40);", [["S1", 9870, 0]]),
    "reset in the middle": ("const m = mount(); await w(20); see(m, 'I0', ' 100', 'I0'); await w(20); see(m, ' 100', 'S8000'); await w(40);", [["S1", 8000, 0]]),
}


@pytest.mark.parametrize("name", CASES)
def test_each_solve_is_saved_once_and_right(name):
    code, want = CASES[name]
    assert node(f"{RUN}{code} console.log(JSON.stringify(out())); process.exit(0)", None) == want


def test_a_solve_that_could_not_be_saved_is_named():
    """The whole second solve falls into the time in which the first one is still being saved."""
    got = node(RUN + "slow = 60; const m = mount(); await w(20); see(m, 'I0', ' 100', 'S9870'); see(m, 'I0', ' 100', 'S1500'); const said = m.root.querySelector('#tMissed').innerHTML; await w(150); console.log(JSON.stringify([out(), said, m.root.querySelector('#tMissed').innerHTML])); process.exit(0)", None)
    assert got[0] == [["S1", 9870, 0]] and "1.50" in got[1] and "not saved" in got[1] and "1.50" in got[2]
