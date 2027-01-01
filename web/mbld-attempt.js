// The attempt: all scrambles to prepare, one clock, memorise, solve under the blindfold, mark. Saved after every step.
import { $, esc, api, put, post, S, onViewKey } from './core.js';
import { netSvg } from './tools.js';
import { store } from './store.js';
import { bldContext } from './bld.js';
import { mountFinder } from './bld-solve.js';
import { advice, offer, placesFor } from './mbld-rules.js';
import { keepRoute, keptRoute, markUsed, perCubePlaces, routes } from './mbld-places.js';

export const clockText = ms => {
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
};
export const scoreText = r => `${r.solved}/${r.attempted} ${clockText(r.time_ms)}${r.dnf ? ' (DNF)' : ''}`;
const hold = 'Scramble with white on top and green in front.';

export async function mountAttempt(el) {
  const gen = S.gen, live = () => gen === S.gen && el.isConnected, q = s => el.querySelector(s);
  let a = null, zero = 0, timer = 0, off = null, busy = Promise.resolve();
  const now = () => a.stopped_ms ?? Math.min(a.limit_ms, performance.now() - zero);
  const fail = e => { if (!live()) return; let p = q('[data-err]'); if (!p) el.insertAdjacentHTML('beforeend', '<p class="bad" data-err></p>'), p = q('[data-err]'); p.textContent = e.message; };
  const take = r => { a = r.attempt; if (a) zero = performance.now() - a.elapsed_ms; };
  // saves run one after another, so an older one never lands after a newer one
  const send = patch => (busy = busy.then(async () => {
    const r = await put('/api/mbld/current', { at: a.at, mark_ms: a.mark_ms, cubes: a.cubes.map(({ scramble, ...c }) => c), phase: a.phase, ...(a.stopped_ms === null ? {} : { stopped_ms: Math.round(a.stopped_ms) }), ...patch });
    if (r.attempt.phase === 'marking' && a.phase !== 'marking') { take(r); draw(); }        // the limit, seen by the server
  }).catch(fail));
  /** The time since the last step goes to the cube you were on. */
  const book = () => {
    const t = Math.round(now()), c = a.cubes[a.at];
    if (a.phase === 'memo' || a.phase === 'solve') c[a.phase === 'memo' ? 'memo_ms' : 'exec_ms'] += Math.max(0, t - a.mark_ms);
    a.mark_ms = t;
  };
  const step = (phase, at = a.at) => { book(); a.phase = phase; a.at = at; if (phase === 'marking') a.stopped_ms = now(); draw(); send(); };
  const stopClock = () => { clearInterval(timer); off?.(); off = null; };
  const tick = () => {
    if (!live()) return stopClock();
    const t = now(), c = q('[data-clock]');
    if (c) c.textContent = `${clockText(t)} of ${clockText(a.limit_ms)}`;
    if (a.stopped_ms === null && t >= a.limit_ms && a.phase !== 'ready') step('marking');
  };
  const nets = new Map();
  const picture = async (host, scramble) => {
    if (!nets.has(scramble)) nets.set(scramble, api(`/api/tools/draw?scramble=${encodeURIComponent(scramble)}&top=BLD`));
    try { const net = await nets.get(scramble); if (host.isConnected) host.innerHTML = netSvg(net, 330); } catch (e) { fail(e); }
  };
  const left = () => a.cubes.map((c, i) => c.done ? -1 : i).filter(i => i >= 0);

  function start() {
    stopClock();
    const n = +(store.getItem('mbldCount') || 2), mine = routes().filter(r => r.places.length);
    el.innerHTML = `<div class="panel center recall"><p>Choose how many cubes. You see all scrambles first, and the clock starts when you say so.</p>
      <p class="row center"><label>Cubes <input type="number" data-n min="2" max="100" value="${n}" style="width:6em"></label><button class="primary" data-make>Make the scrambles</button></p><p class="muted" data-limit></p>
      ${mine.length ? `<p class="row center"><label>Route <select data-route><option value="">None</option>${mine.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></label></p><p class="muted" data-advice aria-live="polite"></p>` : ''}</div>`;
    const pick = q('[data-route]'); let chosen = false;
    /** Until you choose a route yourself, the one that rested longest is set for each number of cubes. */
    const suggest = () => {
      if (!pick) return; const n = +q('[data-n]').value || 2, now = new Date(), per = perCubePlaces();
      if (!chosen) pick.value = offer(mine, n, per, now)?.id || '';
      const r = mine.find(x => x.id === pick.value), p = q('[data-advice]'), say = r ? advice(r, mine, n, per, now) : { text: offer(mine, n, per, now) ? '' : `None of your routes has ${n * per} places, which ${n} cubes need.` };
      p.textContent = say.text; p.classList.toggle('muted', !say.warn);
    };
    if (pick) pick.onchange = () => { chosen = true; suggest(); };
    const limit = () => { const v = +q('[data-n]').value; q('[data-limit]').textContent = v >= 2 ? `Time limit: ${Math.min(60, v < 6 ? v * 10 : 60)} minutes.` : 'Two cubes is the smallest attempt.'; suggest(); };
    q('[data-n]').oninput = limit; limit();
    q('[data-make]').onclick = async () => {
      const count = +q('[data-n]').value, b = q('[data-make]'); b.disabled = true; b.textContent = 'Making the scrambles…';
      try { const r = await put('/api/mbld/current', { count }); store.setItem('mbldCount', count); keepRoute(mine.find(r => r.id === pick?.value), count, perCubePlaces()); if (live()) { take(r); draw(); } } catch (e) { b.disabled = false; fail(e); }
    };
  }

  const giveUp = '<button class="ghost" data-drop>Throw this attempt away</button>';
  const spots = i => { const r = keptRoute(), p = r ? placesFor(r, i, r.per) : []; return p.length ? `<p class="muted">${esc(r.name)}: ${p.map(esc).join(', ')}</p>` : ''; };
  function ready() {
    el.innerHTML = `<div class="panel"><p>${hold} Scramble every cube and number them. Then start.</p><ol>${a.cubes.map((c, i) => `<li><span class="alg">${esc(c.scramble)}</span>${spots(i)}</li>`).join('')}</ol>
      <p class="row center"><button class="primary" data-go>Start the clock</button>${giveUp}</p></div>`;
    q('[data-go]').onclick = e => { e.target.blur(); zero = performance.now(); a.mark_ms = 0; a.phase = 'memo'; a.at = 0; const r = keptRoute(); if (r) markUsed(r.id); draw(); send(); };
  }
  const bar = () => `<div class="seg" data-cubes>${a.cubes.map((c, i) => `<button data-v="${i}" class="${i === a.at ? 'on' : ''}">${i + 1}${c.done ? ' ✓' : ''}</button>`).join('')}</div>`;
  const wireBar = phase => { q('[data-cubes]').onclick = e => { const v = e.target.dataset.v; if (v !== undefined && +v !== a.at) { e.target.blur(); step(phase, +v); } }; };
  const head = () => `<div class="rclock" data-clock>${clockText(now())} of ${clockText(a.limit_ms)}</div>`;

  function memo() {
    const c = a.cubes[a.at], last = a.cubes.length - 1;
    el.innerHTML = `<div class="panel center recall">${head()}${bar()}<h3>Cube ${a.at + 1} of ${a.cubes.length}${c.done ? ', already solved' : ''}</h3><div class="scr alg">${esc(c.scramble)}</div>${spots(a.at)}<div class="bnet" data-net></div>
      <p class="row center"><button data-back ${a.at ? '' : 'disabled'}>Back</button><button data-next ${a.at < last ? '' : 'disabled'}>Next</button><button class="ghost" data-review>Review from cube 1</button></p>
      <p class="row center"><button class="primary" data-blind ${c.done ? 'disabled' : ''}>Blindfold on, solve cube ${a.at + 1} (Space)</button><button class="ghost" data-stop>Stop the attempt</button></p></div>`;
    picture(q('[data-net]'), c.scramble); wireBar('memo');
    q('[data-back]').onclick = () => step('memo', a.at - 1); q('[data-next]').onclick = () => step('memo', a.at + 1);
    q('[data-review]').onclick = () => step('memo', 0); q('[data-stop]').onclick = () => step('marking');
    q('[data-blind]').onclick = e => { e.target.blur(); step('solve'); };
  }
  function solve() {
    el.innerHTML = `<div class="panel center recall">${head()}<h3>Cube ${a.at + 1} of ${a.cubes.length}</h3><p>Blindfold on. Solve cube ${a.at + 1}.</p>
      <p class="row center"><button class="primary" data-done>Cube done (Space)</button>${left().length > 1 ? '<button data-later>Later (L)</button>' : ''}<button data-skip>Back to the memo</button><button class="ghost" data-stop>Stop the attempt</button></p></div>`;
    q('[data-done]').onclick = e => {
      e.target.blur(); book(); a.cubes[a.at].done = true;
      const rest = left(), next = rest.find(i => i > a.at) ?? rest[0];
      if (next === undefined) step('marking'); else step('solve', next);
    };
    const later = q('[data-later]'), others = left().filter(i => i !== a.at);          // not done: it comes back after the other cubes
    if (later) later.onclick = e => { e.target.blur(); step('solve', others.find(i => i > a.at) ?? others[0]); };
    q('[data-skip]').onclick = () => step('memo'); q('[data-stop]').onclick = () => step('marking');
  }
  function marking() {
    const marked = a.cubes.every(c => c.ok !== null), t = a.stopped_ms;
    el.innerHTML = `<div class="panel recall"><h3>Mark every cube</h3><p>The clock stopped at ${clockText(t)}${t >= a.limit_ms ? ', the time limit' : ''}. A cube one turn away from solved is +2.</p>
      <div class="tablebox"><table class="table mmark"><tr><th>Cube</th><th>Memo</th><th>Solving</th><th>Result</th><th></th></tr>${a.cubes.map((c, i) => `<tr><th>${i + 1}</th><td data-l="Memo">${clockText(c.memo_ms)}</td><td data-l="Solving">${clockText(c.exec_ms)}</td>
        <td><div class="seg" data-mark="${i}">${[['ok', 'Solved', c.ok === true && !c.plus2], ['two', '+2', c.ok === true && c.plus2], ['no', 'Not solved', c.ok === false]].map(([v, l, on]) => `<button data-v="${v}" class="${on ? 'on' : ''}">${l}</button>`).join('')}</div></td>
        <td>${c.ok === false ? `<button class="ghost sm" data-find="${i}">Find the mistake</button>` : ''}</td></tr>`).join('')}</table></div>
      <p class="row center"><button class="primary" data-finish ${marked ? '' : 'disabled'}>Save the result</button>${giveUp}</p></div><div data-finder></div>`;
    el.querySelectorAll('[data-mark]').forEach(x => x.onclick = e => {
      const v = e.target.dataset.v; if (!v) return;
      const i = x.dataset.mark, c = a.cubes[+i]; c.ok = v !== 'no'; c.plus2 = v === 'two'; draw(); send();
      q(`[data-mark="${i}"] [data-v="${v}"]`)?.focus();          // the page was drawn again: the keyboard stays where it was
    });
    el.querySelectorAll('[data-find]').forEach(b => b.onclick = async () => {
      try {
        const ctx = await bldContext(), host = q('[data-finder]'), i = +b.dataset.find;
        if (!live() || !host) return;
        host.innerHTML = `<h3>Cube ${i + 1}</h3><div class="scr alg center">${esc(a.cubes[i].scramble)}</div><div></div>`;
        mountFinder(host.lastElementChild, { ctx, scramble: a.cubes[i].scramble }); host.scrollIntoView({ block: 'start' });
      } catch (e) { fail(e); }
    });
    q('[data-finish]').onclick = async () => {
      const b = q('[data-finish]'); b.disabled = true;
      try { await busy; const r = await post('/api/mbld/finish', {}); if (live()) finished(r, a.cubes); } catch (e) { b.disabled = false; fail(e); }
    };
  }
  function finished(r, cubes) {
    stopClock();
    el.innerHTML = `<div class="panel center recall"><h3 class="${r.dnf ? 'bad' : 'good'}">${scoreText(r)}</h3><p>${r.points} point${Math.abs(r.points) === 1 ? '' : 's'}${r.plus2 ? `, ${r.plus2} times +2` : ''}. ${r.dnf ? 'This attempt is a DNF.' : ''}</p>
      <p class="row center"><button class="primary" data-again>New attempt</button></p></div><div data-finder></div>`;
    q('[data-again]').onclick = () => { a = null; start(); };
    const wrong = cubes.map((c, i) => c.ok ? -1 : i).filter(i => i >= 0);
    if (wrong.length) {
      const host = q('[data-finder]');
      host.innerHTML = `<p class="row">What went wrong? ${wrong.map(i => `<button data-i="${i}">Cube ${i + 1}</button>`).join('')}</p><div></div>`;
      host.firstElementChild.onclick = async e => {
        const i = e.target.dataset.i; if (i === undefined) return;
        try { const ctx = await bldContext(); if (live()) mountFinder(host.lastElementChild, { ctx, scramble: cubes[+i].scramble }); } catch (err) { fail(err); }
      };
    }
  }
  function draw() {
    if (!live()) return stopClock();
    stopClock();
    if (!a) return start();
    ({ ready, memo, solve, marking })[a.phase]();
    q('[data-drop]')?.addEventListener('click', async e => {
      const b = e.target;
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Click again to throw it away'; return; }
      try { await busy; await api('/api/mbld/current', { method: 'DELETE' }); if (live()) { a = null; draw(); } } catch (err) { fail(err); }
    });
    if (a.phase === 'memo' || a.phase === 'solve') {
      timer = setInterval(tick, 250);
      off = onViewKey(e => { if (e.code === 'KeyL' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches?.('input,select,textarea')) q('[data-later]')?.click();
        if (e.code === 'Space' && !e.repeat && !e.target.matches?.('input,select,textarea,button,summary')) { e.preventDefault(); q('[data-done],[data-blind]:not([disabled])')?.click(); } });
    }
  }
  S.scope.signal.addEventListener('abort', stopClock);
  el.innerHTML = '<p class="muted center">Loading…</p>';
  try { take(await api('/api/mbld/current')); } catch (e) { el.innerHTML = ''; return fail(e); }
  if (live()) draw();
}
