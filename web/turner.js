// A cube you turn yourself, with buttons or with the letter keys. It knows the alg you are to do and every state on the
// way, so it can say which move went another way. The moves are those of the player (cube3d.js), which the tests hold
// against the simulator.
import { esc } from './html.js';
import { CUBE, apply, lookAround, parse, solved, turn } from './cube3d.js';
import { still } from './motion.js';

export const opposite = m => m.endsWith("'") ? m[0] : m.endsWith('2') ? m : `${m}'`;
const same = state => state.map(String).sort().join(' ');
const layer = m => m[0];

/** Follows someone who does `alg` on the cube after `setup`. No page in here, so the tests can drive it.
 *  `turn(move)` and `back()` answer { kind, next, at, total }:
 *  start, on (the move was right), half (one of the two turns of a half turn), done,
 *  way (the right layer, turned the other way), layer (another layer) and off (more moves after a wrong one). */
export function createTry({ setup = '', alg }) {
  const want = parse(alg), begin = apply(solved(), setup);
  const states = want.reduce((all, m) => [...all, turn(all[all.length - 1], m)], [begin]), names = states.map(same);
  let made = [], state = begin, at = 0, wrong = 0;
  const answer = kind => ({ kind, next: want[at] || null, at, total: want.length, made: made.length });
  const place = () => {                       // where on the way this state is: the next place first, then any other
    const now = same(state); if (names[at + 1] === now) return at + 1;
    return names.indexOf(now);
  };
  /** Halfway through a half turn: right as far as it goes. */
  const halfway = () => want[at]?.[1] === '2' && [layer(want[at]), `${layer(want[at])}'`].some(m => same(turn(states[at], m)) === same(state));
  const look = m => {
    const i = place();
    if (i >= 0) { at = i; wrong = 0; return answer(at === want.length ? 'done' : made.length ? 'on' : 'start'); }
    if (halfway()) { wrong = 0; return answer('half'); }
    wrong++;
    return answer(wrong > 1 || !m ? 'off' : layer(m) === layer(want[at]) ? 'way' : 'layer');
  };
  return {
    turn(m) { made.push(m); state = turn(state, m); return look(m); },
    back() {
      const m = made.pop(); if (!m) return answer('start');
      state = turn(state, opposite(m)); const was = Math.max(0, wrong - 2); wrong = was; return look();
    },
    again() { made = []; state = begin; at = wrong = 0; return answer('start'); },
    get state() { return state; }, get next() { return want[at] || null; }, get made() { return made; },
  };
}

// each move in plain words, as a whole sentence
export const SAY = { R: 'Turn the right side up.', "R'": 'Turn the right side down.', R2: 'Turn the right side twice.',
  L: 'Turn the left side down.', "L'": 'Turn the left side up.', L2: 'Turn the left side twice.',
  U: 'Turn the top to the left.', "U'": 'Turn the top to the right.', U2: 'Turn the top twice.',
  D: 'Turn the bottom to the right.', "D'": 'Turn the bottom to the left.', D2: 'Turn the bottom twice.',
  F: 'Turn the front to the right, like a clock.', "F'": 'Turn the front to the left, against the clock.', F2: 'Turn the front twice.',
  B: 'Turn the back to the left.', "B'": 'Turn the back to the right.', B2: 'Turn the back twice.' };
const FACES = ['F', 'R', 'U', 'L', 'D', 'B'], TIME = 200;

/** The move a key stands for: the letter turns with the clock, with Shift against it. Works on other keyboard alphabets too. */
export function moveOf(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const typed = String(e.key || '').toUpperCase(), letter = /^[A-Z]$/.test(typed) ? typed : /^Key([A-Z])$/.exec(e.code || '')?.[1];
  return FACES.includes(letter) ? letter + (e.shiftKey ? "'" : '') : null;
}

/** Puts the cube, its buttons and the moves done so far in `host`. `tell(answer)` hears about every turn. `show` lists the
 *  moves of the alg above the cube. `paint` may grey out stickers. Returns { key(event), show(on), hint() }. */
export function mountTurner(host, { setup = '', alg, size = 210, show = true, tell = () => {}, paint: shade = s => s }) {
  const run = createTry({ setup, alg }), want = parse(alg), cam = { ...CUBE.cam };
  host.innerHTML = `<div class="turner"><div class="tway alg" aria-label="The moves"></div>
    <div class="tbody"><canvas style="width:${size}px;height:${size}px" role="img" aria-label="The cube you turn"></canvas>
    <div class="tside"><div class="tkeys">${FACES.map(f => [f, `${f}'`].map(m => `<button class="alg" data-turn="${m}" aria-label="${esc(m)}. ${esc(SAY[m])}" title="${esc(SAY[m])}">${esc(m)}</button>`).join('')).join('')}</div>
      <div class="row"><button class="sm" data-undo>Take back</button><button class="sm" data-again>From the start</button></div><p class="muted tkeyhint">On the keyboard: the letters, with Shift for the other way.</p></div></div></div>`;
  const canvas = host.querySelector('canvas'), way = host.querySelector('.tway');
  let open = show, now = { at: 0, kind: 'start' }, moving = null, raf = 0, finished = false;
  const paint = () => CUBE.draw(canvas, shade(moving ? moving.from : run.state), cam, moving && { ...moving.cut.at(moving.part) });
  const words = () => {
    way.innerHTML = want.map((m, i) => `<span class="${i < now.at ? 'done' : i === now.at ? 'now' : ''}">${open || i < now.at ? esc(m) : '<i>?</i>'}</span>`).join('');
    host.querySelector('[data-undo]').disabled = host.querySelector('[data-again]').disabled = finished || !run.made.length;
  };
  const animate = (from, m) => {
    cancelAnimationFrame(raf); moving = null;
    if (still()) return paint();
    const begun = performance.now(); moving = { from, cut: CUBE.move(m, true), part: 0 };
    const tick = t => { if (!canvas.isConnected) return; const p = Math.min(1, Math.max(0, (t - begun) / TIME)); moving.part = 1 - (1 - p) ** 2; if (p === 1) moving = null; paint(); if (moving) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  };
  const clear = () => host.querySelectorAll('.hint').forEach(b => b.classList.remove('hint'));
  const after = answer => { now = answer; finished = answer.kind === 'done'; host.querySelectorAll('[data-turn]').forEach(b => { b.disabled = finished; }); clear(); words(); tell(answer); };
  const go = m => { if (finished) return; const from = run.state, answer = run.turn(m); animate(from, m); after(answer); };
  const undo = () => { const m = run.made[run.made.length - 1]; if (!m || finished) return; const from = run.state, answer = run.back(); animate(from, opposite(m)); after({ ...answer, undone: true }); };
  const again = () => { if (finished) return; cancelAnimationFrame(raf); moving = null; const answer = run.again(); paint(); after(answer); };
  host.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.turn) go(b.dataset.turn); else if ('undo' in b.dataset) undo(); else if ('again' in b.dataset) again();
  };
  lookAround(canvas, cam, paint); words(); paint();
  return {
    key(e) {
      if (e.key === 'Backspace') { undo(); return true; }
      const m = moveOf(e); if (!m || e.repeat) return false;
      go(m); return true;
    },
    show(on) { open = on; words(); },
    /** Marks the button to press now: the next move, or the one that takes a wrong move back. */
    hint() { clear(); if (['way', 'layer', 'off'].includes(now.kind)) return host.querySelector('[data-undo]').classList.add('hint'); if (run.next && !finished) host.querySelector(`[data-turn="${run.next[0]}${run.next[1] === "'" ? "'" : ''}"]`)?.classList.add('hint'); },
  };
}
