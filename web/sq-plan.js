// The Square-1 study plan: a small set of algs that solves everything first, then the rest step by step.
import { $, S, esc, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './sq-text.js';
import { openSq } from './sq-lib.js';
import { FIRST, SQ, algHtml, picOf } from './sq-data.js';
import { planOf } from './event-plan.js';

function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: SQ.cases.filter(fn).map(c => c.id) }), rest = s => c => c.set === s && !FIRST.includes(c.id);
  const shapes = (...n) => c => c.set === 'cs' && n.includes(c.algs[0].moves), group = g => c => c.set === 'ep' && c.group === g && !FIRST.includes(c.id);
  return [of('shape-3', 'Shapes up to three slices', 'Seventeen cases. Every other shape turns into one of them on its way.', shapes(1, 2, 3), 'shape'),
    of('first', 'Eight algs for the whole solve', 'One or two for each step after the shape. Only the middle has an alg of its own, in the lessons.', c => FIRST.includes(c.id), 'steps'),
    of('co', 'The other corners up', 'Five cases, and each of them is short.', rest('co'), 'corners'),
    of('eo', 'The other edges up', 'Five cases.', rest('eo'), 'edges'),
    of('cp', 'The other corner places', 'Seven cases.', rest('cp'), 'corner-places'),
    of('shape-4', 'Shapes with four slices', 'Forty-four cases.', shapes(4), 'shapes-more'),
    of('ep-one', 'Edge places: one layer', 'Eight cases. The other layer is solved.', group('One layer'), 'edge-places'),
    of('ep-both', 'Edge places: both layers', 'Sixteen cases. No layer has two edges that trade places on their own.', group('Both layers'), 'edge-places'),
    of('ep-trade', 'Edge places: two trade or four go round', 'Twenty-three cases.', group('Both layers, two trade or four go round'), 'edge-places'),
    of('shape-5', 'Shapes with five slices', 'Seventy-four cases, the largest group.', shapes(5), 'shapes-more'),
    of('par', 'The other parity algs', 'Four cases, each with one long alg.', rest('par'), 'parity'),
    of('shape-6', 'Shapes with six slices or more', 'Thirty-four cases. Only two of them need seven.', shapes(6, 7), 'shapes-more'),
    of('layer', 'One layer in one', 'For later. The PLL cases of one layer, with the other layer solved.', c => c.set === 'layer', 'edge-places'),
    of('ori', 'Orientation in one', 'For later, and a large set. Corners and edges go up together.', c => c.set === 'ori', 'edges')];
}
const plan = planOf({ event: 'sq', title: 'Square-1 study plan', key: 'sqPlan', stages, state: SQ.state, due: SQ.due, known: SQ.known, name: i => SQ.by[i].name, touched: () => Object.keys(SQ.states).length > 0,
  row: i => { const c = SQ.by[i]; return `${picOf(c, 72)}<b>${esc(c.name)}</b><span class="body">${algHtml(SQ.active(c))}</span>`; },
  open: (id, redraw) => { SQ.redraw = redraw; openSq(id); }, practise: ids => { S.sqIds = ids; switchTab('sq', 'practice:alg'); },
  first: { title: 'Your first solve', count: LESSONS.filter(l => l.level === 'Your first solve').length, about: 'How it turns, how it becomes a cube again, and the steps after that.', lesson: 'pieces' } });
export async function renderSqPlan() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Square-1 study plan')}</div>`;
  await SQ.load(); if (gen === S.gen) plan.render();
}
