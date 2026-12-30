// One alg, several cases: what the mirror image of a last-layer alg and the same moves backwards solve. Worked out by turning the cube,
// so it holds for your own algs too. No page code: tests/test_alg_kin.py checks it with the simulator over the whole library.
import { apply, parse, solved } from './cube3d.js';
import { mirror } from './oh-rules.js';

export const backwards = alg => parse(alg).reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
const HOME = { Y: [1, 1], W: [1, -1], G: [2, 1], B: [2, -1], O: [0, 1], R: [0, -1] };
/** The stickers of a cube that was turned as a whole, put back with yellow on top and green in front. */
function upright(stickers) {
  const at = {}; for (const [p, n, c] of stickers) if (p.filter(Boolean).length === 1) at[n] = HOME[c];
  const go = v => { const out = [0, 0, 0]; v.forEach((x, i) => { if (!x) return; const unit = [0, 0, 0]; unit[i] = x; const [axis, sign] = at[unit]; out[axis] = sign; }); return out; };
  return stickers.map(([p, n, c]) => [go(p), go(n), c]);
}
const ROW = [-1, 0, 1], CELLS = [...ROW.flatMap(z => ROW.map(x => [[x, 1, z], [0, 1, 0]])), ...ROW.map(x => [[x, 1, 1], [0, 0, 1]]), ...[1, 0, -1].map(z => [[1, 1, z], [1, 0, 0]]),
  ...[1, 0, -1].map(x => [[x, 1, -1], [0, 0, -1]]), ...ROW.map(z => [[-1, 1, z], [-1, 0, 0]])];
const centres = s => s.filter(([p]) => p.filter(Boolean).length === 1).map(([, n, c]) => `${n}${c}`).sort().join();
const HOLDS = new Map(['', 'x', 'x2', "x'", 'z', "z'"].flatMap(a => ['', 'y', 'y2', "y'"].map(b => { const t = `${b} ${a}`.trim(); return [centres(apply(solved(), t)), t]; })));
/** How an alg leaves the whole cube turned, as moves. */
const drift = alg => HOLDS.get(centres(apply(solved(), alg)));
/** The way back, begun with yellow on top: an alg that ends tilted needs that tilt in front. A turn of the whole cube at the end is left out. */
export function wayBack(alg) {
  const lean = drift(alg), moves = [...(/[xz]/.test(lean) ? parse(lean) : []), ...parse(backwards(alg))];
  while ('xyz'.includes(moves.at(-1)?.[0])) moves.pop();
  return moves.join(' ');
}
/** Moves that lead from a solved cube to the case an alg solves, held the way the alg starts. */
export const before = alg => `${drift(alg)} ${backwards(alg)}`.trim();
/** The last layer as it lies before the alg: the nine stickers of the top, then front, right, back and left, each from its left end. */
export function look(setup) {
  const seen = new Map(upright(apply(solved(), setup)).map(([p, n, c]) => [`${p}|${n}`, c]));
  return CELLS.map(([p, n]) => seen.get(`${p}|${n}`)).join('');
}
const quarter = v => [6, 3, 0, 7, 4, 1, 8, 5, 2].map(i => v[i]).join('') + v.slice(12) + v.slice(9, 12);       // the top turned once, like a clock
const NEXT = { G: 'O', O: 'B', B: 'R', R: 'G' };
const least = list => list.reduce((a, b) => a < b ? a : b);
const around = v => { const out = [v]; for (let i = 0; i < 3; i++) out.push(quarter(out.at(-1))); return out; };
const plain = v => v.replace(/[^Y]/g, '.');
/** The same for every way the top can be turned, and for PLL also for every colour that can be in front. */
const keyOf = (stage, view) => {
  if (stage === 'oll') return least(around(plain(view)));
  const all = []; let v = view; for (let i = 0; i < 4; i++) { all.push(...around(v)); v = [...v].map(c => NEXT[c] || c).join(''); }
  return least(all);
};
const books = new WeakMap();
const bookOf = (stage, cases) => { if (!books.has(cases)) books.set(cases, new Map(cases.map(c => [keyOf(stage, look(c.fixed_setup)), String(c.id)]))); return books.get(cases); };
const tidy = alg => parse(alg).join(' ');

/** [{ way: 'mirror' | 'back' | 'both', alg, id, view }]: the case each one solves, and how the cube lies before it. An alg that comes out twice is listed once. */
export function kinOf(stage, cases, alg) {
  const book = bookOf(stage, cases), seen = new Set([tidy(alg)]), m = mirror(tidy(alg));
  return [['mirror', m], ['back', wayBack(alg)], ['both', wayBack(m)]].flatMap(([way, a]) => {
    if (seen.has(a)) return []; seen.add(a);
    const view = look(before(a)), id = book.get(keyOf(stage, view));
    return id ? [{ way, alg: a, id, view }] : [];
  });
}
/** The strings svg.js draws from. */
export const maskOf = view => { const v = [...view].map(c => c === 'Y' ? '1' : '0').join(''), rev = s => [...s].reverse().join(''); return v.slice(0, 9) + rev(v.slice(15, 18)) + rev(v.slice(12, 15)) + v.slice(9, 12) + v.slice(18); };
export const pllOf = view => { const s = i => view.slice(9 + 3 * i, 12 + 3 * i); return [`${view.slice(0, 9)}${s(0)}GGGGGG${s(1)}OOOOOO`, `${[...s(2)].reverse().join('')}${s(3)}`]; };
