// Random positions as scrambles, for whole solves and for parts of one. The solvers write each position as moves, so a scramble
// says nothing about how it was made. Runs in the background (scramble-worker.js) and in the tests.
import * as three from './solver3.js';
import * as four from './solver4.js';

/** A whole number below n, every one equally likely. */
export function below(n) {
  const most = Math.floor(4294967296 / n) * n, box = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(box); while (box[0] >= most);
  return box[0] % n;
}
const shuffled = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const one = list => list[below(list.length)];
/** Turns that add up to nothing, one for each place. */
const turned = (n, base) => { const t = Array.from({ length: n - 1 }, () => below(base)); return [...t, (base - t.reduce((a, b) => a + b, 0) % base) % base]; };

/** A random position in which only these corners and edges move among each other. */
export function position(corners, edges) {
  const s = { cp: [...three.SOLVED.cp], co: [...three.SOLVED.co], ep: [...three.SOLVED.ep], eo: [...three.SOLVED.eo] };
  const put = (list, at, way, base) => { if (!list.length) return; const p = shuffled(list), t = turned(list.length, base); list.forEach((x, i) => { at[x] = p[i]; way[x] = t[i]; }); };
  put(corners, s.cp, s.co, 3); put(edges, s.ep, s.eo, 2);
  if (three.parity(s.cp) !== three.parity(s.ep)) { const [at, list] = edges.length > 1 ? [s.ep, edges] : [s.cp, corners], [a, b] = list; [at[a], at[b]] = [at[b], at[a]]; }      // two pieces alone cannot be swapped
  return s;
}
const C = name => three.CORNER_NAMES.findIndex(x => [...name].every(f => x.includes(f))), E = name => three.EDGE_NAMES.findIndex(x => [...name].every(f => x.includes(f)));
const CORNERS = three.SOLVED.cp, EDGES = three.SOLVED.ep;
const TOP = ['UFR', 'UFL', 'UBL', 'UBR'].map(C), TOP_EDGES = ['UF', 'UL', 'UB', 'UR'].map(E);
const write3 = s => three.undo(three.solve(s, 21)).join(' ');
/** Moves of two layers in turn. */
const twoLayers = (a, b, n) => Array.from({ length: n }, (_, i) => [a, b][i % 2] + one(['', '2', "'"])).join(' ');

/** A cross on the white side, which is on top while you scramble, that needs at most n moves. */
function easyCross(n) {
  let walk = [], last = ''; while (walk.length < n) { const t = one(three.TOKENS); if (t[0] !== last) { walk.push(t); last = t[0]; } }
  const s = three.play(three.SOLVED, walk), there = new Map(TOP_EDGES.map(e => { const at = s.ep.indexOf(e); return [at, [e, s.eo[at]]]; }));
  const spots = EDGES.filter(p => !there.has(p)), rest = shuffled(EDGES.filter(e => !TOP_EDGES.includes(e))), eo = [...s.eo], ep = [...s.ep];
  spots.forEach((p, i) => { ep[p] = rest[i]; eo[p] = below(2); }); eo[spots[0]] ^= eo.reduce((a, b) => a ^ b, 0);
  const c = position(CORNERS, []); if (three.parity(c.cp) !== three.parity(ep)) [ep[spots[0]], ep[spots[1]]] = [ep[spots[1]], ep[spots[0]]];
  return { cp: c.cp, co: c.co, ep, eo };
}

// ---------------- 4x4 ----------------
const whole4 = () => ({ centres: shuffled(four.SOLVED.centres), wings: shuffled(four.SOLVED.wings), cp: shuffled(four.SOLVED.cp), co: turned(8, 3) });
/** A 4x4 whose centres are done, with its edges in pairs. With `top`, only the last layer is open. Each edge may be flipped and two may be
 *  swapped, which is the parity a 3x3 cannot have. */
function paired(top) {
  const free = four.EDGE_NAMES.map((x, i) => i).filter(i => !top || four.EDGE_NAMES[i].includes('U')), wings = [...four.SOLVED.wings], order = shuffled(free), cp = [...four.SOLVED.cp], co = [...four.SOLVED.co];
  free.forEach((at, i) => { const e = order[i], other = below(2); wings[at] = e + 12 * other; wings[at + 12] = e + 12 * (1 - other); });
  const spots = cp.filter(c => !top || four.CORNER_NAMES[c].includes('U')), p = shuffled(spots), t = turned(spots.length, 3); spots.forEach((x, i) => { cp[x] = p[i]; co[x] = t[i]; });
  return { centres: [...four.SOLVED.centres], wings, cp, co };
}
const ROUND = Object.fromEntries(['x', 'y', 'z'].map(r => { const perm = three.permOf(3, r), mid = f => f * 9 + 4; return [r, Object.fromEntries([...'URFDLB'].map((f, i) => ['URFDLB'[Math.floor(perm[mid(i)] / 9)], f]))]; }));    // where a turn of the whole cube takes each side
const OPPOSITE = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' }, TIMES = { '': 1, 2: 2, "'": 3 };
const turnOf = { U: ['y', 1], R: ['x', 1], F: ['z', 1], D: ['y', 3], L: ['x', 3], B: ['z', 3] };
/** The solver ends with the cube held any way, so its moves undone begin that way too. Two layers may as well be turned from the other
 *  side, which leaves the cube held differently: some of the wide turns are written like that, until it begins and ends held as it should. */
