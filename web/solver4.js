// Solves a 4x4, so that any position can be written as a scramble of a good length. The four parts of the way: one pair of
// centre colours to its two sides; then the other centres to theirs, with the edge pieces parted into two halves; then centres
// and edge pairs finished, mostly with half turns; and what is left is a 3x3. This splitting is the idea of Shuang Chen's
// solver, which competitions use; the code and the tables here are our own.
import { places } from './big-turns.js';
import { TOKENS, cornerSlots, fromFaces, parity, permOf, solve, warm as warmThree } from './solver3.js';

const FACES = 'URFDLB', N = 4;
const ALL = [...TOKENS, ...['Uw', 'Rw', 'Fw'].flatMap(f => ['', '2', "'"].map(k => f + k))];       // the other wide turns are these and a turn of the whole cube
const AXIS = ALL.map(t => 'URFDLB'.indexOf(t[0]) % 3), PLACE = ALL.map(t => t[1] === 'w' ? 2 : 'URF'.includes(t[0]) ? 0 : 1);      // turns of one axis are written in one order
const PERM = ALL.map(t => permOf(N, t));
const CORNERS = cornerSlots(N);
const face = i => Math.floor(i / 16);

const kinds = (() => { const by = new Map(); places(N).forEach(([p], i) => { const k = p.join(); by.set(k, [...by.get(k) || [], i]); }); return [...by.values()]; })();
// centres in the order R L, then U D, then F B, so that every part of the search looks at a run of them
const CENTRES = ['R', 'L', 'U', 'D', 'F', 'B'].flatMap(f => kinds.filter(k => k.length === 1 && FACES[face(k[0])] === f).map(k => k[0]));
// every edge piece shows one of its two stickers in a place of the first kind wherever it goes, so that sticker stands for it
const reach = (start, moves) => { const seen = new Set([start]); for (const x of seen) for (const m of moves) seen.add(PERM[m].indexOf(x)); return seen; };
const everything = ALL.map((_, i) => i), third = everything.filter(i => /^(U|D|F|B)[2']?$|^(R|L)2$|w2$/.test(ALL[i])), second = everything.filter(i => !/^(Uw|Fw)'?$/.test(ALL[i]));
const wings = [...reach(kinds.find(k => k.length === 2)[0], everything)], mate = new Map(kinds.filter(k => k.length === 2).flatMap(([a, b]) => [[a, b], [b, a]]));
const edgeName = i => FACES[face(i)] + FACES[face(mate.get(i))];
// under the turns of the third part the 24 places fall into two halves, and each edge has one place in both
const half = reach(wings[0], third), HALF_A = wings.filter(w => half.has(w)), HALF_B = HALF_A.map(w => wings.find(x => edgeName(x) === [...edgeName(w)].reverse().join('')));
const WINGS = [...HALF_A, ...HALF_B];                                          // place i + 12 is the other half of the edge at place i

export const EDGE_NAMES = HALF_A.map(edgeName), CORNER_NAMES = CORNERS.map(c => c.map(i => FACES[face(i)]).join(''));

const no = list => { const at = new Map(list.map((x, i) => [x, i])); return p => list.map(x => at.get(p[x])); };
const CMOVE = PERM.map(no(CENTRES)), WMOVE = PERM.map(no(WINGS)), WFLAT = Uint8Array.from(WMOVE.flat()), CFLAT = Uint8Array.from(CMOVE.flat());
const KMOVE = PERM.map(p => { const home = new Map(CORNERS.flatMap((s, q) => s.map((x, k) => [x, [q, k]]))); return [CORNERS.map(s => home.get(p[s[0]])[0]), CORNERS.map(s => s.findIndex(x => home.get(p[x])[1] === 0))]; });
const by = (m, a) => m.map(q => a[q]);
const oddWings = WMOVE.map(parity);
const THIRD_FREE = Uint8Array.from(third, (_, k) => k);

export const SOLVED = { centres: CENTRES.map(i => FACES[face(i)]), wings: WINGS.map((_, i) => i), cp: CORNERS.map((_, i) => i), co: CORNERS.map(() => 0) };
const step = (s, m) => ({ centres: by(CMOVE[m], s.centres), wings: by(WMOVE[m], s.wings), cp: by(KMOVE[m][0], s.cp), co: KMOVE[m][0].map((q, p) => (s.co[q] + KMOVE[m][1][p]) % 3) });
export const play = (state, moves) => moves.reduce((s, t) => step(s, ALL.indexOf(t)), state);
/** 96 letters of the six sides, as big-turns.js orders the stickers. */
export function facesOf(s) {
  const out = Array(96), corner = CORNERS.map(c => c.map(i => FACES[face(i)]));
  CENTRES.forEach((i, k) => { out[i] = s.centres[k]; });
  WINGS.forEach((i, k) => { const name = edgeName(WINGS[s.wings[k]]); out[i] = name[0]; out[mate.get(i)] = name[1]; });
  CORNERS.forEach((c, p) => c.forEach((i, k) => { out[i] = corner[s.cp[p]][(k - s.co[p] + 3) % 3]; }));
  return out.join('');
}

// ---------------- tables ----------------
const rows = (moves, count, go) => { const t = new Int32Array(count * moves.length); for (let v = 0; v < count; v++) moves.forEach((m, k) => { t[v * moves.length + k] = go(v, m); }); return t; };
const subsets = (n, k) => { const list = []; for (let m = 0; m < 1 << n; m++) { let c = 0; for (let x = m; x; x &= x - 1) c++; if (c === k) list.push(m); } const at = new Int32Array(1 << n).fill(-1); list.forEach((m, i) => { at[m] = i; }); return { list, at }; };
const S8 = subsets(8, 4), S12 = subsets(12, 4);
const shifted = (perm, mask, n) => { let to = 0; for (let p = 0; p < n; p++) if (mask >> perm[p] & 1) to |= 1 << p; return to; };
/** Moves of a set of places in pieces of eight bits: three lookups for 24 places. */
const byBytes = (perms, n) => perms.map(perm => { const t = new Int32Array(Math.ceil(n / 8) * 256); for (let b = 0; b < n; b += 8) for (let v = 0; v < 256; v++) t[b * 32 + v] = shifted(perm, v << b, n); return t; });
/** How many turns every state is from the goals, 255 when no turns lead there. `next` writes the `n` neighbours of a state into
 *  `to`. The queue is one array with room for every state that can be reached. */
function spreadOut(size, reached, starts, n, next) {
  const far = new Uint8Array(size).fill(255), queue = new Int32Array(reached), to = new Int32Array(n);
  let end = 0, at = 0, d = 1; for (const x of starts) if (far[x] === 255) { far[x] = 0; queue[end++] = x; }
  for (; at < end && !(reached === size && (end - at) * 6 > size - end); d++) for (const last = end; at < last; at++) {
    next(queue[at], to);
    for (let k = 0; k < n; k++) { const y = to[k]; if (far[y] === 255) { far[y] = d; queue[end++] = y; } }
  }
  // when every state can be reached and few are left, it is quicker to ask each of those whether a turn leads one step back
  if (at < end) for (let more = true; more; d++) {
    more = false;
    for (let x = 0; x < size; x++) if (far[x] === 255) {
      next(x, to);
      for (let k = 0; k < n; k++) if (far[to[k]] === d - 1) { far[x] = d; more = true; break; }
    }
  }
  return far;
}
const FOURS = (() => { const out = []; for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) if (b !== a) for (let c = 0; c < 12; c++) if (c !== a && c !== b) for (let d = 0; d < 12; d++) if (d !== a && d !== b && d !== c) out.push([a, b, c, d]); return out; })();
const fourKey = (a, b, c, d) => ((a * 12 + b) * 12 + c) * 12 + d, FOUR_NO = new Int16Array(20736).fill(-1); FOURS.forEach((f, i) => { FOUR_NO[fourKey(...f)] = i; });
const ORDERS = (() => { const out = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (b !== a) for (let c = 0; c < 4; c++) if (c !== a && c !== b) out.push([a, b, c, 6 - a - b - c]); return out; })();
const bitsOf = mask => { const l = []; for (let i = 0; i < 12; i++) if (mask >> i & 1) l.push(i); return l; };

