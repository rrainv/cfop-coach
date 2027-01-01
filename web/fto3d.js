// The FTO on screen: a copy of the simulator in pipeline/fto.py (tests/test_fto_web.py holds the two against each
// other), pictures, the unfolded puzzle, and the drawing for the player in cube3d.js.
// The state is a list of 72 stickers in the order of fto.py KEYS, each the name of a face, or 'X' for grey.
// Inside, the six corners lie on the axes p (top right), q (top left) and z (front), as in fto.py.
import { mountPlayer } from './cube3d.js';
import { dressed, tinted } from './schemes.js';

export const SIDES = ['U', 'F', 'R', 'L', 'B', 'D', 'BR', 'BL'];
const SIGNS = { U: [1, 1, 1], F: [-1, -1, 1], R: [1, -1, 1], L: [-1, 1, 1], B: [1, 1, -1], D: [-1, -1, -1], BR: [1, -1, -1], BL: [-1, 1, -1] };
export const OPPOSITE = Object.fromEntries(SIDES.map(f => [f, SIDES.find(g => SIGNS[g].every((x, i) => x === -SIGNS[f][i]))]));
// the nine stickers of a face: three at its corners, three in the middle of its edges, three centre triangles
const SPOTS = [[7, 1, 1], [1, 7, 1], [1, 1, 7], [1, 4, 4], [4, 1, 4], [4, 4, 1], [5, 2, 2], [2, 5, 2], [2, 2, 5]];
const AT = SIDES.flatMap(f => SPOTS.map(w => w.map((x, i) => x * SIGNS[f][i])));
const IX = Object.fromEntries(AT.map((p, i) => [p.join(), i]));
/** For the pictures of lessons: every sticker with its side, and the sides its piece touches. A corner touches four, an edge two. */
export const STICKERS = AT.map((p, i) => {
  const f = SIDES[Math.floor(i / 9)], k = i % 9, top = SPOTS[k], on = k < 3 ? SIDES.filter(g => SIGNS[g][top.indexOf(7)] === SIGNS[f][top.indexOf(7)]) : k < 6 ? SIDES.filter(g => SIGNS[g].every((x, j) => j === top.indexOf(1) || x === SIGNS[f][j])) : [f];
  const place = [...on].sort().join('.'); return { id: k < 6 ? place : `${f}${k}`, side: f, place };
});
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sum = (...v) => v[0].map((_, i) => v.reduce((n, x) => n + x[i], 0)), by = (v, k) => v.map(x => x * k);
const middle = pts => by(sum(...pts), 1 / pts.length), shrink = (pts, k) => { const m = middle(pts); return pts.map(p => sum(m, by(sum(p, by(m, -1)), k))); };
/** A third of a turn, clockwise as you look at the face with the signs n. */
const spin = (n, p) => { const d = dot(n, p), x = cross(n, p); return p.map((q, i) => (-q + d * n[i] - x[i]) / 2); };

// Every move: the face it turns around, where the cut is (3 for one layer, -3 for a wide turn) and which way.
const MOVES = {};
for (const f of SIDES) for (const [wide, cut] of [['', 3], ['w', -3]]) {
  const n = SIGNS[f], one = AT.map((p, i) => dot(n, p) > cut ? IX[spin(n, p).join()] : i);
  MOVES[f + wide] = { face: f, cut, way: 1, go: one };
  MOVES[`${f}${wide}'`] = { face: f, cut, way: -1, go: one.map(i => one[i]) };
}

/** The moves one by one. Anything that is not a move is passed over. */
export const parse = alg => String(alg).replace(/[()[\],]/g, ' ').replace(/[’]/g, "'").split(/\s+/).filter(m => Object.hasOwn(MOVES, m));
export const undo = alg => parse(alg).reverse().map(m => m.endsWith("'") ? m.slice(0, -1) : `${m}'`).join(' ');
export const solved = () => SIDES.flatMap(f => SPOTS.map(() => f));
export function turn(state, m) {
  const out = [...state];
  MOVES[m].go.forEach((j, i) => { out[j] = state[i]; });
  return out;
}
export const apply = (state, alg) => parse(alg).reduce(turn, state);

/** The 24 ways to hold a solved puzzle. */
const HELD = new Set([[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]].flatMap((order, k) =>
  [1, -1].flatMap(a => [1, -1].flatMap(b => [1, -1].map(c => [a, b, c]))).filter(s => s[0] * s[1] * s[2] === (k < 3 ? 1 : -1)).map(s => {
    const out = [];
    AT.forEach((p, i) => { out[IX[s.map((x, j) => x * p[order[j]]).join()]] = solved()[i]; });
    return out.join();
  })));
/** Every face in one colour and in the right order, however the puzzle is held. */
export const isSolved = state => HELD.has(state.join());

