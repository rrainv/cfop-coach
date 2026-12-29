// The Skewb study plan: the corners, the centres, and then both in one alg, sorted by what the centres do.
import { $, esc, S, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './skewb-text.js';
import { openSkewb } from './skewb-lib.js';
import { SK, algHtml, picOf } from './skewb-data.js';
import { planOf } from './event-plan.js';

const CENTRES = c => c.group.replace(/^(Pi|Peanut) \+ /, '').replace(/ and Pure Peanut$/, '');
function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: SK.cases.filter(fn).sort((a, b) => b.odds - a.odds).map(c => c.id) });
  const all = [...new Set(SK.cases.filter(c => c.set === 'all').map(CENTRES))];
  return [of('corners', 'The corners', 'Two cases, built from the two triggers.', c => c.set === 'corners', 'two'),
    of('l4c', 'Centres: the bottom one is right', 'L4C. Eight cases, more than half of what comes up.', c => c.set === 'centres' && c.group === 'L4C', 'centres'),
    of('l5c', 'Centres: all five are wrong', 'L5C. The other six cases.', c => c.set === 'centres' && c.group === 'L5C', 'centres'),
    ...all.map(g => of(g.toLowerCase().replace(/[^a-z]+/g, '-'), g === 'Without a listed alg' ? 'All at once: the last few' : `All at once: ${g.replace(/ Conjugates$/, ', other ways')}`, g === 'Without a listed alg' ? 'Cases for which only this app has algs so far.' : 'Its cases with Pi corners and with Peanut corners.', c => c.set === 'all' && CENTRES(c) === g, 'all')),
    of('twist', 'A twisted corner in the layer', 'Extra sets for after the rest: first the corners alone, then one alg for the short cases.', c => c.set.startsWith('twist'), 'twisted')];
}
const plan = planOf({ event: 'skewb', title: 'Skewb study plan', key: 'skewbPlan', stages, state: SK.state, due: SK.due, known: SK.known, name: i => SK.by[i].name, touched: () => Object.keys(SK.states).length > 0,
  row: i => { const c = SK.by[i]; return `${picOf(c, 48)}<b>${esc(c.name)}</b><span class="body">${algHtml(SK.active(c))}</span>`; },
  open: (id, redraw) => { SK.redraw = redraw; openSkewb(id); }, practise: ids => { S.skewbIds = ids; switchTab('skewb', 'practice:alg'); },
  first: { title: 'Your first solve', count: LESSONS.filter(l => l.level === 'Your first solve').length, about: 'One layer without algs, and one short trigger for all the rest.', lesson: 'pieces' } });
export async function renderSkewbPlan() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Skewb study plan')}</div>`;
  await SK.load(); if (gen === S.gen) plan.render();
}