let T = null;
/** Built once, then kept. */
export function tables() {
  if (T) return T;
  // part one: where the eight centres of one pair of colours are, as 24 bits
  const m1 = byBytes(CMOVE, 24), all1 = new Int32Array(ALL.length * 768); m1.forEach((t, k) => all1.set(t, k * 768));
  const one = spreadOut(1 << 24, 735471, [0xff], ALL.length, (x, to) => {                                  // 735471 ways to choose 8 places of 24
    const i = x & 255, j = 256 + (x >> 8 & 255), h = 512 + (x >> 16);
    for (let k = 0, o = 0; k < to.length; k++, o += 768) to[k] = all1[o + i] | all1[o + j] | all1[o + h];
  });
  // part three: every pair of sides by itself, and whether corners and edges can still be put right without swapping two
  const n3 = third.length, axis = [0, 8, 16].map(o => rows(third, 70, (v, m) => S8.at[shifted(CMOVE[m].slice(o, o + 8).map(q => q - o), S8.list[v], 8)]));
  const swap = third.map(m => parity(WMOVE[m].slice(0, 12)) ^ parity(KMOVE[m][0]));
  const a = S8.at[0x0f], b = S8.at[0xf0], [ax, ay, az] = axis;
  const centre = spreadOut(70 * 70 * 70 * 2, 70 * 70 * 70 * 2, [[a, a, a], [a, b, b], [b, a, b], [b, b, a]].map(([x, y, z]) => ((x * 70 + y) * 70 + z) * 2), n3, (v, to) => {
    const s = v & 1, w = v >> 1, z = w % 70, y = (w / 70 | 0) % 70, x = w / 4900 | 0;
    for (let k = 0; k < n3; k++) to[k] = ((ax[x * n3 + k] * 70 + ay[y * n3 + k]) * 70 + az[z * n3 + k]) * 2 + (s ^ swap[k]);
  });
  // edges, four at a time: the places of the four in one half, and where their other halves are
  const lift = third.map(m => WMOVE[m].slice(0, 12)), other = third.map(m => WMOVE[m].slice(12).map(q => q - 12)), inv = p => { const r = []; p.forEach((q, i) => { r[q] = i; }); return r; };
  const toA = lift.map(inv), toB = other.map(inv);
  const setTo = rows(third, 495, (v, m) => S12.at[shifted(WMOVE[m].slice(0, 12), S12.list[v], 12)]), order = new Uint8Array(495 * n3);
  for (let v = 0; v < 495; v++) for (let k = 0; k < n3; k++) { const to = bitsOf(S12.list[v]).map(p => toA[k][p]), sorted = [...to].sort((x, y) => x - y); order[v * n3 + k] = ORDERS.findIndex(o => o.every((q, i) => to[q] === sorted[i])); }
  const moved = new Int16Array(11880 * n3 * 24), flat = Uint8Array.from(ORDERS.flat()), g = new Uint8Array(4);
  FOURS.forEach((f, v) => {
    for (let k = 0; k < n3; k++) {
      for (let i = 0; i < 4; i++) g[i] = toB[k][f[i]];
      for (let j = 0, o = (v * n3 + k) * 24; j < 24; j++) moved[o + j] = FOUR_NO[fourKey(g[flat[j * 4]], g[flat[j * 4 + 1]], g[flat[j * 4 + 2]], g[flat[j * 4 + 3]])];
    }
  });
  const edge = spreadOut(495 * 11880, 495 * 11880, S12.list.map((m, v) => v * 11880 + FOUR_NO[fourKey(...bitsOf(m))]), n3, (x, to) => {
    const v = x / 11880 | 0, f = x - v * 11880;
    for (let k = 0, i = v * n3, j = f * n3 * 24; k < n3; k++, i++, j += 24) to[k] = setTo[i] * 11880 + moved[j + order[i]];
  });
  // part two: the first pair of colours has to lie so that part three can finish it, the others have to be on their sides
  const n2 = second.length, m2 = byBytes(second.map(m => CMOVE[m].slice(8).map(q => q - 8)), 16), side = rows(second, 70, (v, m) => S8.at[shifted(CMOVE[m].slice(0, 8), S8.list[v], 8)]), odd = second.map(m => oddWings[m]);
  const goals = []; for (let v = 0; v < 70; v++) if (centre[((v * 70 + a) * 70 + a) * 2] !== 255 || centre[((v * 70 + a) * 70 + a) * 2 + 1] !== 255) goals.push((v * 65536 + 0x00ff) * 2, (v * 65536 + 0xff00) * 2);
  const all2 = new Int32Array(n2 * 512), flip = Uint8Array.from(odd); m2.forEach((t, k) => all2.set(t, k * 512));
  const two = spreadOut(70 * 65536 * 2, 70 * 12870 * 2, goals, n2, (x, to) => {                               // 12870 ways to choose 8 places of 16
    const p = x & 1, i = x >> 1 & 255, j = 256 + (x >> 9 & 255), v = x >> 17;
    for (let k = 0, o = 0, at = v * n2; k < n2; k++, o += 512, at++) to[k] = (side[at] * 65536 + (all2[o + i] | all2[o + j])) * 2 + (p ^ flip[k]);
  });
  axis.forEach((x, i) => { axis[i] = Uint8Array.from(x, v => v); });
  return T = { m1, one, n3, axis, swap, centre, setTo, order, moved, edge, n2, m2, side, odd, two };
}
export const warm = () => { warmThree(); tables(); };

