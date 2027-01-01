// A cube you can watch: plays an alg move by move. The turning is a copy of the simulator that checks the algs
// (pipeline/cube.py), and tests/test_player.py holds the two against each other for every alg in the app.
import { esc } from './html.js';
import { createMotion } from './player-core.js';
import { still } from './motion.js';

// axis, the layers that turn, and the direction (1 = the way R, U and F go)
const ALL = [-1, 0, 1];
const MOVES = { R: [0, [1], 1], L: [0, [-1], -1], U: [1, [1], 1], D: [1, [-1], -1], F: [2, [1], 1], B: [2, [-1], -1],
  r: [0, [0, 1], 1], l: [0, [-1, 0], -1], u: [1, [0, 1], 1], d: [1, [-1, 0], -1], f: [2, [0, 1], 1], b: [2, [-1, 0], -1],
  M: [0, [0], -1], E: [1, [0], -1], S: [2, [0], 1], x: [0, ALL, 1], y: [1, ALL, 1], z: [2, ALL, 1] };
const quarter = [v => [v[0], v[2], -v[1]], v => [-v[2], v[1], v[0]], v => [v[1], -v[0], v[2]]];

export function parse(alg) {
  return [...String(alg).replace(/[()[\]]/g, ' ').matchAll(/([RLUDFBMESxyzrludfb])(w)?(2'|2|3|')?/g)]
    .map(([, m, w, k = '']) => (w ? m.toLowerCase() : m) + (k === "2'" ? '2' : k === '3' ? "'" : k));
}
const FACES = [[[0, 1, 0], 'Y'], [[0, -1, 0], 'W'], [[0, 0, 1], 'G'], [[0, 0, -1], 'B'], [[1, 0, 0], 'O'], [[-1, 0, 0], 'R']];
export function solved() {
  const out = [];
  for (const [n, c] of FACES) for (const x of ALL) for (const y of ALL) for (const z of ALL)
    if (x * n[0] + y * n[1] + z * n[2] === 1) out.push([[x, y, z], n, c]);
  return out;
}
export function turn(stickers, token) {
  const [axis, layers, dir] = MOVES[token[0]], times = token[1] === '2' ? 2 : (token[1] === "'") === (dir === 1) ? 3 : 1;
  const go = v => { for (let i = 0; i < times; i++) v = quarter[axis](v); return v; };
  return stickers.map(s => layers.includes(s[0][axis]) ? [go(s[0]), go(s[1]), s[2]] : s);
}
export const apply = (stickers, alg) => parse(alg).reduce(turn, stickers);
export const faceOf = (stickers, n) => stickers.filter(s => String(s[1]) === String(n));
/** One colour per face: solved, however the cube is held. */
export const isSolved = stickers => FACES.every(([n]) => new Set(faceOf(stickers, n).map(s => s[2])).size === 1);

/** What a player needs to show an alg solving its case: the state it starts from, and the moves to the end.
 *  With `turn`, the turn from the picture to where the alg starts, it begins at the picture and shows that turn too. */
export function playback(setup, alg, turn = null) {
  const begin = [setup, turn ?? alg.pre_auf].filter(Boolean).join(' '), from = turn === null ? begin : setup, lead = turn ? `${turn} ` : '';
  if (!alg.post_auf) return { setup: from, alg: lead + alg.alg };
  // the last top turn is meant with yellow up, but some algs leave the cube tilted: turn the face yellow is on
  const top = apply(apply(solved(), begin), alg.alg).find(s => s[2] === 'Y' && String(s[0]) === String(s[1]))[1];
  const face = { '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B', '1,0,0': 'R', '-1,0,0': 'L' }[top];
  return { setup: from, alg: `${lead}${alg.alg} ${face}${alg.post_auf.slice(1)}` };
}

