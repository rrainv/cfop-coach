// The 3x3 timer with the cube on the screen: it is scrambled, the first turn starts the clock, and solving it stops it.
import { callOut, hush, wakeVoice } from './calls.js';
import { fmt, single, solveStr, running } from './clock-text.js';
import { CUBE, lookAround, solved } from './cube3d.js';
import { blocked } from './dialog.js';
import { esc } from './html.js';
import { still } from './motion.js';
import { request } from './net.js';
import { SCREEN, createSolve, keyMove, isRotation, penaltyOf, perSecond } from './screen-rules.js';
import { store } from './store.js';
import { SAY } from './turner.js';

const TURNING = 90, COLS = [['R', "R'"], ['L', "L'"], ['U', "U'"], ['D', "D'"], ['F', "F'"], ['B', "B'"], ['M', "M'"], ['E', "E'"], ['S', "S'"], ['x', "x'"], ['y', "y'"], ['z', "z'"]];
const MORE = { M: 'Turn the middle slice down.', "M'": 'Turn the middle slice up.', E: 'Turn the middle layer to the right.', "E'": 'Turn the middle layer to the left.', S: 'Turn the standing slice like the front.', "S'": 'Turn the standing slice against the front.',
  x: 'Turn the whole cube like the right side.', "x'": 'Turn the whole cube like the left side.', y: 'Turn the whole cube like the top.', "y'": 'Turn the whole cube like the bottom.', z: 'Turn the whole cube like the front.', "z'": 'Turn the whole cube like the back.' };
const api = (u, o) => request(u, o).then(r => r.ok ? r.json() : r.json().catch(() => ({})).then(e => Promise.reject(new Error(typeof e.detail === 'string' ? e.detail : `the request failed (${r.status})`))));

