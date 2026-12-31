// The exercises of the 4x4 and 5x5 blindfolded lessons that the app can check. Tracing, the hold and recall are those of the
// Practice page; the others are small ones of their own: letters, a ring of three, a commutator written out, the 2nd and
// 4th r2 letter, parity, and the hold of the 5x5. Every letter is your own letter.
import { esc, S } from './core.js';
import { judged } from './judged.js';
import { choose, pick } from './event-drill.js';
import { apply, turn } from './big3d.js';
import { ORBIT, invert, load, loadSetup, written } from './bigbld-data.js';
import { SIZE, alive, netHtml, deal, onlyOrbit, ringsOf, mountTrace } from './bigbld-trace.js';
import { mountHold, mountRecallLater, memoHtml, fillMemo } from './bigbld-memo.js';

const nextRow = '<p class="row center"><button class="primary" data-next>Next</button></p>';
const some = (list, n) => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
const say = (el, text, tone = 'muted') => { el.className = tone; el.textContent = text; };

/** Several questions make one round. `ask(box, i, end)` draws one and calls end(html) when it is answered; a wrong
 *  answer has been reported by then, so at the end "solved" is said once for all of them. */
function series(host, count, ask) {
  let i = 0;
  const live = alive(host);
  const next = () => {
    if (!live()) return;
    host.innerHTML = `<p class="muted center">Question ${i + 1} of ${count}</p><div data-q></div><div class="center" data-out aria-live="polite"></div>`;
    let over = false;
    ask(host.querySelector('[data-q]'), i, html => {
      if (over || !live()) return; over = true;
      const last = ++i >= count;
      host.querySelector('[data-out]').innerHTML = `${html}${last ? nextRow : '<p class="row center"><button class="primary" data-on>Next question</button></p>'}`;
      if (last) judged(host, true); else host.querySelector('[data-on]').onclick = next;
    });
  };
  next();
}
/** A miss counts twice, so that one of them already fails the round. */
const miss = host => { judged(host, false); judged(host, false); };

// ---------- which letter has the ringed sticker ----------
const STICKERS = 6;
function letters(host, { setup, n, orbit }) {
  const places = setup.orbits[orbit].places;
  let i = 0, want = null;
  host.innerHTML = `<div class="center"><div data-net></div><p class="muted" data-many></p><p data-say aria-live="polite"></p><div class="row center" data-ctl><input class="bletter" maxlength="1" autocomplete="off" aria-label="Letter of the ringed sticker"><button data-show>Show it</button></div></div>`;
  const q = s => host.querySelector(s);
  const ask = (text = 'Which letter has the ringed sticker?', tone) => {
    want = pick(places.filter(p => p !== want));
    q('[data-net]').innerHTML = netHtml(setup.solved[n], { [want.cells[n][0]]: { ring: 'on' } });
    q('[data-many]').textContent = `Sticker ${i + 1} of ${STICKERS}`; say(q('[data-say]'), text, tone);
  };
  const on = text => {
    if (++i < STICKERS) return ask(text, 'good');
    say(q('[data-say]'), 'That was the last one.'); q('[data-ctl]').innerHTML = '<button class="primary" data-next>Next</button>'; judged(host, true);
  };
  q('input').oninput = e => {
    const ch = e.target.value.toUpperCase(); e.target.value = ''; if (!/^[A-Z]$/.test(ch) || i >= STICKERS) return;
    if (ch === want.letter) return on(`${ch} is right. And this one?`);
    judged(host, false); const got = places.find(p => p.letter === ch);
    say(q('[data-say]'), got ? `${ch} is ${got.name}. Try again.` : `You do not use the letter ${ch}.`, 'bad');
  };
  q('[data-show]').onclick = () => { judged(host, false, true); say(q('[data-say]'), `It is ${want.letter}: ${want.name}.`); q('input').focus(); };
  ask(); q('input').focus({ preventScroll: true });
}