// ---------------- the search ----------------
// what may still be missing with so many turns left, one more than it. A position that looks far away for the turns it has left
// is given up early: that loses a few ways and saves most of the time
const LOOK = [0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8, 8, ...Array(50).fill(9)], HURRY = [0, 1, 2, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, ...Array(50).fill(9)];
const PAIRS = [['R', 'L'], ['U', 'D'], ['F', 'B']];
const maskOf = (list, test) => list.reduce((m, x, i) => test(x) ? m | 1 << i : m, 0);
/** Two turns of one axis may be written either way round: only one of them is tried. */
const again = (m, last) => last >= 0 && AXIS[m] === AXIS[last] && PLACE[m] <= PLACE[last];

const THIRD_AFTER = ALL.map((_, last) => THIRD_FREE.filter(k => !again(third[k], last)));
// thirty ways to part twelve edges into three fours, the same ones every time
const GROUPS = Array.from({ length: 30 }, (_, g) => { const l = Array.from({ length: 12 }, (_, i) => i); let r = g * 7919 + 1; for (let i = 11; g && i > 0; i--) { r = (r * 1103515245 + 12345) % 2147483648; const j = Math.floor(r / 65536) % (i + 1); [l[i], l[j]] = [l[j], l[i]]; } return [0, 4, 8].map(o => l.slice(o, o + 4).sort((a, b) => a - b)); });

