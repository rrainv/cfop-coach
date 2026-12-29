// Roux exercises that the app can check: the two blocks and the three parts of the last six edges.
import { $, esc, api, post, S } from './core.js';
import { mountPlayer } from './cube3d.js';
import { store } from './store.js';
import { movesWord } from './event-data.js';

export const TASKS = {
  fb: ['First block', 'Build a 1x2x3 block on the left, at the bottom.'],
  sb: ['Second block', 'The first block is in. Build the one on the right with R, r, U and M.'],
  eo: ['Turn the edges', 'Get a white or yellow centre on top and turn all six edges so that they show white or yellow up or down. Use M and U.'],
  lr: ['Left and right edges', 'The edges are turned well. Put the two edges of the left and right sides in place, so the corners sit over the blocks and the sides are complete. Use M and U.'],
  l4: ['Last four edges', 'Solve the cube. Use M and U.'] };
const START = { sb: 'The first block is on the left already.', eo: 'Blocks and corners are done.', lr: 'Blocks and corners are done, and the edges are turned.', l4: 'Only the middle slice is left.' };

export function renderTask(host, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/roux/task?kind=${kind}`); if (mine === n && gen === S.gen) show(host, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}

function show(el, t, next) {
  const gen = S.gen, fb = t.kind === 'fb'; let neutral = store.getItem('rouxNeutral') === '1';
  el.innerHTML = `<p>${TASKS[t.kind][1]}</p>${fb ? `<div class="seg wrapseg" data-colours><button data-n="0">Red left, white below</button><button data-n="1">Any colour</button></div><p class="muted">Write turns of the whole cube (x, y, z) too. They count no moves.</p>` : `<p class="muted">${START[t.kind]} Do these moves on a solved cube, yellow on top and green in front.</p>`}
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
      out.innerHTML = !r.ok ? `<p>${esc(r.why)}</p>` : `<p><b>${movesWord(r.moves)}. That works.</b> ${short === undefined ? esc(r.why) : r.moves <= short ? 'There is no shorter way among those the app found.' : `The shortest way the app found has ${short}.`}</p>${r.note ? `<p class="muted">${esc(r.note)}</p>` : ''}<button type="button" class="sm" data-list>Show the shortest way</button>`;
      out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', r.best.map(row).join('')); });
      if (r.ok) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { if (mine === token) out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => send(''); el.querySelector('[data-next]').onclick = next;
  el.querySelector('[data-colours]')?.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; neutral = b.dataset.n === '1'; store.setItem('rouxNeutral', neutral ? '1' : ''); colours(); token++; out.innerHTML = ''; });
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) { cube(b.dataset.play, b.dataset.hold).play(); el.querySelector('[data-cube]').scrollIntoView({ block: 'nearest' }); } };
}
