// The 2x2 cases and what you know of them.
import { api, put } from './core.js';
import { twoCorner, twoTop } from './two-pic.js';
import { chunksHtml } from './cases.js';
import { esc } from './html.js';
import { store } from './store.js';

export const SETS = [['ortega', 'Ortega'], ['cll', 'CLL'], ['eg1', 'EG-1'], ['eg2', 'EG-2']];
export const setName = id => SETS.find(s => s[0] === id)[1];
export const S2 = { cases: null, by: {}, states: {} };
export async function twoData() {
  if (!S2.cases) {
    const [lib, states] = await Promise.all([api('/api/two/cases'), api('/api/two/states')]);
    Object.assign(S2, { cases: lib.cases, by: Object.fromEntries(lib.cases.map(c => [c.id, c])), states });
  }
  return S2;
}
export const KNOWN = ['comfortable', 'mastered'];
export const twoState = id => S2.states[id] || { status: 'unseen', comfort: 3, active_alg: 0, custom_algs: [], reps: 0 };
export const known = id => KNOWN.includes(twoState(id).status);
export async function saveTwo(id, patch) { return S2.states[id] = await put(`/api/state/two/${id}`, patch); }
export const isDue = id => { const s = twoState(id); return !!s.due && s.status !== 'suspended' && s.status !== 'unseen' && new Date(s.due) <= new Date(); };
/** Every alg of a case, your own last. */
export const algsFor = c => [...c.algs, ...twoState(c.id).custom_algs.map((alg, i) => ({ alg, custom: true, turn: '', last: '', moves: 0, ...twoState(c.id).custom_info?.[i] }))];
export const activeFor = c => { const a = algsFor(c); return a[Math.min(twoState(c.id).active_alg, a.length - 1)]; };
export const fullName = c => c.set === 'ortega' ? c.name : `${setName(c.set)} ${c.name}`;
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the top or the cube like this first">${esc(a.turn)}</span> ` : ''}${chunksHtml(a)}`;
export const viewTwo = () => store.getItem('twoView') || '3d';
export const picOf = (c, size, view = viewTwo()) => (view === 'top' ? twoTop : twoCorner)(c.net, size, c.kind === 'top' ? 'Y' : '');
export const movesWord = n => `${n} move${n === 1 ? '' : 's'}`;
export const odds = c => c.odds ? `Comes up once in ${Math.round(648 / c.odds)} times when ${c.set === 'cll' ? 'the first layer is solved' : 'the bottom looks like this'}.` : '';