/** Ways through the first two parts, the shortest first: [moves, the position they lead to]. */
function openings(state, want) {
  const t = tables(), found = [], begun = performance.now();
  const starts = PAIRS.map(pair => [pair, maskOf(state.centres, c => pair.includes(c))]);
  const path = []; let total = 0, enough = false;
  const names = Uint8Array.from(state.wings, x => x % 12);
  const arrive = pair => {
    let seen = 0;                                                               // follows each place of the first half back to where its piece was
    for (let i = 0; i < 12; i++) { let q = i; for (let j = path.length - 1; j >= 0; j--) q = WFLAT[path[j] * 24 + q]; const e = 1 << names[q]; if (seen & e) return; seen |= e; }        // both pieces of one edge are in the same half
    found.push({ moves: [...path], pair }); if (found.length >= want) enough = true;
  };
  let looked = 0;
  const second2 = (v, mask, p, left, last, pair) => {
    if (!(++looked & 65535) && found.length > 60 && performance.now() - begun > 2500) enough = true;
    if (!left) { if (t.two[(v * 65536 + mask) * 2 + p] === 0) arrive(pair); return; }
    for (let k = 0; k < t.n2 && !enough; k++) {
      const m = second[k]; if (again(m, last)) continue;
      const q = t.m2[k], mask1 = q[mask & 255] | q[256 + (mask >> 8)], v1 = t.side[v * t.n2 + k], p1 = p ^ t.odd[k];
      if (t.two[(v1 * 65536 + mask1) * 2 + p1] > left - 1) continue;
      path.push(m); second2(v1, mask1, p1, left - 1, m, pair); path.pop();
    }
  };
  // the colours of the centres after every turn of the way, as places in the list of pairs
  const at = Array.from({ length: 16 }, () => new Uint8Array(24)), odd0 = parity(state.wings), inSecond = ALL.map((_, i) => second.includes(i)); at[0].set(state.centres.map(c => PAIRS.flat().indexOf(c)));
  const first = (mask, left, rest, last, pair) => {
    if (!left) {
      if (path.length && inSecond[path.at(-1)]) return;                         // the last turn could as well belong to part two
      const c = at[path.length], a = PAIRS.indexOf(pair) * 2, b = (a + 2) % 6; let v = 0, upper = 0, p = odd0;
      for (let i = 0; i < 8; i++) if (c[i] === a) v |= 1 << i;
      for (let i = 0; i < 16; i++) if (c[i + 8] === b || c[i + 8] === b + 1) upper |= 1 << i;
      for (const m of path) p ^= oddWings[m];
      second2(S8.at[v], upper, p, rest, last, pair); return;
    }
    for (let m = 0; m < ALL.length && !enough; m++) {
      if (again(m, last)) continue;
      const q = t.m1[m], mask1 = q[mask & 255] | q[256 + (mask >> 8 & 255)] | q[512 + (mask >> 16)]; if (t.one[mask1] > left - 1) continue;
      const was = at[path.length], now = at[path.length + 1]; for (let i = 0; i < 24; i++) now[i] = was[CFLAT[m * 24 + i]];
      path.push(m); first(mask1, left - 1, rest, m, pair); path.pop();
    }
  };
  const least = Math.min(...starts.map(([, mask]) => t.one[mask]));
  for (total = least; !enough && total < 40; total++) {
    for (let d = least; d <= Math.min(total, Math.max(least, Math.min(least + 2, 8))) && !enough; d++) for (const [pair, mask] of starts) if (t.one[mask] <= d) first(mask, d, total - d, -1, pair);
    if (found.length > 60 && performance.now() - begun > 2500) break;
  }
  return found.sort((x, y) => x.moves.length - y.moves.length);
}
// which colour of a pair counts as its first, so that the four ways a cube can lie are the four goals of part three
const lies = (r, u, f) => { const t = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] }, [a, b, c] = [t[r], t[u], t[f]]; return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]) > 0; };

