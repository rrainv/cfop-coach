// 4x4 and 5x5 blindfolded practice: choose the hold, memorise a whole scramble, recall it after a pause, and the order in
// which a memo is solved. The addresses are those of app/bigbld_api.py. `planSteps` touches no page, so tests run it in Node.
import { api, post, esc, onViewKey } from './core.js';
import { store } from './store.js';
import { ORBIT } from './bigbld-data.js';
import { showMemo } from './bld-suggest.js';
import { clockFor, leaveClock } from './bld-recall.js';
import { judged } from './judged.js';
import { SIZE, alive, fail, netHtml, scrambleHtml, deal, holdOf, setHold, onlyOrbit, ringsOf } from './bigbld-trace.js';

export const seconds = ms => { const s = ms / 1000; return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
const THE = { corner: 'Corner', midge: 'Middle edge', wing: 'Wing', x: 'X-centre', t: 'T-centre' };

/** What to do with a memo, in order: {kind: 'pair', orbit, letters, case} or {kind: 'shoot'|'alg'|'turned', ...}. `memo`: the
 *  answer of /api/{event}/memo. The middle edge and corner pairs of the 5x5 come before its parity alg, and that before the wings. */
export function planSteps(memo) {
  const out = [], alg = a => out.push({ kind: 'alg', id: a.id, when: a.when, alg: a.alg, notation: a.notation });
  const find = head => memo.parity_algs.find(a => a.id.startsWith(head));
  for (const orbit of memo.order) {
    const o = memo.orbits[orbit];
    if (orbit === 'wing' && find('par5')) alg(find('par5'));
    o.pairs.filter(p => p.letters.length === 2).forEach(p => out.push({ kind: 'pair', orbit, letters: p.letters, case: p.case }));
    if (orbit === 'wing' && find('wpar')) alg(find('wpar'));
    if (orbit === 'corner' && find('cpar')) { out.push({ kind: 'shoot', orbit, letters: [o.letters.at(-1)] }); alg(find('cpar')); }
  }
  for (const orbit of ['midge', 'corner']) if (memo.orbits[orbit]?.turned.length) out.push({ kind: 'turned', orbit, letters: memo.orbits[orbit].turned });
  return out;
}

/** The solution of a memo as a list, each pair with its alg. */
export async function solutionHtml(memo, only = null) {
  const steps = planSteps(memo).filter(s => !only || s.orbit === only || s.kind === 'alg' && (only === 'wing' && s.id.startsWith('wpar') || only === 'corner' && s.id === 'cpar-4'));
  const algs = await Promise.all(steps.map(s => s.case ? api(`/api/bigbld/case?id=${encodeURIComponent(s.case)}`).then(c => c.algs[0], () => null) : null));
  const line = (s, a) => {
    if (s.kind === 'alg') return `<li><b>Parity</b> <span class="alg">${esc(s.notation || s.alg)}</span><br><small class="muted">${esc(s.when)}</small></li>`;
    if (s.kind === 'shoot') return `<li><b>${esc(s.letters[0])}</b> <span class="muted">the last corner: your Old Pochmann alg</span></li>`;
    if (s.kind === 'turned') return `<li><b>${esc(s.letters.join(' '))}</b> <span class="muted">${s.orbit === 'midge' ? 'flipped middle edges' : 'twisted corners'} in their own place: your flip or twist algs</span></li>`;
    return `<li><b>${esc(s.letters.join(''))}</b> <span class="muted">${THE[s.orbit]}</span> <span class="alg">${a ? esc(a.notation || a.alg) : 'two stickers of one piece: flip or twist it'}</span></li>`;
  };
  return `<ol class="bbsteps">${steps.map((s, i) => line(s, algs[i])).join('') || '<li class="muted">Nothing to do.</li>'}</ol>`;
}

/** The memo of every orbit in words and letters. */
export function memoHtml(memo, orbits = memo.order) {
  return orbits.map(o => `<p class="muted">${ORBIT[o][1]}</p><div class="memo" data-orbit="${o}"></div>${memo.orbits[o].turned.length ? `<p class="muted">Turned in place: ${esc(memo.orbits[o].turned.join(' '))}</p>` : ''}`).join('');
}
export const fillMemo = (el, memo) => el.querySelectorAll('[data-orbit]').forEach(d => showMemo(d, memo.orbits[d.dataset.orbit].letters.join(''), { empty: 'nothing to memorise' }));

/** One line of typing for each orbit, and one for the turned pieces of corners and middle edges. */
export function inputsHtml(orbits, turned = true) {
  const line = (label, attr) => `<label>${label} <input ${attr} class="alg" autocomplete="off" spellcheck="false" autocapitalize="characters"></label>`;
  return `<div class="rlines">${orbits.map(o => line(ORBIT[o][1], `data-in="${o}"`) + (turned && ['corner', 'midge'].includes(o) ? line(o === 'midge' ? 'Flipped' : 'Twisted', `data-turned="${o}"`) : '')).join('')}</div>`;
}
export function readInputs(el) {
  const take = (sel, key) => Object.fromEntries([...el.querySelectorAll(sel)].map(i => [i.dataset[key], i.value.toUpperCase().replace(/[^A-Z]/g, '')]));
  return { orbits: take('[data-in]', 'in'), turned: take('[data-turned]', 'turned') };
}
export function enterMoves(el, check) {
  const all = [...el.querySelectorAll('.rlines input')];
  all.forEach((i, k) => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); all[k + 1] ? all[k + 1].focus() : check(); } });
  all[0]?.focus();
}