// ---------- colours ----------
/** The usual colours, with white on U and green on F, and X for what does not matter. */
export const COLOURS = tinted('fto', { U: '#eeeef0', F: '#2fa857', R: '#d6444a', L: '#8a4fc7', B: '#3672c4', D: '#f2c31a', BR: '#969ca6', BL: '#ea8424', X: 'var(--c-X2)' });
export const NAMES = dressed('fto', { U: 'white', F: 'green', R: 'red', L: 'purple', B: 'blue', D: 'yellow', BR: 'grey', BL: 'orange' });
const BODY = '#111113';
const colourOf = c => c === '.' ? 'var(--raised)' : COLOURS[c];

// ---------- geometry ----------
const HALF = Math.SQRT1_2;
/** From inside to the view: x goes right, y up, z to the front. */
const view = ([p, q, z]) => [(p - q) * HALF, (p + q) * HALF, z];
// The corners of each sticker, in the order of AT, on an octahedron whose corners are 1 from the middle.
const TILES = SIDES.flatMap(f => SPOTS.map(w => {
  const up = w[0] + w[1] + w[2] === 9 && Math.max(...w) !== 5, base = w.map(x => (x - (up ? 1 : 2)) / 3);
  return [0, 1, 2].map(k => base.map((x, i) => (x + (up ? (i === k ? 1 : 0) : (i === k ? 0 : 1))) / 3 * SIGNS[f][i]));
}));
/** The flat cut through the puzzle: the six points where it crosses the edges, in order. */
function hexagon(n, cut) {
  const far = (cut + 9) / 18;                              // how much of the corner of the face is in the point
  const axes = [0, 1, 2], pts = axes.flatMap(i => axes.filter(j => j !== i).map(j => axes.map(k => k === i ? far * n[i] : k === j ? -(1 - far) * n[j] : 0)));
  const mid = middle(pts), a = sum(pts[0], by(mid, -1)), b = cross(by(n, 1 / Math.sqrt(3)), a);
  const angle = p => Math.atan2(dot(sum(p, by(mid, -1)), b), dot(sum(p, by(mid, -1)), a));
  return pts.sort((p, q) => angle(p) - angle(q));
}
const around = (v, axis, angle) => {                       // clockwise as you look from the end of the axis
  const cos = Math.cos(angle), sin = -Math.sin(angle), d = dot(axis, v) * (1 - cos), x = cross(axis, v);
  return v.map((q, i) => q * cos + x[i] * sin + axis[i] * d);
};

/** Flat shapes in the order to draw them: { pts, colour } with colour null for the body. `cam`: { yaw, tilt }. `moving`: { m, angle }. */
export function shapes(state, cam, size, moving = null) {
  const { yaw: a, tilt: e } = cam, right = [Math.cos(a), 0, -Math.sin(a)], eye = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const span = cam.span || 2.3, far = 10, out = [];
  const flat = p => { const k = far / (far - dot(p, eye)); return [size / 2 + dot(p, right) * k * size / span, size / 2 - dot(p, up) * k * size / span]; };
  const seen = (n, p) => dot(n, eye) - dot(n, p) / far > .001;
  const move = moving && MOVES[moving.m], n = move && SIGNS[move.face], axis = move && by(n, 1 / Math.sqrt(3));
  const group = (holds, turns, inside) => {                // the stickers of one part; `inside` is the way its cut faces
    const place = p => view(turns ? around(p, axis, moving.angle) : p);
    TILES.forEach((t, i) => {
      if (!holds(AT[i])) return;
      const pts = t.map(place), normal = place(by(SIGNS[SIDES[Math.floor(i / 9)]], 1 / Math.sqrt(3)));
      if (!seen(normal, pts[0])) return;
      out.push({ pts: pts.map(flat), colour: null }, { pts: shrink(pts, .84).map(flat), colour: state[i] });
    });
    if (inside) { const cut = hexagon(n, move.cut).map(place), normal = place(by(axis, inside)); if (seen(normal, cut[0])) out.push({ pts: cut.map(flat), colour: null }); }
  };
  if (!move) group(() => true, false);
  else {
    const parts = [
      () => group(p => dot(n, p) > move.cut, true, -1),
      () => group(p => dot(n, p) <= move.cut, false, 1),
    ];
    const cut = view(hexagon(n, move.cut)[0]), outward = view(axis);
    if (far * dot(outward, eye) > dot(outward, cut)) parts.reverse();   // the nearer part goes on top
    parts.forEach(part => part());
  }
  return out;
}
function draw(canvas, state, cam, moving) {
  const css = getComputedStyle(document.documentElement), size = canvas.clientWidth || 220, ratio = window.devicePixelRatio || 1;
  const grey = css.getPropertyValue('--c-X2').trim();
  if (canvas.height !== Math.round(size * ratio) || canvas.width !== canvas.height) canvas.width = canvas.height = Math.round(size * ratio);
  const g = canvas.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, size, size); g.lineJoin = 'round';
  for (const s of shapes(state, cam, size, moving)) {
    g.beginPath(); s.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath();
    g.fillStyle = !s.colour ? BODY : s.colour === 'X' ? grey : COLOURS[s.colour]; g.fill();
    if (!s.colour) { g.strokeStyle = BODY; g.lineWidth = 1; g.stroke(); }
  }
}
const CAM = { yaw: .2, tilt: .26 };
/** What mountPlayer needs to know of the FTO. */
export const PUZZLE = { label: 'FTO', start: solved, parse, turn, apply, draw, hide: state => state.map(() => 'X'), cam: CAM,
  move: (m, on) => ({ turns: 1, at: t => ({ m, angle: (on ? 1 : -1) * MOVES[m].way * t * Math.PI * 2 / 3 }) }) };
