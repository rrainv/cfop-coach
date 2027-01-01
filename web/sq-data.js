// The Square-1 cases, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { dressed } from './schemes.js';
import { likeOf } from './own-goals.js';
import { esc } from './html.js';
import { SIDE, apply, mountSq, solved, sqLayers, sqPic } from './sq3d.js';

export const SQ = dataOf('sq');
export const SETS = dressed('sq', [
  ['cs', 'Shape', 'Both layers become square again.'], ['co', 'Corners up', 'Bring the yellow corners to the top and the white ones to the bottom.'],
  ['eo', 'Edges up', 'Bring the yellow edges to the top and the white ones to the bottom.'], ['cp', 'Corner places', 'Bring the corners of each layer to their places.'],
  ['ep', 'Edge places', 'Bring the edges to their places. That ends the solve when there is no parity.'], ['par', 'Parity', 'An odd number of trades is left. These algs change that.'],
  ['ori', 'Orientation in one', 'From the square shape, one alg brings the yellow corners and edges to the top. The cases with corners alone or edges alone are in the two sets above.'],
  ['layer', 'One layer in one', 'One layer is solved. One alg brings the corners and edges of the other layer home, without parity. Edges alone are under Edge places. Cases with both layers unsolved are not here.']]);
SQ.sets = SETS;
/** Grey for what a step does not look at yet. The first one is about the shape only. */
export const paint = set => state => {
  const show = layer => layer.map(u => {
    const corner = u % 3 > 0, sides = ['ep', 'par', 'layer'].includes(set) || set === 'cp' && corner;
    return { top: set === 'cs' || set === 'co' && !corner ? 'X' : u < 12 ? 'U' : 'D', side: sides ? SIDE[u % 12] : 'X' };
  });
  return { t: show(state.t), b: show(state.b) };
};
/** One alg or two for each step. With these every position can be solved: tests/test_sq_lessons.py goes through all of them. */
export const FIRST = ['co-1', 'co-2', 'eo-1', 'eo-2', 'cp-2', 'ep-9', 'ep-10', 'par-3'];
const seen = {};
export const stateOf = c => seen[c.setup] ||= apply(solved(), c.setup);
/** The top from above and the bottom from below, or the puzzle from the front. */
export const picOf = (c, size, view = 'flat') => view === '3d' ? sqPic(stateOf(c), size, '3d', paint(likeOf(c))) : `<span class="sqtwo">${sqLayers(stateOf(c), { size: Math.round(size * .72), paint: paint(likeOf(c)) })}</span>`;
/** One layer of a case, for a button. */
export const layerPic = (c, which, size) => sqLayers(stateOf(c), { size, which, paint: paint(likeOf(c)) });
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the layers like this first">${esc(a.turn)}</span> ` : ''}<span class="alg">${esc(a.alg)}</span>`;
export const slicesWord = n => `${n} slice${n === 1 ? '' : 's'}`;
/** In the quiz both layers count at the same time, so it shows them flat. */
export const player = (host, o) => {
  if (o.bare && o.case) { host.innerHTML = `<span class="sqtwo">${sqLayers(apply(solved(), o.setup), { size: 150, paint: paint(likeOf(o.case)) })}</span>`; return {}; }
  return mountSq(host, { ...o, paint: o.paint || (o.step || o.case) && paint(o.step || likeOf(o.case)) });
};
export const odds = c => {
  if (!c.odds) return '';
  const [n, of] = c.odds;
  return ['cs', 'par', 'layer'].includes(c.set) ? '' : `Comes up ${n === 1 ? 'once' : `${n} times`} in ${of} when you get to this step.`;
};
