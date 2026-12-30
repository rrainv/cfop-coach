// The Skewb on screen: a copy of the simulator in pipeline/skewb.py (tests/test_skewb_web.py holds the two against each
// other), pictures, the unfolded net, and the drawing for the player in cube3d.js.
import { mountPlayer } from './cube3d.js';

export const SIDES = [...'UFRBLD'];
const N = { U: [0, 1, 0], F: [0, 0, 1], R: [1, 0, 0], B: [0, 0, -1], L: [-1, 0, 0], D: [0, -1, 0] }, COLOUR = { U: 'W', F: 'G', R: 'R', B: 'B', L: 'O', D: 'Y' };
// for each side, which way is right and which way is down on the unfolded cube
const SEEN = { U: ['R', 'F'], F: ['R', 'D'], R: ['B', 'D'], B: ['L', 'D'], L: ['F', 'D'], D: ['R', 'B'] };
const sum = (...v) => v[0].map((_, i) => v.reduce((n, x) => n + x[i], 0)), by = (v, k) => v.map(x => x * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const CORNERS = ['UFR', 'UFL', 'UBL', 'UBR', 'DFR', 'DFL', 'DBL', 'DBR'], spot = p => sum(...[...p].map(f => N[f]));
const SQUARE = [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]];
const NAMED = Object.fromEntries([...CORNERS, ...SIDES].map(p => [spot(p).join(), p]));
/** The five pieces of a side in the order of its letters: top left, top right, centre, bottom left, bottom right. */
export const PIECES = Object.fromEntries(SIDES.map(f => [f, SQUARE.map(([h, v]) => NAMED[sum(N[f], by(N[SEEN[f][0]], h), by(N[SEEN[f][1]], v)).map(x => x + 0).join()])]));
const third = (v, p) => { const d = dot(v, p), x = [v[1] * p[2] - v[2] * p[1], v[2] * p[0] - v[0] * p[2], v[0] * p[1] - v[1] * p[0]]; return p.map((q, i) => (-q + d * v[i] - x[i]) / 2); };
const WHOLE = { x: ['R', p => [p[0], p[2], -p[1]]], y: ['U', p => [-p[2], p[1], p[0]]], z: ['F', p => [p[1], -p[0], p[2]]] };
/** The corner that each letter turns. Algs have eight letters; scrambles have the four of the WCA, which are not the same. */
export const LETTERS = { R: 'UBR', r: 'DBR', B: 'UBL', b: 'DBL', L: 'UFL', l: 'DFL', F: 'UFR', f: 'DFR' };
export const WCA = { R: 'r', U: 'B', L: 'l', B: 'b' };
const SLEDGE = { S: "L' F L F'", H: "F L' F' L" };
const at = (p, n) => `${p.map(x => x + 0)}|${n.map(x => x + 0)}`, PLACE = {};
SIDES.forEach(f => PIECES[f].forEach((p, i) => { PLACE[at(spot(p), N[f])] = [f, i]; }));
const FROM = {};                                         // turn -> where the sticker that lands on each place came from
for (const m of [...Object.keys(LETTERS), ...'xyz']) {
  const v = LETTERS[m] && spot(LETTERS[m]), go = v ? p => third(v, p) : WHOLE[m][1], there = FROM[m] = {}, back = FROM[`${m}'`] = {};
  SIDES.forEach(f => PIECES[f].forEach((p, i) => { const [g, j] = !v || dot(v, spot(p)) > 0 ? PLACE[at(go(spot(p)), go(N[f]))] : [f, i]; there[g + j] = [f, i]; back[f + i] = [g, j]; }));
}
const flip = m => m[1] === '2' ? m : m[1] ? m[0] : `${m}'`;
/** The turns one by one. S and H are written out, and a turn by two is one turn the other way. */
export const parse = alg => [...String(alg).replace(/[’]/g, "'").matchAll(/([RrBbLlFfSHxyz])(2'|2|')?/g)].flatMap(([, m, k = '']) => {
  if ('xyz'.includes(m)) return [m + (k[0] === '2' ? '2' : k)];
  if (SLEDGE[m]) { const w = SLEDGE[m].split(' '), one = k.endsWith("'") ? w.map(flip).reverse() : w; return k[0] === '2' ? [...one, ...one] : one; }
  return [m + (k === '2' || k === "'" ? "'" : '')];
});
export const undo = alg => parse(alg).reverse().map(flip).join(' ');
/** A scramble or a solution in WCA letters, written in the letters of the algs. */
export const fromWca = text => String(text).replace(/[RULB]/g, m => WCA[m]);
export const solved = () => Object.fromEntries(SIDES.map(f => [f, COLOUR[f].repeat(5)]));
const once = (net, m) => Object.fromEntries(SIDES.map(f => [f, PIECES[f].map((_, i) => { const [g, j] = FROM[m][f + i]; return net[g][j]; }).join('')]));
export const turn = (net, m) => m[1] === '2' ? once(once(net, m[0]), m[0]) : once(net, m);
export const apply = (net, alg) => parse(alg).reduce(turn, net);
export const isSolved = net => SIDES.every(f => new Set(net[f]).size === 1);
/** Grey for every piece that `keep` leaves out: a centre is one letter, a corner three. The colours move on with their pieces. */
export const only = (net, keep) => Object.fromEntries(SIDES.map(f => [f, PIECES[f].map((p, i) => keep(p) ? net[f][i] : 'X').join('')]));

