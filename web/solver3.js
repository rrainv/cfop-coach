// Solves a 3x3 in two phases, so that any position can be written as a scramble. First the pieces are turned right and the
// middle layer's edges brought into the middle layer, then only half turns of four sides are needed (the method of Herbert
// Kociemba, written here from the idea). The tables are made in under a second, so nothing has to be kept on disk.
import { places, turn } from './big-turns.js';

const FACES = 'URFDLB', AXIS_OF = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };
export const TOKENS = [...FACES].flatMap(f => ['', '2', "'"].map(k => f + k));
const LAST = [0, 1, 2, 0, 1, 2];                                       // axis of the sides U R F D L B
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The corners of a cube of any size, each as three stickers: the one on U or D first, then around in one direction. */
export function cornerSlots(n) {
  const by = new Map(); places(n).forEach(([p, nrm], i) => { const k = p.join(); by.set(k, [...by.get(k) || [], [i, nrm]]); });
  return [...by.values()].filter(x => x.length === 3).map(x => { const [a, b, c] = x.sort((p, q) => Math.abs(q[1][1]) - Math.abs(p[1][1])); return dot(cross(a[1], b[1]), c[1]) < 0 ? [a[0], b[0], c[0]] : [a[0], c[0], b[0]]; });
}
const ids = n => String.fromCharCode(...Array.from({ length: 6 * n * n }, (_, i) => 256 + i));
/** new[i] = old[perm[i]] for one move. */
export const permOf = (n, token) => [...turn(ids(n), token, n)].map(c => c.charCodeAt(0) - 256);

const CORNERS = cornerSlots(3);
// an edge is named by its sticker on U or D, or on F or B in the middle layer. Those of the middle layer come last
const EDGES = (() => {
  const by = new Map(); places(3).forEach(([p, nrm], i) => { const k = p.join(); by.set(k, [...by.get(k) || [], [i, nrm]]); });
  const all = [...by.values()].filter(x => x.length === 2).map(x => { const flat = x.some(y => y[1][1]), first = x.find(y => flat ? y[1][1] : y[1][2]); return { flat, s: [first[0], x.find(y => y !== first)[0]] }; });
  return [...all.filter(x => x.flat), ...all.filter(x => !x.flat)].map(x => x.s);
})();
const named = s => s.map(i => FACES[Math.floor(i / 9)]).join('');
export const CORNER_NAMES = CORNERS.map(named), EDGE_NAMES = EDGES.map(named);
/** Which piece is in every place and how it is turned, read from stickers that know where they belong. */
function pieces(perm, slots) {
  const home = new Map(slots.flatMap((s, p) => s.map((x, k) => [x, [p, k]])));
  const at = [], way = [];
  slots.forEach((s, p) => { const k = s.findIndex(x => home.get(perm[x])[1] === 0); way[p] = k; at[p] = home.get(perm[s[0]])[0]; });
  return [at, way];
}
const MOVE = TOKENS.map(t => { const perm = permOf(3, t), [cp, co] = pieces(perm, CORNERS), [ep, eo] = pieces(perm, EDGES); return { cp, co, ep, eo }; });
const step = (s, m) => ({ cp: m.cp.map(q => s.cp[q]), co: m.cp.map((q, p) => (s.co[q] + m.co[p]) % 3), ep: m.ep.map(q => s.ep[q]), eo: m.ep.map((q, p) => s.eo[q] ^ m.eo[p]) });
export const SOLVED = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: Array(8).fill(0), ep: Array.from({ length: 12 }, (_, i) => i), eo: Array(12).fill(0) };
export const play = (state, moves) => moves.reduce((s, t) => step(s, MOVE[TOKENS.indexOf(t)]), state);
export const parity = p => { let n = 0; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) n ^= 1; return n; };

