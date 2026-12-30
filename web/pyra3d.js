// The Pyraminx on screen: a copy of the simulator in pipeline/pyra.py (tests/test_pyra_web.py holds the two against each
// other), pictures from two sides, the unfolded net, and the drawing for the player in cube3d.js.
import { mountPlayer } from './cube3d.js';

const V = { U: [1, 1, 1], L: [1, -1, -1], R: [-1, 1, -1], B: [-1, -1, 1] };
// the three corners of each side: the one drawn on top, then left and right as you look at it
export const SEEN = { F: 'ULR', L: 'UBL', R: 'URB', D: 'BRL' };
export const SIDES = Object.keys(SEEN);
const ACROSS = { F: 'B', L: 'R', R: 'L', D: 'U' }, COLOUR = { F: 'G', L: 'R', R: 'B', D: 'Y' };
const EDGES = ['UL', 'UR', 'UB', 'LR', 'LB', 'RB'], edge = (a, b) => EDGES.includes(a + b) ? a + b : b + a;
/** The nine pieces of a side in the order of its letters. A small letter is a tip. */
export const PIECES = Object.fromEntries(Object.entries(SEEN).map(([f, [a, b, c]]) => [f, [a.toLowerCase(), edge(a, b), a, edge(a, c), b.toLowerCase(), b, edge(b, c), c, c.toLowerCase()]]));
const AT = p => p.length === 2 ? V[p[0]].map((x, i) => x + V[p[1]][i]) : p === p.toUpperCase() ? V[p] : V[p.toUpperCase()].map(x => 3 * x);
const third = (c, p) => {
  const v = V[c], d = v[0] * p[0] + v[1] * p[1] + v[2] * p[2], x = [v[1] * p[2] - v[2] * p[1], v[2] * p[0] - v[0] * p[2], v[0] * p[1] - v[1] * p[0]];
  return p.map((q, i) => (-q + d * v[i] - x[i]) / 2);
};
const PLACE = {}; SIDES.forEach(f => PIECES[f].forEach((p, i) => { PLACE[`${AT(p)}|${V[ACROSS[f]].map(x => -x)}`] = [f, i]; }));
const moves = (m, p) => m === 'y' || (m === m.toLowerCase() ? p === m : p.length === 2 ? p.includes(m) : p.toUpperCase() === m);
const FROM = {};                                         // turn -> where the sticker that lands on each place came from
for (const m of 'ULRBulrby') {
  const c = m === 'y' ? 'U' : m.toUpperCase(), there = FROM[m] = {}, back = FROM[`${m}'`] = {};
  SIDES.forEach(f => PIECES[f].forEach((p, i) => {
    const n = V[ACROSS[f]].map(x => -x), [g, j] = moves(m, p) ? PLACE[`${third(c, AT(p))}|${third(c, n)}`] : [f, i];
    there[g + j] = [f, i]; back[f + i] = [g, j];
  }));
}
export const parse = alg => [...String(alg).replace(/[’]/g, "'").matchAll(/([ULRBulrby])(2'|2|')?/g)].map(([, m, k]) => m + (k === '2' || k === "'" ? "'" : ''));
export const undo = alg => parse(alg).reverse().map(m => m[1] ? m[0] : `${m}'`).join(' ');
export const solved = () => Object.fromEntries(SIDES.map(f => [f, COLOUR[f].repeat(9)]));
export const turn = (net, m) => Object.fromEntries(SIDES.map(f => [f, PIECES[f].map((_, i) => { const [g, j] = FROM[m][f + i]; return net[g][j]; }).join('')]));
export const apply = (net, alg) => parse(alg).reduce(turn, net);
export const isSolved = net => SIDES.every(f => new Set(net[f]).size === 1);
/** Grey for every piece that `keep` leaves out. The colours move on with their pieces. */
export const only = (net, keep) => Object.fromEntries(SIDES.map(f => [f, PIECES[f].map((p, i) => keep(p) ? net[f][i] : 'X').join('')]));