export function straight(moves, start) {
  const wide = moves.map((m, i) => i).filter(i => moves[i][1] === 'w'), go = (map, [r, k]) => { let m = map; for (let i = 0; i < k; i++) m = Object.fromEntries(Object.entries(m).map(([a, b]) => [a, ROUND[r][b]])); return m; };
  for (let pick = 0; pick < Math.min(1 << wide.length, 65536); pick++) {
    let map = start; const out = moves.map((m, i) => {
      const side = map[m[0]], at = wide.indexOf(i), rest = m.slice(m[1] === 'w' ? 2 : 1);
      if (at < 0 || !(pick >> at & 1)) return side + m.slice(1);
      const [r, k] = turnOf[side]; map = go(map, [r, (4 - k * TIMES[rest] % 4) % 4]); return `${OPPOSITE[side]}w${rest}`;
    });
    if (Object.entries(map).every(([a, b]) => a === b)) return out;
  }
  return null;
}
// How long one try may take, and how the solver looks. Most of the cube is done in the last two kinds, where one grouping finds shorter ways.
export const TRY = { whole: { ms: 3000 }, edges: { ms: 4000 }, most: { ms: 700, tries: 3, groupings: 1, hurry: 400 } };
const pick = (a, b) => a.flatMap(x => b.map(y => [...x, y])), ends = ["'", ''], any = ['', '2', "'"];
const ONE_TURN = ['R', 'U', 'F', 'Rw', 'Uw', 'Fw'].flatMap(t => any.map(k => [t + k]));
const turnsOf = (...list) => list.reduce((ways, [t, how]) => pick(ways, how.map(k => t + k)), [[]]);
// with the centres done and the edges not, wide turns alone seldom lead anywhere; of five mixtures this one worked far most often
const BEGIN = { most: turnsOf(['Rw', ends], ['Uw', ends], ['Fw', ends], ['Rw', any]), edges: turnsOf(['Rw', ends], ['U2', ['']], ['Fw', ends], ['R2', ['']], ['Uw', ends], ['F2', ['']], ['Rw', ends], ['U', ends]) };
/** A scramble that ends in this position. `kind`: nothing for a whole cube, else how much of it is done (see TRY). */
export function write4(state, kind, solver = four.solveFour) {
  // Some beginnings lead the solver nowhere, however long it looks, while the next one is quick. So a try that takes long is given up and
  // the same position is begun with other turns, none of them twice. To draw another position instead would leave the hard ones out.
  // A cube with finished parts is a poor start, so a few turns always break them up first. Whoever has a slow computer gets more time
  // from round to round
  const limits = TRY[kind || 'whole'];
  for (let round = 0; round < 6; round++) for (const first of kind ? shuffled(BEGIN[kind]) : [...round ? [] : [[]], ...shuffled(ONE_TURN)]) {
    const rest = solver(four.play(state, first), { ...limits, ms: limits.ms * (1 + round), patience: 0 }); if (!rest) continue;
    const way = first.length ? four.shorten([...first, ...rest]) : rest, back = three.undo(way); if (!kind) return back.join(' ');
    const end = four.facesOf(four.play(state, way)), start = Object.fromEntries([...'URFDLB'].map((f, i) => [f, end[i * 16]])), text = straight(back, start);
    if (text) return text.join(' ');
  }
  throw new Error('No scramble was found. Try again.');
}

const MAKE = {
  '3x3': () => write3(position(CORNERS, EDGES)),
  corners: () => write3(position(CORNERS, [])),
  edges: () => write3(position([], EDGES)),
  lsll: () => write3(position([...TOP, C('DFR')], [...TOP_EDGES, E('FR')])),
  ll: () => write3(position(TOP, TOP_EDGES)),
  rug: () => twoLayers('R', 'U', 24),
  lse: () => twoLayers('M', 'U', 15).replace(/M\b(?!['2])/g, "M'"),
  '4x4': () => write4(whole4()),
  '4x4-edges': () => write4({ ...whole4(), centres: [...four.SOLVED.centres] }, 'edges'),
  '4x4-three': () => write4(paired(false), 'most'),
  '4x4-ll': () => write4(paired(true), 'most'),
};
/** One scramble. `easy:4` is a cross of at most four moves. */
export function make(kind) {
  for (let i = 0; i < 20; i++) {
    const text = kind.startsWith('easy:') ? write3(easyCross(Math.min(8, Math.max(1, +kind.slice(5) || 4)))) : MAKE[kind]();
    if (text && text.split(' ').length > 1) return text;                       // a solved cube is no scramble
  }
  throw new Error('No scramble was found. Try again.');
}
export const KINDS = Object.keys(MAKE);
