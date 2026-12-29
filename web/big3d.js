// A cube of any size: the turning is a copy of pipeline/nxn.py, and tests/test_big.py holds the two against each other. Also
// the drawing for the player in cube3d.js, and the still pictures.
import { mountPlayer } from './cube3d.js';

export const SIDES = 'URFDLB', COLOUR = { U: 'Y', R: 'O', F: 'G', D: 'W', L: 'R', B: 'B' };
const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const AXIS = { R: [0, 1, 1], L: [0, -1, -1], U: [1, 1, 1], D: [1, -1, -1], F: [2, 1, 1], B: [2, -1, -1] };   // axis, side, direction
const SLICE = { M: 'L', E: 'D', S: 'F' }, WHOLE = { x: 'R', y: 'U', z: 'F' };
const TOKEN = /(?:(\d+)?([RLUDFB])(w)?|([rludfb])|([MES])|([xyz]))(2'|2|'|3)?/g;
const quarter = [([x, y, z]) => [x, z, -y], ([x, y, z]) => [-z, y, x], ([x, y, z]) => [y, -x, z]];

const memo = f => { const kept = new Map(); return (...a) => { const k = a.join(); if (!kept.has(k)) kept.set(k, f(...a)); return kept.get(k); }; };
/** Where every sticker sits: [position, the side it faces]. Positions run from -(n-1) to n-1 in steps of two. */
const places = memo(n => {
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

// ---------- what to show: every painter takes a whole state and greys out the rest ----------
const each = (state, keep) => { const n = Math.sqrt(state.length / 6); return [...state].map((c, i) => { const k = i % (n * n), r = Math.floor(k / n), q = k % n; return keep(c, r, q, n, SIDES[Math.floor(i / (n * n))]) ? c : 'X'; }).join(''); };
const mid = (v, n) => v > 0 && v < n - 1;
/** The other stickers of the same piece. */
const mates = memo(n => { const by = new Map(); places(n).forEach(([p], i) => { const k = p.join(); by.set(k, [...by.get(k) || [], i]); }); return places(n).map(([p]) => by.get(p.join())); });
export const PAINT = {
  white: s => { const n = Math.sqrt(s.length / 6); return [...s].map((c, i) => { const m = mates(n)[i]; return m.length === 1 || m.length === 2 && m.some(j => s[j] === 'W') ? c : 'X'; }).join(''); },
  centres: s => each(s, (c, r, q, n) => mid(r, n) && mid(q, n)),
  edges: s => each(s, (c, r, q, n) => mid(r, n) !== mid(q, n) || mid(r, n) && mid(q, n)),
  yellow: s => each(s, c => c === 'Y'),
  all: s => s };

// ---------- drawing ----------
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function spin([x, y, z], axis, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return axis === 0 ? [x, y * c - z * s, y * s + z * c] : axis === 1 ? [x * c + z * s, y, z * c - x * s] : [x * c - y * s, x * s + y * c, z];
}
/** The cube in slabs: what lies below the turning layers, the turning layers, and what lies above. Each slab is a box, so its own
 *  faces never hide each other, and the slab furthest from the eye is drawn first. */
function draw(n) {
  const h = 1.5, unit = 3 / n, gap = unit * .07;
  return (canvas, state, cam, moving) => {
    const css = getComputedStyle(document.documentElement), kept = {}, colour = c => kept[c] ||= css.getPropertyValue(`--c-${c}`).trim();
    const size = canvas.clientWidth || 220, ratio = window.devicePixelRatio || 1;
    if (canvas.height !== Math.round(size * ratio) || canvas.width !== canvas.height) canvas.width = canvas.height = Math.round(size * ratio);
    const g = canvas.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, size, size); g.lineJoin = 'round';
    const { yaw: a, tilt: e } = cam, right = [Math.cos(a), 0, -Math.sin(a)], eye = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
    const flat = v => { const k = 14 / (14 - dot(v, eye)); return [size / 2 + dot(v, right) * k * size / 5.9, size / 2 - dot(v, up) * k * size / 5.9]; };
    const fill = (pts, c) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fillStyle = c; g.fill(); };
    const all = places(n), ax = moving ? moving.axis : 1, cut = moving ? [moving.from, moving.to] : [-h, h];
    const slabs = [[-h, cut[0]], cut, [cut[1], h]].filter(([p, q]) => q - p > 1e-6), look = eye[ax] * 14, far = ([p, q]) => Math.max(p - look, look - q, 0);
    for (const [p, q] of slabs.sort((x, y) => far(y) - far(x))) {
      const turning = moving && p === cut[0] && q === cut[1], place = v => turning ? spin(v, ax, moving.angle) : v;
      for (const s of SIDES) {
        const nrm = NORMAL[s], i = nrm.findIndex(Boolean), depth = i === ax ? (nrm[i] > 0 ? q : p) : nrm[i] * h, face = [0, 0, 0]; face[i] = depth;
        const m = place(face), out = place(nrm); if (dot(out, eye) * 14 - dot(out, m) <= .001) continue;
        const [j, k] = [0, 1, 2].filter(x => x !== i), range = x => x === ax ? [p, q] : [-h, h], [j0, j1] = range(j), [k0, k1] = range(k);
        const corner = (u, v) => { const c = [0, 0, 0]; c[i] = depth; c[j] = u; c[k] = v; return flat(place(c)); };
        const body = [corner(j0, k0), corner(j1, k0), corner(j1, k1), corner(j0, k1)];
        fill(body, '#111113'); g.strokeStyle = '#111113'; g.lineWidth = 1; g.stroke();
        if (i === ax && Math.abs(depth) < h - 1e-6) continue;                    // a cut face has no stickers
        const f = SIDES.indexOf(s) * n * n;
        for (let t = f; t < f + n * n; t++) {
          const c = all[t][0], u = c[j] * unit / 2, v = c[k] * unit / 2, w = c[ax] * unit / 2, r = unit / 2 - gap;
          if (i !== ax && (w < p || w > q)) continue;
          fill([corner(u - r, v - r), corner(u + r, v - r), corner(u + r, v + r), corner(u - r, v + r)], colour(state[t]));
        }
      }
    }
  };
}
/** What the shared player needs to know of this cube. */
export const puzzle = memo(n => ({ label: `${n}x${n} cube`, start: () => solved(n), parse, turn: (s, t) => turn(s, t, n), apply: (s, alg) => apply(s, alg, n), draw: draw(n), hide: s => 'X'.repeat(s.length), cam: { yaw: Math.PI / 5, tilt: .52 },
  move(m, on) {
    const { side, first, last, turns } = read(m, n), [axis, sign, way] = AXIS[side], real = turns === 3 ? 1 : turns, dir = (turns === 3 ? 1 : -1) * way * (on ? 1 : -1);
    const ends = [1.5 - (first - 1) * 3 / n, 1.5 - last * 3 / n].map(v => v * sign).sort((x, y) => x - y);
    return { turns: real, at: t => ({ axis, from: ends[0], to: ends[1], angle: dir * real * Math.PI / 2 * t }) };
  } }));
