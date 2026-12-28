// The fewest moves study plan: insertions first, then edges, dominoes and half turns, the shortest cases of each before the long ones.
import { esc } from './core.js';
import { LESSONS } from './fmc-text.js';
import { drillFmc, openFmc } from './fmc-lib.js';
import { FM, fmcState, known, isDue, activeFor, fullName } from './fmc-data.js';
import { planOf } from './event-plan.js';
import { movesOf } from './fmc-show.js';

const START = LESSONS.filter(l => l.level === 'Start here').length;
export function stages() {
  const of = (id, name, about, lesson, fn) => ({ id, name, about, lesson, cases: FM.cases.filter(fn).map(c => c.id) }), n = c => c.marks && Object.keys(c.marks).length;
  const eo = (id, bad, from, to, name, about) => of(id, name, about, 'eo', c => c.set === 'eo' && bad.includes(n(c)) && c.moves >= from && c.moves <= to);
  return [
    of('corner8', 'Three corners in eight moves', 'The commutators you insert most. Know them in every place on the cube, not only here.', 'insertions', c => c.set === 'corner' && c.moves === 8),
    of('corner9', 'Three corners in nine or ten moves', 'One turn before and after an easier one. Often the extra turn cancels.', 'insertions', c => c.set === 'corner' && [9, 10].includes(c.moves)),
    eo('eo2', [2], 1, 9, 'Two bad edges', 'Bring one of them together with three good ones, then turn that side.'),
    eo('eo4', [4], 1, 4, 'Four bad edges, up to four moves', 'Bring all four to one side. Learn to see it, not to recite it.'),
    eo('eo6', [6], 1, 4, 'Six bad edges, up to four moves', 'Usually from six to four, and from four to none.'),
    of('dr3', 'Domino in up to three moves', 'The triggers you want to end with. Everything longer leads to one of these.', 'triggers', c => c.set === 'dr' && c.moves <= 3),
    of('htr4', 'To half turns in up to four moves', 'Count the corners and edges that need a quarter turn.', 'corners', c => c.set === 'htr' && c.moves <= 4),
    of('end', 'Last pieces with half turns', 'Two pairs of edges and three edges come up often.', 'corners', c => c.set === 'end'),
    of('edge9', 'Three edges in up to nine moves', 'The short ones turn two layers against each other.', 'more-insertions', c => c.set === 'edge' && c.moves <= 9),
    of('dr4a', 'Four corners and two edges, four moves', 'The kind of domino case you meet most.', 'triggers', c => c.set === 'dr' && c.moves === 4 && c.name.startsWith('4c2e')),
    of('dr4b', 'Other domino cases, four moves', 'Rarer ones. They are worth it when you often stop one step short.', 'triggers', c => c.set === 'dr' && c.moves === 4 && !c.name.startsWith('4c2e')),
    eo('eo8', [8], 1, 4, 'Eight bad edges, up to four moves', 'Two sides full of bad edges can go in two turns.'),
    of('htr5', 'To half turns in five moves', 'The longer cases of the same step.', 'corners', c => c.set === 'htr' && c.moves === 5),
    eo('eolong', [4, 6, 8, 10, 12], 5, 9, 'Bad edges, five moves and more', 'Good to look up. On a real scramble, try another pair of sides first.'),
    of('corner11', 'Three corners, the long ones', 'Eleven moves and more. Another skeleton is often the better answer.', 'more-insertions', c => c.set === 'corner' && c.moves > 10),
    of('edge11', 'Three edges in eleven moves', 'Look here when a skeleton ends with nothing else.', 'more-insertions', c => c.set === 'edge' && c.moves > 9)];
}
export function fmcPlan() {
  planOf({ event: 'fmc', title: 'Fewest moves study plan', key: 'fmcPlan', stages, state: fmcState, due: isDue, known, name: i => fullName(FM.by[i]), touched: () => Object.keys(FM.states).length > 0,
    row: i => { const c = FM.by[i], a = activeFor(c); return `<b class="bname small fwide" title="${esc(c.name)}">${esc(c.name)}</b><span class="muted">${movesOf(a.length)}</span><span class="body"><span class="alg">${esc(a.alg)}</span></span>`; },
    open: (id, redraw) => { FM.redraw = redraw; openFmc(id); }, practise: drillFmc,
    first: { title: 'Your first attempt', count: START, about: 'The rules, a first solution you write down, and how to write without mistakes.', lesson: LESSONS[0].id } }).render();
}
