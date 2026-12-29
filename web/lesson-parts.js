// What the lessons of every event have in common: numbered steps in the text, "Now do it" with the exercise that belongs to
// the lesson, "It does not look like the picture?", and the tick "I can do this". The words are in the *-text.js files:
//   text:  each entry is a paragraph, or a list of strings, which becomes numbered steps, or { table: [[head...], [row...]] }
//   doit:  [[page, words on the button, one sentence on what to do], ...]; the page is what go() of that event takes
//   slips: what usually went wrong, a sentence or two each, the way back first
import { esc } from './core.js';
import { store } from './store.js';

const cells = (row, tag) => `<tr>${row.map(x => `<${tag}>${esc(x)}</${tag}>`).join('')}</tr>`;
const entry = p => Array.isArray(p) ? `<ol class="lsteps">${p.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`
  : p.table ? `<div class="tablebox"><table class="table">${cells(p.table[0], 'th')}${p.table.slice(1).map(r => cells(r, 'td')).join('')}</table></div>` : `<p>${esc(p)}</p>`;
export const textHtml = text => text.map(entry).join('');
/** The words of a lesson as one list of strings, for tests and for changes that go over every sentence. */
export const mapText = (text, f) => text.map(p => Array.isArray(p) ? p.map(f) : p.table ? { table: p.table.map(r => r.map(f)) } : f(p));

export const partsHtml = l => `${l.slips ? `<section class="gstep"><h2>It does not look like the picture?</h2>${l.slips.map(s => `<p>${esc(s)}</p>`).join('')}</section>` : ''}
  ${l.doit ? `<section class="gstep"><h2>Now do it</h2>${l.doit.map(([to, words, what]) => `<p>${esc(what)}</p><p><button data-go="${esc(to)}">${esc(words)}</button></p>`).join('')}</section>` : ''}`;

const read = event => (store.getItem(`${event}LessonsDone`) || '').split(',').filter(Boolean);
export const isDone = (event, id) => read(event).includes(id);
export function setDone(event, id, on) {
  const rest = read(event).filter(x => x !== id), now = on ? [...rest, id] : rest;
  now.length ? store.setItem(`${event}LessonsDone`, now.join(',')) : store.removeItem(`${event}LessonsDone`);
}
export const doneBox = (event, id) => `<label><input type="checkbox" data-did="${esc(`${event}:${id}`)}" ${isDone(event, id) ? 'checked' : ''}> I can do this</label>`;
document.addEventListener('change', e => { const x = e.target.dataset?.did?.split(':'); if (x) setDone(x[0], x[1], e.target.checked); });