/** A button over the hold of the 4x4; `change` gets the turn. */
export async function holdSelect(host, scramble, turn, change) {
  const { holds } = await api(`/api/fourbld/holds?scramble=${encodeURIComponent(scramble)}`);
  if (!host.isConnected) return;
  host.innerHTML = `<label class="muted">Hold <select>${holds.map(h => `<option value="${esc(h.turn)}"${h.turn === turn ? ' selected' : ''}>${esc(h.turn || 'as scrambled')}</option>`).join('')}</select></label>`;
  host.querySelector('select').onchange = e => { e.target.blur(); change(e.target.value); };
}

// ---------- choose the hold ----------
export async function mountHold(el, { event, setup, lesson = false }) {
  leaveClock();
  const live = alive(el), again = () => mountHold(el, { event, setup, lesson });
  el.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
  let scramble, holds;
  try { scramble = (await api(`/api/${event}/scramble`)).scramble; holds = (await api(`/api/${event}/holds?scramble=${encodeURIComponent(scramble)}`)).holds; } catch (e) { if (live()) fail(el, e, again); return; }
  if (!live()) return;
  let pick = holds[0], told = false;
  el.innerHTML = `<div class="center">${scrambleHtml(event, setup, scramble)}<p>Which of the 24 holds leaves the fewest x-centres unsolved? Each button is a turn of the whole cube. The picture shows the cube after that turn.</p>
    <div class="bbholds">${holds.map((h, i) => `<button data-h="${i}"><span class="alg">${esc(h.turn || 'none')}</span></button>`).join('')}</div>
    <div data-net></div><p><button class="primary" data-take>Take this hold</button> <button data-new>New scramble</button></p><div data-out aria-live="polite"></div>${lesson ? '<p class="row center" data-after hidden><button class="primary" data-next>Next</button></p>' : ''}</div>`;
  const q = s => el.querySelector(s), buttons = [...el.querySelectorAll('[data-h]')];
  const paint = () => {
    q('[data-net]').innerHTML = netHtml(onlyOrbit(pick.state, setup, 'x', 4), ringsOf(setup, 4, 'x'));
    buttons.forEach(b => b.classList.toggle('on', holds[b.dataset.h] === pick));
  };
  q('.bbholds').onclick = e => { const b = e.target.closest('[data-h]'); if (b) { pick = holds[b.dataset.h]; paint(); } };
  q('[data-take]').onclick = () => {
    const best = Math.min(...holds.map(h => h.unsolved)), top = holds.filter(h => h.unsolved === best);
    if (!lesson) setHold(pick.turn);
    q('[data-out]').innerHTML = `<p class="${pick.unsolved === best ? 'good' : 'bad'}">Your hold leaves ${pick.unsolved} x-centres unsolved, a memo of ${pick.letters} letters. ${pick.unsolved === best ? 'No hold leaves fewer.' : `The best leaves ${best}: ${top.map(h => esc(h.turn || 'none')).join(', ')}.`}${lesson ? '' : ' The memo and the full solve will start from the hold you took.'}</p>`;
    if (!told) { told = true; judged(el, pick.unsolved === best); }
    if (lesson) { q('[data-take]').hidden = q('[data-new]').hidden = true; q('[data-after]').hidden = false; }
    buttons.forEach(b => { const h = holds[b.dataset.h]; b.innerHTML = `<span class="alg">${esc(h.turn || 'none')}</span> ${h.unsolved}`; });
  };
  q('[data-new]').onclick = again;
  paint();
}