/** The player for a cube of size n. `paint` is one of PAINT. */
export const mountBig = (host, n, o) => mountPlayer(host, { ...o, puzzle: puzzle(n), paint: o.paint || PAINT.all });

// ---------- still pictures ----------
const tile = c => c === 'X' ? 'var(--tile-off)' : `var(--c-${c})`;
const box = (x, y, w, h, c, r = 1.5) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${r}" fill="${tile(c)}" stroke="var(--tile-stroke)" stroke-width=".7"/>`;
const svg = (size, body, view = '0 0 100 100', high = size) => `<svg width="${size}" height="${high}" viewBox="${view}" aria-hidden="true">${body}</svg>`;
/** From above, with the upper row of all four sides folded out. */
export function topPic(net, size) {
  const n = Math.sqrt(net.U.length), s = 78 / n, out = [];
  for (let i = 0; i < n * n; i++) out.push(box(11 + (i % n) * s, 11 + Math.floor(i / n) * s, s - .8, s - .8, net.U[i]));
  for (let i = 0; i < n; i++) { const o = 11 + i * s, l = s - .8; out.push(box(o, 2, l, 7, net.B[n - 1 - i], 1), box(o, 90.4, l, 7, net.F[i], 1), box(2, o, 7, l, net.L[i], 1), box(90.4, o, 7, l, net.R[n - 1 - i], 1)); }
  return svg(size, out.join(''));
}
/** Two centres above each other, the way you see them: the top one and the front one. */
export function centrePic(net, size) {
  const n = Math.sqrt(net.U.length), m = n - 2, s = 48 / m, out = [];
  [['U', 1], ['F', 51]].forEach(([f, y]) => { for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) out.push(box(26 + c * s, y + r * s, s - .8, s - .8, net[f][(r + 1) * n + c + 1])); });
  return svg(size, out.join(''));
}
/** The front with the nearest column of its neighbours, for edges in front on the left and on the right. Its upper and lower row do not matter. */
export function frontPic(net, size) {
  const n = Math.sqrt(net.U.length), s = 78 / n, out = [];
  for (let i = 0; i < n * n; i++) out.push(box(11 + (i % n) * s, 11 + Math.floor(i / n) * s, s - .8, s - .8, i < n || i >= n * n - n ? 'X' : net.F[i]));
  for (let i = 0; i < n; i++) { const o = 11 + i * s, l = s - .8; out.push(box(2, o, 7, l, net.L[i * n + n - 1], 1), box(90.4, o, 7, l, net.R[i * n], 1)); }
  return svg(size, out.join(''));
}
/** From the corner: top, front and right side. */
export function cornerPic(net, size) {
  const n = Math.sqrt(net.U.length), k = 2 / n, H = Math.hypot(16.5, 9.5), out = [], pt = (x, z, d = 0) => `${(60 + (x - z) * 24.75 * k).toFixed(1)},${(10 + (x + z) * 14.25 * k + d * 1.5 * H * k).toFixed(1)}`;
  const poly = (p, c) => out.push(`<polygon points="${p}" fill="${tile(c)}" stroke="var(--tile-stroke)" stroke-width="${n > 5 ? .8 : 1.1}" stroke-linejoin="round"/>`);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    poly(`${pt(c, r)} ${pt(c + 1, r)} ${pt(c + 1, r + 1)} ${pt(c, r + 1)}`, net.U[r * n + c]);
    poly(`${pt(c, n, r)} ${pt(c + 1, n, r)} ${pt(c + 1, n, r + 1)} ${pt(c, n, r + 1)}`, net.F[r * n + c]);
    poly(`${pt(n, n - 1 - c, r)} ${pt(n, n - c, r)} ${pt(n, n - c, r + 1)} ${pt(n, n - 1 - c, r + 1)}`, net.R[r * n + c]);
  }
  return svg(size, out.join(''), '8 6 104 121', Math.round(size * 1.16));
}
/** All six sides unfolded, for a scramble. */
export function netPic(net, width = 260) {
  const n = Math.sqrt(net.U.length), s = 30 / n, face = 33, spot = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
  return `<svg width="${width}" viewBox="0 0 ${4 * face - 3} ${3 * face - 3}" role="img" aria-label="Unfolded cube">${Object.entries(spot).flatMap(([f, [x, y]]) => [...net[f]].map((c, i) => `<rect x="${(x * face + (i % n) * s).toFixed(2)}" y="${(y * face + Math.floor(i / n) * s).toFixed(2)}" width="${(s - .5).toFixed(2)}" height="${(s - .5).toFixed(2)}" rx=".8" class="ncell" fill="var(--c-${c})"/>`)).join('')}</svg>`;
}
