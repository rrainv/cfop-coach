// The Megaminx study plan: the last layer in four steps first, because every solve needs it, and the pairs after it.
import { $, S, esc, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './mega-text.js';
import { openMega } from './mega-lib.js';
import { MG, algHtml, picOf } from './mega-data.js';
import { planOf } from './event-plan.js';

/** The groups of the set that brings everything home at once, the ones with short algs first. */
const LAST = [['near-0', 'Three edges side by side, corners home'], ['apart-0', 'Three edges, one apart, corners home'], ['pairs-0', 'Two pairs of edges, corners home'],
  ['apart-3', 'Three edges, one apart, three corners'], ['near-3', 'Three edges side by side, three corners'], ['apart-4', 'Three edges, one apart, two pairs of corners'], ['near-4', 'Three edges side by side, two pairs of corners'],
  ['apart-5', 'Three edges, one apart, five corners'], ['near-5', 'Three edges side by side, five corners'], ['pairs-3', 'Two pairs of edges, three corners'], ['pairs-4', 'Two pairs of edges, two pairs of corners']];
function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: MG.cases.filter(fn).map(c => c.id) }), set = s => c => c.set === s, both = (s, g) => c => c.set === s && c.group === g;
  return [of('eo', 'Edges up', 'Three cases. One of them comes up in almost every solve.', set('eo'), 'edges-up'),
    of('co-3', 'Corners up: three to twist', 'Four short cases. With them you can solve the others in two steps.', both('co', 'Three corners to twist'), 'corners-up'),
    of('ep', 'Edges home', 'Three cases.', set('ep'), 'edges-home'),
    of('cp-3', 'Corners home: three corners', 'Four cases. Done twice, they solve every other one.', both('cp', 'Three corners'), 'corners-home'),
    of('co-2', 'Corners up: two to twist', 'Four cases.', both('co', 'Two corners to twist'), 'corners-up'),
    of('co-4', 'Corners up: four to twist', 'Six cases.', both('co', 'Four corners to twist'), 'corners-up'),
    of('co-5', 'Corners up: all five', 'Two cases.', both('co', 'Five corners to twist'), 'corners-up'),
    of('cp-4', 'Corners home: two pairs trade', 'Three cases.', both('cp', 'Two pairs trade'), 'corners-home'),
    of('cp-5', 'Corners home: all five', 'Eight cases. The last four are rare.', both('cp', 'All five corners'), 'corners-home'),
    of('pair-top', 'Pairs: both on top', 'Thirty cases. Compare them with what you do now.', both('pair', 'Both on top'), 'pairs'),
    of('pair-slot', 'Pairs: a piece in the slot', 'Seventeen cases that are easy to do in too many moves.', c => c.set === 'pair' && c.group !== 'Both on top', 'pairs'),
    ...[['Two edges side by side', 'near'], ['Two edges apart', 'apart'], ['Four edges', 'four']].flatMap(([g, id]) => ['two', 'three', 'four', 'five'].map(n => of(`top-${id}-${n}`, `Top in one: ${g.toLowerCase()}, ${n} corners`, 'An extra set. Edges and corners go up with one alg.', both('top', `${g}, ${n} corners`), 'top-in-one'))),
    ...LAST.map(([id, g]) => of(`last-${id}`, `Home in one: ${g.toLowerCase()}`, 'An extra set. Edges and corners go home with one alg.', both('last', g), 'home-in-one')),
    ...['Right hand, pair joined', 'Left hand, pair joined', 'Right hand, pair apart', 'Left hand, pair apart'].map((g, i) => of(`keep-${i}`, `Pair, edges up: ${g[0].toLowerCase()}${g.slice(1)}`, 'An extra set. The last pair and the edges of the top in one alg.', both('keep', g), 'pair-and-edges'))];
}
const plan = planOf({ event: 'mega', title: 'Megaminx study plan', key: 'megaPlan', stages, state: MG.state, due: MG.due, known: MG.known, name: i => MG.by[i].name, touched: () => Object.keys(MG.states).length > 0,
  row: i => { const c = MG.by[i]; return `${picOf(c, 48)}<b>${esc(c.name)}</b><span class="body">${algHtml(MG.active(c))}</span>`; },
  open: (id, redraw) => { MG.redraw = redraw; openMega(id); }, practise: ids => { S.megaIds = ids; switchTab('mega', 'practice:alg'); },
  first: { title: 'Your first solve', count: LESSONS.filter(l => l.level === 'Your first solve').length, about: 'From the star to the last layer. If you solve a 3x3, you know most of it.', lesson: 'parts' } });
export async function renderMegaPlan() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Megaminx study plan')}</div>`;
  await MG.load(); if (gen === S.gen) plan.render();
}
