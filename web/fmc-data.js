// The fewest moves library: its sets, what the learner knows of it, and how its pictures are coloured.
import { api, put } from './core.js';
import { KNOWN } from './event-data.js';
import { only } from './bld-data.js';

export const SETS = [['corner', 'Three corners'], ['edge', 'Three edges'], ['eo', 'Bad edges'], ['dr', 'Domino'], ['htr', 'Half turns'], ['end', 'Last pieces']];
export const setName = id => SETS.find(s => s[0] === id)[1];
export const ABOUT = {
  corner: 'What an insertion solves. Each case also covers its mirror images and the way back.', edge: 'Three edges in a cycle, for an insertion or for the end.',
  eo: 'Every way the bad edges can lie, for front and back. One case covers all that look the same turned or mirrored.',
  dr: 'All edges are good. These are the ones that are at most four moves from a domino.', htr: 'The cube is a domino. At most five moves make half turns enough.', end: 'Half turns do the rest. These are the ends with four pieces or fewer.' };
export const LESSON = { corner: 'insertions', edge: 'more-insertions', eo: 'eo', dr: 'triggers', htr: 'corners', end: 'corners' };
export const FM = { cases: null, by: {}, states: {} };
export async function fmcData() {
  if (!FM.cases) {
    const [lib, states] = await Promise.all([api('/api/fmc/library'), api('/api/fmc/states')]);
    Object.assign(FM, lib, { by: Object.fromEntries(lib.cases.map(c => [c.id, c])), states });
  }
  return FM;
}
export const fmcState = id => FM.states[id] || { status: 'unseen', active_alg: 0, custom_algs: [], reps: 0 };
export const known = id => KNOWN.includes(fmcState(id).status);
export const isDue = id => { const s = fmcState(id); return !!s.due && !['suspended', 'unseen'].includes(s.status) && new Date(s.due) <= new Date(); };
export async function saveFmc(id, patch) { return FM.states[id] = await put(`/api/state/fmcalg/${id}`, patch); }
export const algsFor = c => { const st = fmcState(c.id); return [...c.algs, ...st.custom_algs.map((text, i) => { const alg = st.custom_info?.[i]?.alg || text; return { alg, text, custom: true, length: alg.split(' ').length }; })]; };
export const activeFor = c => { const a = algsFor(c); return a[Math.min(fmcState(c.id).active_alg, a.length - 1)]; };
export const fullName = c => c.set === 'eo' ? `Bad edges: ${c.name}` : `${setName(c.set)}: ${c.name}`;
export const setupOf = c => `z2 ${c.setup}`;
export const marksOf = c => Object.fromEntries(Object.entries(c.marks).map(([at, text]) => [at, { ring: c.set === 'eo' ? 'on' : 'to', text }]));

const HOME = { W: 'U', Y: 'D', G: 'F', B: 'B', R: 'R', O: 'L' };
/** Greys out what does not matter in this step, the same way the pictures do. */
export function paintOf(c) {
  if (c.set === 'htr') return state => state;
  if (c.pieces.length) return only(c.pieces);
  return state => {
    const home = new Map(); state.forEach(([p, , k]) => home.set(String(p), (home.get(String(p)) || '') + HOME[k]));
    return state.map(([p, n, k]) => {
      const h = home.get(String(p)), show = h.length === 1 || (c.set === 'eo' ? h.length === 2 : h.length === 3 ? 'WY'.includes(k) : !/[UD]/.test(h));
      return [p, n, show ? k : 'X'];
    });
  };
}
/** The place names behind the squares of an unfolded cube: U7 is UF, F1 is FU. */
const ROUND = { U: ['B', 'F', 'L', 'R'], F: ['U', 'D', 'L', 'R'], R: ['U', 'D', 'F', 'B'], B: ['U', 'D', 'R', 'L'], L: ['U', 'D', 'B', 'F'], D: ['F', 'B', 'L', 'R'] };
export const placeAt = cell => { const [up, down, left, right] = ROUND[cell[0]], i = +cell[1], row = Math.floor(i / 3), col = i % 3; return cell[0] + ([up, '', down][row]) + ([left, '', right][col]); };
export const EDGE_CELLS = ['U1', 'U3', 'U5', 'U7', 'D1', 'D3', 'D5', 'D7', 'F3', 'F5', 'B3', 'B5'];
