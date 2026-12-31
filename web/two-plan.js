// The 2x2 study plan: stages from the first solve to TCLL. What you know decides where you are in it.
import { $, esc, S, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './two-text.js';
import { openTwo } from './two-lib.js';
import { S2, algHtml, picOf, fullName, setName } from './two-data.js';
import { planOf } from './event-plan.js';

const ORDER = { cll: ['sune', 'antisune', 'h', 'l', 't', 'u', 'pi'], eg1: ['sune', 'antisune', 'u', 'pi', 'h', 'l', 't'], eg2: ['h', 't', 'antisune', 'sune', 'l', 'pi', 'u'] };
function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: S2.cases.filter(fn).map(c => c.id) });
  return [of('tops', 'Ortega: the top', 'Seven algs that finish the side across from your first one.', c => c.kind === 'top', 'tops'),
    of('bars', 'Ortega: both layers', 'Five cases, and every cube is solved in three steps.', c => c.kind === 'bars', 'reading'),
    ...Object.entries(ORDER).flatMap(([set, shapes]) => shapes.map(s => of(`${set}-${s}`, `${setName(set)}: ${S2.by[s].name}`, set === 'cll' ? 'With the first layer solved.' : set === 'eg1' ? 'With a bar at the bottom.' : 'With no bar at the bottom.', c => c.set === set && c.shape === s, set === 'cll' ? 'cll' : 'eg'))),
    of('leg1', 'LEG-1: the bar on the left', 'The cases of EG-1, without turning the cube first. 40 cases, for after EG-1.', c => c.set === 'leg1', 'eg'),
    ...['tcllp', 'tcllm'].map(set => of(set, setName(set), `With a corner of the first layer twisted so that its white faces ${set === 'tcllp' ? 'front' : 'right'}. 43 cases, for after EG.`, c => c.set === set, 'tcll'))];
}
const plan = planOf({ event: 'two', title: '2x2 study plan', key: 'twoPlan', stages, state: S2.state, due: S2.due, known: S2.known, name: i => fullName(S2.by[i]), touched: () => Object.keys(S2.states).length > 0,
  row: i => { const c = S2.by[i]; return `${picOf(c, 40, '3d')}<b>${esc(c.name)}</b><span class="body">${algHtml(S2.active(c))}</span>`; },
  open: (id, redraw) => { S2.redraw = redraw; openTwo(id); }, practise: ids => { S.twoIds = ids; switchTab('two', 'practice:alg'); },
  first: { title: 'Your first solve', count: LESSONS.filter(l => l.level === 'Your first solve').length, about: 'Three small steps, and algs you may know from the 3x3.', lesson: 'cube' } });
export async function renderPlan2() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('2x2 study plan')}</div>`;
  await S2.load(); if (gen === S.gen) plan.render();
}