// ---------- three pieces in a ring ----------
/** The position after shooting these letters from the buffer, as plain swaps. */
export function shot(state, places, buffer, typed, n) {
  const out = [...state], home = places.find(p => p.speffz === buffer).cells[n];
  for (const ch of typed) {
    const to = places.find(p => p.letter === ch).cells[n];
    home.forEach((i, k) => { [out[i], out[to[k]]] = [out[to[k]], out[i]]; });
  }
  return out.join('');
}
async function cycle(host, { setup, event, n, orbit }) {
  const d = await load(event), set = orbit === 'midge' ? 'edge' : orbit, cases = d.cases.filter(c => c.set === set), places = setup.orbits[orbit].places, solved = setup.solved[n];
  series(host, 3, (box, i, end) => {
    let c, state;
    do { c = pick(cases); state = apply(solved, invert(c.algs[0].alg), n); }
    while (places.filter(p => p.cells[n].some(k => state[k] !== solved[k])).length < 3);
    const buffer = places.find(p => p.speffz === c.buffer);
    box.innerHTML = `<div class="center">${netHtml(onlyOrbit(state, setup, orbit, n), { [buffer.cells[n][0]]: { ring: 'on', text: buffer.letter } })}<p>Three ${ORBIT[orbit][1].toLowerCase()} have gone round, one of them through your buffer. Which two letters solve it?</p><p class="row center"><input class="alg" data-in maxlength="2" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Two letters"><button class="primary" data-check>Check</button></p></div>`;
    const input = box.querySelector('[data-in]'), button = box.querySelector('[data-check]');
    const check = () => {
      const typed = [...input.value.toUpperCase().replace(/[^A-Z]/g, '')];
      if (typed.length !== 2 || typed.some(ch => ch === buffer.letter || !places.some(p => p.letter === ch))) return input.focus();
      const ok = shot(state, places, c.buffer, typed, n) === solved;
      input.disabled = button.disabled = true; if (!ok) miss(host);
      end(`<p class="${ok ? 'good' : 'bad'}">${ok ? 'Right.' : `It is ${esc(c.letters.join(''))}.`} The piece in the buffer goes to ${esc(c.letters[0])}, the one there to ${esc(c.letters[1])}.</p><p>${written(c.algs[0])}</p>`);
    };
    button.onclick = check; input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); check(); } }; input.focus({ preventScroll: true });
  });
}

