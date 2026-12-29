// The notes of coach-notes.js on the page. Nothing starts and nothing changes until you press a button.
import { esc, api, S } from './core.js';
import { activeAlg } from './cases.js';
import { store } from './store.js';
import { notes, sessionPlan } from './coach-notes.js';
import { startLookalikes } from './lookalikes.js';
import { startSpeedRound } from './speed-round.js';
import { openCase } from './modal.js';
import { switchTab } from './app.js';

const or = (p, other) => p.catch(() => other);

async function gather() {
  const session = encodeURIComponent(S.timerSession?.['3x3'] || 'main');
  const [steps, series, states, confusions, rounds] = await Promise.all([
    or(api(`/api/solves/steps?event=3x3&session=${session}`), null), or(api(`/api/solves/series?event=3x3&session=${session}`), null),
    or(api('/api/state'), {}), or(api('/api/confusions'), []), or(api('/api/rounds?kind=speed'), [])]);
  const moves = {};
  for (const c of ['oll', 'pll'].flatMap(stage => (S.data?.stages[stage] || []).map(c => ({ stage, c })))) {
    try { moves[`${c.stage}:${c.c.id}`] = activeAlg(c.stage, c.c).alg.split(/\s+/).filter(Boolean).length; } catch { /* no alg, no comparison */ }
  }
  // the same three days as REST in app/suggest.py
  const rested = rounds.filter(r => Date.now() - new Date(r.ts) < 3 * 864e5).map(r => `${r.stage}:${r.ids[0]}`);
  return { rested, steps, times: (series?.times || []).filter(t => t != null), states, confusions, moves };
}

async function go(a) {
  if (a.type === 'open') return openCase(a.stage, a.case_id);
  if (a.type === 'speed') return startSpeedRound(a.stage, a.case_id, ['Back to Today', () => switchTab('session')]);
  if (a.type === 'timer') return switchTab('timer', '3x3');
  if (a.type === 'pair') return startLookalikes(a.stage, [a.case_id, a.other], `${a.stage.toUpperCase()} ${a.case_id} and ${a.other}`, ['Back to Today', () => switchTab('session')]);
  if (a.type === 'look') {
    const set = (await api('/api/lookalikes')).find(s => s.stage === a.stage && s.ids.includes(a.case_id));
    return set ? startLookalikes(a.stage, set.ids, set.name, ['Back to Today', () => switchTab('session')]) : openCase(a.stage, a.case_id);
  }
  if (a.to === 'ahead') { store.setItem('f2lMode', 'ahead'); return switchTab('f2l'); }
  switchTab(a.to);
}

/** Fills `host`. It stays empty when there is too little data to say anything. */
export async function mountCoachNotes(host) {
  const gen = S.gen, list = notes(await gather());
  if (gen !== S.gen || !host.isConnected || !list.length) return;
  const plan = sessionPlan(list);
  host.innerHTML = `<h3>What your numbers show</h3>${list.map((n, i) => `<div class="panel" style="margin-bottom:8px"><b>${esc(n.title)}</b>
    <p class="muted">${esc(n.why)}</p><p>${esc(n.todo)}</p><p class="muted">${esc(n.check)}</p><p class="row"><button class="sm" data-note="${i}">${esc(n.action.button)}</button></p></div>`).join('')}
    <details><summary class="muted">One session from this, about ${plan.minutes} minutes</summary><ol>${plan.parts.map(p => `<li>${esc(p.what)}, ${p.minutes} minutes</li>`).join('')}</ol></details>`;
  host.querySelectorAll('[data-note]').forEach(b => b.onclick = () => go(list[+b.dataset.note].action));
}