/** opts: { scramble: async()=>({scramble,extra}), inspection, calls, running }. Returns { destroy(), key(event), turn(move), state() }. */
export function mountScreen(root, opts) {
  root.innerHTML = `<div class="screencube" data-ownkeys="page">
    <label class="tinsp"><input type="checkbox" data-insp ${opts.inspection ? 'checked' : ''}> 15 s inspection</label>
    <div class="scr alg" data-scr>…</div>
    <div class="clock" data-clock role="timer">${fmt(0)}</div>
    <p class="muted" data-hint></p>
    <canvas data-cube role="img" aria-label="The cube you solve"></canvas>
    <div class="row center"><button data-go>Start inspection</button><button class="ghost" data-next>Next scramble</button></div>
    <div class="tkeys screenkeys">${COLS.map(col => `<span>${col.map(m => `<button class="alg" data-turn="${m}" title="${esc(SAY[m] || MORE[m])}" aria-label="${m}. ${esc(SAY[m] || MORE[m])}">${m}</button>`).join('')}</span>`).join('')}</div>
    <p class="muted screenhelp">On the keyboard: R L U D F B turn that side. M E S turn the middle slices. X Y Z turn the whole cube and do not start the clock. Hold Shift for the other way. Escape gives a solve up. Drag the cube to look around.</p>
    <div class="screenresult" data-result aria-live="polite"></div>
    <div class="tstats" data-stats></div><table class="table screenlist" data-list></table></div>`;
  const $ = s => root.querySelector(s), canvas = $('[data-cube]'), clock = $('[data-clock]'), box = $('.screencube');
  const cam = { ...CUBE.cam };
  let now = null, solve = null, state = 'loading', moving = null, turnRaf = 0, clockRaf = 0, t0 = 0, insp0 = 0, called = 0, dead = false, wanted = 0;
  const inspecting = () => $('[data-insp]').checked;
  // before the inspection starts the cube is shown solved, so that it cannot be studied for longer
  const shown = () => state === 'waiting' || state === 'loading' || !solve ? solved() : solve.state;
  const paint = () => CUBE.draw(canvas, moving ? moving.from : shown(), cam, moving && { ...moving.cut.at(moving.part) });
  const animate = (from, m) => {
    cancelAnimationFrame(turnRaf); moving = null;
    if (still()) return paint();
    const begun = performance.now(); moving = { from, cut: CUBE.move(m, true), part: 0 };
    const tick = t => { if (dead) return; const p = Math.min(1, Math.max(0, (t - begun) / TURNING)); moving.part = p; if (p === 1) moving = null; paint(); if (moving) turnRaf = requestAnimationFrame(tick); };
    turnRaf = requestAnimationFrame(tick);
  };
  const HINTS = { loading: '', waiting: 'Press Space to see the scramble and start the inspection.', ready: 'Your first turn starts the clock.', inspecting: 'Inspection. Your first turn starts the clock.', running: 'Solve the cube.', saving: '', done: 'Press Space for the next scramble.' };
  const set = next => {
    state = next; $('[data-hint]').textContent = HINTS[next];
    const go = $('[data-go]'); go.textContent = next === 'done' ? 'Next solve' : 'Start inspection'; go.disabled = !['waiting', 'done'].includes(next);
    $('[data-next]').disabled = !['waiting', 'ready', 'done'].includes(next); $('[data-insp]').disabled = next === 'running' || next === 'inspecting';
  };
  const stopClock = () => cancelAnimationFrame(clockRaf);
  const loop = fn => { stopClock(); const tick = () => { if (dead) return; fn(); clockRaf = requestAnimationFrame(tick); }; tick(); };
  /** The same scramble from the start. */
  function reset() {
    stopClock(); cancelAnimationFrame(turnRaf); moving = null; hush(); solve = now && createSolve(now.scramble); insp0 = 0;
    clock.textContent = fmt(0); clock.className = 'clock'; if (solve) set(inspecting() ? 'waiting' : 'ready'); paint();
  }
  async function next() {
    const mine = ++wanted; set('loading'); solve = null; now = null; stopClock(); $('[data-result]').innerHTML = ''; paint();
    try { const got = await opts.scramble(); if (dead || mine !== wanted) return; now = got; }
    catch (e) { if (!dead && mine === wanted) { set('done'); $('[data-scr]').textContent = e.message; } return; }            // you can ask for the next one
    $('[data-scr]').textContent = now.scramble; reset();
  }
  function inspect() {
    wakeVoice(); insp0 = performance.now(); called = 0; set('inspecting'); paint();
    loop(() => {
      const left = 15 - (performance.now() - insp0) / 1000, call = left <= 3 ? 12 : left <= 7 ? 8 : 0;
      if (opts.calls && call > called) { called = call; callOut(call); }
      clock.textContent = opts.running === 'nothing' ? 'inspect' : left > 0 ? Math.ceil(left) : left > -2 ? '+2' : 'DNF'; clock.className = 'clock insp' + (left < 3 ? ' warn' : '');
    });
  }
  function turn(m) {
    if (!['ready', 'inspecting', 'running'].includes(state)) return false;
    const first = state !== 'running' && !isRotation(m), from = solve.state, done = solve.turn(m);
    if (first) { hush(); t0 = performance.now(); set('running'); clock.className = 'clock run'; loop(() => { clock.textContent = running(performance.now() - t0, opts.running); }); }
    animate(from, m);
    if (done && state === 'running') finish();
    return true;
  }
  async function finish() {
    const total = Math.max(1, Math.floor(performance.now() - t0)), penalty = insp0 ? penaltyOf((t0 - insp0) / 1000) : '', { moves, turns } = solve;
    stopClock(); set('saving'); insp0 = 0;
    const body = { event: '3x3', session: SCREEN, scramble: now.scramble, time_ms: total, penalty, splits: [], extra: { ...now.extra, on_screen: true, moves: moves.join(' '), turns } };
    clock.textContent = solveStr(body); clock.className = 'clock';
    const result = (extra = '') => `<p><b>${solveStr(body)}</b> · <span>${turns} turns</span> · <span>${perSecond(turns, total)} turns a second</span></p><p class="alg screenmoves">${esc(moves.join(' '))}</p>${extra}`;
    const mine = wanted;
    try { await api('/api/solves', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { if (dead || mine !== wanted) return; $('[data-result]').innerHTML = result(`<p class="bad">That time was not saved: ${esc(e.message)}</p>`); set('done'); return; }
    if (dead || mine !== wanted) return;
    $('[data-result]').innerHTML = result(); set('done'); list();
  }
  async function list() {
    let r; try { r = await api(`/api/solves?event=3x3&session=${encodeURIComponent(SCREEN)}&limit=8`); } catch { return; }
    if (dead) return;
    const s = r.stats;
    $('[data-stats]').innerHTML = s.count ? [['best', s.best], ['ao5', s.ao5], ['ao12', s.ao12], ['mean', s.mean]].map(([k, v]) => `<span><b>${k}</b> ${(k === 'best' ? single : fmt)(v)}</span>`).join('') + `<span class="muted">${s.count} ${s.count === 1 ? 'solve' : 'solves'}</span>` : '';
    $('[data-list]').innerHTML = r.solves.length ? `<tr><th>Time</th><th>Turns</th><th>A second</th></tr>${r.solves.map(x => `<tr><td>${solveStr(x)}</td><td>${Number(x.extra.turns) || '–'}</td><td>${x.extra.turns ? perSecond(Number(x.extra.turns), x.time_ms) : '–'}</td></tr>`).join('')}</table>` : '';
  }
  const go = () => { if (state === 'waiting') inspect(); else if (state === 'done') next(); };
  function key(e) {
    if (blocked() || (e.defaultPrevented && e.key !== 'Escape') || e.ctrlKey || e.metaKey || e.altKey || e.target?.matches?.('input:not([type=checkbox]),select,textarea')) return;
    if (e.key === 'Escape') { if (state === 'running' || state === 'inspecting') { e.preventDefault(); reset(); } return; }
    if (e.code === 'Space') { if (e.target?.matches?.('input,button,summary')) return; e.preventDefault(); if (!e.repeat) go(); return; }
    const m = keyMove(e);
    if (m) { e.preventDefault(); if (!e.repeat) turn(m); return; }
    if (String(e.key).toLowerCase() === 'n' && !e.repeat && ['waiting', 'ready', 'done'].includes(state)) { e.preventDefault(); next(); }
  }
  box.onclick = e => {
    const b = e.target.closest?.('button'); if (!b) return;
    if (b.dataset.turn) turn(b.dataset.turn); else if ('go' in b.dataset) go(); else if ('next' in b.dataset) next();
    if (e.detail) b.blur();                     // a clicked button must not keep the keyboard
  };
  $('[data-insp]').onchange = e => { store.setItem('inspect:3x3', e.target.checked ? '1' : '0'); e.target.blur(); if (state === 'waiting' || state === 'ready') reset(); };
  document.addEventListener('keydown', key);
  lookAround(canvas, cam, paint); set('loading'); paint(); next(); list();
  return { key, turn, state: () => state, destroy() { dead = true; document.removeEventListener('keydown', key); stopClock(); cancelAnimationFrame(turnRaf); hush(); } };
}
