// The count of the parity page, without the page: a copy of count() in pipeline/sq1_parity.py (tests/test_sq_parity.py holds
// the two against each other). Pieces are read clockwise on each layer as you look at it, from the front end of the cut line:
// the top from place 11 down, the bottom from place 0 up.
import { apply, solved, turn } from './sq3d.js';
export const COLOUR_WORDS = ['red', 'green', 'orange', 'blue'];
export const piece = u => 8 * Math.floor(u / 12) + 2 * Math.floor(u % 12 / 3) + (u % 3 > 0 ? 1 : 0);
const corner = u => u % 3 > 0;
const ORDER = { t: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0], b: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };

/** Every piece in the order of the count: { layer, at (its first place), unit }. */
export function read(state) {
  const out = [];
  let seen = null;
  for (const layer of ['t', 'b']) {
    for (const i of ORDER[layer]) {
      const u = state[layer][i];
      if (piece(u) === seen) continue;
      seen = piece(u);
      out.push({ layer, at: piece(state[layer][(i + 11) % 12]) === seen ? (i + 11) % 12 : i, unit: u });
    }
  }
  return out;
}
/** The swaps that put the colours (0 to 3) in order, each with the line as it is after it. */
export function swapsOf(colours) {
  const have = [...colours], out = [];
  [...colours].sort().forEach((c, i) => {
    if (have[i] === c) return;
    const j = have.indexOf(c, i);
    [have[i], have[j]] = [have[j], have[i]];
    out.push([...have]);
  });
  return out;
}
/** For the corners or the edges: the pieces in order and the three numbers. */
export function kind(state, corners) {
  const list = read(state).filter(p => corner(p.unit) === corners).map((p, i) => ({ ...p, place: i + 1, yellow: p.unit < 12, colour: Math.floor(p.unit % 12 / 3) }));
  const yellow = list.filter(p => p.yellow).map(p => p.colour), white = list.filter(p => !p.yellow).map(p => p.colour);
  const odd = list.filter(p => p.yellow && p.place % 2 === 1).length;
  return { list, odd, yellow, white, yellowSwaps: swapsOf(yellow), whiteSwaps: swapsOf(white) };
}
export function countOf(state) {
  const corners = kind(state, true), edges = kind(state, false);
  const total = [corners, edges].reduce((n, k) => n + k.odd + k.yellowSwaps.length + k.whiteSwaps.length, 0);
  return { corners, edges, total };
}
/** Another position of the same shape: the same places for corners and edges, the pieces mixed. */
export function mix(state, random = Math.random) {
  const shuffled = () => { const a = [0, 1, 2, 3, 4, 5, 6, 7]; for (let i = 7; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const corners = shuffled(), edges = shuffled();
  const layers = ['t', 'b'].map((key, layer) => {
    const from = state[key], out = [];
    for (let i = 0; i < 12;) {
      if (i < 11 && piece(from[i]) === piece(from[i + 1])) {
        const p = corners.shift(), a = 12 * Math.floor(p / 4) + 3 * (p % 4) + 1;
        const pair = Math.floor(p / 4) === layer ? [a, a + 1] : [a + 1, a];
        out.push(...pair); i += 2;
      } else {
        const p = edges.shift();
        out.push(12 * Math.floor(p / 4) + 3 * (p % 4)); i += 1;
      }
    }
    return out;
  });
  return { ...state, t: layers[0], b: layers[1] };
}

/** Any order of the pieces in two square layers, turned back by one slice: how many corners will be wrong on top? */
export function lastSlice() {
  const pick = list => list[Math.floor(Math.random() * list.length)], shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const cs = shuffled([...Array(8).keys()]), es = shuffled([...Array(8).keys()]), state = solved(), at = { c: [1, 4, 7, 10], e: [0, 3, 6, 9] };
  const unit = (n, k) => (n > 3 ? 12 : 0) + at[k][n % 4];
  ['t', 'b'].forEach((key, l) => [0, 1, 2, 3].forEach(i => {
    const c = unit(cs[l * 4 + i], 'c'); state[key][at.c[i]] = c; state[key][at.c[i] + 1] = c + 1; state[key][at.e[i]] = unit(es[l * 4 + i], 'e');
  }));
  const after = apply(state, pick(['0,0', '0,3', '3,0', '1,0', '0,-1', '1,3', '3,-1'])), before = turn(after, '/'), wrong = after.t.filter((u, i) => u > 11 && (u % 3 === 1)).length;
  return { before, wrong };
}
