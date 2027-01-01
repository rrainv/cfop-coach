// The Square-1 on screen: a copy of the model in pipeline/sq1.py (tests/test_sq_web.py holds the two against each other),
// the two layers as flat pictures, a still 3D picture, and the drawing for the player in cube3d.js.
// A state is { t: [12 units], b: [12 units], m: 0 or 1 }. Place i is counted from the cut at the front over the right to the
// back and round the left. `look`, if a state has one, says what each unit shows: { top, side } by unit number.
import { mountPlayer } from './cube3d.js';
import { schemeOf, tinted } from './schemes.js';

const twelve = [...Array(12).keys()], mod = i => ((i % 12) + 12) % 12;
const isCorner = u => u % 3 > 0;
const PIECE = [...Array(24).keys()].map(u => 8 * Math.floor(u / 12) + 2 * Math.floor(u % 12 / 3) + (isCorner(u) ? 1 : 0));
export const SIDE = ['F', 'F', 'R', 'R', 'R', 'B', 'B', 'B', 'L', 'L', 'L', 'F'];
const BLOCKED = 'A corner is in the way of the cut';

// ---------- moves ----------
/** The moves one by one: "/" or "x,y". Anything that is not a move is passed over. */
export function parse(text) {
  const words = String(text).replace(/[()[\]]/g, ' ').replace(/[\u2212\u2013]/g, '-').replace(/\\/g, '/')
    .replace(/\s*,\s*/g, ',').replace(/\//g, ' / ').split(/\s+/);
  return words.flatMap(word => {
    if (word === '/') return [word];
    const m = word.match(/^([+-]?\d{1,2}),([+-]?\d{1,2})$/);
    return m && Math.abs(+m[1]) <= 11 && Math.abs(+m[2]) <= 11 ? [`${+m[1]},${+m[2]}`] : [];
  });
}
const pair = m => m.split(',').map(Number);
const small = x => mod(x) > 6 ? mod(x) - 12 : mod(x);        // the same turn as -5 to 6
function writeMoves(moves) {
  const out = [];                                            // "/" or [x, y]
  for (let m of moves) {
    if (m === '/') { if (out.length && out[out.length - 1] === '/') out.pop(); else out.push(m); continue; }
    if (out.length && out[out.length - 1] !== '/') { const last = out.pop(); m = [last[0] + m[0], last[1] + m[1]]; }
    m = [small(m[0]), small(m[1])];
    if (m[0] || m[1]) out.push(m);
  }
  return out.map(m => m === '/' ? m : `${m[0]},${m[1]}`).join(' ');
}
const numbers = alg => parse(alg).map(m => m === '/' ? m : pair(m));
/** The app's own form: turns between two slices are added up, and a turn of nothing is left out. */
export const write = moves => writeMoves(moves.map(m => typeof m === 'string' && m !== '/' ? pair(m) : m));
export const clean = text => writeMoves(numbers(text));
export const undo = alg => writeMoves(numbers(alg).reverse().map(m => m === '/' ? m : [-m[0], -m[1]]));
export const slices = alg => parse(alg).filter(m => m === '/').length;

export const solved = () => ({ t: [...twelve], b: twelve.map(i => i + 12), m: 0 });
const across = (layer, i) => PIECE[layer[mod(i - 1)]] === PIECE[layer[i]];      // one piece lies over the start of place i
/** One move, "/" or "x,y". Throws if a corner lies across the cut. */
export function turn(state, move) {
  const { t, b, m } = state;
  if (move === '/') {
    if ([t, b].some(l => across(l, 0) || across(l, 6))) throw new Error(BLOCKED);
    const half = l => l.slice(0, 6).reverse();
    return { ...state, t: [...half(b), ...t.slice(6)], b: [...half(t), ...b.slice(6)], m: 1 - m };
  }
  const [x, y] = pair(move);
  return { ...state, t: twelve.map(j => t[mod(j + x)]), b: twelve.map(j => b[mod(j - y)]), m };
}
export const apply = (state, alg) => parse(alg).reduce(turn, state);
export const isSolved = ({ t, b, m }) => !m && t.every((u, i) => u === i) && b.every((u, i) => u === i + 12);
/** A layer as a word of c and e, read from its first piece on. */
export function shape(layer) {
  const from = twelve.find(i => !across(layer, i)), l = [...layer.slice(from), ...layer.slice(0, from)];
  return l.map((u, j) => j && PIECE[u] === PIECE[l[j - 1]] ? '' : isCorner(u) ? 'c' : 'e').join('');
}

// ---------- colours ----------
/** The colour of each side, and X for what does not matter. */
export const COLOURS = tinted('sq', { U: '#f2c31a', D: '#eeeef0', F: '#d32f3c', R: '#1f8a45', B: '#ee7b1c', L: '#2c5cc0', X: 'var(--sq-X, var(--c-X))' });      // a lighter grey than a cube's: here the shape is all there is to see
const BODY = '#111113';
const DEFAULT = [...Array(24).keys()].map(u => ({ top: u < 12 ? 'U' : 'D', side: SIDE[u % 12] }));
/** The state with its `look` as `paint` wants it. `paint` gets { t, b, m } and gives { t, b } of { top, side } by place. */
export function painted(state, paint) {
  if (!paint) return state;
  const shown = paint(state), look = [...DEFAULT];
  for (const layer of ['t', 'b']) state[layer].forEach((u, i) => { look[u] = shown[layer][i] ?? DEFAULT[u]; });
  return { ...state, look };
}
/** The pieces of a layer: the first place, the places it takes and the direction of its middle (in twelfths). */
const pieces = layer => twelve.filter(i => !across(layer, i)).map(i => {
  const places = across(layer, mod(i + 1)) ? [i, mod(i + 1)] : [i];
  return { at: i, units: places.map(p => layer[p]), mid: i + (places.length - 1) / 2 };
});

// ---------- geometry ----------
// x goes right, y up, z to the front. The puzzle is the cube from -1 to 1; its three layers are a third of it each.
const STEP = Math.PI / 6, SIDEWAYS = 1 / Math.cos(STEP / 2), T = Math.tan(STEP / 2), H = 1 / 3;
/** The point at `angle` from the front (against the clock from above) and `r` from the middle, as [x, z]. */
const polar = (angle, r) => [r * Math.sin(angle), r * Math.cos(angle)];
/** The outer points of a piece: an edge ends flat, a corner has the corner of the cube in the middle. */
function rim({ units, mid }, turned = 0) {
  const a = mid * STEP + turned;
  return units.length === 1 ? [polar(a - STEP / 2, SIDEWAYS), polar(a + STEP / 2, SIDEWAYS)]
    : [polar(a - STEP, SIDEWAYS), polar(a, Math.SQRT2), polar(a + STEP, SIDEWAYS)];
}

const sum = (a, b) => a.map((q, i) => q + b[i]), sub = (a, b) => a.map((q, i) => q - b[i]), by = (v, k) => v.map(q => q * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const centre = pts => by(pts.reduce(sum), 1 / pts.length), shrink = (pts, k) => { const m = centre(pts); return pts.map(p => sum(m, by(sub(p, m), k))); };
/** At right angles to the cut, into the right half. The half turn of "/" goes about this line. */
const NORMAL = [Math.sin(5 * STEP / 2), 0, Math.cos(5 * STEP / 2)];
function flip(v, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot(NORMAL, v) * (1 - c), x = cross(NORMAL, v);
  return v.map((q, i) => q * c + x[i] * s + NORMAL[i] * d);
}

/** A solid piece: an outline of [x, z] points between two heights. `sides[i]` colours the face from point i to the next,
 *  `up` and `down` the two ends. No colour means the dark inside. */
function prism(outline, low, high, sides, up, down) {
  const top = outline.map(([x, z]) => [x, high, z]), bottom = outline.map(([x, z]) => [x, low, z]);
  return [{ pts: top, colour: up, k: .9 }, { pts: bottom, colour: down, k: .9 },
    ...outline.map((_, i) => { const j = (i + 1) % outline.length; return { pts: [top[i], top[j], bottom[j], bottom[i]], colour: sides[i], k: .87 }; })];
}
const MIDDLE = [
  { outline: [[-T, 1], [1, 1], [1, -1], [T, -1]], sides: ['F', 'R', 'B', null] },      // the right part
  { outline: [[T, -1], [-1, -1], [-1, 1], [-T, 1]], sides: ['B', 'L', 'F', null] },
];

/** Flat shapes in the order to draw them: { pts, colour } with colour null for the body. `cam`: { yaw, tilt }.
 *  `moving`: null, { slice: angle } while the right half turns, or { top: angle, bottom: angle } while the layers do. */
export function shapes(state, cam, size, moving = null) {
  const { yaw: a, tilt: e } = cam, right = [Math.cos(a), 0, -Math.sin(a)], eye = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const span = cam.span || 3.6, far = 12, camera = by(eye, far), out = [], look = state.look || DEFAULT;
  const flat = p => { const k = far / (far - dot(p, eye)); return [size / 2 + dot(p, right) * k * size / span, size / 2 - dot(p, up) * k * size / span]; };

  const solid = (faces, place) => {                          // a convex piece: the faces that look at the camera
    const moved = faces.map(f => ({ ...f, pts: f.pts.map(place) })), middle = centre(moved.flatMap(f => f.pts));
    for (const { pts, colour, k } of moved) {
      let n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
      if (dot(n, sub(centre(pts), middle)) < 0) n = by(n, -1);
      if (dot(n, sub(camera, pts[0])) <= 1e-9) continue;
      out.push({ pts: pts.map(flat), colour: null });
      if (colour) out.push({ pts: shrink(pts, k).map(flat), colour });
    }
  };
  // The parts of one level: 1 the top, 0 the middle, -1 the bottom. `half` is 0 right, 1 left, null both.
  const level = (y, half, eyeAt, place, turned) => {
    if (!y) {
      const parts = [0, 1].filter(i => half === null || half === i);
      if (dot(eyeAt, NORMAL) > 0) parts.reverse();
      for (const i of parts) {
        const { outline, sides } = MIDDLE[i], faces = prism(outline, -H, H, state.grey ? sides.map(c => c && 'X') : sides);
        solid(faces, !i && state.m ? p => place(flip(p, Math.PI)) : place);
      }
      return;
    }
    const layer = y > 0 ? state.t : state.b, angle = Math.atan2(eyeAt[0], eyeAt[2]);
    // all pieces meet in the middle: draw those first whose direction points away from the camera
    const away = ({ units, mid }) => {
      const wide = units.length * STEP / 2, d = Math.abs(Math.atan2(Math.sin(angle - mid * STEP - turned), Math.cos(angle - mid * STEP - turned)));
      return d <= wide ? 0 : Math.PI - d <= wide ? Math.PI : d;
    };
    for (const piece of pieces(layer).filter(p => half === null || (p.at < 6 ? 0 : 1) === half).sort((p, q) => away(q) - away(p))) {
      const outline = [[0, 0], ...rim(piece, turned)], cap = look[piece.units[0]].top;
      const sides = [null, ...piece.units.map(u => look[u].side), null];
      solid(prism(outline, y > 0 ? H : -1, y > 0 ? 1 : -H, sides, y > 0 ? cap : null, y > 0 ? null : cap), place);
    }
  };
  const farFirst = eyeAt => [1, 0, -1].sort((p, q) => Math.abs(eyeAt[1] - q * 2 * H) - Math.abs(eyeAt[1] - p * 2 * H));

  if (moving && moving.slice !== undefined) {
    const halves = [0, 1];                                   // the cut plane lies between them all the way through
    if (dot(camera, NORMAL) > 0) halves.reverse();
    for (const half of halves) {
      const angle = half ? 0 : moving.slice, eyeAt = flip(camera, -angle), place = p => flip(p, angle);
      for (const y of farFirst(eyeAt)) level(y, half, eyeAt, place, 0);
    }
  } else {                                                   // level by level, so that a corner may lie over the cut
    for (const y of farFirst(camera)) level(y, null, camera, p => p, moving ? (y > 0 ? moving.top : y < 0 ? moving.bottom : 0) : 0);
  }
  return out;
}

function draw(canvas, state, cam, moving) {
  const css = getComputedStyle(document.documentElement), size = canvas.clientWidth || 220, ratio = window.devicePixelRatio || 1;
  const grey = (css.getPropertyValue('--sq-X') || css.getPropertyValue('--c-X')).trim();
  if (canvas.height !== Math.round(size * ratio) || canvas.width !== canvas.height) canvas.width = canvas.height = Math.round(size * ratio);
  const g = canvas.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, size, size); g.lineJoin = 'round';
  for (const s of shapes(state, cam, size, moving)) {
    g.beginPath(); s.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath();
    g.fillStyle = !s.colour ? BODY : s.colour === 'X' ? grey : COLOURS[s.colour]; g.fill();
    if (!s.colour) { g.strokeStyle = BODY; g.lineWidth = 1; g.stroke(); }
  }
}

const CAM = { yaw: .6, tilt: .55 };
/** As apply, but stops before a move that is not possible. */
function safeApply(state, alg) {
  for (const m of parse(alg)) { try { state = turn(state, m); } catch { break; } }
  return state;
}
const GREY = DEFAULT.map(() => ({ top: 'X', side: 'X' }));
/** What mountPlayer needs to know of the Square-1. */
export const PUZZLE = { label: 'Square-1', start: solved, parse, turn, apply: safeApply, draw, hide: state => ({ ...state, look: GREY, grey: true }), cam: CAM,
  move: (m, on) => {
    const way = on ? 1 : -1;
    if (m === '/') return { turns: 2, at: t => ({ slice: -way * Math.PI * t }) };
    const [x, y] = pair(m);                                  // clockwise as you look at the layer is more than zero
    return { turns: Math.max(Math.abs(x), Math.abs(y)) > 3 ? 2 : 1, at: t => ({ top: -way * x * STEP * t, bottom: way * y * STEP * t }) };
  } };
/** The player of cube3d.js with a Square-1 in it. A move that is not possible ends the alg before it. */
export function mountSq(host, o) {
  const puzzle = { ...PUZZLE, parse: alg => {
    let state = safeApply(solved(), o.setup ?? '');
    const moves = [];
    for (const m of parse(alg)) { try { state = turn(state, m); } catch { break; } moves.push(m); }
    return moves;
  } };
  return mountPlayer(host, { ...o, paint: state => painted(state, o.paint), puzzle });
}

// ---------- still pictures ----------
const text = pts => pts.map(p => p.map(x => x.toFixed(1)).join()).join(' ');
const polygon = (pts, fill, more = '') => `<polygon points="${text(pts)}" fill="${fill}" stroke="${BODY}" stroke-width="1.6" stroke-linejoin="round"${more}/>`;
const SCALE = 28, STRIP = 1.17;                              // one unit of the cube on paper, and how far a strip reaches out

/** One layer around [cx, 50]. `front` is 1 to have the front at the bottom of the picture, -1 to have it at the top. */
function flatLayer(state, key, cx, front) {
  const look = state.look || DEFAULT, layer = state[key];
  const at = ([x, z], k = 1) => [cx + x * k * SCALE, 50 + front * z * k * SCALE];
  const parts = pieces(layer).map(piece => {
    const points = rim(piece), strips = piece.units.map((u, i) => {
      const [p, q] = [points[i], points[i + 1]];
      return polygon([at(p), at(q), at(q, STRIP), at(p, STRIP)], COLOURS[look[u].side], ` class="sqrim" data-of="${key}${piece.at}"`);
    });
    return polygon([at([0, 0]), ...points.map(p => at(p))], COLOURS[look[piece.units[0]].top], ` data-layer="${key}" data-at="${piece.at}"`) + strips.join('');
  });
  // the cut, a little longer than the layer reaches in that direction
  const end = (angle, place) => at(polar(angle, (across(layer, place) ? Math.SQRT2 : SIDEWAYS) * STRIP + .14));
  const [x1, y1] = end(-STEP / 2, 0), [x2, y2] = end(11 * STEP / 2, 6);
  const line = (colour, width) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>`;
  return `${parts.join('')}${schemeOf('sq') === 'black' ? line('#eeeef0', 2.4) : ''}${line('var(--fg)', '.9')}`;                // a dark line on black needs a light edge
}
/** The two layers flat, side by side: the top from above with the front at the bottom, and the bottom from below as when you
 *  tip the top away from you, so the front is at the top and right stays right. `which`: 'top' or 'bottom' draws one only.
 *  `size` is the height; with both layers the picture is twice as wide. */
export function sqLayers(state, { size = 92, paint, which } = {}) {
  const s = painted(state, paint), wide = which ? 100 : 200;
  const body = which !== 'bottom' ? flatLayer(s, 't', 50, 1) : '';
  const under = which !== 'top' ? flatLayer(s, 'b', which ? 50 : 150, -1) : '';
  return `<svg width="${size * wide / 100}" height="${size}" viewBox="0 0 ${wide} 100" aria-hidden="true">${body}${under}</svg>`;
}
/** A still picture. 'flat' is the two layers. '3d' is the puzzle seen from the front, the top and the right. */
export function sqPic(state, size = 92, view = 'flat', paint = null) {
  if (view !== '3d') return sqLayers(state, { size, paint });
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${shapes(painted(state, paint), CAM, 100).map(s => `<polygon points="${text(s.pts)}" fill="${s.colour ? COLOURS[s.colour] : BODY}"${s.colour ? '' : ` stroke="${BODY}" stroke-width=".8" stroke-linejoin="round"`}/>`).join('')}</svg>`;
}