// ---------- drawing ----------
const SQUARE = { 0: [[0, -1, -1], [0, 1, -1], [0, 1, 1], [0, -1, 1]], 1: [[-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1]], 2: [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]] };
function spin(v, axis, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), [x, y, z] = v;
  return axis === 0 ? [x, y * c - z * s, y * s + z * c] : axis === 1 ? [x * c + z * s, y, z * c - x * s] : [x * c - y * s, x * s + y * c, z];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function draw(canvas, stickers, cam, moving) {
  const css = getComputedStyle(document.documentElement), colour = c => css.getPropertyValue(`--c-${c}`).trim();
  const size = canvas.clientWidth || 220, ratio = window.devicePixelRatio || 1;
  if (canvas.height !== Math.round(size * ratio) || canvas.width !== canvas.height) canvas.width = canvas.height = Math.round(size * ratio);
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, size, size);
  const { yaw: a, tilt: e } = cam;
  const right = [Math.cos(a), 0, -Math.sin(a)], eye = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const small = cam.two, span = small ? 4.1 : 5.9;       // a 2x2: only the corners, moved together
  const at = v => { const k = 14 / (14 - dot(v, eye)); return [size / 2 + dot(v, right) * k * size / span, size / 2 - dot(v, up) * k * size / span]; };
  const painted = new Map(stickers.map(s => [`${s[0]}|${s[1]}`, s[2]])), quads = [];
  for (const x of ALL) for (const y of ALL) for (const z of ALL) {
    if (small && !(x && y && z)) continue;
    const p = [x, y, z], mid0 = small ? p.map(q => q / 2) : p, turning = moving && moving.layers.includes(p[moving.axis]);
    const angle = turning && (moving.angles ? moving.angles[p[moving.axis]] : moving.angle), place = v => turning ? spin(v, moving.axis, angle) : v;      // `angles`: each layer by its own
    for (const [n] of FACES) {
      const axis = n.findIndex(Boolean), c = painted.get(`${p}|${n}`), normal = place(n);
      if (!c && !moving) continue;                       // inner faces only show while a layer turns
      const mid = place(mid0.map((q, i) => q + n[i] / 2));
      if (dot(normal, eye) - dot(normal, mid) / 14 <= 0.001) continue;
      const corner = r => SQUARE[axis].map(q => at(place(mid0.map((k, i) => k + n[i] / 2 + q[i] * r))));
      quads.push([dot(mid, eye), corner(.5), c && corner(.43), c]);
    }
  }
  const path = pts => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); };
  g.lineJoin = 'round';
  for (const [, body, face, c] of quads.sort((m, n) => m[0] - n[0])) {
    g.fillStyle = g.strokeStyle = '#111113'; g.lineWidth = 1; path(body); g.fill(); g.stroke();
    if (c) { g.fillStyle = colour(c); path(face); g.fill(); }
  }
}

const SPEEDS = [['900', 'Slow'], ['420', 'Normal'], ['190', 'Fast']];
let speed = '900';                                       // kept while the app is open

/** What the player needs to know of a puzzle. The Pyraminx brings its own, in pyra3d.js. */
export const CUBE = { label: 'Cube', start: two => two ? solved().filter(s => !s[0].includes(0)) : solved(), parse, turn, apply, draw, hide: state => state.map(s => [s[0], s[1], 'X']), cam: { yaw: Math.PI / 5, tilt: .52 },
  move(m, on) {
    const [axis, layers, dir] = MOVES[m[0]], turns = m[1] === '2' ? 2 : 1, way = (m[1] === "'" ? 1 : -1) * dir * (on ? 1 : -1);
    return { turns, at: t => ({ axis, layers, angle: way * turns * Math.PI / 2 * t }) };
  } };

/** Dragging `canvas` looks around the cube; after a flick it comes to rest by itself. Returns what stops that. */
export function lookAround(canvas, cam, show) {
  let coast = 0;
  const turnBy = (dx, dy) => { cam.yaw -= dx / 90; cam.tilt = Math.max(-1.3, Math.min(1.3, cam.tilt + dy / 90)); show(); };
  canvas.onpointerdown = e => {
    cancelAnimationFrame(coast);
    canvas.setPointerCapture(e.pointerId); let [x, y] = [e.clientX, e.clientY], vx = 0, vy = 0, moved = 0;
    canvas.onpointermove = m => {
      const now = performance.now(), dt = Math.max(8, now - moved), dx = m.clientX - x, dy = m.clientY - y;
      [x, y, moved, vx, vy] = [m.clientX, m.clientY, now, dx / dt, dy / dt]; turnBy(dx, dy);
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      canvas.onpointermove = null;
      let last = performance.now();
      if (still() || last - moved > 60) return;                 // the finger had stopped before it left
      const cap = v => Math.max(-1.5, Math.min(1.5, v)); [vx, vy] = [cap(vx), cap(vy)];
      const glide = now => {
        const dt = Math.min(40, now - last); last = now;
        if (!canvas.offsetParent || Math.hypot(vx, vy) < .03) return;
        turnBy(vx * dt, vy * dt); const slow = Math.exp(-dt / 90); vx *= slow; vy *= slow;
        coast = requestAnimationFrame(glide);
      };
      coast = requestAnimationFrame(glide);
    };
  };
  return () => cancelAnimationFrame(coast);
}

