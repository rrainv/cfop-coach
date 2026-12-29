// Where a cube player is in its alg, and how it gets to where you asked. No page in here, so the tests can drive it.
// Positions are counted in "work": a quarter turn is 1, a half turn 1.4. What is shown is always worked out from the
// whole moves before it, so however fast you click, the cube ends exactly right.

const HALF = 1.4, EPS = 1e-6, LONGEST = 800;

/** `turns`: for each move 1 or 2. `speed()`: milliseconds asked for each move. `draw(view)` paints one frame.
 *  `env`: { now, frame, cancel, later, unlater, alive, still }. */
export function createMotion({ turns, speed, draw, env }) {
  const n = turns.length, weight = turns.map(t => t === 2 ? HALF : 1);
  const starts = weight.reduce((all, w) => [...all, all[all.length - 1] + w], [0]);
  let x = 0, v = 0, goal = 0, playing = false, ended = null, raf = 0, timer = 0, last = 0;

  const whole = () => { let i = 0; while (i < n && starts[i + 1] <= x + EPS) i++; return i; };      // moves completed
  const view = () => {
    const at = whole(), part = x - starts[at];
    return { at, playing, moving: part > EPS ? { index: at, frac: part / weight[at] } : null, done: at === n };
  };
  const show = () => draw(view());
  const quiet = () => { env.cancel(raf); env.unlater(timer); raf = timer = 0; };
  const halt = () => { quiet(); playing = false; v = 0; };
  const run = () => { if (!raf) { last = env.now(); raf = env.frame(tick); } };
  const gap = () => Math.max(0, speed() - LONGEST / .85);          // a drill that asks for slow moves gets a rest between them

  function tick() {
    raf = 0;
    if (!env.alive()) return halt();                                // the page or the panel is gone
    const now = env.now(), dt = Math.min(50, Math.max(0, now - last)); last = now;
    const to = starts[goal], d = to - x;
    let unit = Math.min(speed() * (playing ? .85 : .65), playing ? LONGEST : 500);
    if (!playing) unit /= 1 + .7 * Math.max(0, Math.abs(d) - HALF);      // many clicks ahead: hurry
    const top = 1 / unit, a = top / Math.min(unit * .35, 110);
    // as fast as allowed, but never faster than can still stop on the mark
    const want = Math.sign(d) * Math.min(top, Math.max(top * .12, Math.sqrt(2 * a * Math.abs(d))));
    v += Math.max(-a * dt, Math.min(a * dt, want - v));
    x = Math.max(0, Math.min(starts[n], x + v * dt));
    if (d * (to - x) <= EPS) { x = to; v = 0; show(); return arrived(); }
    show(); raf = env.frame(tick);
  }
  function arrived() {
    if (!playing) return;
    if (goal < n) timer = env.later(() => { timer = 0; if (!env.alive()) return halt(); goal++; run(); }, gap());
    else timer = env.later(finish, speed() * .25);
  }
  function finish() {
    timer = 0; if (!env.alive()) return halt();
    const then = ended; ended = null; playing = false; show(); then?.();
  }
  // without motion: one whole move each time the speed says
  function cut() {
    if (!env.alive()) return halt();
    if (goal >= n) return finish();
    goal++; x = starts[goal]; show();
    timer = env.later(cut, speed());
  }

  return {
    view, redraw: show, halt,
    jump(i) { halt(); goal = Math.max(0, Math.min(n, i)); x = starts[goal]; show(); },
    step(by) {
      const at = whole(), part = x - starts[at] > EPS;
      // from playing or resting, count from the cube you see; while stepping, count from where you are already heading
      const from = playing || !raf ? (part ? (by > 0 ? at : at + 1) : at) : goal;
      quiet(); playing = false;
      goal = Math.max(0, Math.min(n, from + by));
      if (env.still() || x === starts[goal]) { v = 0; x = starts[goal]; return show(); }
      show(); run();
    },
    play(then = null) {
      quiet(); ended = then; playing = true;
      const at = whole();
      if (env.still()) { goal = at; x = starts[at]; v = 0; if (at >= n) return finish(); return cut(); }
      if (at >= n) return finish();
      goal = gap() ? at + 1 : n; show(); run();
    },
    /** Stops softly: the turn in progress is finished. */
    pause() {
      const at = whole(), part = x - starts[at] > EPS;
      quiet(); playing = false; goal = part ? at + 1 : at;
      if (part && !env.still()) { show(); return run(); }
      x = starts[goal]; v = 0; show();
    },
  };
}
