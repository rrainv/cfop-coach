// Roux exercises that the app can check: the two blocks and the three parts of the last six edges.
import { judged } from './judged.js';
import { $, esc, api, failed, post, S } from './core.js';
import { mountPlayer } from './cube3d.js';
import { store } from './store.js';
import { movesWord } from './event-data.js';
import { apply, solved } from './cube3d.js';
import { choose } from './event-drill.js';

export const TASKS = {
  fb: ['First block', 'Build a 1x2x3 block on the left, at the bottom.'],
  sb: ['Second block', 'The first block is in. Build the one on the right with R, r, U and M.'],
  eo: ['Turn the edges', 'Get a white or yellow centre on top and turn all six edges so that they show white or yellow up or down. Use M and U.'],
  lr: ['Left and right edges', 'The edges are turned well. Put the two edges of the left and right sides in place, so the corners sit over the blocks and the sides are complete. Use M and U.'],
  l4: ['Last four edges', 'Solve the cube. Use M and U.'] };
// Rounds of lessons only, not tabs of the Practice page: count the bad edges, finish the arrow, and a block that is also short.
const OVER = 3, AS = { short: 'fb', arrow: 'eo' };
const any = list => list[Math.floor(Math.random() * list.length)];
const badAt = (stickers, pos) => !'YW'.includes(stickers.find(s => String(s[0]) === pos && s[1][1])[2]);
/** The bad edges on top and underneath after `setup`, with a white or yellow centre on top. */
export function badCount(setup) {
  const s = apply(solved(), setup);
  return [['0,1,1', '0,1,-1', '-1,1,0', '1,1,0'], ['0,-1,1', '0,-1,-1']].map(list => list.filter(p => badAt(s, p)).length);
}
/** A scramble of the last six edges with a white or yellow centre on top, so that the edges can be counted at once. */
export const countable = setup => {
  if (!badAt(apply(solved(), setup), '0,1,0')) return setup;
  const t = setup.split(' '), one = { M: 'M2', M2: "M'", "M'": '' }[t.at(-1)];      // a last turn of the slice and this one are written as one
  return one === undefined ? `${setup} M` : [...t.slice(0, -1), one].filter(Boolean).join(' ');
};
/** The arrow, one of the two ends, with the top turned and the edges mixed in ways that turn none of them over. */
export function arrowSetup() {
  const mixed = any(['', 'U2', 'M2 U2', 'U2 M2 U2', 'M2 U2 M2 U2']);                    // never the same layer twice in a row
  return `${mixed} ${any(["M U' M", "M' U' M'"])} ${any(['', 'U', 'U2', "U'"])}`.trim();
}
const PAIRS = [[0, 0], [2, 0], [4, 0], [1, 1], [3, 1], [0, 2], [2, 2], [4, 2]];

