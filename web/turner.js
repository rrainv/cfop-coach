// A cube you turn yourself, with buttons or with the letter keys. It knows the alg you are to do and every state on the
// way, so it can say which move went another way. The moves are those of the player (cube3d.js), which the tests hold
// against the simulator.
import { esc } from './html.js';
import { CUBE, lookAround } from './cube3d.js';
import { still } from './motion.js';

/** The move that takes m back. The Square-1 writes its moves as two numbers. */
export const opposite = m => m === '/' ? m : m.includes(',') ? m.split(',').map(n => String(-n)).join() : m.endsWith("'") ? m.slice(0, -1) : m.endsWith('2') ? m : `${m}'`;
const layer = m => m.includes(',') ? m.split(',').map(n => +n ? 'x' : '').join() : m.replace(/[2']+$/, '');
/** The single turns that are half of a double one. On a Megaminx R2 and R2' go different ways, elsewhere either way will do. */
const halves = (m, fifths) => m === '6,0' ? ['3,0', '-3,0'] : !/2'?$/.test(m) ? [] : fifths ? [m.replace('2', '')] : [layer(m), `${layer(m)}'`];

/** Follows someone who does `alg` on the cube after `setup`. No page in here, so the tests can drive it.
 *  `turn(move)` and `back()` answer { kind, next, at, total }:
 *  start, on (the move was right), half (one of the two turns of a half turn), done,
 *  way (the right layer, turned the other way), amount (the right layer of a Square-1, another number), layer (another layer) and off (more moves after a wrong one). */
export function createTry({ setup = '', alg, puzzle: P = CUBE, two = false }) {
  const { turn } = P, same = state => P === CUBE ? state.map(String).sort().join(' ') : JSON.stringify(state), fifths = P.label === 'Megaminx';
  const want = P.parse(alg), begin = P.apply(P.start(two), setup);
  const states = want.reduce((all, m) => [...all, turn(all[all.length - 1], m)], [begin]), names = states.map(same);
  let made = [], state = begin, at = 0, wrong = 0;
  const answer = kind => ({ kind, next: want[at] || null, at, total: want.length, made: made.length });
  // where on the way this state is: the next place, or one further back. Never further on: turning R the wrong way once is not
  // the same as turning it four times on a Megaminx, even if it looks the same.
  const place = (from = at + 1) => { const now = same(state); for (let i = Math.min(from, want.length); i >= 0; i--) if (names[i] === now) return i; return -1; };
  /** Halfway through a half turn: right as far as it goes. */
  const halfway = () => !!want[at] && halves(want[at], fifths).some(m => same(turn(states[at], m)) === same(state));
  const look = m => {
    const i = place(m ? at + 1 : at);                       // taking a move back never brings you further on
    if (i >= 0) { at = i; wrong = 0; return answer(at === want.length ? 'done' : made.length ? 'on' : 'start'); }
    if (halfway()) { wrong = 0; return answer('half'); }
    wrong++;
    return answer(wrong > 1 || !m ? 'off' : layer(m) !== layer(want[at]) ? 'layer' : m.includes(',') && m !== opposite(want[at]) ? 'amount' : 'way');
  };
  return {
    /** A turn that cannot be made, as when a corner lies across the cut of a Square-1, changes nothing. */
    turn(m) { let then; try { then = turn(state, m); } catch { return answer('blocked'); } made.push(m); state = then; return look(m); },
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
const FACES = ['F', 'R', 'U', 'L', 'D', 'B'], TIME = 200, SIX = FACES.map(f => [f, `${f}'`]);
/** The button for the move that comes next: a double turn is pressed twice. */
const press = m => m === '6,0' ? '3,0' : m.endsWith("2'") ? m.replace('2', '') : m.endsWith('2') ? m.slice(0, -1) : m;

/** The move a key stands for: the letter turns with the clock, with Shift against it. Works on other keyboard alphabets too. */
export function moveOf(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const typed = String(e.key || '').toUpperCase(), letter = /^[A-Z]$/.test(typed) ? typed : /^Key([A-Z])$/.exec(e.code || '')?.[1];
  return FACES.includes(letter) ? letter + (e.shiftKey ? "'" : '') : null;
}

/** Puts the cube, its buttons and the moves done so far in `host`. `tell(answer)` hears about every turn. `show` lists the
 *  moves of the alg above the cube. `paint` may grey out stickers. `puzzle` is another puzzle than the 3x3,
 *  `keys` its buttons, column by column, `words` says a move in words, `left` looks from the left. Returns { key(event), show(on), hint() }. */
export function mountTurner(host, { setup = '', alg, size = 210, show = true, tell = () => {}, paint: shade = s => s, puzzle: P = CUBE, two = false, left = false, keys = SIX, words: inWords = m => SAY[m] }) {
  const run = createTry({ setup, alg, puzzle: P, two }), want = P.parse(alg), cam = { ...P.cam, two, ...(left ? { yaw: -P.cam.yaw } : {}) }, all = keys.flat(), typed = all.every(m => /^[A-Z]'?$/.test(m));      // with r, Rw or BR among the buttons a letter key would not be clear
  host.innerHTML = `<div class="turner"><div class="tway alg" aria-label="The moves"></div>
    <div class="tbody"><canvas style="width:${size}px;height:${size}px" role="img" aria-label="The ${esc(P === CUBE ? 'cube' : P.label)} you turn"></canvas>
    <div class="tside"><div class="tkeys">${keys.map(col => `<span>${col.map(m => `<button class="alg" data-turn="${esc(m)}" aria-label="${esc(m)}. ${esc(inWords(m))}" title="${esc(inWords(m))}">${esc(m)}</button>`).join('')}</span>`).join('')}</div>
      <div class="row"><button class="sm" data-undo>Take back</button><button class="sm" data-again>From the start</button></div>${typed ? '<p class="muted tkeyhint">On the keyboard: the letters, with Shift for the other way.</p>' : ''}</div></div></div>`;
  const canvas = host.querySelector('canvas'), way = host.querySelector('.tway');
  let open = show, now = { at: 0, kind: 'start' }, moving = null, raf = 0, finished = false;
  const paint = () => P.draw(canvas, shade(moving ? moving.from : run.state), cam, moving && { ...moving.cut.at(moving.part) });
  const words = () => {
    way.innerHTML = want.map((m, i) => `<span class="${i < now.at ? 'done' : i === now.at ? 'now' : ''}">${open || i < now.at ? esc(m) : '<i>?</i>'}</span>`).join('');
    host.querySelector('[data-undo]').disabled = host.querySelector('[data-again]').disabled = finished || !run.made.length;
  };
  const animate = (from, m) => {
    cancelAnimationFrame(raf); moving = null;
    if (still()) return paint();
    const begun = performance.now(); moving = { from, cut: P.move(m, true), part: 0 };
    const tick = t => { if (!canvas.isConnected) return; const p = Math.min(1, Math.max(0, (t - begun) / TIME)); moving.part = 1 - (1 - p) ** 2; if (p === 1) moving = null; paint(); if (moving) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  };
  const clear = () => host.querySelectorAll('.hint').forEach(b => b.classList.remove('hint'));
  const after = answer => { now = answer; finished = answer.kind === 'done'; host.querySelectorAll('[data-turn]').forEach(b => { b.disabled = finished; }); clear(); words(); tell({ ...answer, words: answer.next ? inWords(answer.next) : '' }); };
  const go = m => { if (finished) return; const from = run.state, answer = run.turn(m); if (answer.kind === 'blocked') return tell(answer); animate(from, m); after(answer); };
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
      const m = typed ? moveOf(e) : e.key === '/' ? '/' : null; if (!m || e.repeat || !all.includes(m)) return false;
      go(m); return true;
    },
    show(on) { open = on; words(); },
    /** Marks the button to press now: the next move, the same one again in the middle of a half turn, or the one that takes a wrong move back. */
    hint() { clear(); if (['way', 'amount', 'layer', 'off'].includes(now.kind)) return host.querySelector('[data-undo]').classList.add('hint'); const m = now.kind === 'half' ? run.made[run.made.length - 1] : run.next && press(run.next); if (m && !finished) [...host.querySelectorAll('[data-turn]')].find(b => b.dataset.turn === m)?.classList.add('hint'); },
  };
}
