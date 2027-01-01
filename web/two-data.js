// The 2x2 cases, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { mountPlayer } from './cube3d.js';
import { twoCorner, twoTop } from './two-pic.js';
import { chunksHtml } from './cases.js';
import { esc } from './html.js';

export const S2 = dataOf('two');
export const SETS = [
  ['ortega', 'Ortega', 'One side first, then the opposite side, then both layers.'], ['cll', 'CLL', 'The first layer is solved. One alg does the rest.'],
  ['eg1', 'EG-1', 'One side is done, with a single bar in its layer. One alg does the rest.'], ['eg2', 'EG-2', 'One side is done, without any bar in its layer. One alg does the rest.'],
  ['leg1', 'LEG-1', 'The cases of EG-1 with the bar held on the left, solved without turning the cube first. Learn it after EG-1.'],
  ['tcllp', 'TCLL+', 'The first layer is built, with one corner twisted clockwise: its white faces front. One alg does the rest.'],
  ['tcllm', 'TCLL-', 'The first layer is built, with one corner twisted anticlockwise: its white faces right. One alg does the rest.']];
S2.sets = SETS;
export const setName = id => SETS.find(s => s[0] === id)[1];
export const fullName = c => ['ortega', 'own'].includes(c.set) ? c.name : `${setName(c.set)} ${c.name}`;
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the top or the cube like this first">${esc(a.turn)}</span> ` : ''}${chunksHtml(a)}`;
export const picOf = (c, size, view = '3d') => (view === 'top' ? twoTop : twoCorner)(c.net, size, c.kind === 'top' ? 'Y' : '');
/** Only the yellow stickers matter for the top; the rest is grey. */
export const onlyYellow = stickers => stickers.map(s => s[2] === 'Y' ? s : [s[0], s[1], 'X']);
export const player = (host, { case: c, ...o }) => mountPlayer(host, { ...o, two: true, ...(c?.kind === 'top' ? { paint: onlyYellow } : {}) });
export const odds = c => c.odds ? `Comes up once in ${Math.round(648 / c.odds)} times when ${c.set === 'cll' ? 'the first layer is solved' : c.set.startsWith('tcll') ? 'a corner of the first layer is twisted this way' : 'the bottom looks like this'}.` : '';
