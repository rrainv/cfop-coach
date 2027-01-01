// The blindfolded study plan: first solves with single letters, then flips and twists, then commutators letter by letter.
// Whoever asks for it gets the 3-style groups in place of the letter by letter stages, for the buffers that have them.
import { $, esc } from './core.js';
import { store } from './store.js';
import { LESSONS } from './bld-text.js';
import { drillBld, openBld } from './bld-lib.js';
import { SB, bldState, known, isDue, activeFor, fullName, written, where, EXTRA } from './bld-data.js';
import { planOf } from './event-plan.js';

const FIRST = LESSONS.findIndex(l => l.id === 'm2');
const CHOICE = 'bld3style', PART = 14;                  // new cases in one stage: seven pairs, each with its inverse
const WORD = { corner: 'corner', edge: 'edge' };
/** 'corner' or 'edge', the kind to begin with, or '' while nobody asked for 3-style. */
const chosen = () => WORD[store.getItem(CHOICE)] || '';
const has = kind => SB.cases.some(c => c.set === kind && c.algs[0].learn);
/** The alg the library had first. The letter stages keep to it, so that 3-style moves nothing before you ask. */
const stored = c => c.algs.find(a => a.key === EXTRA - 1) || c.algs[0];
const noSetup = c => c.algs.some(a => !(a.key >= EXTRA) && !a.setup);
/** The groups of the 3-style file in its learning order, cut into small stages. */
function groups(kind) {
  const by = new Map();
  SB.cases.filter(c => c.set === kind && c.algs[0].learn).sort((a, b) => a.algs[0].learn[0] - b.algs[0].learn[0] || a.algs[0].learn[1] - b.algs[0].learn[1])
    .forEach(c => by.set(c.algs[0].learn[0], [...(by.get(c.algs[0].learn[0]) || []), c]));
  return [...by].flatMap(([n, cs]) => Array.from({ length: Math.ceil(cs.length / PART) }, (_, i) => {
    const part = cs.slice(i * PART, (i + 1) * PART), title = cs[0].algs[0].learn[2];
    return { id: `3s-${kind}-${n}-${i}`, name: `3-style ${kind}s. ${title}${cs.length > PART ? `, part ${i + 1}` : ''}`, lesson: 'three-find',
      about: `${part.length} cases, each pair with the pair the other way round.`, cases: part.map(c => c.id) };
  }));
}
/** The pairs that begin with one letter. Letters with the shortest algs come first, and in each the ones without a setup. */
function pairs(kind) {
  const by = new Map(); SB.cases.filter(c => c.set === kind).forEach(c => by.set(c.letters[0], [...(by.get(c.letters[0]) || []), c]));
  const cost = cs => cs.reduce((n, c) => n + stored(c).length, 0) / cs.length;
  return [...by].sort((a, b) => cost(a[1]) - cost(b[1])).map(([l, cs]) => ({ id: `${kind}-${l}`, name: `${kind === 'corner' ? 'Corner' : 'Edge'} pairs with ${l} first`, about: `${cs.length} commutators, about ${Math.round(cost(cs))} moves each. The easy ones come first.`, lesson: 'comm-idea',
    cases: [...cs].sort((a, b) => noSetup(b) - noSetup(a) || stored(a).length - stored(b).length).map(c => c.id) }));
}
export function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: SB.cases.filter(fn).map(c => c.id) }), top = c => c.pieces.every(p => p[0] === 'U');
  const letters = SB.method ? [of('letters-edge', 'The edge letters', SB.method === 'm2' ? 'A short setup and M2 for every letter.' : 'A setup and the T perm for every letter.', c => c.set === 'letters' && c.kind === 'edge', SB.method === 'm2' ? 'm2' : 'swap'),
    of('letters-corner', 'The corner letters', 'A setup and one alg for every letter.', c => c.set === 'letters' && c.kind === 'corner', 'swap')] : [];
  const first = chosen(), kinds = first === 'edge' ? ['edge', 'corner'] : ['corner', 'edge'];
  return [...letters, of('flips', 'Flips in the top layer', 'Two edges at once, instead of four letters.', c => c.turn === 'flip' && top(c), 'turned-algs'), of('twists', 'Twists in the top layer', 'Two corners at once, instead of four letters.', c => c.turn === 'twist' && top(c), 'turned-algs'), ...kinds.flatMap(kind => first && has(kind) ? groups(kind) : pairs(kind))];
}
/** The part that adds 3-style or takes it out again. The plan only changes with one of its buttons. */
function offer(redraw) {
  const at = $('#view .tstage[data-stage^="corner-"], #view .tstage[data-stage^="edge-"], #view .tstage[data-stage^="3s-"]');
  if (!at || $('#ts3') || !(has('corner') || has('edge'))) return;
  const first = chosen(), button = (kind, text) => has(kind) && first !== kind ? `<button data-three="${kind}">${text}</button>` : '';
  const only = !has('edge') ? ' There are no 3-style groups for your edge buffer, so this covers the corners.' : !has('corner') ? ' There are no 3-style groups for your corner buffer, so this covers the edges.' : '';
  at.insertAdjacentHTML('beforebegin', `<section id="ts3"><div class="group-head"><h2>Learn 3-style</h2><span>optional</span></div>
    <p class="muted">${first ? `The 3-style groups are in your plan, ${first}s first.` : 'Every pair as one commutator, in small groups from the plainest to the hardest. It comes after Old Pochmann or M2 and can wait. Adding it puts these groups in place of the stages by first letter. What you know of a pair stays.'}${only}</p>
    <p class="row">${button('corner', first ? 'Corners first' : 'Add it, corners first')}${button('edge', first ? 'Edges first' : 'Add it, edges first')}${first ? '<button class="ghost" data-three="">Take it out</button>' : ''}<button class="ghost" data-lesson="three-find">How to find one yourself</button></p></section>`);
  $('#ts3').onclick = e => { const b = e.target.closest('[data-three]'); if (!b) return; e.stopPropagation(); if (b.dataset.three) store.setItem(CHOICE, b.dataset.three); else store.removeItem(CHOICE); redraw(); };
}
export function bldPlan(ctx) {
  let list = null;
  // the shared plan draws the page at once, so the part is put in right after it
  const plan = planOf({ event: 'bld', title: 'Blindfolded study plan', key: 'bldPlan', stages: () => { queueMicrotask(() => offer(() => { list = null; plan.render(); })); return list ||= stages(); }, state: bldState, due: isDue, known, name: i => fullName(SB.by[i]), touched: () => Object.keys(SB.states).length > 0,
    row: i => { const c = SB.by[i]; return `<b class="bname small">${esc(c.set === 'turned' ? c.pieces.join(' ') : c.name)}</b><span class="muted">${esc(where(c))}</span><span class="body">${written(activeFor(c))}</span>`; },
    open: (id, redraw) => { SB.redraw = redraw; openBld(id, ctx); }, practise: drillBld,
    first: { title: 'Your first solve', count: FIRST, about: 'Tracing, memorising and solving with your eyes closed, one step at a time.', lesson: LESSONS[0].id } });
  plan.render();
}
