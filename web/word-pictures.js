// The small pictures of the glossary: one cube drawn from the front corner, with the stickers a word is about in colour.
// Strings only, so tests/test_words.py can run it.
const HIDE = 'var(--c-X)';
const COLOUR = { Y: 'var(--c-Y)', G: 'var(--c-G)', O: 'var(--c-O)', R: 'var(--c-R)', B: 'var(--c-B)', W: 'var(--c-W)', L: 'var(--fg)' };

/** `paint(face, row, column)` gives a colour letter or nothing. Rows go down, columns to the right, as you see each side. */
export function cube(paint, n = 3) {
  const s = 34 / n, at = (x, y, z) => [(40 + (x - z) * s * .866).toFixed(1), (4 + (x + z) * s * .5 + (n - y) * s).toFixed(1)].join(' ');
  const quad = (p, face, r, c) => `<path d="M${p.join('L')}Z" fill="${COLOUR[paint(face, r, c)] || HIDE}"/>`; let out = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    out += quad([at(c, n, r), at(c + 1, n, r), at(c + 1, n, r + 1), at(c, n, r + 1)], 'U', r, c)
      + quad([at(c, n - r, n), at(c + 1, n - r, n), at(c + 1, n - r - 1, n), at(c, n - r - 1, n)], 'F', r, c)
      + quad([at(n, n - r, n - c), at(n, n - r, n - c - 1), at(n, n - r - 1, n - c - 1), at(n, n - r - 1, n - c)], 'R', r, c);
  }
  return `<svg viewBox="8 2 64 72" aria-hidden="true"><g stroke="var(--tile-stroke)" stroke-width="1.4" stroke-linejoin="round">${out}</g></svg>`;
}
const list = (spec, n) => { const on = {}; for (const [k, v] of Object.entries(spec)) for (const x of k.split(' ')) on[x] = v; return cube((f, r, c) => on[f + r + c] || on[f], n); };
const chips = (...x) => `<span class="wchips">${x.map(t => `<b>${t}</b>`).join('')}</span>`;
const big = (text, under = '') => `<span class="wbig"><b>${text}</b>${under ? `<i>${under}</i>` : ''}</span>`;
const ring = () => `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="var(--muted)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M41 15a21 21 0 0 1 11 20M50 30l2.4 5.6 4.4-4.2M43 51a21 21 0 0 1-23 0M25.600 55l-6-4.200 6.600-3M12 35a21 21 0 0 1 11-20M17.200 15l6-.4-1.800 5.800"/></g><g fill="var(--fg)"><circle cx="32" cy="11" r="6"/><circle cx="50" cy="43" r="6"/><circle cx="14" cy="43" r="6"/></g></svg>`;
const YELLOW = { U: 'Y' }, LOWER = { 'F10 F11 F12 F20 F21 F22': 'G', 'R10 R11 R12 R20 R21 R22': 'O' };

export const PICTURES = {
  cfop: () => big('CFOP'), cross: () => list({ 'U01 U10 U11 U12 U21': 'W', 'F01 F11': 'G', 'R01 R11': 'R' }), xcross: () => list({ 'F21 F11 F12 F22': 'G', 'R21 R11 R10 R20': 'O' }),
  f2l: () => list({ U11: 'Y', ...LOWER }), slot: () => list({ 'F12 F22 R10 R20': 'L' }), pair: () => list({ 'U22 U12': 'G', 'R00 R01': 'O', F02: 'W' }),
  oll: () => list(YELLOW), pll: () => list({ U: 'Y', F01: 'G', 'F00 F02 R01': 'O', 'R00 R02': 'B', ...LOWER }), twolook: () => list({ 'U01 U10 U11 U12 U21': 'Y' }),
  auf: () => list({ U: 'L', 'F00 F01 F02 R00 R01 R02': 'L' }), preauf: () => chips("U'", '…'), neutral: () => list({ U: 'W', F: 'G', R: 'R' }), keyhole: () => list({ F12: 'G', R10: 'O', 'F22 R20': 'L' }),
  inspection: () => big('15', 'seconds'), lookahead: () => list({ 'U22 F02 R00': 'L', 'F12 R10': 'G' }), recognition: () => list({ 'F00 F02': 'G', 'R00 R01': 'O' }),
  headlights: () => list({ U: 'Y', 'F00 F02': 'G' }), block: () => list({ U: 'Y', 'F00 F01': 'G' }), bar: () => list({ U: 'Y', 'F00 F01 F02': 'G' }), lopsided: () => list({ U11: 'Y', 'F00 F01': 'Y' }),
  lookalike: () => `<span class="wtwo">${list({ 'U01 U10 U11 U12 U21 F00': 'Y' })}${list({ 'U01 U10 U11 U12 U21 F02': 'Y' })}</span>`,
  alg: () => chips('R', 'U', "R'", 'U', 'R', 'U2', "R'"), trigger: () => chips('R', 'U', "R'", "U'"), setup: () => chips('S', '→', 'alg'),
  wide: () => list({ 'U01 U02 U11 U12 U21 U22 F01 F02 F11 F12 F21 F22 R': 'L' }), slice: () => list({ 'U01 U11 U21 F01 F11 F21': 'L' }), rotation: () => big('x y z'),
  stm: () => big('M = 1'), tps: () => big('5', 'turns a second'), eo: () => list({ 'U11': 'Y', F01: 'Y', U21: 'G' }), regrip: () => chips("R'", '|', 'F'), lockup: () => chips('R', '×', 'U'),
  review: () => chips('1', '3', '7', '16'), pb: () => big('PB'), average: () => `<span class="wchips"><i>8.9</i><b>9.6</b><b>10.1</b><b>10.4</b><i>14.2</i></span>`, dnf: () => big('DNF'), plustwo: () => big('+2'),
  buffer: () => list({ 'U12 R01': 'L' }), tracing: () => chips('G', 'K', 'T'), cycle: ring, memo: () => big('G K', 'as one picture'), setupmoves: () => chips('S', 'alg', "S'"), commutator: () => chips('A', 'B', "A'", "B'"), insert: () => list({ 'U22 F02 R00': 'L' }), conjugate: () => chips('S', 'A', "S'"),
  parity: () => list({ 'U21 F01': 'L', 'U12 R01': 'L' }), wing: () => list({ 'U31 F01': 'L' }, 4), centrepiece: () => list({ 'U11 U12 U21 U22': 'Y' }, 4), reduction: () => `<span class="wtwo">${cube((f, r, c) => f === 'U' ? 'Y' : 0, 5)}${list(YELLOW)}</span>`,
  skeleton: () => list({ 'U22 F02 R00 U20 F00': 'L' }), domino: () => list({ U: 'Y', F: 'G', R: 'O' }), niss: () => chips('scramble', '⇄'),
};