// ---------- the whole memo ----------
export async function mountMemo(el, { event, setup }, scrambled = null) {
  leaveClock();
  const live = alive(el), n = SIZE[event], turn = holdOf(event), again = () => mountMemo(el, { event, setup });
  el.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
  let scramble, memo;
  try {
    if (scrambled) { scramble = scrambled; memo = await api(`/api/${event}/memo?${new URLSearchParams({ scramble, turn })}`); } else ({ scramble, memo } = await deal(event, turn));
  } catch (e) { if (live()) fail(el, e, again); return; }
  if (!live()) return;
  const q = s => el.querySelector(s), frame = html => { el.innerHTML = `<div class="center">${scrambleHtml(event, setup, scramble, turn)}<div data-hold></div></div><div class="panel center recall">${html}</div>`; };
  const start = () => {
    frame(`<p>Corners, wings and centres. The clock starts when you do, and the picture stays until you hide it.</p><p class="row center"><button class="primary" data-start>Start memorising</button><button class="ghost" data-new>New scramble</button></p>`);
    if (n === 4) holdSelect(q('[data-hold]'), scramble, turn, v => { setHold(v); mountMemo(el, { event, setup }, scramble); });
    q('[data-start]').onclick = e => { e.target.blur(); look(); }; q('[data-new]').onclick = again;
  };
  const look = () => {
    let orbit = memo.order[0];
    frame(`<div class="rclock">0.00</div><div class="seg" data-show>${memo.order.map(o => `<button data-v="${o}">${ORBIT[o][1]}</button>`).join('')}</div>
      <div data-net></div><p class="muted">Do not write anything down. Solving order: ${memo.order.map(o => ORBIT[o][1].toLowerCase()).join(', ')}.</p><p><button class="primary" data-hide>I have it, hide the cube (Space)</button></p>`);
    const paint = () => {
      q('[data-net]').innerHTML = netHtml(memo.state, ringsOf(setup, n, orbit, [], true));
      el.querySelectorAll('[data-show] button').forEach(b => b.classList.toggle('on', b.dataset.v === orbit));
    };
    q('[data-show]').onclick = e => { const v = e.target.dataset.v; if (v) { orbit = v; e.target.blur(); paint(); } };
    paint();
    q('[data-hide]').onclick = clockFor(q('.rclock'), type);
  };
  const type = ms => {
    onViewKey(() => {});
    frame(`<p>Put the cube out of sight and write your memo. Leave a line empty if the orbit needs nothing.</p>${inputsHtml(memo.order)}<p class="row center"><button class="primary" data-check>Check</button></p><p class="bad" data-err></p>`);
    const check = async () => {
      const button = q('[data-check]'); if (button.disabled) return; button.disabled = true;
      const typed = readInputs(el);
      try {
        const r = await post(`/api/${event}/recall`, { scramble, turn, ...typed });
        if (live()) result(r, typed, ms);
      } catch (e) { if (live()) { button.disabled = false; q('[data-err]').textContent = e.message; } }
    };
    q('[data-check]').onclick = check; enterMoves(el, check);
  };
  const say = (o, v, typed) => {
    const name = ORBIT[o][1];
    if (v.correct) return `<p class="good">${name}: right.</p>`;
    const why = v.wrong !== null ? `letter ${v.wrong + 1}, ${typed.orbits[o][v.wrong]}, does not fit.` : v.state && v.state !== 'done' ? 'something is still unsolved.' : v.turned_ok === false ? 'the turned pieces are not right.' : 'the number of letters is odd.';
    return `<p class="bad">${name}: ${esc(why)}</p>`;
  };
  const result = (r, typed, ms) => {
    frame(`${memo.order.map(o => say(o, r.orbits[o], typed)).join('')}<p class="${r.all_correct ? 'good' : ''}">${r.all_correct ? 'The whole memo is right.' : 'Not all of it.'} You looked for ${seconds(ms)}.</p>
      <p class="row center"><button class="primary" data-new>New scramble</button><button data-show>One good memo</button></p><div data-more></div>`);
    q('[data-new]').onclick = again;
    q('[data-show]').onclick = () => { q('[data-more]').innerHTML = memoHtml(memo); fillMemo(q('[data-more]'), memo); };
  };
  start();
}

