// The star of the Megaminx: how far it is from done, and every shortest way to do it. No page code here: tests/test_star.py holds it
// against the simulator. White is at the bottom (D), as in mega3d.js. A star is five numbers, one for each white edge: where its white sticker lies.
import { AROUND, PIECES, SIDES, heldAs, parse, solved, turn } from './mega3d.js';

const COLOURS = AROUND.D, MARKS = ['', '2', "2'", "'"];
export const TURNS = SIDES.flatMap(f => MARKS.map(m => f + m));             // turn 4 * n + k is side n, k + 1 fifths
const STICKERS = SIDES.flatMap(f => PIECES[f].map(p => [p, f]));
const EDGE = STICKERS.flatMap(([p], i) => p.length === 2 ? [i] : []), NTH = new Map(EDGE.map((i, n) => [i, n]));
const same = (p, q) => p.length === q.length && p.every(x => q.includes(x));
const at = (p, f) => STICKERS.findIndex(([q, g]) => g === f && same(p, q));
/** GO[turn][n]: where edge sticker n goes. */
const GO = TURNS.map(m => { const out = new Uint8Array(60); turn(STICKERS.map((_, i) => i), m).forEach((from, to) => { if (NTH.has(from)) out[NTH.get(from)] = NTH.get(to); }); return out; });
export const DONE = COLOURS.map(c => NTH.get(at(['D', c], 'D')));
const PARTNER = EDGE.map(i => { const [p, f] = STICKERS[i]; return at(p, p.find(x => x !== f)); });
/** The star of a puzzle that is held with white at the bottom. */
export const starOf = state => COLOURS.map(c => EDGE.findIndex((i, n) => state[i] === 'D' && state[PARTNER[n]] === c));
/** Where an edge sticker is: the side it is on, and the side its edge shares with it. */
export const placeOf = n => { const [p, f] = STICKERS[EDGE[n]]; return [f, p.find(x => x !== f)]; };
export const turnStar = (star, t) => star.map(x => GO[t][x]);

// Two sides that do not touch can be turned in either order, so only one order is tried: a turn may not come after a turn that it could
// have been done before, when its side is the earlier one in the list. Then every way turns up once.
const TOUCH = SIDES.map(g => SIDES.map(f => AROUND[g].includes(f)));
function inOrder(path, i) {
  for (let k = path.length - 1; k >= 0; k--) { const g = path[k] >> 2; if (g === i) return false; if (TOUCH[g][i]) return true; if (g > i) return false; }
  return true;
}

// How many turns three of the edges need at least, for all ten threes. Every table holds a number for each of 60 * 60 * 60 places.
const THREES = [0, 1, 2].flatMap(a => [1, 2, 3].flatMap(b => [2, 3, 4].flatMap(c => a < b && b < c ? [[a, b, c]] : [])));
let tables = null;
function table([a, b, c]) {
  const far = new Uint8Array(216000).fill(255); let edge = [DONE[a] * 3600 + DONE[b] * 60 + DONE[c]], n = 0; far[edge[0]] = 0;
  while (edge.length) {
    const next = []; n++;
    for (const s of edge) { const x = s / 3600 | 0, y = (s / 60 | 0) % 60, z = s % 60; for (const g of GO) { const q = g[x] * 3600 + g[y] * 60 + g[z]; if (far[q] === 255) { far[q] = n; next.push(q); } } }
    edge = next;
  }
  return far;
}
const tooFar = (s, more) => { for (let i = 0; i < 10; i++) { const t = THREES[i]; if (tables[i][(s[t[0]] * 60 + s[t[1]]) * 60 + s[t[2]]] > more) return true; } return false; };

// Every star that is at most NEAR turns from done, in a table that is searched by the number of the star: that number, and in SURE how far it is.
// Filling both takes about a second, once.
const NEAR = 5, SIZE = 1 << 21;
const number = s => (((s[0] * 60 + s[1]) * 60 + s[2]) * 60 + s[3]) * 60 + s[4];
const slotOf = n => Math.imul(n, 0x9E3779B1) >>> 11;
let near = null, sure = null;
function find(n) { let i = slotOf(n); while (near[i] && near[i] !== n) i = (i + 1) % SIZE; return i; }
function fill() {
  tables = THREES.map(table); near = new Uint32Array(SIZE); sure = new Uint8Array(SIZE);
  near[find(number(DONE))] = number(DONE); let edge = [DONE];
  for (let d = 1; d <= NEAR; d++) {
    const next = [];
    for (const [a, b, c1, e, f] of edge) for (const g of GO) {
      const s = [g[a], g[b], g[c1], g[e], g[f]], n = number(s), i = find(n);
      if (!near[i]) { near[i] = n; sure[i] = d; if (d < NEAR) next.push(s); }
    }
    edge = next;
  }
}
/** How many turns are left, when that is NEAR or fewer. Otherwise 99, which means more. */
const left = s => { const i = find(number(s)); return near[i] ? sure[i] : 99; };

/** Ways to finish the star in exactly `n` turns, as lists of turn numbers, up to `most` of them. Orders of sides that do not touch count once. */
export function waysIn(star, n, most = 1) {
  if (!near) fill();
  const out = [], path = [];
  const go = (s, more) => {
    if (tooFar(s, more) || more <= NEAR && left(s) > more) return;
    if (!more) { out.push([...path]); return; }
    for (let i = 0; i < 12; i++) {
      if (!inOrder(path, i)) continue;
      for (let k = 0; k < 4; k++) {
        path.push(4 * i + k); go(turnStar(s, 4 * i + k), more - 1); path.pop();
        if (out.length >= most) return;
      }
    }
  };
  go(star, n);
  return out;
}
/** How many turns the star needs. Looks no further than `limit` and then says Infinity. `from`: it cannot be fewer. */
export function distance(star, limit = 20, from = 0) {
  if (!near) fill();
  const n = left(star); if (n < 99) return n <= limit ? n : Infinity;
  for (let d = Math.max(NEAR + 1, from); d <= limit; d++) if (waysIn(star, d).length) return d;
  return Infinity;
}