/** 54 letters of the six sides, in the order U R F D L B, to pieces. Nothing when no cube looks like that. */
export function fromFaces(text) {
  const read = (slots, turns) => {
    const at = [], way = [], names = slots.map(s => s.map(i => FACES[Math.floor(i / 9)]).join(''));
    for (const s of slots) {
      const seen = s.map(i => text[i]); let found = false;
      for (let k = 0; k < turns && !found; k++) { const name = seen.map((_, i) => seen[(i + k) % turns]).join(''), q = names.indexOf(name); if (q >= 0) { at.push(q); way.push(k); found = true; } }
      if (!found) return null;
    }
    return new Set(at).size === slots.length ? [at, way] : null;
  };
  const c = read(CORNERS, 3), e = read(EDGES, 2); if (!c || !e) return null;
  const s = { cp: c[0], co: c[1], ep: e[0], eo: e[1] };
  return s.co.reduce((a, b) => a + b) % 3 || s.eo.reduce((a, b) => a + b) % 2 || parity(s.cp) !== parity(s.ep) ? null : s;
}

// ---------------- numbers for the parts of a position ----------------
const digits = (list, base, n) => { let v = 0; for (let i = 0; i < n - 1; i++) v = v * base + list[i]; return v; };
const spread = (v, base, n) => { const out = Array(n); let sum = 0; for (let i = n - 2; i >= 0; i--) { out[i] = v % base; sum += out[i]; v = Math.floor(v / base); } out[n - 1] = (base - sum % base) % base; return out; };
/** The place of an order among all orders. */
export function rank(p) { let v = 0; for (let i = 0; i < p.length; i++) { let c = 0; for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) c++; v = v * (p.length - i) + c; } return v; }
export function unrank(v, n) { const c = Array(n); for (let i = n - 1; i >= 0; i--) { c[i] = v % (n - i); v = Math.floor(v / (n - i)); } const left = Array.from({ length: n }, (_, i) => i); return c.map(k => left.splice(k, 1)[0]); }
const MASKS = []; for (let m = 0; m < 4096; m++) { let c = 0; for (let x = m; x; x &= x - 1) c++; if (c === 4) MASKS.push(m); }
const MASK_NO = new Int16Array(4096); MASKS.forEach((m, i) => { MASK_NO[m] = i; });

let T = null;
const SECOND = TOKENS.map((t, i) => i).filter(i => 'UD'.includes(TOKENS[i][0]) || TOKENS[i][1] === '2');
function tables() {
  if (T) return T;
  const twist = new Uint16Array(2187 * 18), flip = new Uint16Array(2048 * 18), slice = new Uint16Array(495 * 18);
  for (let v = 0; v < 2187; v++) { const co = spread(v, 3, 8); MOVE.forEach((m, k) => { twist[v * 18 + k] = digits(m.cp.map((q, p) => (co[q] + m.co[p]) % 3), 3, 8); }); }
  for (let v = 0; v < 2048; v++) { const eo = spread(v, 2, 12); MOVE.forEach((m, k) => { flip[v * 18 + k] = digits(m.ep.map((q, p) => eo[q] ^ m.eo[p]), 2, 12); }); }
  for (let v = 0; v < 495; v++) MOVE.forEach((m, k) => { let to = 0; m.ep.forEach((q, p) => { if (MASKS[v] >> q & 1) to |= 1 << p; }); slice[v * 18 + k] = MASK_NO[to]; });
  const n2 = SECOND.length, corner = new Uint16Array(40320 * n2), edge = new Uint16Array(40320 * n2), mid = new Uint8Array(24 * n2), buf = Array(8);
  const order = Array.from({ length: 40320 }, (_, v) => unrank(v, 8));
  SECOND.forEach((k, j) => {
    const { cp, ep } = MOVE[k];
    for (let v = 0; v < 40320; v++) { const p = order[v]; for (let i = 0; i < 8; i++) buf[i] = p[cp[i]]; corner[v * n2 + j] = rank(buf); for (let i = 0; i < 8; i++) buf[i] = p[ep[i]]; edge[v * n2 + j] = rank(buf); }
    for (let v = 0; v < 24; v++) { const p = unrank(v, 4); mid[v * n2 + j] = rank([8, 9, 10, 11].map(i => p[ep[i] - 8])); }
  });
  // how far a pair of numbers is from the goal
  const far = (a, na, b, nb, width, goalA, goalB) => {
    const d = new Uint8Array(na * nb).fill(255), queue = new Int32Array(na * nb); queue[0] = goalA * nb + goalB; d[queue[0]] = 0;
    for (let at = 0, end = 1; at < end; at++) { const x = queue[at], depth = d[x] + 1, p = (x / nb | 0) * width, q = x % nb * width; for (let k = 0; k < width; k++) { const y = a[p + k] * nb + b[q + k]; if (d[y] === 255) { d[y] = depth; queue[end++] = y; } } }
    return d;
  };
  const home = MASK_NO[0b111100000000];
  return T = { twist, flip, slice, corner, edge, mid, home, n2, one: far(slice, 495, twist, 2187, 18, home, 0), two: far(slice, 495, flip, 2048, 18, home, 0),
    three: far(corner, 40320, mid, 24, n2, 0, 0), four: far(edge, 40320, mid, 24, n2, 0, 0) };
}
/** Makes the tables, so that the first scramble does not wait for them. */
export const warm = () => { tables(); };