// ---------- recall after a pause ----------
const PAUSES = [0, 30, 60, 180];
export async function mountRecallLater(el, { event, setup, only = null, lesson = false }) {
  leaveClock();
  const live = alive(el), n = SIZE[event], turn = holdOf(event), again = () => mountRecallLater(el, { event, setup, only, lesson });
  const wanted = m => m.order.filter(o => m.orbits[o].letters.length && (!only || only.includes(o)));
  el.innerHTML = '<p class="muted center">Preparing letters…</p>';
  let scramble, memo;
  try { ({ scramble, memo } = await deal(event, turn, only ? m => wanted(m).length === only.length : null)); } catch (e) { if (live()) fail(el, e, again); return; }
  if (!live()) return;
  const q = s => el.querySelector(s), frame = html => { el.innerHTML = `<div class="panel center recall">${html}</div>`; };
  const saved = store.getItem('bbPause'), orbits = wanted(memo);
  let pause = PAUSES.map(String).includes(saved) ? +saved : 60;
  const start = () => {
    frame(`<p>Memorise the letters, wait, then write them down.</p><p><span class="muted">Pause</span> <span class="seg" data-pause>${PAUSES.map(p => `<button data-v="${p}" class="${p === pause ? 'on' : ''}">${p ? `${p} s` : 'None'}</button>`).join('')}</span></p><p><button class="primary" data-start>Show the letters</button></p>`);
    q('[data-pause]').onclick = e => { const v = e.target.dataset.v; if (v !== undefined) { pause = +v; store.setItem('bbPause', v); start(); } };
    q('[data-start]').onclick = e => { e.target.blur(); look(); };
  };
  const look = () => {
    frame(`<div class="rclock">0.00</div>${memoHtml(memo, orbits)}<p><button class="primary" data-hide>Hide the letters (Space)</button></p>`);
    fillMemo(el, memo);
    q('[data-hide]').onclick = clockFor(q('.rclock'), wait);
  };
  const wait = ms => {
    onViewKey(() => {});
    if (!pause) return type(ms);
    const end = Date.now() + pause * 1000;
    frame(`<p>Do something else. Do not repeat the letters.</p><div class="rclock" data-left>${pause}</div><p><button data-skip>Skip the pause</button></p>`);
    const tick = setInterval(() => {
      const left = Math.ceil((end - Date.now()) / 1000);
      if (!live() || !q('[data-left]')) return clearInterval(tick);
      if (left <= 0) { clearInterval(tick); type(ms); } else q('[data-left]').textContent = left;
    }, 250);
    q('[data-skip]').onclick = () => { clearInterval(tick); type(ms); };
  };
  const type = ms => {
    frame(`<p>What were they?</p>${inputsHtml(orbits, false)}<p class="row center"><button class="primary" data-check>Check</button></p><p class="bad" data-err></p>`);
    const check = async () => {
      const button = q('[data-check]'); if (button.disabled) return; button.disabled = true;
      const typed = readInputs(el).orbits;
      try {
        const r = await post(`/api/${event}/recall`, { scramble, turn, orbits: typed, memo: Object.fromEntries(orbits.map(o => [o, memo.orbits[o].letters.join('')])) });
        if (live()) result(r, ms);
      } catch (e) { if (live()) { button.disabled = false; q('[data-err]').textContent = e.message; } }
    };
    q('[data-check]').onclick = check; enterMoves(el, check);
  };
  const result = (r, ms) => {
    const all = orbits.flatMap(o => r.orbits[o].pairs), right = all.filter(p => p.status === 'right').length;
    const note = p => p.status === 'right' ? 'right' : p.got ? `you wrote ${p.got}` : 'gone';
    frame(`${orbits.map(o => `<p class="muted">${ORBIT[o][1]}</p><div class="rres">${r.orbits[o].pairs.map(p => `<div class="${p.status === 'right' ? '' : 'miss'}"><b>${esc(p.pair)}</b><small>${esc(note(p))}</small></div>`).join('')}</div>`).join('')}
      <p class="${r.all_correct ? 'good' : ''}">${r.all_correct ? 'Everything came back.' : `${right} of ${all.length} pairs came back.`} You memorised for ${seconds(ms)}.</p><p class="row center">${lesson ? '<button class="primary" data-next>Next</button>' : '<button class="primary" data-new>New letters</button><button data-same>Same letters again</button>'}</p>`);
    judged(el, r.all_correct);
    if (!lesson) { q('[data-new]').onclick = again; q('[data-same]').onclick = look; }
  };
  start();
}
