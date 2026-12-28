// The 2x2 study plan: stages from the first solve to EG-2. What you know decides where you are in it.
import { $, esc, S, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './two-text.js';
import { openTwo } from './two-lib.js';
import { S2, twoData, twoState, known, isDue, activeFor, algHtml, picOf, fullName, setName } from './two-data.js';
import { planOf } from './event-plan.js';

const ORDER = { cll: ['sune', 'antisune', 'h', 'l', 't', 'u', 'pi'], eg1: ['sune', 'antisune', 'u', 'pi', 'h', 'l', 't'], eg2: ['h', 't', 'antisune', 'sune', 'l', 'pi', 'u'] };
function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: S2.cases.filter(fn).map(c => c.id) });
  return [of('tops', 'Ortega: the top', 'Seven algs that finish the side across from your first one.', c => c.kind === 'top', 'tops'),
    of('bars', 'Ortega: both layers', 'Five cases, and every cube is solved in three steps.', c => c.kind === 'bars', 'reading'),
    ...Object.entries(ORDER).flatMap(([set, shapes]) => shapes.map(s => of(`${set}-${s}`, `${setName(set)}: ${S2.by[s].name}`, set === 'cll' ? 'With the first layer solved.' : set === 'eg1' ? 'With a bar at the bottom.' : 'With no bar at the bottom.', c => c.set === set && c.shape === s, set === 'cll' ? 'cll' : 'eg')))];
}
const plan = planOf({ event: 'two', title: '2x2 study plan', key: 'twoPlan', stages, state: twoState, due: isDue, known, name: i => fullName(S2.by[i]), touched: () => Object.keys(S2.states).length > 0,
  row: i => { const c = S2.by[i]; return `${picOf(c, 40, '3d')}<b>${esc(c.name)}</b><span class="body">${algHtml(activeFor(c))}</span>`; },
  open: (id, redraw) => { S2.redraw = redraw; openTwo(id); }, practise: ids => { S.twoIds = ids; switchTab('two', 'practice:alg'); },
  first: { title: 'Your first solve', count: LESSONS.filter(l => l.level === 'Your first solve').length, about: 'Three small steps, and algs you may know from the 3x3.', lesson: 'cube' } });
export async function renderPlan2() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('2x2 study plan')}</div>`;
  await twoData(); if (gen === S.gen) plan.render();
}
