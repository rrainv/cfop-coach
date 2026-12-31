// Which last-layer cases look like what someone entered. Nothing here touches the page, so tests/test_mega_lessons.py can run it.
import { AROUND, PIECES, SIDES, apply, solved } from './mega3d.js';

export const TURNS = ['', 'U', 'U2', "U2'", "U'"];
export const RING = [...AROUND.U].reverse();                                // the front first, then on to the right
/** The stickers you see around the top: ten on it, and three on each side. */
const PIECE = SIDES.flatMap(f => PIECES[f]);
export const TOP = PIECE.flatMap((p, i) => i > 0 && i < 11 ? [i] : []);
export const BARS = PIECE.flatMap((p, i) => i > 10 && p.includes('U') ? [i] : []);
export const isEdge = i => PIECE[i].length === 2;
const after = {};
const views = c => after[c.id] ||= TURNS.map(t => apply(apply(solved(), c.setup), t));
/** What is grey: `on` has the numbers of the stickers. Gives [case, turns of the top that bring it to the picture].
 *  While edges are wrong the first answer is the case of the edges. When corners and sides are given too, the case that does all in one alg follows. */
export function greyFits(cases, on) {
  const flat = TOP.filter(isEdge).some(i => !on.has(i)), all = [...TOP, ...BARS];
  const fits = (set, look) => cases.filter(c => c.set === set).map(c => [c, [0, 1, 2, 3, 4].filter(k => look.every(i => (views(c)[k][i] === 'U') === on.has(i))).map(k => TURNS[(5 - k) % 5])]).filter(x => x[1].length);
  return flat ? [...fits('eo', all.filter(i => isEdge(i) && i < 11)), ...fits('top', all)] : fits('co', all);
}
const FRONT = SIDES.flatMap(f => PIECES[f].map(p => [f, p])).findIndex(([f, p]) => f === 'F' && p.length === 2 && p.includes('U'));
/** The colours around the top: `row` maps the number of a sticker to the colour of a side. Nobody has to say how they hold the puzzle, so the answer
 *  names colours and no turns: [case, the colour to hold in front, the colour of the edge that the top has to bring to the front]. */
export function homeFits(cases, row) {
  const given = Object.entries(row).map(([i, c]) => [+i, RING.indexOf(c)]), edges = given.filter(([i]) => isEdge(i));
  if (edges.length < 5 && given.length === edges.length && edges.length < 3) return [];
  const fits = (c, k, r, list) => list.every(([i, at]) => RING.indexOf(views(c)[k][i]) === (at + r) % 5);
  const find = (set, list) => cases.filter(c => c.set === set).flatMap(c => { for (let k = 0; k < 5; k++) for (let r = 0; r < 5; r++) if (fits(c, k, r, list)) return [[c, RING[(5 - r) % 5], RING[(RING.indexOf(views(c)[0][FRONT]) - r + 5) % 5]]]; return []; });
  const moved = find('ep', edges); if (!moved.length) return find('cp', given);
  const whole = given.length > edges.length ? find('last', given) : [];     // with the corners given too, the one alg that does both
  return whole.length === 1 ? [...moved, ...whole] : Object.assign(moved, { clash: given.length > edges.length && !whole.length });
}