/** The moves that solve this position: the first way with at most `most` moves, or the shortest found in `ms` milliseconds. */
export function solve(state, most = 21, ms = 1500) {
  const t = tables(), path = [], end = performance.now() + ms; let best = null, count = 0;
  const first = [digits(state.co, 3, 8), digits(state.eo, 2, 12), MASK_NO[state.ep.reduce((m, e, p) => e > 7 ? m | 1 << p : m, 0)]];
  const back = (f, last) => last >= 0 && (f === last || LAST[f] === LAST[last] && f < last);
  const tail = [];
  const second = (c, e, m, left, last) => {
    if (!left) return c === 0 && e === 0 && m === 0;
    for (let j = 0; j < t.n2; j++) {
      const f = Math.floor(SECOND[j] / 3); if (back(f, last)) continue;
      const c1 = t.corner[c * t.n2 + j], m1 = t.mid[m * t.n2 + j]; if (t.three[c1 * 24 + m1] >= left) continue;
      const e1 = t.edge[e * t.n2 + j]; if (t.four[e1 * 24 + m1] >= left) continue;
      tail.push(SECOND[j]); if (second(c1, e1, m1, left - 1, f)) return true; tail.pop();
    }
    return false;
  };
  const limit = () => (best ? best.length : 31) - 1;
  const reached = last => {
    if (path.length && SECOND.includes(path.at(-1)) ) return false;                       // the same way is found with a shorter first part
    let cp = state.cp, ep = state.ep;
    for (const k of path) { const m = MOVE[k]; cp = m.cp.map(q => cp[q]); ep = m.ep.map(q => ep[q]); }
    const c = rank(cp), e = rank(ep.slice(0, 8)), m = rank(ep.slice(8).map(x => x - 8)), least = Math.max(t.three[c * 24 + m], t.four[e * 24 + m]);
    for (let left = least; left <= Math.min(limit() - path.length, best ? 10 : 18); left++) { tail.length = 0; if (second(c, e, m, left, last)) { best = [...path, ...tail]; break; } }
    return best && best.length <= most;
  };
  const search = (tw, fl, sl, left, last) => {
    if (!left) return tw === 0 && fl === 0 && sl === t.home ? reached(last) : false;
    if (!(++count & 1023) && best && performance.now() > end) return true;
    for (let k = 0; k < 18; k++) {
      const f = Math.floor(k / 3); if (back(f, last)) { k += 2; continue; }
      const sl1 = t.slice[sl * 18 + k], tw1 = t.twist[tw * 18 + k]; if (t.one[sl1 * 2187 + tw1] >= left) continue;
      const fl1 = t.flip[fl * 18 + k]; if (t.two[sl1 * 2048 + fl1] >= left) continue;
      path.push(k); if (search(tw1, fl1, sl1, left - 1, f)) return true; path.pop();
    }
    return false;
  };
  for (let d = 0; d <= limit(); d++) { path.length = 0; if (search(...first, d, -1)) break; }
  return best.map(k => TOKENS[k]);
}
export const undo = moves => [...moves].reverse().map(t => t.endsWith('2') ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`);
