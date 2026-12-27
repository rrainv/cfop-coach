// The last seven days in plain numbers, and every case at a glance.
import { esc, S, stateOf } from './core.js';
import { activeAlg, diagram } from './cases.js';
import { keyName } from './picker.js';

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const list = keys => keys.map(k => `<span class="ref" tabindex="0" data-ref="${esc(k.split(':')[0].toUpperCase() + ':' + k.split(':')[1])}">${esc(keyName(k))}</span>`).join(' ');
export function weekHtml(w) {
  if (!w.days) return '<h3>The last 7 days</h3><p class="muted">Nothing logged. Your cases are where you left them.</p>';
  const lines = [`You practised on ${count(w.days, 'day', 'days')} and did ${count(w.reviews, 'review', 'reviews')}.`];
  if (w.learned.length) lines.push(`Learned: ${list(w.learned)}`);
  if (w.slipped.length) lines.push(`Missed at least once: ${list(w.slipped)}`);
  if (w.solve) { const d = w.solve.before - w.solve.now; lines.push(`Solves average ${w.solve.now.toFixed(2)} s, ${Math.abs(d) < .05 ? 'the same as' : `${Math.abs(d).toFixed(2)} s ${d > 0 ? 'faster' : 'slower'} than`} the four weeks before.`); }
  return `<h3>The last 7 days</h3>${lines.map(l => `<p>${l}</p>`).join('')}`;
}
export function mapHtml() {
  const block = puzzle => `<div class="map" aria-label="${puzzle.toUpperCase()} cases">${S.data.stages[puzzle].map(c => { const s = stateOf(puzzle, c.id).status;
    return `<button data-case="${puzzle}:${esc(c.id)}" data-s="${s}" title="${esc(keyName(`${puzzle}:${c.id}`))}: ${s}">${diagram(puzzle, c, activeAlg(puzzle, c), 38, 'top')}${esc(c.id)}</button>`; }).join('')}</div>`;
  return `<h3>All cases</h3><p class="legend muted"><span><span class="dot st-comfortable"></span>known</span><span><span class="dot st-learning"></span>being learned</span><span><span class="dot"></span>not started</span></p>${block('oll')}${block('pll')}`;
}
