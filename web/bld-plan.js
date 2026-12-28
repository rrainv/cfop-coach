// The blindfolded study plan: first solves with single letters, then flips and twists, then commutators letter by letter.
import { esc } from './core.js';
import { LESSONS } from './bld-text.js';
import { drillBld, openBld } from './bld-lib.js';
import { SB, bldState, known, isDue, activeFor, fullName, written, where } from './bld-data.js';
import { planOf } from './event-plan.js';

const FIRST = LESSONS.findIndex(l => l.id === 'm2');
/** The pairs that begin with one letter. Letters with the shortest algs come first, and in each the ones without a setup. */
function pairs(kind) {
  const by = new Map(); SB.cases.filter(c => c.set === kind).forEach(c => by.set(c.letters[0], [...(by.get(c.letters[0]) || []), c]));
  const cost = cs => cs.reduce((n, c) => n + c.algs[0].length, 0) / cs.length;
  return [...by].sort((a, b) => cost(a[1]) - cost(b[1])).map(([l, cs]) => ({ id: `${kind}-${l}`, name: `${kind === 'corner' ? 'Corner' : 'Edge'} pairs with ${l} first`, about: `${cs.length} commutators, about ${Math.round(cost(cs))} moves each. The easy ones come first.`, lesson: 'comm-idea',
    cases: [...cs].sort((a, b) => b.direct - a.direct || a.algs[0].length - b.algs[0].length).map(c => c.id) }));
}
function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: SB.cases.filter(fn).map(c => c.id) }), top = c => c.pieces.every(p => p[0] === 'U');
  const letters = SB.method ? [of('letters-edge', 'The edge letters', SB.method === 'm2' ? 'A short setup and M2 for every letter.' : 'A setup and the T perm for every letter.', c => c.set === 'letters' && c.kind === 'edge', SB.method === 'm2' ? 'm2' : 'swap'),
    of('letters-corner', 'The corner letters', 'A setup and one alg for every letter.', c => c.set === 'letters' && c.kind === 'corner', 'swap')] : [];
  return [...letters, of('flips', 'Flips in the top layer', 'Two edges at once, instead of four letters.', c => c.turn === 'flip' && top(c), 'turned-algs'), of('twists', 'Twists in the top layer', 'Two corners at once, instead of four letters.', c => c.turn === 'twist' && top(c), 'turned-algs'), ...pairs('corner'), ...pairs('edge')];
}
export function bldPlan(ctx) {
  planOf({ event: 'bld', title: 'Blindfolded study plan', key: 'bldPlan', stages, state: bldState, due: isDue, known, name: i => fullName(SB.by[i]), touched: () => Object.keys(SB.states).length > 0,
    row: i => { const c = SB.by[i]; return `<b class="bname small">${esc(c.set === 'turned' ? c.pieces.join(' ') : c.name)}</b><span class="muted">${esc(where(c))}</span><span class="body">${written(activeFor(c))}</span>`; },
    open: (id, redraw) => { SB.redraw = redraw; openBld(id, ctx); }, practise: drillBld,
    first: { title: 'Your first solve', count: FIRST, about: 'Tracing, memorising and solving with your eyes closed, one step at a time.', lesson: LESSONS[0].id } }).render();
}
