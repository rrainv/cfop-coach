// The Pyraminx study plan: from the last edge of a layer to the last four edges, and the way that begins with the top.
import { $, esc, S, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './pyra-text.js';
import { openPyra } from './pyra-lib.js';
import { SP, algHtml, picOf } from './pyra-data.js';
import { planOf } from './event-plan.js';

const FOUR = [['Three edges', 'Eight short algs of 3 to 6 moves. The fourth edge is right already.'], ['Flips', 'Every edge is in its place, and two or all four are the wrong way round.'], ['Polish flips', 'The yellow edge sits in its place the wrong way round, and others have to move as well.'],
  ['Separated bar', 'Most of these algs are one insert from each side.'], ['Connected bar', 'Insert and sledge, or hedge, joined to one alg.'], ['Without a bar', 'No edge matches the top corner. Each alg is one insert right after another.']];
function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: SP.cases.filter(fn).map(c => c.id) });
  return [of('insert', 'The last edge of a layer', 'Two short ways, and one for an edge that is the wrong way round.', c => c.set === 'insert', 'edge'),
    of('l3e', 'The last three edges', 'Five cases, and every Pyraminx is solved with two looks.', c => c.set === 'l3e', 'five'),
    ...FOUR.map(([g, about]) => of(g.toLowerCase().replace(/ /g, '-'), `Last four: ${g.toLowerCase()}`, about, c => c.set === 'l4e' && c.group === g, 'families')),
    of('turn', 'Top first: the corners', 'A second way to solve. Leave it for later, or move it up if you like it better.', c => c.set === 'turn', 'top'),
    of('base', 'Top first: the bottom edges', 'What is left after the corners.', c => c.set === 'base', 'top'),
    of('extra', 'A flipped edge in the V', 'An extra set for after the last four edges.', c => c.set === 'flip', 'extra'),
    of('extra-left', 'The left edge of the V flipped', 'The same from the other side, so that you need not turn the puzzle.', c => c.set === 'vleft', 'extra'),
    of('extra-front', 'The V edge in front', 'A larger set, for when you know the flipped edges.', c => c.set === 'vfront', 'v-front'),
    of('extra-right', 'The front edge on the right', 'The same the other way round, with the edges traded.', c => c.set === 'vright', 'one-edge'),
    ...[['Yellow on the left and at the far end', 'both'], ['Yellow on the left', 'left'], ['Yellow at the far end', 'far'], ['No yellow in view', 'none']].map(([g, id]) =>
      of(`extra-top-${id}`, `Both edges at the top: ${g.toLowerCase()}`, 'The largest extra set, in four parts. Leave it for the end.', c => c.set === 'vtop' && c.group === g, 'one-edge'))];
}
const plan = planOf({ event: 'pyra', title: 'Pyraminx study plan', key: 'pyraPlan', stages, state: SP.state, due: SP.due, known: SP.known, name: i => SP.by[i].name, touched: () => Object.keys(SP.states).length > 0,
  row: i => { const c = SP.by[i]; return `${picOf(c, 48)}<b>${esc(c.name)}</b><span class="body">${algHtml(SP.active(c))}</span>`; },
  open: (id, redraw) => { SP.redraw = redraw; openPyra(id); }, practise: ids => { S.pyraIds = ids; switchTab('pyra', 'practice:alg'); },
  first: { title: 'Your first solve', count: LESSONS.filter(l => l.level === 'Your first solve').length, about: 'One layer without algs, and one alg for the rest.', lesson: 'pieces' } });
export async function renderPyraPlan() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Pyraminx study plan')}</div>`;
  await SP.load(); if (gen === S.gen) plan.render();
}
