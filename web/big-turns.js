// A cube of any size as a text of stickers: the turning is a copy of pipeline/nxn.py, and tests/test_big.py holds the two
// against each other. No page is needed here, so that the scramblers can use it in the background.
export const SIDES = 'URFDLB', COLOUR = { U: 'Y', R: 'O', F: 'G', D: 'W', L: 'R', B: 'B' };
export const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
export const AXIS = { R: [0, 1, 1], L: [0, -1, -1], U: [1, 1, 1], D: [1, -1, -1], F: [2, 1, 1], B: [2, -1, -1] };   // axis, side, direction
const SLICE = { M: 'L', E: 'D', S: 'F' }, WHOLE = { x: 'R', y: 'U', z: 'F' };
const TOKEN = /(?:(\d+)?([RLUDFB])(w)?|([rludfb])|([MES])|([xyz]))(2'|2|'|3)?/g;
const quarter = [([x, y, z]) => [x, z, -y], ([x, y, z]) => [-z, y, x], ([x, y, z]) => [y, -x, z]];

export const memo = f => { const kept = new Map(); return (...a) => { const k = a.join(); if (!kept.has(k)) kept.set(k, f(...a)); return kept.get(k); }; };
/** Where every sticker sits: [position, the side it faces]. Positions run from -(n-1) to n-1 in steps of two. */
export const places = memo(n => {
  const c = Array.from({ length: n }, (_, i) => 2 * i - (n - 1)), e = n - 1, out = [];
  for (const s of SIDES) for (let r = 0; r < n; r++) for (let k = 0; k < n; k++)
    out.push([{ U: [c[k], e, c[r]], D: [c[k], -e, -c[r]], F: [c[k], -c[r], e], B: [-c[k], -c[r], -e], R: [e, -c[r], -c[k]], L: [-e, -c[r], c[k]] }[s], NORMAL[s]]);
  return out;
});
const at = memo(n => new Map(places(n).map((p, i) => [p.join('|'), i])));
/** What a move turns: { side, first, last, turns }, the layers counted from that side. */
export function read(token, n) {
  const [, num, side, wide, small, mid, whole, k = ''] = [...token.matchAll(TOKEN)][0], turns = k[0] === '2' ? 2 : k ? 3 : 1;
  if (whole) return { side: WHOLE[whole], first: 1, last: n, turns };
  if (mid) return n % 2 ? { side: SLICE[mid], first: (n + 1) / 2, last: (n + 1) / 2, turns } : { side: SLICE[mid], first: 2, last: n - 1, turns };
  const layers = +(num || (wide || small ? 2 : 1));
  return { side: side || small.toUpperCase(), first: wide || small ? 1 : layers, last: layers, turns };
}
const table = memo((n, token) => {
  const { side, first, last, turns } = read(token, n), [axis, sign, way] = AXIS[side], times = way === 1 ? turns : (4 - turns) % 4, all = places(n), out = all.map((_, i) => i);
  all.forEach(([p, nrm], i) => {
    const layer = (n - 1 - sign * p[axis]) / 2 + 1; if (layer < first || layer > last) return;
    let a = p, b = nrm; for (let t = 0; t < times; t++) { a = quarter[axis](a); b = quarter[axis](b); }
    out[at(n).get([a, b].join('|'))] = i;
  });
  return out;
});
export const parse = alg => [...String(alg).replace(/[\u2018\u2019`]/g, "'").replace(/[()[\],]/g, ' ').matchAll(TOKEN)].map(([, num = '', side, wide = '', small, mid, whole, k = '']) =>
  (small ? `${small.toUpperCase()}w` : side ? num + side + wide : mid || whole) + (k === "2'" ? '2' : k === '3' ? "'" : k));
export const solved = n => [...SIDES].map(s => COLOUR[s].repeat(n * n)).join('');
export const turn = (state, token, n) => table(n, token).map(i => state[i]).join('');
export const apply = (state, alg, n) => parse(alg).reduce((s, t) => turn(s, t, n), state);
/** The moves that take an alg back. */
export const undo = alg => parse(alg).reverse().map(t => t.endsWith('2') ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`).join(' ');
export const netOf = state => { const k = state.length / 6; return Object.fromEntries([...SIDES].map((s, i) => [s, state.slice(i * k, (i + 1) * k)])); };
export const stateOf = net => [...SIDES].map(s => net[s]).join('');