function count(el, setup, next) {
  const s = countable(setup), [top, under] = badCount(s);
  el.innerHTML = `<p>Do these moves on a solved cube, yellow on top and green in front, or drag the cube on the screen. How many edges are bad on top, and how many underneath?</p><div class="scrline alg">${esc(s)}</div><div data-cube></div><p class="muted">Drag the cube to look around it.</p><div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
  mountPlayer(el.querySelector('[data-cube]'), { setup: s, alg: '', size: 210, bare: true });
  choose(el.querySelector('[data-ans]'), PAIRS.map(([a, b]) => [`${a}-${b}`, `${a} on top, ${b} underneath`]), `${top}-${under}`, ok => {
    judged(el, ok);
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes.' : 'Not quite.'}</b> ${top} on top, ${under} underneath.</p><p class="row center"><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-next]').onclick = next;
  }, next);
}

const START = { sb: 'The first block is on the left already.', eo: 'Blocks and corners are done.', lr: 'Blocks and corners are done, and the edges are turned.', l4: 'Only the middle slice is left.' };

export function renderTask(host, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    if (kind === 'arrow') return show(host, { kind: AS[kind], setup: arrowSetup(), arrow: true }, next);
    try {
      const t = await api(`/api/roux/task?kind=${kind === 'count' ? 'eo' : AS[kind] || kind}`); if (mine !== n || gen !== S.gen) return;
      kind === 'count' ? count(host, t.setup, next) : show(host, { ...t, short: kind === 'short' }, next);
    }
    catch (e) { if (mine === n && gen === S.gen) failed(host, e, next); }
  };
  return next();
}

function show(el, t, next) {
  const gen = S.gen, fb = t.kind === 'fb'; let neutral = store.getItem('rouxNeutral') === '1';
  el.innerHTML = `<p>${t.arrow ? 'This is an arrow. Get a white or yellow centre on top, turn the top until it lies the way the lesson says, and finish it.' : t.short ? 'Build a 1x2x3 block on the left, at the bottom, in no more than three moves over the shortest the app finds.' : TASKS[t.kind][1]}</p>${fb ? `<div class="seg wrapseg" data-colours><button data-n="0">Red left, white below</button><button data-n="1">Any colour</button></div><p class="muted">Write turns of the whole cube (x, y, z) too. They count no moves.</p>` : `<p class="muted">${START[t.kind]} Do these moves on a solved cube, yellow on top and green in front.</p>`}
    <div class="scrline alg">${esc(t.setup)}</div><div data-cube></div><p class="muted">Drag the cube to look around it.</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves"><button class="primary">Check</button></form>
    <div data-out aria-live="polite"></div><p class="row center"><button data-show>Show the shortest way</button><button data-next>Next</button></p>`;
  const cube = (alg = '', hold = '') => mountPlayer(el.querySelector('[data-cube]'), { setup: `${t.setup} ${hold}`.trim(), alg, size: 200, bare: !alg, left: fb });
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'); cube(); input.focus({ preventScroll: true });
  const colours = () => el.querySelectorAll('[data-n]').forEach(b => b.classList.toggle('on', (b.dataset.n === '1') === neutral));
  if (fb) colours();
  const row = b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg) || 'nothing to do'}</span><div class="muted same">${[movesWord(b.moves), b.left && neutral ? `${b.left} left, ${b.bottom} below` : '', b.hold && neutral ? `first turn the cube: ${b.hold}` : ''].filter(Boolean).map(esc).join(', ')}</div></div>${b.alg ? `<button class="sm" type="button" data-play="${esc(b.alg)}" data-hold="${esc(b.hold || '')}">Watch</button>` : ''}</div>`;
  let token = 0;
  const send = async text => {
    const mine = ++token; out.innerHTML = '<p class="muted">Looking</p>';
    try {
      const r = await post('/api/roux/task', { kind: t.kind, setup: t.setup, text, neutral }); if (gen !== S.gen || mine !== token || !el.isConnected) return;
      const short = r.best?.[0]?.moves;
      if (!text) { out.innerHTML = r.best.length ? `<p class="muted">${r.best.length > 1 ? 'All of these are equally short. ' : ''}${fb || t.kind === 'sb' ? 'The shortest the app found.' : 'No shorter way exists.'}</p>${row(r.best[0])}${r.best.length > 1 ? `<details><summary>Other ways as short</summary>${r.best.slice(1).map(row).join('')}</details>` : ''}` : `<p>${esc(r.why)}</p>`; return; }
      const long = t.short && r.ok && short !== undefined && r.moves > short + OVER;
      out.innerHTML = !r.ok ? `<p>${esc(r.why)}</p>` : `<p><b>${movesWord(r.moves)}. That works.</b> ${short === undefined ? esc(r.why) : r.moves <= short ? 'There is no shorter way among those the app found.' : `The shortest way the app found has ${short}.`}</p>${r.note ? `<p class="muted">${esc(r.note)}</p>` : ''}${long ? '<p>The block is built, but that is more than three moves over the shortest. Look for another square.</p>' : ''}<button type="button" class="sm" data-list>Show the shortest way</button>`;
      out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', r.best.map(row).join('')); });
      judged(el, r.ok && !long);
      if (r.ok && !long) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { if (mine === token) out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); send(''); }; el.querySelector('[data-next]').onclick = next;
  el.querySelector('[data-colours]')?.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; neutral = b.dataset.n === '1'; store.setItem('rouxNeutral', neutral ? '1' : ''); colours(); token++; out.innerHTML = ''; });
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) { cube(b.dataset.play, b.dataset.hold).play(); el.querySelector('[data-cube]').scrollIntoView({ block: 'nearest' }); } };
}