/** The player of cube3d.js with an FTO in it. `net` gives it other colours than a solved one. */
export const mountFto = (host, o) => mountPlayer(host, { ...o, puzzle: { ...PUZZLE, ...(o.net ? { start: () => o.net } : {}) } });

// ---------- still pictures ----------
const text = pts => pts.map(p => p.map(x => x.toFixed(1)).join()).join(' ');
const sticker = (pts, c, at) => `<polygon points="${text(pts)}" fill="${colourOf(c)}" stroke="${BODY}" stroke-width=".9" stroke-linejoin="round" data-at="${at}"/>`;
/** The puzzle unfolded: two squares, each the four faces around one corner. Left, what you see from the front;
 *  right, what you see from behind after turning the puzzle round. `paint` gives the colours to show. */
export function ftoNet(state, { size = 320, paint = s => s } = {}) {
  const colours = paint(state), body = TILES.map((t, i) => {
    const back = SIGNS[SIDES[Math.floor(i / 9)]][2] < 0;
    const pts = t.map(p => { const [x, y] = view(p); return [back ? 232 - x * 100 : 72 + x * 100, 72 - y * 100]; });
    return sticker(pts, colours[i], i);
  }).join('');
  return `<svg class="ftonet" width="${size}" height="${Math.round(size * 144 / 304)}" viewBox="0 0 304 144" role="img" aria-label="Unfolded FTO">${body}</svg>`;
}
/** The layer of U from above, the front corner at the bottom: the U face, the strips of the three faces that share an
 *  edge with it folded out, and at each of its corners the one sticker of the face that only touches there. */
function top(state, size) {
  const n = SIGNS.U;
  const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // on the page: the front corner at the bottom, p to the upper right, q to the upper left
  const R = 33, page = [[50 + R * Math.sqrt(.75), 50 - R / 2], [50 - R * Math.sqrt(.75), 50 - R / 2], [50, 50 + R]];
  const onU = p => [0, 1].map(k => p[0] * page[0][k] + p[1] * page[1][k] + p[2] * page[2][k]);
  const shapes = [];
  TILES.forEach((t, i) => {
    if (dot(n, AT[i]) <= 3) return;
    const signs = SIGNS[SIDES[Math.floor(i / 9)]], other = [0, 1, 2].filter(k => signs[k] !== n[k]);
    let pts;
    if (!other.length) pts = t.map(onU);
    // a face that shares an edge is folded flat about it: across the edge, its far corner lands mirrored
    else if (other.length === 1) {
      const k = other[0], edge = corners.filter((_, j) => j !== k), tip = sum(...edge).map((x, j) => x - corners[k][j]);
      pts = t.map(p => { const w = p.map((x, j) => x * signs[j]); return onU(sum(...[0, 1, 2].map(j => by(j === k ? tip : corners[j], w[j])))); });
    } else {                                               // only a corner in common: the sticker, turned half round it
      const k = [0, 1, 2].find(j => !other.includes(j)), at = onU(corners[k]);
      const same = TILES[SPOTS.findIndex((w, j) => j < 3 && w[k] === 7)];
      pts = same.map(p => onU(p.map(x => Math.abs(x))).map((x, j) => 2 * at[j] - x));
    }
    shapes.push(sticker(shrink(pts, .97), state[i], i));
  });
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${shapes.join('')}</svg>`;
}
/** A still picture. 'flat' is the layer of U from above. '3d' is the puzzle as you hold it. */
export function ftoPic(state, size = 92, how = 'flat') {
  if (how !== '3d') return top(state, size);
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${shapes(state, CAM, 100).map(s => `<polygon points="${text(s.pts)}" fill="${s.colour ? colourOf(s.colour) : BODY}"${s.colour ? '' : ` stroke="${BODY}" stroke-width=".8" stroke-linejoin="round"`}/>`).join('')}</svg>`;
}
