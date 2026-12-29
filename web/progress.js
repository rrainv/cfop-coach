// The last seven days in plain numbers, and every case at a glance.
import { esc, S, stateOf } from './core.js';
import { activeAlg, diagram } from './cases.js';
import { keyName } from './picker.js';
import { switchTab } from './app.js';

export const EVENT = { oh: { name: 'One-handed', tab: 'oh', page: 'practice:alg', ids: 'ohIds' }, two: { name: '2x2', tab: 'two', page: 'practice:alg', ids: 'twoIds' }, four: { name: '4x4', tab: 'four', page: 'practice:alg', ids: 'fourIds' }, five: { name: '5x5', tab: 'five', page: 'practice:alg', ids: 'fiveIds' }, six: { name: '6x6', tab: 'six', page: 'practice:alg', ids: 'sixIds' }, seven: { name: '7x7', tab: 'seven', page: 'practice:alg', ids: 'sevenIds' }, pyra: { name: 'Pyraminx', tab: 'pyra', page: 'practice:alg', ids: 'pyraIds' }, skewb: { name: 'Skewb', tab: 'skewb', page: 'practice:alg', ids: 'skewbIds' }, mega: { name: 'Megaminx', tab: 'mega', page: 'practice:alg', ids: 'megaIds' }, sq: { name: 'Square-1', tab: 'sq', page: 'practice:alg', ids: 'sqIds' }, fto: { name: 'FTO', tab: 'fto', page: 'practice:alg', ids: 'ftoIds' }, bigbld: { name: '4x4 and 5x5 blindfolded', tab: 'fivebld', page: 'drill', ids: 'fivebldIds' }, bld: { name: 'Blindfolded', tab: 'bld', page: 'algs', ids: 'bldIds' }, fmc: { name: 'Fewest moves', tab: 'fmc', page: 'practice', ids: 'fmcIds' } };
/** Where the chosen cases of an event are repeated. Of big blindfolded only the 5x5 has t-centres and only the 4x4 the corner parity alg. */
export const placeOf = (event, ids) => event === 'bigbld' && ids.includes('cpar-4') && !ids.some(i => i.startsWith('t-')) ? { ...EVENT.bigbld, tab: 'fourbld', ids: 'fourbldIds' } : EVENT[event];
const AT_ONCE = 10;
/** The events with a library of their own, on Today: only those where something waits or is being learned. */
export function eventsToday(list) {
  const rows = list.filter(e => e.due.length || e.learning); if (!rows.length) return '';
  return `<h3>Your other events</h3>${rows.map(e => `<div class="session-item"><b>${EVENT[e.event].name}</b><span class="muted">${[e.due.length && `${count(e.due.length, 'case', 'cases')} to repeat`, e.learning && `${e.learning} being learned`].filter(Boolean).join(', ')}</span><div class="grow"></div>
    ${e.due.length ? `<button class="sm" data-repeat="${e.event}">${e.due.length > AT_ONCE ? `Repeat ${AT_ONCE} of them` : e.due.length === 1 ? 'Repeat it' : 'Repeat them'}</button>` : ''}<button class="ghost sm" data-eplan="${e.event}">Study plan</button></div>`).join('')}`;
}
export function wireEvents(root, list) {
  const at = b => list.find(e => e.event === (b.dataset.repeat || b.dataset.eplan));
  root.querySelectorAll('[data-repeat]').forEach(b => { b.onclick = () => { const e = at(b), ids = e.due.slice(0, AT_ONCE), v = placeOf(e.event, ids); S[v.ids] = ids; switchTab(v.tab, v.page); }; });
  root.querySelectorAll('[data-eplan]').forEach(b => { b.onclick = () => switchTab(EVENT[at(b).event].tab, 'plan'); });
}
/** The same events as a table, for Statistics. */
export const eventsTable = list => list.some(e => e.known || e.learning || e.reviews) ? `<h3>Your other events</h3><div class="tablebox"><table class="table"><tr><th>Event</th><th>Known</th><th>Being learned</th><th>To repeat</th><th>Reviews in 7 days</th></tr>${list.map(e => `<tr><td>${EVENT[e.event].name}</td><td>${e.known}</td><td>${e.learning}</td><td>${e.due.length}</td><td>${e.reviews}</td></tr>`).join('')}</table></div>` : '';
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const list = keys => keys.map(k => `<span class="ref" tabindex="0" data-ref="${esc(k.split(':')[0].toUpperCase() + ':' + k.split(':')[1])}">${esc(keyName(k))}</span>`).join(' ');
export function weekHtml(w) {
  if (!w.days) return '<h3>The last 7 days</h3><p class="muted">Nothing logged. Your cases are where you left them.</p>';
  const lines = [`You practised on ${count(w.days, 'day', 'days')} and did ${count(w.reviews, 'review', 'reviews')}.`];
  if (w.learned.length) lines.push(`Learned: ${list(w.learned)}`);
  if (Object.keys(w.elsewhere || {}).length) lines.push(`${w.learned.length ? 'Also learned' : 'Learned'}: ${Object.entries(w.elsewhere).map(([e, n]) => `${count(n, 'case', 'cases')} of ${EVENT[e].name}`).join(', ')}.`);
  if (w.slipped.length) lines.push(`Missed at least once: ${list(w.slipped)}`);
  if (w.solve) { const d = w.solve.before - w.solve.now; lines.push(`Solves average ${w.solve.now.toFixed(2)} s, ${Math.abs(d) < .05 ? 'the same as' : `${Math.abs(d).toFixed(2)} s ${d > 0 ? 'faster' : 'slower'} than`} the four weeks before.`); }
  return `<h3>The last 7 days</h3>${lines.map(l => `<p>${l}</p>`).join('')}`;
}
export function mapHtml() {
  const block = puzzle => `<div class="map" aria-label="${puzzle.toUpperCase()} cases">${S.data.stages[puzzle].map(c => { const s = stateOf(puzzle, c.id).status;
    return `<button data-case="${puzzle}:${esc(c.id)}" data-s="${s}" title="${esc(keyName(`${puzzle}:${c.id}`))}: ${s}">${diagram(puzzle, c, activeAlg(puzzle, c), 38, 'top')}${esc(c.id)}</button>`; }).join('')}</div>`;
  return `<h3>All cases</h3><p class="legend muted"><span><span class="dot st-comfortable"></span>known</span><span><span class="dot st-learning"></span>being learned</span><span><span class="dot"></span>not started</span></p>${block('oll')}${block('pll')}`;
}
