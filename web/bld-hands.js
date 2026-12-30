// Blindfolded with your hands and eyes open: setups you type, checked on the simulator, and letters you turn on your own cube.
import { esc, api, post } from './core.js';
import { hold } from './bld-trace.js';
import { mountFinder, movesTable } from './bld-solve.js';
import { spot } from './bld-data.js';

const pick = list => list[Math.floor(Math.random() * list.length)];
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const failed = (el, e, again) => { el.innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; el.querySelector('button').onclick = again; };
const AT_ONCE = 4;

/** Four letters; you type a setup for each. Any setup that works is right. `kinds`: which pieces are asked. */
export async function mountSetups(el, { ctx, kinds = ['edge', 'corner'], done, next, fresh }) {
  let table; try { table = await api('/api/bld/table?method=' + ctx.method); } catch (e) { return failed(el, e, () => mountSetups(el, { ctx, kinds, done, next, fresh })); }
  if (!el.isConnected) return;
  // a letter of the middle layer has moves of its own instead of a setup
  const rows = kind => table[kind].filter(r => r.setup || r.alg === 'M2' || ctx.method !== 'm2' || kind === 'corner').map(r => ({ ...r, kind }));
  const asked = shuffled(kinds.flatMap(k => shuffled(rows(k)).slice(0, AT_ONCE / kinds.length))), began = performance.now();
  let i = 0, right = 0, slip = '';
  const ask = () => {
    const r = asked[i];
    el.innerHTML = `<div class="panel center"><p class="muted">Letter ${i + 1} of ${AT_ONCE}</p><div class="memo"><div class="mline"><span class="p">${esc(r.letter)}<small>${r.kind === 'edge' ? 'edge' : 'corner'}</small></span></div></div><p class="muted">${esc(spot(ctx.names(r.kind, r.letter)))}</p><p>Which setup do you do before the swap?</p>
      <div class="row center"><input class="alg" data-in autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Setup moves"><button class="primary" data-check>Check</button><button data-none>No setup needed</button><button class="ghost" data-show>Show me</button></div><div data-out aria-live="polite"></div></div>`;
    const q = s => el.querySelector(s), box = q('[data-in]');
    const over = (ok, html) => {
      if (ok) right++;
      el.querySelectorAll('.row button,.row input').forEach(x => { x.disabled = true; }); i++;
      q('[data-out]').innerHTML = `${html}<p class="row center"><button class="primary" data-on>${i < AT_ONCE ? 'Next letter' : fresh}</button></p>`;
      const on = q('[data-on]'); on.onclick = i < AT_ONCE ? ask : next; on.focus({ preventScroll: true });
      if (i === AT_ONCE) done({ ok: right === AT_ONCE, slip, ms: Math.round(performance.now() - began) });
    };
    const mine = x => x ? `<span class="alg">${esc(x)}</span>` : 'no setup at all';
    const check = async text => {
      if (box.disabled) return;
      let a; try { a = await post('/api/bld/setup', { kind: r.kind, letter: r.letter, setup: text }); } catch (e) { q('[data-out]').innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
      if (!el.isConnected || box.disabled) return;
      if (a.ok) return over(true, `<p class="good">That works.</p>${text.trim().split(/\s+/).join(' ') === a.mine ? '' : `<p class="muted">In your table: ${mine(a.mine)}</p>`}`);
      slip ||= 'setup'; over(false, `<p class="bad">${esc(a.why)}</p><p>In your table: ${mine(a.mine)}</p>`);
    };
    q('[data-check]').onclick = () => { if (box.value.trim()) check(box.value); else box.focus(); };
    q('[data-none]').onclick = () => check(''); q('[data-show]').onclick = () => { slip ||= 'help'; over(false, `<p>In your table: ${mine(r.setup)}</p>`); };
    box.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q('[data-check]').click(); } };
    box.focus({ preventScroll: true });
  };
  ask();
}

/** A scramble and the letters that solve it: only turning, nothing to trace or remember. */
export async function mountHands(el, { ctx, n = 0, done, why, next, fresh }) {
  const kind = ['edge', 'corner', 'edge', 'corner', 'both'][n % 5], size = kind === 'both' || n < 5 ? 2 : pick([4, 6]);
  let r; try { r = await api(`/api/bld/hands?kind=${kind}&letters=${size}`); } catch (e) { return failed(el, e, () => mountHands(el, { ctx, n, done, why, next, fresh })); }
  if (!el.isConnected) return;
  const q = s => el.querySelector(s), pairs = xs => xs.join('').match(/../g) || [], began = performance.now();
  const memo = [['Edges', r.edges], ['Corners', r.corners]].filter(x => x[1].length).map(([t, xs]) => `<p class="muted">${t}</p><div class="memo"><div class="mline">${pairs(xs).map(p => `<span class="p">${esc(p)}</span>`).join('')}</div></div>`).join('');
  let peeked = false;
  el.innerHTML = `<div class="center"><div class="scr alg">${esc(r.scramble)}</div><p class="muted">${hold(ctx)}</p></div><div class="panel center">${memo}<p>Do these letters in this order. Then the cube is solved.</p>
    <p class="row center" data-ctl><button class="primary" data-yes>Solved</button><button data-no>Not solved</button><button class="ghost" data-show>Show the moves</button></p><div data-list></div></div><div data-more></div>`;
  const list = () => { q('[data-list]').innerHTML = movesTable(r.steps); };
  q('[data-show]').onclick = () => { peeked = true; list(); };
  const end = ok => {
    q('[data-ctl]').innerHTML = `<button class="${ok ? 'primary' : ''}" data-next>${fresh}</button>`; q('[data-next]').onclick = next;
    done({ ok: ok && !peeked, slip: ok && peeked ? 'help' : '', ms: Math.round(performance.now() - began) });
    if (ok) return q('[data-next]').focus({ preventScroll: true });
    list(); mountFinder(q('[data-more]'), { ctx, scramble: r.scramble, why: slip => why?.(slip === 'order' ? 'mixup' : slip), given: { edge: r.edges.join(''), corner: r.corners.join('') } });
  };
  q('[data-yes]').onclick = () => end(true); q('[data-no]').onclick = () => end(false);
}
