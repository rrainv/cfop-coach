// The Megaminx on screen: a copy of the simulator in pipeline/mega.py (tests/test_mega_web.py holds the two against each
// other), pictures, the unfolded net, and the drawing for the player in cube3d.js.
// The state is a list of 132 stickers in the order of mega.py KEYS, each the name of a side, or 'X' for grey.
import { mountPlayer } from './cube3d.js';
import { dressed, tinted } from './schemes.js';

const RING = ['F', 'R', 'BR', 'BL', 'L'];                  // around the top, against the clock from above
const LOW = ['DR', 'DBR', 'DB', 'DBL', 'DL'];              // LOW[i] lies under RING[i] and RING[i + 1]
export const SIDES = ['U', ...RING, ...LOW, 'D'];
const OPPOSITE = Object.fromEntries([['U', 'D'], ...RING.map((f, i) => [f, LOW[(i + 2) % 5]])].flatMap(([a, b]) => [[a, b], [b, a]]));
const five = [0, 1, 2, 3, 4], mod = i => (i + 5) % 5;
/** The five sides next to each side, clockwise as you look at it. */
export const AROUND = Object.fromEntries(SIDES.map(f => {
  if (f === 'U') return [f, [...RING].reverse()];
  if (f === 'D') return [f, [...LOW]];
  const i = RING.indexOf(f), j = LOW.indexOf(f);
  return [f, i >= 0 ? ['U', RING[mod(i + 1)], LOW[i], LOW[mod(i - 1)], RING[mod(i - 1)]] : ['D', LOW[mod(j - 1)], RING[j], RING[mod(j + 1)], LOW[mod(j + 1)]]];
}));
/** The eleven pieces of each side, as the sides they touch: the centre, the edges clockwise, the corners clockwise. */
export const PIECES = Object.fromEntries(SIDES.map(f => [f, [[f], ...AROUND[f].map(g => [f, g]), ...five.map(i => [f, AROUND[f][i], AROUND[f][mod(i + 1)]])]]));
const KEYS = SIDES.flatMap(f => PIECES[f].map(p => [p, f]));
const key = (p, s) => `${[...p].sort().join()}|${s}`;
const IX = Object.fromEntries(KEYS.map(([p, s], i) => [key(p, s), i]));

/** Where every side goes when the whole puzzle turns a fifth, clockwise around this side. */
function spinOf(f) {
  const a = AROUND[f], b = AROUND[OPPOSITE[f]];
  return Object.fromEntries([[f, f], [OPPOSITE[f], OPPOSITE[f]], ...five.map(i => [a[i], a[mod(i + 1)]]), ...five.map(i => [b[i], b[mod(i - 1)]])]);
}
/** Where each sticker goes when the pieces picked by `moves` turn around this side. */
function perm(f, moves) {
  const to = spinOf(f);
  return KEYS.map(([p, s], i) => moves(p) ? IX[key(p.map(x => to[x]), to[s])] : i);
}
const times = (p, n) => { let out = p.map((_, i) => i); for (let k = 0; k < n; k++) out = out.map(i => p[i]); return out; };
const POWER = { '': 1, 2: 2, "2'": 3, "'": 4 };
// Every move: the side it turns around, which pieces go along, and how many fifths (clockwise is more than zero).
const MOVES = {};
const add = (name, axis, moves, fifths) => { MOVES[name] = { axis, moves, fifths, go: times(perm(axis, moves), (fifths + 5) % 5) }; };
for (const [s, n] of Object.entries(POWER)) {
  for (const f of SIDES) add(f + s, f, p => p.includes(f), n > 2 ? n - 5 : n);
  add(`y${s}`, 'U', () => true, n > 2 ? n - 5 : n);
}
// the big turns of a scramble: everything except one layer, around the side opposite to it
for (const [name, still] of [['R', 'L'], ['D', 'U']]) {
  add(`${name}++`, OPPOSITE[still], p => !p.includes(still), 2);
  add(`${name}--`, OPPOSITE[still], p => !p.includes(still), -2);
}