/** Puts a player in `host`: the cube after `setup`, then `alg` one move at a time. Drag the cube to look around it.
 *  `two` shows a 2x2. `bare` leaves the buttons out, for a drill that plays the moves itself. `paint` can grey out stickers; `below` looks up at the bottom, `left` starts with the left side in view instead of the right.
 *  `onend` is called each time the last move is done. */
export function mountPlayer(host, { setup = '', alg, size = 220, note = '', bare = false, paint = s => s, below = false, two = false, left = false, puzzle: P = CUBE, onend = null }) {
  const moves = P.parse(alg), start = paint(P.apply(P.start(two), setup)), states = moves.reduce((all, m) => [...all, P.turn(all[all.length - 1], m)], [start]);
  host.innerHTML = `<div class="player"><canvas style="width:${size}px;height:${size}px" role="img" aria-label="${P.label}"></canvas>
    <div class="pside"${bare ? ' hidden' : ''}><div class="pmoves alg">${moves.map((m, i) => `<button class="ghost" data-at="${i + 1}">${esc(m)}</button>`).join('')}</div>
      <div class="row"><button class="sm" data-do="start">Start</button><button class="sm" data-do="back" aria-label="One move back">Back</button><button class="sm primary" data-do="play">Play</button><button class="sm" data-do="next" aria-label="One move on">Next</button>
      <select class="sm" aria-label="Speed">${SPEEDS.map(([v, l]) => `<option value="${v}" ${v === speed ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${note ? `<div class="muted">${esc(note)}</div>` : ''}</div></div>`;
  const canvas = host.querySelector('canvas'), play = host.querySelector('[data-do=play]'), yaw = left ? -P.cam.yaw : P.cam.yaw, cam = { yaw, tilt: below ? -.6 : P.cam.tilt, two };
  let pace = 0, hidden = false, ended = false, said = '';
  const cuts = moves.map(m => P.move(m, true));
  const motion = createMotion({
    turns: cuts.map(c => c.turns), speed: () => pace || +speed,
    env: { now: () => performance.now(), frame: f => requestAnimationFrame(f), cancel: id => cancelAnimationFrame(id),
      later: (f, ms) => setTimeout(f, ms), unlater: id => clearTimeout(id), alive: () => !!canvas.offsetParent, still },
    draw: ({ at, moving, playing, done }) => {
      const turning = moving && { ...cuts[moving.index].at(moving.frac), index: moving.index };
      P.draw(canvas, hidden ? P.hide(states[at]) : states[at], cam, turning);
      host.querySelectorAll('[data-at]').forEach((b, i) => { b.classList.toggle('done', i < at); b.classList.toggle('now', !!moving && i === moving.index); });
      play.classList.toggle('playing', playing); 
      const word = playing ? 'Pause' : 'Play';
      if (word !== said) { if (said && play.offsetWidth) play.style.minWidth = `${play.offsetWidth}px`; play.textContent = said = word; }      // a shorter word leaves the buttons beside it where they are
      const over = done && !moving; if (over && !ended) onend?.(); ended = over;
    } });
  const show = () => motion.redraw();
  host.onclick = e => {
    const b = e.target.closest('button'); if (!b || !host.contains(b)) return;
    if (b.dataset.at) return motion.jump(+b.dataset.at);
    const what = b.dataset.do;
    if (what === 'start') motion.jump(0);
    else if (what === 'back') motion.step(-1);
    else if (what === 'next') motion.step(1);
    else if (what === 'play') { const now = motion.view(); if (now.playing) return motion.pause(); if (now.done) motion.jump(0); motion.play(); }
  };
  host.querySelector('select').onchange = e => { speed = e.target.value; };
  const rest = lookAround(canvas, cam, show);
  show();
  return {
    play: (ms = 0, then = null) => { pace = +ms; motion.play(then); },
    restart: () => motion.jump(0),
    cover: on => { hidden = on; show(); },               // every sticker grey
    look: back => { rest(); cam.yaw = yaw + (back ? Math.PI : 0); cam.tilt = P.cam.tilt; show(); },
  };
}
