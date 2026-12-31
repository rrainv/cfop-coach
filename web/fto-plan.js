// The FTO study plan: the last bottom triple first, then the small sets of the end. The large triangle set comes last.
import { $, S, esc, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './fto-text.js';
import { openFto } from './fto-lib.js';
import { FT, algHtml, picOf } from './fto-data.js';
import { planOf } from './event-plan.js';

function stages() {
  const of = (id, name, about, lesson) => ({ id, name, about, lesson, cases: FT.cases.filter(c => c.set === id).map(c => c.id) });
  return [of('insert', 'Put the last bottom triple in', 'Short cases. The last bottom triple ends with one of these or with a join case.', 'last-bottom'),
    of('join', 'Join the last triangle', 'The case where one triangle of the last bottom triple is still apart.', 'last-bottom'),
    of('triple', 'Top triples home', 'After them every solve with formed triples ends in one alg.', 'finish'),
    of('centre3', 'Finish the last centres', 'Three edges, or two triangles that trade places, in the white and green centres. Learn them as you meet them.', 'white-centre'),
    of('tri3', 'Three triangles', 'For when only three top triangles are left.', 'triangles'),
    of('tri', 'The other triangles', 'Two, four, five or six wrong triangles. For later: most take a longer alg.', 'triangles'),
    of('whole', 'The whole top at once', 'An extra set: corners and triangles with one alg. First those of ten moves or fewer, then longer ones of up to 14.', 'whole-top')].filter(s => s.cases.length);
}
const plan = planOf({ event: 'fto', title: 'FTO study plan', key: 'ftoPlan', stages, state: FT.state, due: FT.due, known: FT.known, name: i => FT.by[i].name, touched: () => Object.keys(FT.states).length > 0,
  row: i => { const c = FT.by[i]; return `${picOf(c, 48)}<b>${esc(c.name)}</b><span class="body">${algHtml(FT.active(c))}</span>`; },
  open: (id, redraw) => { FT.redraw = redraw; openFto(id); }, practise: ids => { S.ftoIds = ids; switchTab('fto', 'practice:alg'); },
  first: { title: 'Your first solve', count: LESSONS.filter(l => l.level === 'Your first solve').length, about: 'From the first centre to the last top triples, with intuitive steps and a few short moves.', lesson: 'parts' } });
export async function renderFtoPlan() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('FTO study plan')}</div>`;
  await FT.load(); if (gen === S.gen) plan.render();
}