/** The moves one by one. Anything that is not a move is passed over. */
export const parse = alg => [...String(alg).replace(/[’]/g, "'").replace(/'2/g, "2'").matchAll(/(DBR|DBL|DR|DB|DL|BR|BL|[URFLDy])(2'|2|'|\+\+|--)?/g)]
  .map(([, m, k = '']) => m + k).filter(m => Object.hasOwn(MOVES, m));
const BACK = { '': "'", "'": '', 2: "2'", "2'": '2', '++': '--', '--': '++' };
export const undo = alg => parse(alg).reverse().map(m => { const [, f, k] = m.match(/^([A-Zy]+)(.*)$/); return f + BACK[k]; }).join(' ');
export const solved = () => KEYS.map(([, f]) => f);
export function turn(state, m) {
  const out = [...state];
  MOVES[m].go.forEach((j, i) => { out[j] = state[i]; });
  return out;
}
export const apply = (state, alg) => parse(alg).reduce(turn, state);
/** Every side in one colour, however it is held. */
export const isSolved = state => SIDES.every((_, f) => new Set(state.slice(11 * f, 11 * f + 11)).size === 1);
/** Grey for every piece that `keep` leaves out: it gets the list of the sides the piece touches. The colours move on with their pieces. */
export const only = (state, keep) => state.map((c, i) => keep(KEYS[i][0]) ? c : 'X');

// ---------- colours ----------
/** The colour of each side, and X for what does not matter. The usual colours, held with white at the bottom for the last layer: grey is
 *  across from white, light green from green, orange from red, light blue from blue, cream from yellow and pink from purple. */
export const COLOURS = tinted('mega', {
  U: '#969ca6', D: '#eeeef0',
  F: '#a4d638', R: '#ee8cc0', BR: '#eddcab', BL: '#78c8ee', L: '#ee7b1c',
  DR: '#2c5cc0', DBR: '#d32f3c', DB: '#1f8a45', DBL: '#7e45b5', DL: '#f2c31a',
  X: 'var(--mega-X, var(--c-X2))',                       // lighter beside a black side: colours.js
});
export const NAMES = dressed('mega', { U: 'grey', D: 'white', F: 'light green', R: 'pink', BR: 'cream', BL: 'light blue', L: 'orange', DR: 'blue', DBR: 'red', DB: 'green', DBL: 'purple', DL: 'yellow' });
/** Hold it another way: which colour each side has with `top` on top and `front` in front. */
export function heldAs(top, front) {
  const ring = AROUND[top], k = ring.indexOf(front), to = { U: top, D: OPPOSITE[top], X: 'X' };
  RING.forEach((f, i) => { to[f] = ring[mod(k - i)]; to[OPPOSITE[f]] = OPPOSITE[to[f]]; });
  return state => state.map(c => to[c]);
}
/** As for a scramble: white on top, green in front. */
export const whiteTop = heldAs('D', 'DB');
const BODY = '#111113';

// ---------- geometry ----------
const sum = (...v) => v[0].map((_, i) => v.reduce((n, x) => n + x[i], 0)), by = (v, k) => v.map(x => x * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => sum(a, by(b, -1)), unit = v => by(v, 1 / Math.hypot(...v)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => sum(a, by(sub(b, a), t)), middle = pts => by(sum(...pts), 1 / pts.length), shrink = (pts, k) => { const m = middle(pts); return pts.map(p => mix(m, p, k)); };
const LEAN = 1 / Math.sqrt(5);                             // the cosine between the middles of two sides that meet
const ringNormal = (turns, y) => { const a = turns * Math.PI * 2 / 5; return [2 * LEAN * Math.sin(a), y, 2 * LEAN * Math.cos(a)]; };
/** The way each side faces. x goes right, y up, z to the front. */
export const NORMALS = Object.fromEntries([['U', [0, 1, 0]], ['D', [0, -1, 0]], ...RING.map((f, i) => [f, ringNormal(i, LEAN)]), ...LOW.map((f, i) => [f, ringNormal(i + .5, -LEAN)])]);
const vertex = faces => by(sum(...faces.map(f => NORMALS[f])), 1 / (1 + 2 * LEAN));   // where three sides meet, one unit from the middle to each side
const CUT = .3;                                            // how far along an edge a layer reaches
/** The corners of a side; corner i lies between edge i and edge i + 1. */
const points = f => five.map(i => vertex([f, AROUND[f][i], AROUND[f][mod(i + 1)]]));
/** The outlines of the eleven stickers of a side, in the order of its pieces. */
function tiles(f) {
  const v = points(f), before = v.map((p, i) => mix(p, v[mod(i - 1)], CUT)), after = v.map((p, i) => mix(p, v[mod(i + 1)], CUT));
  const inner = v.map((p, i) => sub(sum(before[i], after[i]), p));
  return [inner, ...five.map(i => [after[mod(i - 1)], before[i], inner[i], inner[mod(i - 1)]]), ...five.map(i => [v[i], after[i], inner[i], before[i]])];
}
const TILES = Object.fromEntries(SIDES.map(f => [f, tiles(f)]));
/** The flat cut under the layer of a side. */
const CUTS = Object.fromEntries(SIDES.map(f => [f, five.map(i => {
  const g = AROUND[f][i], h = AROUND[f][mod(i + 1)], other = AROUND[g].find(x => x !== f && AROUND[h].includes(x));
  return mix(vertex([f, g, h]), vertex([g, h, other]), CUT);
})]));
const around = (v, axis, angle) => {                       // clockwise as you look from the end of the axis
  const cos = Math.cos(angle), sin = -Math.sin(angle), d = dot(axis, v) * (1 - cos), x = cross(axis, v);
  return v.map((q, i) => q * cos + x[i] * sin + axis[i] * d);
};

/** Flat shapes in the order to draw them: { pts, colour } with colour null for the body. `cam`: { yaw, tilt }. `moving`: { m, angle }. */
export function shapes(state, cam, size, moving = null) {
  const { yaw: a, tilt: e } = cam, right = [Math.cos(a), 0, -Math.sin(a)], eye = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const span = cam.span || 2.75, far = 10, out = [];
  const flat = p => { const k = far / (far - dot(p, eye)); return [size / 2 + dot(p, right) * k * size / span, size / 2 - dot(p, up) * k * size / span]; };
  const seen = (n, p) => dot(n, eye) - dot(n, p) / far > .001;
  const move = moving && MOVES[moving.m], axis = move && NORMALS[move.axis], whole = moving?.m[0] === 'y';
  const group = (holds, turns, inside) => {                // the pieces of one part; `inside` is the way its cut faces
    const place = p => turns ? around(p, axis, moving.angle) : p;
    SIDES.forEach((f, n) => {
      const normal = place(NORMALS[f]);
      if (!seen(normal, place(NORMALS[f]))) return;
      TILES[f].forEach((t, i) => {
        if (!holds(PIECES[f][i])) return;
        const pts = t.map(place); out.push({ pts: pts.map(flat), colour: null }, { pts: shrink(pts, i ? .86 : .9).map(flat), colour: state[11 * n + i] });
      });
    });
    if (inside) { const cut = CUTS[inside.layer].map(place); if (seen(inside.normal, cut[0])) out.push({ pts: cut.map(flat), colour: null }); }
  };
  if (!move) group(() => true, false);
  else if (whole) group(() => true, true);
  else {
    // the layer of one side and the rest; for R++ and D++ it is the layer that stays
    const big = /\+\+|--/.test(moving.m), layer = big ? OPPOSITE[move.axis] : move.axis, n = NORMALS[layer];
    const parts = [
      () => group(p => p.includes(layer), !big, { layer, normal: by(n, -1) }),
      () => group(p => !p.includes(layer), big, { layer, normal: n }),
    ];
    if (far * dot(n, eye) > dot(n, CUTS[layer][0])) parts.reverse();   // the nearer part goes on top
    parts.forEach(draw1 => draw1());
  }
  return out;
}
function draw(canvas, state, cam, moving) {
  const css = getComputedStyle(document.documentElement), size = canvas.clientWidth || 220, ratio = window.devicePixelRatio || 1;
  const grey = (css.getPropertyValue('--mega-X') || css.getPropertyValue('--c-X2')).trim();
  if (canvas.height !== Math.round(size * ratio) || canvas.width !== canvas.height) canvas.width = canvas.height = Math.round(size * ratio);
  const g = canvas.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, size, size); g.lineJoin = 'round';
  for (const s of shapes(state, cam, size, moving)) {
    g.beginPath(); s.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath();
    g.fillStyle = !s.colour ? BODY : s.colour === 'X' ? grey : COLOURS[s.colour]; g.fill();
    if (!s.colour) { g.strokeStyle = BODY; g.lineWidth = 1; g.stroke(); }
  }
}
const CAM = { yaw: 0, tilt: .62 };
/** What mountPlayer needs to know of the Megaminx. */
export const PUZZLE = { label: 'Megaminx', start: solved, parse, turn, apply, draw, hide: state => only(state, () => false), cam: CAM,
  move: (m, on) => { const { fifths } = MOVES[m]; return { turns: Math.abs(fifths), at: t => ({ m, angle: (on ? 1 : -1) * fifths * t * Math.PI * 2 / 5 }) }; } };
/** The player of cube3d.js with a Megaminx in it. `net` gives it other colours than a solved one. */
export const mountMega = (host, o) => mountPlayer(host, { ...o, puzzle: { ...PUZZLE, ...(o.net ? { start: () => o.net } : {}) } });

// ---------- still pictures ----------
const colourOf = c => c === '.' ? 'var(--raised)' : COLOURS[c];
const text = pts => pts.map(p => p.map(x => x.toFixed(1)).join()).join(' ');
const sticker = (pts, c, at, cls = '') => `<polygon points="${text(pts)}" fill="${colourOf(c)}" stroke="${BODY}" stroke-width=".9" stroke-linejoin="round" data-at="${at}"${cls}/>`;
/** Where a point of space lands for someone who looks against `n` with `up` at the top. */
const looking = (n, up) => { const u = unit(sub(up, by(n, dot(up, n)))), r = cross(u, n); return p => [dot(p, r), -dot(p, u)]; };
const upOf = f => f === 'U' ? [0, 0, -1] : f === 'D' ? [0, 0, 1] : [0, 1, 0];

/** The last layer from above, F at the bottom: the top side, and around it the 15 stickers of the sides as narrow bars.
 *  `only`: 'edges' greys the corners, 'corners' greys the edges, 'yellow' shows nothing but the top colour. */
export function megaTop(state, { only: what, size = 92 } = {}) {
  const see = looking(NORMALS.U, upOf('U')), v = points('U').map(see), scale = 40 / Math.hypot(...v[0]);
  const place = p => [50 + p[0] * scale, 50 + p[1] * scale];
  const colour = i => {
    const c = state[i], n = KEYS[i][0].length;
    return (what === 'edges' && n === 3) || (what === 'corners' && n === 2) || (what === 'yellow' && c !== 'U') ? 'X' : c;
  };
  const top = TILES.U.map((t, i) => sticker(t.map(p => place(see(p))), colour(i), i));
  const sides = five.flatMap(i => {
    const at = v.map(place), from = at[mod(i - 1)], to = at[i];
    const out = unit(sub(middle([from, to]), [50, 50])), far = (p, d) => sum(p, by(out, d));
    const g = AROUND.U[i];
    return [[0, CUT, ['U', AROUND.U[mod(i - 1)], g]], [CUT, 1 - CUT, ['U', g]], [1 - CUT, 1, ['U', g, AROUND.U[mod(i + 1)]]]].map(([s, t, piece]) => {
      const x = mix(from, to, s), y = mix(from, to, t), n = IX[key(piece, g)];
      return sticker([far(x, 1.5), far(y, 1.5), far(y, 8), far(x, 8)], colour(n), n);
    });
  });
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${top.join('')}${sides.join('')}</svg>`;
}
/** A still picture. 'flat' is the last layer from above. '3d' is the puzzle as you hold it. */
export function megaPic(state, size = 92, view = 'flat') {
  if (view !== '3d') return megaTop(state, { size });
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${shapes(state, CAM, 100).map(s => `<polygon points="${text(s.pts)}" fill="${s.colour ? colourOf(s.colour) : BODY}"${s.colour ? '' : ` stroke="${BODY}" stroke-width=".8" stroke-linejoin="round"`}/>`).join('')}</svg>`;
}

// ---------- unfolded ----------
/** The stickers of a side on paper: `flat` takes a point of space to the page. */
const side = (state, f, flat, now) => TILES[f].map((t, i) => sticker(shrink(t.map(flat), .93), state[11 * SIDES.indexOf(f) + i], f + i, ` class="ncell${now === f + i ? ' at' : ''}"`)).join('');
const box = (pts, pad = 1) => { const lo = [0, 1].map(k => Math.min(...pts.map(p => p[k])) - pad), hi = [0, 1].map(k => Math.max(...pts.map(p => p[k])) + pad); return { lo, w: hi[0] - lo[0], h: hi[1] - lo[1] }; };
/** One side as you look straight at it. The top is seen with the front at the bottom, the bottom with the front at the top. */
export function sideView(state, f, width = 170, now = '') {
  const see = looking(NORMALS[f], upOf(f)), flat = p => by(see(p), 40), b = box(points(f).map(flat));
  return `<svg width="${width}" viewBox="${[...b.lo, b.w, b.h].map(x => x.toFixed(1)).join(' ')}" role="img" aria-label="One side">${side(state, f, flat, now)}</svg>`;
}
/** Two flowers: the top with the five sides around it, and next to it the bottom with its five. */
export function megaNet(state, width = 360, now = '') {
  const all = [], flower = (centre, shift) => {
    const n = NORMALS[centre], see = looking(n, upOf(centre));
    return [centre, ...AROUND[centre]].map(f => {
      // a neighbour is folded up about the edge it shares with the middle side
      const g = AROUND[f].indexOf(centre), v = points(f), pivot = f === centre ? null : v[g];
      const axis = f === centre ? null : unit(cross(n, NORMALS[f]));
      const flat = p => sum(by(see(pivot ? sum(pivot, around(sub(p, pivot), axis, Math.acos(LEAN))) : p), 40), [shift, 0]);
      all.push(...v.map(flat));
      return side(state, f, flat, now);
    }).join('');
  };
  const body = flower('U', 0) + flower('D', 190), b = box(all);
  return `<svg width="${width}" viewBox="${[...b.lo, b.w, b.h].map(x => x.toFixed(1)).join(' ')}" role="img" aria-label="Unfolded Megaminx">${body}</svg>`;
}
