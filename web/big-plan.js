// The study plans of the 4x4 to 7x7: the shortest cases first, then the parities by how much they help.
import { $, esc, S, head } from './core.js';
import { switchTab } from './app.js';
import { BIG, algHtml, picOf } from './big-data.js';
import { LIB } from './big-lib.js';
import { LESSONS } from './big-text.js';
import { planOf } from './event-plan.js';

const short = D => c => D.active(c).moves <= 3;
const STAGES = {
  four: D => [['oll', 'OLL parity', 'One alg is enough at first: the front row. It works in every solve with a flipped edge.', c => c.set === 'oll', 'oll-parity'], ['swap', 'The first PLL parity', 'Two edges across from each other. With it and your PLL algs you solve every parity.', c => c.id === 'pll-opposite-edges', 'pll-parity'],
    ['edges', 'The last two edges', 'Two cases, and the second becomes the first.', c => c.set === 'edges', 'last-edges'], ['centres', 'The last two centres', 'Seven cases of the same idea.', c => c.set === 'centres', 'last-centres'],
    ['only', 'PLL parity: only edges', 'The corners are right already.', c => c.group === 'Only edges' && c.id !== 'pll-opposite-edges', 'full-parity'], ['side', 'PLL parity: two corners side by side', 'Twelve cases. Most are a PLL you know with the parity at one end.', c => c.group === 'Two corners side by side', 'full-parity'], ['across', 'PLL parity: two corners across', 'The five that are left.', c => c.group === 'Two corners across', 'full-parity'],
    ['one', 'Parity and OLL: one flipped edge', 'No new algs if you know the full OLL. You learn from which side to start the parity alg.', c => c.set === 'ollp' && c.group === 'One flipped edge', 'parity-side'], ['three', 'Parity and OLL: three flipped edges', 'The same with one yellow edge on top.', c => c.set === 'ollp' && c.group !== 'One flipped edge', 'parity-side']],
  five: D => [['easy', 'Edges: one piece to swap', 'Two cases that share the same seven moves.', c => c.id === 'edges-1' || c.id === 'edges-2', 'last-edges'], ['flip', 'Edges: the flipped edge', 'The parity of the 5x5, and its two neighbours.', c => ['edges-6', 'edges-3', 'edges-4'].includes(c.id), 'parity'], ['edges', 'Edges: the rest', 'After these, one look is enough for the last two edges.', c => c.set === 'edges' && !['edges-1', 'edges-2', 'edges-3', 'edges-4', 'edges-6'].includes(c.id), 'last-edges'],
    ['three', 'Centres in three moves', 'In, turn, out.', c => c.set === 'centres' && short(D)(c), 'last-centres'], ['centres', 'Centres: the rest', 'Two trips, or a middle layer.', c => c.set === 'centres' && !short(D)(c), 'last-centres']],
  six: D => [['edges', 'The last edges', 'One flipped edge has two algs. Both join it, and one of them leaves a parity for the end.', c => c.set === 'edges', 'edges'], ['parity', 'The parities of the last layer', 'As on the 4x4, with three layers in place of two.', c => ['oll', 'pll'].includes(c.set), 'parity'],
    ...[['One', 'one'], ['Two', 'two'], ['Three', 'three'], ['Four', 'four']].map(([g, id]) => [`centres-${id}`, `Centres: ${id} to swap`, id === 'one' ? 'Small, but slow when you have to think.' : id === 'four' ? 'A whole column in front.' : 'Bars, pairs and splits.', c => c.set === 'centres' && c.group === `${g} to swap`, 'last-centres'])],
  seven: D => [['wings', 'One flipped layer', 'Only the outer or only the inner wings are the wrong way round.', c => /wings/.test(c.id), 'edges'], ['edges', 'Edges as on the 5x5', 'The same 13 cases with one layer more.', c => c.set === 'edges' && !/wings/.test(c.id), 'edges'], ['centres', 'Centres as on the 5x5', 'Blocks in place of single pieces.', c => c.set === 'centres', 'last-centres']] };
const FIRST = { four: ['Your first 4x4', 'From the pieces to a finished cube, with one parity alg to look up.', 'pieces'], five: ['Your first 5x5', 'What the 4x4 taught you, and what the middle pieces change.', 'pieces'], six: ['Your first 6x6', 'What is new after the 4x4 and the 5x5.', 'pieces'], seven: ['Your first 7x7', 'What is new after the 5x5 and the 6x6.', 'pieces'] };

const plans = {};
export function planFor(event) {
  const { D, name } = BIG[event], [title, about, lesson] = FIRST[event];
  return plans[event] ||= planOf({ event, title: `${name} study plan`, key: `${event}Plan`, state: D.state, due: D.due, known: D.known, name: i => D.by[i].name, touched: () => Object.keys(D.states).length > 0,
    stages: () => STAGES[event](D).map(([id, t, a, fn, l]) => ({ id, name: t, about: a, lesson: l, cases: D.cases.filter(fn).map(c => c.id) })),
    row: i => { const c = D.by[i]; return `${picOf(c, 48)}<b>${esc(c.name)}</b><span class="body">${algHtml(D.active(c))}</span>`; },
    open: (id, redraw) => { D.redraw = redraw; LIB[event].open(id); }, practise: ids => { S[`${event}Ids`] = ids; switchTab(event, 'practice:alg'); },
    first: { title, count: LESSONS[event].filter(l => l.level === LESSONS[event][0].level).length, about, lesson } });
}
export async function renderBigPlan(event) {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head(`${BIG[event].name} study plan`)}</div>`;
  await BIG[event].D.load(); if (gen === S.gen) planFor(event).render();
}
