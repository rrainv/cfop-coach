// Where you start in each event. Your answer picks the lesson that comes next; for the 2x2 it also marks what you know.
import { esc, post, toast } from './core.js';
import { store } from './store.js';

// [id, what you say, what follows, the lesson that comes next, 2x2 sets marked as known]
export const STARTS = {
  two: { name: '2x2', q: 'How far are you with the 2x2?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'cube', []],
    ['layers', 'I solve it layer by layer', 'You go on with Ortega, which needs 12 cases.', 'face', []],
    ['ortega', 'I use Ortega', 'Its 12 cases are marked as known, and CLL comes next.', 'cll', ['ortega']],
    ['cll', 'I know CLL', 'Ortega and CLL are marked as known, and EG-1 comes next.', 'eg', ['ortega', 'cll']],
    ['eg1', 'I know CLL and EG-1', 'All of them are marked as known, and EG-2 comes next.', 'eg', ['ortega', 'cll', 'eg1']]] },
  bld: { name: 'Blindfolded', q: 'How far are you with blindfolded solving?', levels: [
    ['new', 'I have never tried it', 'You start with the first lesson.', 'swap', []],
    ['trace', 'I can trace a cube, but not remember it', 'You go on with memorising.', 'words', []],
    ['op', 'I have solved a cube blindfolded', 'You go on with faster edges.', 'm2', []]] },
  fmc: { name: 'Fewest moves', q: 'How far are you with fewest moves?', levels: [
    ['new', 'I have never tried it', 'You start with the first lesson.', 'rules', []],
    ['some', 'I have done a few attempts', 'You go on with building blocks.', 'blocks', []],
    ['insert', 'I use insertions', 'You go on with the other direction of a scramble.', 'inverse', []]] },
};
export const startOf = event => store.getItem(`start:${event}`) || '';
const levelOf = event => STARTS[event].levels.find(l => l[0] === startOf(event));
/** The lesson to go on with: the first one you have not opened, counted from where you said you are. */
export function nextLesson(event, lessons, opened) {
  const from = Math.max(0, lessons.findIndex(l => l.id === levelOf(event)?.[3]));
  return lessons.slice(from).find(l => !opened(l.id));
}
export async function setStart(event, id) {
  const l = STARTS[event].levels.find(x => x[0] === id);
  if (l[4].length) {
    const { twoData, S2 } = await import('./two-data.js'); await twoData();
    S2.states = await post('/api/two/known', { ids: S2.cases.filter(c => l[4].includes(c.set)).map(c => c.id) });
  }
  store.setItem(`start:${event}`, id);
}
export const choicesHtml = event => `<div class="choices">${STARTS[event].levels.map(([id, t, then]) => `<button class="choice${startOf(event) === id ? ' on' : ''}" data-start-at="${id}"><b>${esc(t)}</b><span class="muted">${esc(then)}</span></button>`).join('')}</div>`;
/** One quiet line on a lesson list that opens the question. `done` redraws the page. */
export function mountStart(host, event, done) {
  const said = levelOf(event);
  host.innerHTML = `<details class="startat"><summary class="muted">${said ? `You said: ${esc(said[1])}. Change it` : 'Not new to this? Choose where you start'}</summary>${choicesHtml(event)}</details>`;
  host.onclick = async e => {
    const b = e.target.closest('[data-start-at]'); if (!b) return;
    e.stopPropagation(); host.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try { await setStart(event, b.dataset.startAt); } catch (err) { toast(`That did not work: ${err.message}`); }
    done();
  };
}
