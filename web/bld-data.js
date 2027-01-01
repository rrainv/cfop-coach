// The blindfolded library in the learner's own letters, and what they know of it.
import { api, put } from './core.js';
import { esc } from './html.js';
import { KNOWN } from './event-data.js';

export const SETS = [['letters', 'Single letters'], ['corner', 'Corner pairs'], ['edge', 'Edge pairs'], ['turned', 'Flips and twists'], ['parity', 'Parity'], ['ltct', 'LTCT']];
/** The sets that have cases: single letters need a method, parity and LTCT a corner buffer at UFR or LUB. */
export const haveSets = () => SETS.filter(s => SB.cases.some(c => c.set === s[0]));
/** A last corner target that swaps the edges UB and UL too. */
export const ending = c => c.set === 'parity' || c.set === 'ltct';
/** The pieces a case is about, for its picture. */
export const paintPieces = (c, buffer) => [...(c.set === 'turned' ? [] : [buffer]), ...c.pieces, ...(ending(c) ? ['UB', 'UL'] : [])];
export const setName = id => SETS.find(s => s[0] === id)[1];
export const SB = { cases: null, by: {}, states: {}, method: null, buffers: {}, others: {}, from: {} };
/** The letter of the buffer a pair starts from: your own, or the one you float to. */
export const bufferOf = c => c.buffer || SB.buffers[c.kind];
/** What kind of case comes up, for the line above its letters. */
export const kindLine = c => ending(c) ? setName(c.set) : c.set === 'turned' ? c.turn === 'flip' ? 'Two flipped edges' : 'Two twisted corners' : `${c.kind === 'edge' ? 'Edges' : 'Corners'}, ${c.buffer ? 'from the buffer' : 'from your buffer'} ${bufferOf(c)}`;
/** Every case the library shows. `SB.from.edge` holds the pairs of another buffer while you look at one, and they stand in for your own. */
export const shelf = () => SB.cases.flatMap(c => SB.from[c.set] ? [] : [c]).concat(...Object.values(SB.from));
/** Looks at the pairs of one kind from another buffer. '' is your own again. */
export async function pairsFrom(kind, letter) {
  const cases = letter && letter !== SB.buffers[kind] ? (await api(`/api/bld/pairs-from?kind=${kind}&buffer=${encodeURIComponent(letter)}`)).cases : null;
  SB.from = { ...SB.from }; delete SB.from[kind];
  if (cases) { SB.from[kind] = cases; cases.forEach(c => { SB.by[c.id] = c; }); }
}
/** `fresh` reads it again: letters, buffers or setups may have changed. */
export async function bldData(fresh = false) {
  if (!SB.cases || fresh) {
    const [lib, states] = await Promise.all([api('/api/bld/library'), api('/api/bld/states')]);
    const away = Object.entries(SB.from).map(([kind, cs]) => [kind, cs[0].buffer]);
    Object.assign(SB, lib, { by: Object.fromEntries(lib.cases.map(c => [c.id, c])), states, from: {} });
    // the places you were looking from stay, as long as they are still places of their own
    await Promise.all(away.filter(([kind, b]) => SB.others[kind].some(o => o.letter === b)).map(([kind, b]) => pairsFrom(kind, b).catch(() => {})));
  }
  return SB;
}
export const bldState = id => SB.states[id] || { status: 'unseen', active_alg: 0, custom_algs: [], reps: 0 };
export const known = id => KNOWN.includes(bldState(id).status);
export async function saveBld(id, patch) { return SB.states[id] = await put(`/api/state/bldalg/${id}`, patch); }
export const isDue = id => { const s = bldState(id); return !!s.due && s.status !== 'suspended' && s.status !== 'unseen' && new Date(s.due) <= new Date(); };
/** Algs from data/three_style.json have keys from here up (pipeline/bld_library.py). */
export const EXTRA = 1000;
/** Every alg of a case, your own last. `key` is what is saved when you choose one; your own are counted after the stored ones. */
export const algsFor = c => {
  const st = bldState(c.id), stored = c.algs.filter(a => !(a.key >= EXTRA)).length;
  return [...c.algs.map((a, i) => ({ ...a, key: a.key ?? i })), ...st.custom_algs.map((text, i) => { const alg = st.custom_info?.[i]?.alg || text; return { notation: text === alg ? '' : text, text, alg, setup: '', custom: true, length: alg.split(' ').length, key: stored + i }; })];
};
/** Which of them you use. Nothing chosen (0) is the first. */
export const activeIndex = (c, algs = algsFor(c)) => { const v = bldState(c.id).active_alg; return v ? Math.max(0, algs.findIndex(a => a.key === v)) : 0; };
export const activeFor = c => { const a = algsFor(c); return a[activeIndex(c, a)]; };
const thing = c => c.kind === 'edge' ? 'edge' : 'corner';
export const fullName = c => ending(c) ? `${setName(c.set)} ${c.name}` : c.set === 'letters' ? `${c.name}, ${thing(c)}` : c.set === 'turned' ? `${c.turn === 'flip' ? 'Flip' : 'Twist'} ${c.name}` : `${c.name}, ${thing(c)}s${c.buffer ? ` from ${SB.others[c.kind].find(o => o.letter === c.buffer)?.spot || c.buffer}` : ''}`;
/** Where the pieces are, in words. */
export const where = c => c.set === 'parity' ? `${c.from} swaps with ${c.spots[0]}, and UB with UL` : c.set === 'ltct' ? `${c.from} swaps with ${c.spots[0]}, UB with UL, and the top or bottom colour of ${c.pieces[1]} is on ${c.spots[1]}` : c.set === 'letters' ? c.spots[0] : c.set === 'turned' ? c.turn === 'flip' ? 'Both edges flip in place' : `${c.pieces[0]} clockwise, ${c.pieces[1]} the other way` : `${c.spots[0]}, then ${c.spots[1]}`;
/** As people write it: a commutator in brackets, or the setup in front of the swap. */
/** "UBL (L sticker)" the short way, with the side of the sticker first: LUB. */
export const spot = name => { const [piece, side] = name.replace('(', '').split(' '); return side + piece.replace(side, ''); };
export const written = a => a.notation ? `<span class="alg">${esc(a.notation)}</span>` : a.setup ? `<span class="alg">${esc(a.setup)}</span> <span class="muted">then the swap, then the setup undone</span>` : `<span class="alg">${esc(a.alg)}</span>`;
export const invert = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m.slice(0, -1) : `${m}'`).join(' ');
const SIDE = { W: 'U', Y: 'D', G: 'F', B: 'B', R: 'R', O: 'L' };
/** Colours only the pieces that belong in these places, wherever they are. White on top, green in front. */
export const only = pieces => state => {
  const want = pieces.map(p => [...p].sort().join('')), home = new Map();
  state.forEach(([p, , c]) => home.set(String(p), (home.get(String(p)) || '') + SIDE[c]));
  return state.map(([p, n, c]) => { const h = [...home.get(String(p))].sort().join(''); return [p, n, h.length === 1 || want.includes(h) ? c : 'X']; });
};
export const movesWord = n => `${n} move${n === 1 ? '' : 's'}`;