/** Moves that solve the position, up to how the cube is held at the end, or null when it took too long: then begin with other turns.
 *  `groupings`: how many of the ways to part the edges rule turns out. More are quicker on a mixed cube, one finds shorter ways when
 *  most of the cube is done. `tries`: how many ways through part three are compared. `patience`: how long to go on after `ms` when nothing was found yet.
 *  `hurry`: after how long positions that look far away are given up sooner. */
export function solveFour(state, { openingsWanted = 300, tries = 1, groupings = 5, ms = 6000, patience = 60000, hurry = Infinity } = {}) {
  const t = tables(), begun = performance.now(), end = begun + ms, n3 = t.n3;
  const met = new Set(), list = openings(state, openingsWanted).map(o => {
    const s = o.moves.reduce(step, state), upper = s.centres[8], ahead = PAIRS.find(p => p.includes(s.centres[16]))[0], r = o.pair[0], u = PAIRS.find(p => p.includes(upper))[0], f = lies(r, u, ahead) ? ahead : PAIRS.find(p => p[0] === ahead)[1];
    const c = [S8.at[maskOf(s.centres.slice(0, 8), x => x === r)], S8.at[maskOf(s.centres.slice(8, 16), x => x === u)], S8.at[maskOf(s.centres.slice(16), x => x === f)]];
    // held a quarter turn round, the twelve edges swap an odd number of times and the corners an even one
    const round = parity([o.pair, PAIRS.find(q => q.includes(u)), PAIRS.find(q => q.includes(f))].map(q => PAIRS.indexOf(q)));
    const p = parity(s.wings.slice(0, 12).map(x => x % 12)) ^ parity(s.cp) ^ round, where = Array(12); s.wings.slice(12).forEach((x, i) => { where[x % 12] = i; });
    const names = s.wings.slice(0, 12).map(x => x % 12), group = spots => [S12.at[spots.reduce((m, i) => m | 1 << i, 0)], FOUR_NO[fourKey(...spots.map(i => where[names[i]]))]], away = ([v, q]) => t.edge[v * 11880 + q];
    // the edges can be grouped in many ways, and those that look furthest away cut the search shortest. Several of them together cut it far
    // shorter than one, because a turn may be no good for any one of them
    const scored = GROUPS.map(g => { const x = g.map(group), d = x.map(away); return [Math.max(...d) * 100 + d[0] + d[1] + d[2], x]; }).sort((u, w) => w[0] - u[0]);
    const best = scored.slice(0, groupings).flatMap(x => x[1]), far = Math.max(t.centre[((c[0] * 70 + c[1]) * 70 + c[2]) * 2 + p], ...best.map(away)), e = best.flat();
    return { ...o, s, c, p, e, far };
  }).filter(o => { const key = o.s.centres.join('') + o.s.wings; return o.far < 255 && !met.has(key) && met.add(key); });      // two ways to the same position are one
  if (!list.length) return null;
  const path = [], done = []; let nodes = 0, stop = false, from = null, look = LOOK;
  const { centre, edge, swap, setTo, order, moved } = t, [ax, ay, az] = t.axis;
  // the position after every turn of part three: the three pairs of sides and the swapping, then every group of four edges as
  // [where the four are in one half, where their other halves are, how far they are from being pairs]
  const G = 3 * groupings, W = 4 + 3 * G, st = new Int32Array(64 * W), turnOf = new Uint8Array(64 * G);
  const go = (d, left, last) => {
    if (!left) { done.push([...from.moves, ...path]); return; }
    if (!(++nodes & 4095)) { const now = performance.now(); if (now > end && done.length) { stop = true; return; } if (now > end + patience) { stop = true; return; } if (now > begun + hurry) look = HURRY; }
    const free = last < 0 ? THIRD_FREE : THIRD_AFTER[last];
    const most1 = look[left], here = d * W, there = here + W, x = st[here] * n3, y = st[here + 1] * n3, z = st[here + 2] * n3, p = st[here + 3];
    // the groups that must come nearer first, then those that may not go further away; the others cannot rule a turn out
    const o0 = d * G; let hot = o0, cold = o0 + G;
    for (let g = 0; g < G; g++) if (st[here + 6 + 3 * g] >= most1) turnOf[hot++] = g;
    for (let g = 0; g < G; g++) { const f = st[here + 6 + 3 * g]; if (f === most1 - 1) turnOf[hot++] = g; else if (f < most1 - 1) turnOf[--cold] = g; }
    next: for (let j = 0; j < free.length; j++) {
      const k = free[j], x1 = ax[x + k], y1 = ay[y + k], z1 = az[z + k], p1 = p ^ swap[k]; if (centre[((x1 * 70 + y1) * 70 + z1) * 2 + p1] >= most1) continue;
      for (let q = o0; q < o0 + G; q++) {
        const i = 4 + 3 * turnOf[q], a = st[here + i] * n3 + k, w = setTo[a], g = moved[(st[here + i + 1] * n3 + k) * 24 + order[a]], f = edge[w * 11880 + g]; if (f >= most1) continue next;
        st[there + i] = w; st[there + i + 1] = g; st[there + i + 2] = f;
      }
      st[there] = x1; st[there + 1] = y1; st[there + 2] = z1; st[there + 3] = p1;
      path.push(third[k]); go(d + 1, left - 1, third[k]); path.pop();
      if (stop || done.length >= tries) return;
    }
  };
  for (let total = Math.min(...list.map(o => o.moves.length + o.far)); done.length < tries && !stop && total < 60; total++)
    for (const o of list) { const left = total - o.moves.length; if (left < o.far || o.far > look[left]) continue; from = o; st.set(o.c); st[3] = o.p; for (let g = 0; g < G; g++) { const v = o.e[2 * g], q = o.e[2 * g + 1]; st[4 + 3 * g] = v; st[5 + 3 * g] = q; st[6 + 3 * g] = edge[v * 11880 + q]; } go(0, left, o.moves.at(-1) ?? -1); if (stop || done.length >= tries) break; }
  let best = null;
  for (const moves of done) {
    const rest = solve(threeOf(moves.reduce(step, state)), 20, 400), all = shorten([...moves.map(m => ALL[m]), ...rest]);
    if (!best || all.length < best.length) best = all;
  }
  return best;
}
/** A 4x4 with its centres and edges together, as a 3x3 held by its centres. */
export function threeOf(s) {
  const text = facesOf(s), at = [...FACES].map((_, f) => text[f * 16 + 5]), name = Object.fromEntries(at.map((c, i) => [c, FACES[i]])), pick = [0, 1, 3, 4, 5, 7, 12, 13, 15];
  return fromFaces([0, 1, 2, 3, 4, 5].flatMap(f => pick.map(i => name[text[f * 16 + i]])).join(''));
}
/** Turns of the same layers that follow each other become one. */
export function shorten(moves) {
  const out = [], count = { '': 1, 2: 2, "'": 3 }, side = t => t.replace(/[2']$/, ''), ax = t => 'URFDLB'.indexOf(t[0]) % 3;
  for (const t of moves) {
    let i = out.length - 1; while (i >= 0 && ax(out[i]) === ax(t) && side(out[i]) !== side(t)) i--;
    if (i >= 0 && side(out[i]) === side(t)) { const k = (count[out[i].slice(side(t).length)] + count[t.slice(side(t).length)]) % 4; out.splice(i, 1, ...k ? [side(t) + ['', '', '2', "'"][k]] : []); } else out.push(t);
  }
  return out;
}