// ---------- drawing ----------
const unit = v => by(v, 1 / Math.hypot(...v));
const around = (v, axis, angle) => {                     // clockwise as you look at the corner or side
  const k = unit(axis), cos = Math.cos(angle), sin = -Math.sin(angle), d = dot(k, v) * (1 - cos), x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return v.map((q, i) => q * cos + x[i] * sin + k[i] * d);
};
// the outline of each sticker on a square from -1 to 1: across, down
const TILES = [[[-1, -1], [0, -1], [-1, 0]], [[1, -1], [1, 0], [0, -1]], [[0, -1], [1, 0], [0, 1], [-1, 0]], [[-1, 1], [-1, 0], [0, 1]], [[1, 1], [0, 1], [1, 0]]];
const middle = pts => pts[0].map((_, i) => pts.reduce((n, p) => n + p[i], 0) / pts.length), shrink = (pts, k) => { const m = middle(pts); return pts.map(p => p.map((x, i) => m[i] + (x - m[i]) * k)); };
const FACES = SIDES.map(f => ({ f, out: N[f], tiles: TILES.map(t => t.map(([h, v]) => sum(N[f], by(N[SEEN[f][0]], h), by(N[SEEN[f][1]], v)))) }));
const MIDS = SIDES.flatMap((f, i) => SIDES.slice(i + 1).map(g => sum(N[f], N[g])).filter(p => dot(p, p) === 2));
const ring = v => {                                      // the six corners of the cut, in order
  const a = unit(MIDS.find(p => !dot(p, v))), b = unit([v[1] * a[2] - v[2] * a[1], v[2] * a[0] - v[0] * a[2], v[0] * a[1] - v[1] * a[0]]);
  return MIDS.filter(p => !dot(p, v)).sort((p, q) => Math.atan2(dot(p, b), dot(p, a)) - Math.atan2(dot(q, b), dot(q, a)));
};
/** Flat shapes in the order to draw them: { pts, colour } with colour null for the body. `moving`: { m, angle }. */
export function shapes(net, cam, size, moving = null) {
  const { yaw: a, tilt: e } = cam, right = [Math.cos(a), 0, -Math.sin(a)], eye = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const span = cam.span || 4, far = 10, whole = moving && WHOLE[moving.m], v = moving && (whole ? N[whole[0]] : spot(LETTERS[moving.m]));
  const flat = p => { const k = far / (far - dot(p, eye)); return [size / 2 + dot(p, right) * k * size / span, size / 2 - dot(p, up) * k * size / span]; };
  const seen = (n, p) => dot(n, eye) - dot(n, p) / far > .001, out = [];
  const group = on => {                                  // one of the two halves, or everything
    const place = p => on ? around(p, v, moving.angle) : p;
    for (const s of FACES) {
      if (!seen(place(s.out), place(s.tiles[2][0]))) continue;
      s.tiles.forEach((t, i) => { if (moving && !whole && dot(v, spot(PIECES[s.f][i])) > 0 !== on) return; const pts = t.map(place); out.push({ pts: pts.map(flat), colour: null }, { pts: shrink(pts, i === 2 ? .9 : .84).map(flat), colour: net[s.f][i] }); });
    }
    if (moving && !whole) { const n = by(unit(v), on ? -1 : 1), cut = ring(v).map(place); if (seen(n, cut[0])) out.push({ pts: cut.map(flat), colour: null }); }
  };
  if (!moving) group(false); else if (whole) group(true); else { const front = dot(v, eye) > 0; group(!front); group(front); }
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
const CAM = { yaw: .6, tilt: .62 };
export const PUZZLE = { label: 'Skewb', start: solved, parse, turn, apply, draw, hide: net => only(net, () => false), cam: CAM,
  move: (m, on) => { const two = m[1] === '2', full = 'xyz'.includes(m[0]) ? Math.PI / 2 * (two ? 2 : 1) : Math.PI * 2 / 3, way = (m[1] === "'" ? -1 : 1) * (on ? 1 : -1); return { turns: two ? 2 : 1, at: t => ({ m: m[0], angle: way * t * full }) }; } };
/** The player of cube3d.js with a Skewb in it. `net` gives it other colours than a solved one, `left` shows it from the left. */
export const mountSkewb = (host, o) => mountPlayer(host, { ...o, puzzle: { ...PUZZLE, ...(o.left ? { cam: { ...CAM, yaw: -CAM.yaw } } : {}), ...(o.net ? { start: () => o.net } : {}) } });

const poly = (pts, c, extra = '') => `<polygon points="${pts.map(p => p.map(x => x.toFixed(1)).join()).join(' ')}" fill="${c === null ? '#111113' : c === '.' ? 'var(--raised)' : `var(--c-${c})`}"${extra}/>`;
/** One side on paper: `o` is its top left corner, `r` and `d` go along its top and down its left edge. `half` leaves out the lower half. */
const side = (net, f, o, r, d, { half = false, now = '' } = {}) => TILES.map((t, i) => {
  if (half && i > 2) return '';
  const use = half && i === 2 ? [[0, -1], [1, 0], [-1, 0]] : t;
  return poly(shrink(use.map(([h, v]) => [0, 1].map(k => o[k] + r[k] * (h + 1) / 2 + d[k] * (v + 1) / 2)), i === 2 && !half ? .93 : .89), net[f][i], ` data-at="${f}${i}" class="ncell${now === f + i ? ' at' : ''}"`);
}).join('');
/** A still picture. 'flat' looks down on the top, with the upper half of the four sides folded out around it. '3d' is the puzzle as you hold it. */
export function skewbPic(net, size = 92, view = 'flat') {
  if (view === '3d') return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${shapes(net, { ...CAM, span: 3.6 }, 100).map(s => poly(s.pts, s.colour, s.colour ? '' : ' stroke="#111113" stroke-width=".8" stroke-linejoin="round"')).join('')}</svg>`;
  const e = 48, a = 26, b = a + e, h = { half: true };
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${side(net, 'U', [a, a], [e, 0], [0, e])}${side(net, 'F', [a, b + 1], [e, 0], [0, e], h)}${side(net, 'R', [b + 1, b], [0, -e], [e, 0], h)}${side(net, 'B', [b, a - 1], [-e, 0], [0, -e], h)}${side(net, 'L', [a - 1, a], [0, e], [-e, 0], h)}</svg>`;
}
/** One side as you look straight at it. */
export const sideView = (net, f, width = 170, now = '') => `<svg width="${width}" viewBox="-1 -1 62 62" role="img" aria-label="One side">${side(net, f, [0, 0], [60, 0], [0, 60], { now })}</svg>`;
const SPOT = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
export const skewbNet = (net, width = 250, now = '') => `<svg width="${width}" viewBox="-1 -1 131 98" role="img" aria-label="Unfolded Skewb">${SIDES.map(f => side(net, f, SPOT[f].map(x => x * 33), [30, 0], [0, 30], { now })).join('')}</svg>`;
