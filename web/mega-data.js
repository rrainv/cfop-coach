// The Megaminx cases, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { dressed } from './schemes.js';
import { likeOf } from './own-goals.js';
import { esc } from './html.js';
import { NAMES, PIECES, SIDES, apply, heldAs, mountMega, megaPic, solved } from './mega3d.js';

export const MG = dataOf('mega');
export const SETS = dressed('mega', [
  ['pair', 'Pairs', 'A corner and an edge go into the last slot, below the front and the right side.'], ['keep', 'Pair, edges up', 'The last pair goes in and turns every edge of the top grey side up on the way. Sixty cases for the four easiest shapes of a pair.'], ['eo', 'Edges up', 'Turn the edges of the last layer grey side up.'],
  ['co', 'Corners up', 'Turn the corners grey side up.'], ['ep', 'Edges home', 'Bring the edges to their sides.'], ['cp', 'Corners home', 'Bring the corners to their places. That ends the solve.'], ['top', 'Top in one', 'Edges and corners grey side up with one alg, for the 240 ways in which both are wrong.'],
  ['last', 'Home in one', 'The top is grey. Edges and corners go home with one alg, for the 136 ways in which the edges are wrong.']]);
MG.sets = SETS;
/** How to hold it, said with colours: the side in front, and the edge the top brings there. */
export const holdWords = (front, edge) => `Hold it with ${NAMES[front]} in front. Turn the top until the ${front === edge ? `${NAMES[edge]} edge is there too` : `${NAMES[edge]} edge is at the front`}.`;
/** Every sticker with the piece it is on, as a word. */
const PIECE = SIDES.flatMap(f => PIECES[f].map(p => [...p].sort().join()));
const AT = {}; PIECE.forEach((p, i) => { (AT[p] ||= []).push(i); });
/** Grey for what a step does not look at: later pieces, and colours that do not count yet. */
export const paint = set => state => {
  if (!set || set === 'cp' || set === 'last') return state;
  return state.map((c, i) => {
    const mates = AT[PIECE[i]], last = mates.length > 1 && mates.some(j => state[j] === 'U'), corner = mates.length === 3;
    if (!last) return c;
    if (set === 'pair' || (set === 'eo' || set === 'keep') && corner) return 'X';
    return set === 'ep' && !corner || c === 'U' ? c : 'X';
  });
};
/** For a lesson: how it is held, and which pieces have their colours. The part around white always has them. */
export const lessonPaint = c => state => {
  const s = c.held ? heldAs(...c.held)(state) : state; if (!c.see) return s;
  return s.map((x, i) => { const own = AT[PIECE[i]].map(j => s[j]); return own.length === 1 || own.every(k => k[0] === 'D') || c.see.includes([...own].sort().join(' ')) ? x : 'X'; });
};
const seen = {};
export const stateOf = c => seen[c.setup] ||= apply(solved(), c.setup);
/** From above a pair would be out of sight, so it is always drawn whole. */
export const picOf = (c, size, view = 'flat') => megaPic(paint(likeOf(c))(stateOf(c)), size, ['pair', 'keep'].includes(likeOf(c)) ? '3d' : view);
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the top like this first">${esc(a.turn)}</span> ` : ''}<span class="alg">${esc(a.alg)}</span>`;
export const player = (host, o) => mountMega(host, { ...o, paint: o.paint || paint(o.step || o.case && likeOf(o.case)) });
export const odds = c => {
  if (!c.odds) return '';
  const [n, of] = c.odds;
  return c.set === 'pair' ? '' : c.set === 'keep' ? 'One of the sixteen ways in which the edges can lie with this shape of the pair.' : `Comes up ${n === 1 ? 'once' : `${n} times`} in ${of} when you get to this step.`;
};