// ---------- a commutator written out ----------
const MOVE = /^(2[RLUDFB]|[RLUDFB]w?|[rludfbMESxyz])(2'?|'|3)?$/;
async function write(host, { event, n, orbit }, withSetup) {
  const d = await load(event);
  const list = d.cases.filter(c => c.set === orbit).flatMap(c => c.algs.filter(a => a.notation && !!a.setup === withSetup).slice(0, 1).map(a => [c, a]));
  const all = Array.from({ length: 6 * n * n }, (_, i) => String.fromCharCode(256 + i)).join('');
  series(host, 2, (box, i, end) => {
    const [c, a] = pick(list);
    box.innerHTML = `<div class="center"><div class="bigalg alg">${esc(a.notation)}</div><p>Type all the moves, one after another.</p><p class="row center"><input class="alg" data-in autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="All the moves"><button class="primary" data-check>Check</button><button class="ghost" data-show>Show me</button></p></div>`;
    const q = s => box.querySelector(s), input = q('[data-in]');
    const close = (ok, words) => { input.disabled = q('[data-check]').disabled = q('[data-show]').disabled = true; end(`<p class="${ok ? 'good' : 'bad'}">${words}</p><p>Written out: <span class="alg">${esc(a.alg)}</span></p>`); };
    const check = () => {
      const typed = input.value.replace(/[\u2019\u2018`]/g, "'").trim().split(/\s+/).filter(Boolean); if (!typed.length) return input.focus();
      const ok = typed.every(m => MOVE.test(m)) && apply(all, typed.join(' '), n) === apply(all, a.alg, n);
      if (!ok) miss(host);
      close(ok, ok ? 'Right.' : 'Not the same moves.');
    };
    q('[data-check]').onclick = check; q('[data-show]').onclick = () => { judged(host, false, true); close(false, 'Read it once more, part by part.'); };
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); check(); } }; input.focus({ preventScroll: true });
  });
}

// ---------- r2: the letters that change places ----------
async function trade(host, { event }) {
  const d = await load(event), cases = d.cases.filter(c => c.set === 'r2'), special = cases.filter(c => c.trade !== c.name);
  series(host, 6, (box, i, end) => {
    const long = pick([4, 6]), at = Math.floor(Math.random() * long), mark = Math.random() < .6 ? pick(special) : pick(cases);
    const memo = some(cases.filter(c => c !== mark), long - 1).map(c => c.name); memo.splice(at, 0, mark.name);
    const want = at % 2 ? mark.trade : mark.name;
    box.innerHTML = `<div class="center"><p class="muted">Your r2 letters for the wings, in order</p><div class="memo">${memo.map((x, k) => k === at ? `<b class="mark">${esc(x)}</b>` : `<span class="muted">${esc(x)}</span>`).join(' ')}</div><p>Type the letter whose moves you do for the marked one.</p><p><input class="bletter" maxlength="1" autocomplete="off" aria-label="Letter whose moves you do"></p></div>`;
    const input = box.querySelector('input'); input.focus({ preventScroll: true });
    input.oninput = () => {
      const ch = input.value.toUpperCase(); if (!/^[A-Z]$/.test(ch)) { input.value = ''; return; } input.disabled = true;
      if (ch !== want) miss(host);
      const why = !(at % 2) ? 'It stands at an odd place, so nothing has changed places.' : mark.trade !== mark.name ? `It stands at an even place, so it needs the moves of ${mark.trade}.` : 'It is not one of the two that change places.';
      end(`<p class="${ch === want ? 'good' : 'bad'}">${ch === want ? 'Right.' : `It is ${esc(want)}.`} ${esc(why)}</p>`);
    };
  });
}

// ---------- parity ----------
const PARITY = { 4: [['none', 'Nothing extra'], ['wing', 'The odd wing alg'], ['corner', 'The corner parity alg'], ['both', 'Both of them']],
  5: [['none', 'Nothing extra'], ['wing', 'The odd wing alg'], ['corner', 'The alg for the last middle edge and corner'], ['both', 'Both of them']] };
async function parity(host, { event, n }) {
  const live = alive(host);
  const { memo } = await deal(event, ''); if (!live()) return;
  const p = memo.parity, want = p.wing && p.corner ? 'both' : p.wing ? 'wing' : p.corner ? 'corner' : 'none';
  host.innerHTML = `<div class="center">${memoHtml(memo)}<p>This is the memo of one scramble. Which parity steps does the solve need?</p><div class="twoans" data-ans></div><div data-out aria-live="polite"></div></div>`;
  fillMemo(host, memo);
  choose(host.querySelector('[data-ans]'), PARITY[n], want, ok => {
    if (!ok) miss(host);
    const count = memo.order.filter(o => o !== 'x' && o !== 't').map(o => `${ORBIT[o][1]}: ${memo.orbits[o].letters.length}`).join(', ');
    host.querySelector('[data-out]').innerHTML = `<p class="${ok ? 'good' : 'bad'}">${ok ? 'Right.' : `It is: ${esc(PARITY[n].find(x => x[0] === want)[1].toLowerCase())}.`} ${esc(count)}. Centres never count.</p>${nextRow}`;
    if (ok) judged(host, true);
  }, () => {});
}

// ---------- the hold of the 5x5 ----------
const HOLDS = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap(a => ['', 'y', 'y2', "y'"].map(b => `${a} ${b}`.trim()));
function turnhold(host, { setup, n }) {
  const solved = setup.solved[n], k = n * n, mid = (k - 1) / 2, middles = s => [0, 1, 2, 3, 4, 5].map(f => s[f * k + mid]).join('');
  series(host, 4, (box, i, end) => {
    const rot = pick(HOLDS.filter(Boolean)), state = rot.split(' ').reduce((s, t) => turn(s, t, n), solved);
    const back = HOLDS.find(t => t && middles(apply(state, t, n)) === middles(solved));
    const shown = some(HOLDS.filter(t => t && t !== back), 3).concat(back).sort(() => Math.random() - .5);
    box.innerHTML = `<div class="center">${netHtml([...state].map((c, j) => j % k === mid ? c : 'X').join(''))}<p>Only the middle pieces are coloured. Which turn of the whole cube brings it back to your hold?</p><div class="twoans" data-ans></div></div>`;
    choose(box.querySelector('[data-ans]'), shown.map(t => [t, t]), back, ok => {
      if (!ok) miss(host);
      end(`<p class="${ok ? 'good' : 'bad'}">${ok ? 'Right.' : `It is <span class="alg">${esc(back)}</span>.`}</p>`);
    }, () => {}, t => `<span class="alg">${esc(t)}</span>`);
  });
}

// ---------- which one ----------
/** `kind`: what and, after a dash, which pieces: trace-x, write-t-setup, recall-x+t. */
export async function renderTask(host, kind, event) {
  const [name, what = '', more] = kind.split('-'), gen = S.gen, n = SIZE[event];
  host.innerHTML = '<p class="muted">One moment</p>';
  try {
    const setup = await loadSetup(); if (gen !== S.gen || !host.isConnected) return;
    const a = { event, setup, n, orbit: what };
    if (name === 'trace') return await mountTrace(host, { event, setup, orbit: what, lesson: true });
    if (name === 'hold') return await mountHold(host, { event, setup, lesson: true });
    if (name === 'recall') return await mountRecallLater(host, { event, setup, only: what.split('+'), lesson: true });
    if (name === 'letters') return letters(host, a);
    if (name === 'cycle') return await cycle(host, a);
    if (name === 'write') return await write(host, a, more === 'setup');
    if (name === 'trade') return await trade(host, a);
    if (name === 'parity') return await parity(host, a);
    if (name === 'turnhold') return turnhold(host, a);
    throw new Error(`no such exercise: ${kind}`);
  } catch (e) { if (gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
}