// ---------- drawing ----------
// each sticker as a triangle, in thirds of the three corners of its side
const TRI = [[[3, 0, 0], [2, 1, 0], [2, 0, 1]], [[2, 1, 0], [1, 2, 0], [1, 1, 1]], [[2, 1, 0], [2, 0, 1], [1, 1, 1]], [[2, 0, 1], [1, 0, 2], [1, 1, 1]],
  [[0, 3, 0], [1, 2, 0], [0, 2, 1]], [[1, 2, 0], [0, 2, 1], [1, 1, 1]], [[0, 2, 1], [0, 1, 2], [1, 1, 1]], [[0, 1, 2], [1, 0, 2], [1, 1, 1]], [[0, 0, 3], [1, 0, 2], [0, 1, 2]]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
// as you look at it: to the right, up, and towards you
const RIGHT = unit(V.R.map((x, i) => x - V.L[i])), UP = unit(V.U), NEAR = [RIGHT[1] * UP[2] - RIGHT[2] * UP[1], RIGHT[2] * UP[0] - RIGHT[0] * UP[2], RIGHT[0] * UP[1] - RIGHT[1] * UP[0]];
const world = v => [dot(v, RIGHT), dot(v, UP), dot(v, NEAR)], W = Object.fromEntries(Object.entries(V).map(([c, v]) => [c, world(v)]));
const mix = (cs, w) => [0, 1, 2].map(i => cs.reduce((n, c, k) => n + W[c][i] * w[k] / 3, 0));
const around = (v, c, angle) => {                        // clockwise as you look at the corner
  const k = unit(W[c]), cos = Math.cos(angle), sin = -Math.sin(angle), d = dot(k, v) * (1 - cos), x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return v.map((q, i) => q * cos + x[i] * sin + k[i] * d);
};
const shrink = pts => { const m = [0, 1, 2].map(i => (pts[0][i] + pts[1][i] + pts[2][i]) / 3); return pts.map(p => p.map((x, i) => m[i] + (x - m[i]) * .86)); };
const FACES = SIDES.map(f => ({ f, out: unit(world(V[ACROSS[f]]).map(x => -x)), tiles: TRI.map(t => t.map(w => mix([...SEEN[f]], w))) }));

/** Flat shapes in the order to draw them: { pts, colour } with colour null for the body. `cam`: { yaw, tilt }. */
export function shapes(net, cam, size, moving = null) {
  const { yaw: a, tilt: e } = cam, right = [Math.cos(a), 0, -Math.sin(a)], eye = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const span = cam.span || 3.5, drop = cam.drop ?? .3, far = 11;
  const at = v => { const k = far / (far - dot(v, eye)); return [size / 2 + dot(v, right) * k * size / span, size / 2 - (dot(v, up) - drop) * k * size / span]; };
  const faces = (n, p) => dot(n, eye) - dot(n, p) / far > .001, out = [], tip = moving && moving.m !== 'y' && moving.m === moving.m.toLowerCase(), c = moving?.c;
  const group = on => {                                  // one of the two parts, each of them without a hollow
    const place = v => on ? around(v, c, moving.angle) : v;
    for (const s of FACES) {
      const n = place(s.out); if (!faces(n, place(s.tiles[2][0]))) continue;
      s.tiles.forEach((t, i) => { if (!!(moving && moves(moving.m, PIECES[s.f][i])) !== on) return; const pts = t.map(place); out.push({ pts: pts.map(at), colour: null }, { pts: shrink(pts).map(at), colour: net[s.f][i] }); });
    }
    if (moving && moving.m !== 'y') {                    // the cut between them
      const cut = [...'ULRB'].filter(x => x !== c).map(x => place(mix([c, x], tip ? [2, 1] : [1, 2]))), n = unit(W[c]).map(x => on ? -x : x);
      if (faces(n, cut[0])) out.push({ pts: cut.map(at), colour: null });
    }
  };
  if (!moving) group(false); else if (moving.m === 'y') group(true); else {
    const above = dot(unit(W[c]), eye) > dot(unit(W[c]), mix([c, c === 'U' ? 'L' : 'U'], tip ? [2, 1] : [1, 2])) / far;
    group(!above); group(above);
  }
  return out;
}
function draw(canvas, net, cam, moving) {
  const css = getComputedStyle(document.documentElement), size = canvas.clientWidth || 220, ratio = window.devicePixelRatio || 1;
  if (canvas.height !== Math.round(size * ratio) || canvas.width !== canvas.height) canvas.width = canvas.height = Math.round(size * ratio);
  const g = canvas.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, size, size); g.lineJoin = 'round';
  for (const s of shapes(net, cam, size, moving)) {
    g.beginPath(); s.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath();
    g.fillStyle = s.colour ? css.getPropertyValue(`--c-${s.colour}`).trim() : '#111113'; g.fill();
    if (!s.colour) { g.strokeStyle = '#111113'; g.lineWidth = 1; g.stroke(); }
  }
}
export const PUZZLE = { label: 'Pyraminx', start: solved, parse, turn, apply, draw, hide: net => only(net, () => false), cam: { yaw: 0, tilt: 1.3 },
  move: (m, on) => { const way = (m[1] ? -1 : 1) * (on ? 1 : -1); return { turns: 1, at: t => ({ m: m[0], c: m[0] === 'y' ? 'U' : m[0].toUpperCase(), angle: way * t * Math.PI * 2 / 3 }) }; } };
