// The Square-1 exercises that the app can check: do a step of the solve any way you like.
import { judged } from './judged.js';
import { esc, api, failed, post, S } from './core.js';
import { dressed, say } from './schemes.js';
import { openSq } from './sq-lib.js';
import { SQ, paint, player, slicesWord, stateOf } from './sq-data.js';
import { choose, pick } from './event-drill.js';
import { apply, clean, shape, slices, solved, sqLayers, turn, undo } from './sq3d.js';
import { lastSlice, piece } from './sq-parity-count.js';

const KIND = { shape: 'cs', corners: 'co', edges: 'eo' };
export const TASKS = dressed('sq', { shape: ['Solve a shape', 'Make both layers square.', 'Then the layers are not both square.'],
  corners: ['Corners up', 'Bring the yellow corners to the top and the white ones to the bottom.', 'Then the corners are not all in their layer, or a layer is not square.'],
  edges: ['Edges up', 'The corners are done. Bring the yellow edges to the top and the white ones to the bottom.', 'Then the pieces are not all in their layer, or a layer is not square.'] });
export function renderTask(host, mode) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/sq/task?kind=${KIND[mode]}`); if (mine === n && gen === S.gen) step(host, mode, t, next); }
    catch (e) { if (mine === n && gen === S.gen) failed(host, e, next); }
  };
  return next();
}
function step(el, mode, t, next) {
  const gen = S.gen, c = SQ.by[t.case];
  el.innerHTML = `<div class="fsplit"><div><div data-flat></div><div data-cube></div></div><div><p>${TASKS[mode][1]}</p><p class="muted">Slices count, and turns of the layers do not. What comes later in a solve may stay open.</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves, such as 1,0 / 3,0"><button class="primary">Check</button></form>
    <p class="row"><button data-show>Show good ways</button><button data-open>Open the case</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'), best = Math.min(...t.ways.map(w => w.moves));
  player(el.querySelector('[data-flat]'), { setup: t.setup, bare: true, case: c }); player(el.querySelector('[data-cube]'), { setup: t.setup, alg: '', size: 200, bare: true, step: c.set }); input.focus({ preventScroll: true });
  const list = () => t.ways.map(w => `<div class="algrow"><div class="ralg"><span class="alg">${esc(w.alg)}</span></div><span class="meta">${slicesWord(w.moves)}</span><button class="sm" type="button" data-play="${esc(w.alg)}">Watch</button></div>`).join('');
  const watch = (alg, row) => { const host = el.querySelector('[data-film]') || document.createElement('div'); host.dataset.film = ''; host.ariaLive = 'off'; if (row) row.after(host); else out.append(host); player(host, { setup: t.setup, alg, size: 210, step: c.set }).play(); host.scrollIntoView({ block: 'nearest' }); };
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const text = input.value.trim();
    if (!text) { out.innerHTML = '<p class="muted">Write your moves first.</p>'; return; }
    try {
      const r = await post('/api/sq/task', { case: t.case, setup: t.setup, text }); if (gen !== S.gen || !el.isConnected) return;
      out.innerHTML = `<p>${r.ok ? `<b>${slicesWord(r.moves)}. That works.</b> ${r.moves <= best ? 'No way in the library is shorter.' : `The shortest way in the library has ${best}.`}` : TASKS[mode][2]}</p><p class="row"><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>${r.ok ? '<button type="button" class="sm" data-list>Show good ways</button>' : ''}</p>`;
      judged(el, r.ok);
      if (r.ok) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (err) { if (gen === S.gen) out.innerHTML = `<p>${esc(err.message)}</p>`; }
  };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); out.innerHTML = list(); };
  el.querySelector('[data-open]').onclick = () => { judged(el, false, true); openSq(c.id); }; el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) return watch(b.dataset.play, b.closest('.algrow')); if (e.target.closest('[data-list]')) out.innerHTML = list(); };
}

// ---- exercises of the lessons only, one question each (rounds of sq-course.js)
const QUARTERS = [0, 3, 6, -3], TWELVE = [...Array(12).keys()].map(i => i > 6 ? i - 12 : i);
const layers = (state, set, size = 150, which) => `<div class="row center"><span class="sqtwo">${sqLayers(state, { size, which, paint: set && paint(set) })}</span></div>`;
const even = () => Math.random() < .5;
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const corners = c => (shape(c).match(/c/g) || []).length;