// ---------- how it is held, and what someone turns ----------
/** The two ways to hold it: white on top with green in front, as for a scramble, and white at the bottom with light green in front. */
export const HOLDS = { top: ['D', 'DB'], bottom: ['U', 'F'] };
/** The side of the solver that each side has in this hold, and the other way round. */
const seen = Object.fromEntries(Object.entries(HOLDS).map(([h, c]) => { const to = heldAs(...c)(SIDES); return [h, Object.fromEntries(SIDES.map((f, i) => [f, to[i]]))]; }));
const cut = m => { const [, f, k] = m.match(/^([A-Zy]+)(.*)$/); return [f, k]; };
/** What someone turns in this hold, as turns of the solver. y may be used, and so may the large turns of a scramble: R++ with the left side held
 *  still is the same as a turn of the left side, and then the puzzle lies another way. */
export function turnsOf(text, hold = 'top') {
  let s = heldAs(...HOLDS[hold])(solved());
  return parse(text).flatMap(m => {
    const [f, k] = cut(m), big = k === '++' || k === '--', still = big ? { R: 'L', D: 'U' }[f] : f, side = f === 'y' ? '' : s[11 * SIDES.indexOf(still)];
    s = turn(s, m);
    return f === 'y' ? [] : [4 * SIDES.indexOf(side) + (big ? k === '++' ? 1 : 2 : MARKS.indexOf(k))];
  });
}
/** Turns of the solver as they are written in this hold. */
export const nameOf = (t, hold = 'top') => SIDES.find(f => seen[hold][f] === SIDES[t >> 2]) + MARKS[t & 3];
export const named = (turns, hold = 'top') => turns.map(t => nameOf(t, hold)).join(' ');
export const after = (star, turns) => turns.reduce(turnStar, star);
/** The words that are no moves, so that they can be named. Large turns are for scrambles only. */
export const strange = text => String(text).replace(/[()[\],]/g, ' ').replace(/’/g, "'").replace(/'2/g, "2'").split(/\s+/).filter(w => w && (/[+-]/.test(w) || parse(w).join('') !== w));

// How hard a side is to reach: the five around the top are easy, the ones below need another grip.
const REACH = { U: 1, F: 1.2, R: 1, L: 1.1, BR: 1.5, BL: 1.6, DR: 1.8, DL: 1.8, DBR: 2.4, DBL: 2.4, DB: 2.8, D: 2.2 };
export const effort = (turns, hold = 'top') => turns.reduce((n, t) => n + REACH[cut(nameOf(t, hold))[0]] + (t % 4 === 1 || t % 4 === 2 ? .2 : 0), 0);
/** The shortest ways, the easiest to turn first. */
export const shortest = (star, hold = 'top', most = 5) => {
  const n = distance(star); return { n, ways: waysIn(star, n, 400).sort((a, b) => effort(a, hold) - effort(b, hold)).slice(0, most) };
};

const report = (states, left) => ({ ok: !left[left.length - 1], left, lost: left.flatMap((n, i) => i && n >= left[i - 1] ? [i - 1] : []), home: states[states.length - 1].filter((x, i) => x === DONE[i]).length });
const path = (star, turns) => { const out = [star]; for (const t of turns) out.push(turnStar(out[out.length - 1], t)); return out; };
const next = (left, s) => { left.push(distance(s, 20, (left[left.length - 1] || 0) - 1)); return left; };      // one turn changes it by one at most
/** What each turn did: `left` has how far the star is before the first turn and after every one, `lost` the turns that brought it no closer. */
export function judge(star, turns) { const states = path(star, turns); return report(states, states.reduce(next, [])); }
/** The same with a rest after every turn, so that the page stays awake: a long detour takes seconds. Gives null when `on` says to stop. */
export async function judgeInSteps(star, turns, on) {
  const states = path(star, turns), left = [];
  for (const s of states) { await new Promise(r => setTimeout(r)); if (!on()) return null; next(left, s); }
  return report(states, left);
}
const RINGS = ['U', 'F', 'R', 'BR', 'BL', 'L'];
/** Moves for a puzzle with a finished star, held with white on top, after which the star needs exactly `n` turns. They are longer than the way back. */
export function shortSetup(n, rnd = Math.random) {
  for (;;) {
    const out = [], len = n + 2 + Math.floor(rnd() * 3); let last = '';
    while (out.length < len) { const f = RINGS[Math.floor(rnd() * 6)]; if (f !== last) out.push((last = f) + MARKS[Math.floor(rnd() * 4)]); }
    if (distance(after(DONE, turnsOf(out.join(' '))), n) === n) return out.join(' ');
  }
}
const MATE = STICKERS.map(([p], i) => p.length === 2 ? at(p, p.find(x => x !== STICKERS[i][1])) : i);
/** Only the centres and the white edges keep their colours. */
export const onlyStar = state => state.map((c, i) => STICKERS[i][0].length === 1 || MATE[i] !== i && (c === 'D' || state[MATE[i]] === 'D') ? c : 'X');