/** The player of cube3d.js with a Pyraminx in it. `net` gives it other colours than a solved one. */
export const mountPyra = (host, o) => mountPlayer(host, { ...o, puzzle: { ...PUZZLE, ...(o.net ? { start: () => o.net } : {}) } });

/** A still picture. 'flat' folds the left and the right side out next to the front. '3d' is the puzzle as you hold it, from above the front. */
export function pyraPic(net, size = 92, view = 'flat') {
  if (view === 'flat') return `<svg width="${size}" height="${Math.round(size * .46)}" viewBox="-1 -1 ${2 * E + 2 * GAP + 2} ${(E * H + 2).toFixed(1)}" aria-hidden="true">${['L', 'F', 'R'].map(f => flat(net, f, FLAT[f])).join('')}</svg>`;
  const cam = { yaw: 0, tilt: 1.3, span: 3.35, drop: .1 };
  const pts = s => s.pts.map(q => q.map(x => x.toFixed(1)).join()).join(' ');
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${shapes(net, cam, 100).map(s => `<polygon points="${pts(s)}" fill="${s.colour ? `var(--c-${s.colour})` : '#111113'}"${s.colour ? '' : ' stroke="#111113" stroke-width=".8" stroke-linejoin="round"'}/>`).join('')}</svg>`;
}

// ---------- unfolded ----------
const H = Math.sqrt(3) / 2, E = 60, GAP = 3;
const FLAT = { F: [[E + GAP, 0], [E / 2 + GAP, E * H], [E * 1.5 + GAP, E * H]], L: [[E, 0], [0, 0], [E / 2, E * H]], R: [[E + 2 * GAP, 0], [E * 1.5 + 2 * GAP, E * H], [2 * E + 2 * GAP, 0]], D: [[E + GAP, 2 * E * H + GAP], [E * 1.5 + GAP, E * H + GAP], [E / 2 + GAP, E * H + GAP]] };
const flat = (net, f, corners, now) => TRI.map((t, i) => {
  const pts = t.map(k => [0, 1].map(x => k.reduce((n, a, j) => n + a * corners[j][x] / 3, 0))), m = [0, 1].map(x => (pts[0][x] + pts[1][x] + pts[2][x]) / 3), c = net[f][i];
  return `<polygon data-at="${f}${i}" class="ncell${now === f + i ? ' at' : ''}" points="${pts.map(p => p.map((x, k) => (m[k] + (x - m[k]) * .93).toFixed(1)).join()).join(' ')}" fill="${c === '.' ? 'var(--raised)' : `var(--c-${c})`}"/>`;
}).join('');
/** One side as you look straight at it. The bottom is seen with the front edge up. */
export function sideView(net, f, width = 190, now = '') {
  const h = E * H, corners = f === 'D' ? [[E / 2, h], [E, 0], [0, 0]] : [[E / 2, 0], [0, h], [E, h]];
  return `<svg width="${width}" viewBox="-1 -1 ${E + 2} ${(h + 2).toFixed(1)}" role="img" aria-label="One side">${flat(net, f, corners, now)}</svg>`;
}
export function pyraNet(net, width = 230, now = '') {
  const w = 2 * E + 2 * GAP, h = 2 * E * H + GAP;
  return `<svg width="${width}" viewBox="-1 -1 ${w + 2} ${(h + 2).toFixed(1)}" role="img" aria-label="Unfolded Pyraminx">${SIDES.map(f => flat(net, f, FLAT[f], now)).join('')}</svg>`;
}