/** One layer on its own: which shape is it? The others offered have as many corners, when there are enough of them. */
function nameQ() {
  const all = SQ.cases.filter(c => c.set === 'cs').flatMap(c => [['t', c.top, c], ['b', c.bottom, c]]).map(([key, name, c]) => ({ key, name, c, n: corners(stateOf(c)[key]) }));
  const names = [...new Set(all.map(x => x.name))], name = pick(names), x = pick(all.filter(a => a.name === name)), count = new Map(all.map(a => [a.name, a.n]));
  const others = shuffled(names.filter(n => n !== name)).sort((a, b) => (count.get(b) === x.n) - (count.get(a) === x.n)).slice(0, 3);
  const state = apply(stateOf(x.c), `${pick(TWELVE)},${pick(TWELVE)}`);
  return { ask: 'Which shape is this layer?', html: layers(state, 'cs', 170, x.key === 't' ? 'top' : 'bottom'), right: name, options: shuffled([name, ...others]),
    why: 'Count the corners, then go round and count the edges between one corner and the next.' };
}
/** A corner across the cut in front or at the back stops the slice. */
const blocked = l => [0, 6].some(i => piece(l[i]) === piece(l[(i + 11) % 12]));
const CUT = ['Yes, you can slice', 'No, only the top is in the way', 'No, only the bottom is in the way', 'No, both layers are in the way'];
function cutQ() {
  let state = solved();
  for (let k = 0, n = 2 + Math.floor(Math.random() * 4); k < n;) { const next = apply(state, `${pick(TWELVE)},${pick(TWELVE)}`); if (!blocked(next.t) && !blocked(next.b)) { state = turn(next, '/'); k++; } }
  const want = Math.floor(Math.random() * 4);                  // straight after a slice each layer can be left free or turned into the way
  const x = pick(TWELVE.filter(i => blocked(turn(state, `${i},0`).t) === !!(want % 2))), y = pick(TWELVE.filter(i => blocked(turn(state, `0,${i}`).b) === want > 1));
  return { ask: 'Can you slice from here? The top is on the left, the bottom on the right.', html: layers(turn(state, `${x},${y}`), 'cs'), right: CUT[want], options: CUT,
    why: 'Follow the cut through each layer. It has to run between two pieces in front and at the back.' };
}
const odd = p => p.reduce((n, x, i) => n + p.slice(0, i).filter(y => y > x).length, 0) % 2;
const WHY_ODD = { '00': 'On both layers the edges need an even number of trades, so there is no parity.', 11: 'On both layers the edges need an odd number of trades. Two odd make even, so there is no parity.',
  10: 'On top the edges need an odd number of trades and below an even number. That is parity.', '01': 'On top the edges need an even number of trades and below an odd number. That is parity.' };
/** Corners home on both layers, the edges mixed: is an odd number of trades left? */
function parityQ() {
  const home = [0, 3, 6, 9], mixed = () => { let p; do p = shuffled([0, 1, 2, 3]); while (odd(p) === 0 && p.every((x, i) => x === i)); return p; };
  const want = even() ? 1 : 0; let top, bottom;
  do [top, bottom] = [shuffled([0, 1, 2, 3]), mixed()]; while ((odd(top) ^ odd(bottom)) !== want);
  const state = solved(), place = (key, base, p) => p.forEach((from, i) => { state[key][home[i]] = base + home[from]; });
  place('t', 0, top); place('b', 12, bottom);
  return { ask: 'The corners are in their places once the layers are turned to fit. Do the edges end in parity?', html: layers(apply(state, `${pick(QUARTERS)},${pick(QUARTERS)}`), 'ep', 170),
    right: want ? 'Parity' : 'No parity', options: ['No parity', 'Parity'], why: WHY_ODD[`${odd(top)}${odd(bottom)}`] };
}
/** The middle turns over once with every slice. */
function middleQ() {
  const want = even(), algs = SQ.cases.flatMap(c => c.algs.map(a => a.alg)).filter(a => slices(a) % 2 === (want ? 1 : 0) && slices(a) > 2 && slices(a) < 9), alg = pick(algs);
  return { ask: 'The middle fits now. Is it turned over after this alg?', html: `<div class="scrline alg">${esc(alg)}</div>`, right: want ? 'Turned over' : 'It still fits', options: ['It still fits', 'Turned over'],
    why: 'Count the slices. After an odd number the middle is turned over, after an even number it fits again.' };
}
function lastSliceQ() {
  const { before, wrong } = lastSlice();
  return { ask: 'One slice makes both layers square. How many corners on top will be wrong after it?', html: layers(before, 'co', 170), right: String(wrong), options: ['0', '1', '2', '3', '4'],
    why: say('sq', 'Count the white corners on the left half of the top and on the right half of the bottom. Those are on top after the slice.') };
}
const ONE = { lastslice: lastSliceQ, name: nameQ, cut: cutQ, parity: parityQ, middle: middleQ };
/** 'short' is a shape of three slices or fewer, to solve your own way. The others are one question with buttons. */
export function renderDrill(host, kind) {
  const next = () => {
    if (kind === 'short') {
      const c = pick(SQ.cases.filter(x => x.set === 'cs' && x.algs[0].moves <= 3)), spin = `${pick(QUARTERS)},${pick(QUARTERS)}`;
      return step(host, 'shape', { case: c.id, setup: clean(`${c.setup} ${spin}`), ways: SQ.algs(c).filter(a => a.moves <= 4).map(a => ({ alg: clean(`${undo(spin)} ${a.turn || ''} ${a.alg}`), moves: a.moves })) }, next);
    }
    const q = ONE[kind]();
    host.innerHTML = `<p>${q.ask}</p>${q.html}<div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
    const out = host.querySelector('[data-out]');
    choose(host.querySelector('[data-ans]'), q.options.map(x => [x, x]), q.right, ok => {
      judged(host, ok);
      out.innerHTML = `<p><b>${ok ? 'Yes.' : 'Not quite.'}</b> ${esc(q.why)}</p><p class="row center"><button class="primary" data-next>Next</button></p>`;
      out.querySelector('[data-next]').onclick = next;
    }, () => out.querySelector('[data-next]')?.click());
  };
  return next();
}
