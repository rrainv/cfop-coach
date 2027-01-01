// What the lessons of every event have in common: numbered steps in the text, "Now do it" with the exercise that belongs to
// the lesson, "It does not look like the picture?", and the tick "I can do this". The words are in the *-text.js files:
//   text:  each entry is a paragraph, or a list of strings, which becomes numbered steps, or { table: [[head...], [row...]] }
//   doit:  [[page, words on the button, one sentence on what to do], ...]; the page is what go() of that event takes
//   slips: what usually went wrong, a sentence or two each, the way back first; slipsName: another heading for them
// A table inside a list of strings belongs to the step before it.
import { esc } from './core.js';
import { store } from './store.js';
import { english } from './lang.js';

const cells = (row, tag) => `<tr>${row.map(x => `<${tag}>${esc(x)}</${tag}>`).join('')}</tr>`;
const tableHtml = t => `<div class="tablebox"><table class="table">${cells(t[0], 'th')}${t.slice(1).map(r => cells(r, 'td')).join('')}</table></div>`;
const entry = p => Array.isArray(p) ? `<ol class="lsteps">${p.map((s, i) => s.table ? '' : `<li>${esc(s)}${p[i + 1]?.table ? tableHtml(p[i + 1].table) : ''}</li>`).join('')}</ol>`
  : p.table ? tableHtml(p.table) : `<p>${esc(p)}</p>`;
export const textHtml = text => text.map(entry).join('');
const DOIT = 'Now do it', slipsHead = l => l.slipsName || (l.cases || l.list ? 'It does not look like the picture?' : 'What often goes wrong');
const holds = l => [...(l.cases || []).map(c => c.t), ...(l.slips ? [slipsHead(l)] : []), ...(l.doit ? [DOIT] : [])];
const jumps = parts => `<b>On this page</b>${parts.map(t => `<button class="ghost" data-jump="${esc(t)}">${esc(t)}</button>`).join('')}`;
export const jumpsHtml = l => holds(l).length > 2 ? `<nav class="lnav across" aria-label="On this page">${jumps(holds(l))}</nav>` : '';
/** The top of a lesson: its text, and next to it what the page holds, to jump to. */
export function introHtml(l) {
  const parts = holds(l);
  const brief = l.text.length < 2 && !Array.isArray(l.text[0]) && !l.text[0]?.table;            // one sentence beside a long list would leave a hole
  return `<div class="ltop${parts.length > 1 ? '' : ' alone'}${brief ? ' brief' : ''}"><div class="ltext">${textHtml(l.text)}</div>${parts.length > 1 ? `<nav class="lnav" aria-label="On this page">${jumps(parts)}</nav>` : ''}</div>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest?.('[data-jump]')?.dataset.jump; if (!t) return;
  const h = [...document.querySelectorAll('#view .gstep h2')].find(x => english(x) === t); if (!h) return;
  if (h.closest('[data-own-steps][hidden]')) document.querySelector('#view [data-way="steps"]')?.click();             // the step is part of Step by step
  h.tabIndex = -1; h.focus({ preventScroll: true }); h.closest('.gstep').scrollIntoView({ block: 'start' });
});
/** The words of a lesson as one list of strings, for tests and for changes that go over every sentence. */
export const mapText = (text, f) => text.map(p => Array.isArray(p) ? mapText(p, f) : p.table ? { table: p.table.map(r => r.map(f)) } : f(p));

export const partsHtml = l => `${l.slips ? `<section class="gstep slips"><h2>${esc(slipsHead(l))}</h2>${l.slips.map(s => `<p>${esc(s)}</p>`).join('')}</section>` : ''}
  ${l.doit ? `<section class="gstep todo"><h2>${DOIT}</h2><div class="doits">${l.doit.map(([to, words, what]) => `<button class="doit" data-go="${esc(to)}"><b>${esc(words)}</b><span>${esc(what)}</span></button>`).join('')}</div></section>` : ''}`;

const keyOf = event => event === '333' ? 'routeDone' : `${event}LessonsDone`;          // the 3x3 had its ticks before the others
const read = event => (store.getItem(keyOf(event)) || '').split(',').filter(Boolean);
export const isDone = (event, id) => read(event).includes(id);
export function setDone(event, id, on) {
  const rest = read(event).filter(x => x !== id), now = on ? [...rest, id] : rest;
  now.length ? store.setItem(keyOf(event), now.join(',')) : store.removeItem(keyOf(event));
}
export const doneBox = (event, id) => `<label><input type="checkbox" data-did="${esc(`${event}:${id}`)}" ${isDone(event, id) ? 'checked' : ''}> I can do this</label><button class="ghost" data-printlesson>Print</button>`;
document.addEventListener('change', e => { const x = e.target.dataset?.did?.split(':'); if (x) setDone(x[0], x[1], e.target.checked); });
