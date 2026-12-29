// The Square-1 exercises that the app can check: do a step of the solve any way you like.
import { esc, api, post, S } from './core.js';
import { dressed } from './schemes.js';
import { openSq } from './sq-lib.js';
import { SQ, player, slicesWord } from './sq-data.js';

const KIND = { shape: 'cs', corners: 'co', edges: 'eo' };
export const TASKS = dressed('sq', { shape: ['Solve a shape', 'Make both layers square.', 'Then the layers are not both square.'],
  corners: ['Corners up', 'Bring the yellow corners to the top and the white ones to the bottom.', 'Then the corners are not all in their layer, or a layer is not square.'],
  edges: ['Edges up', 'The corners are done. Bring the yellow edges to the top and the white ones to the bottom.', 'Then the pieces are not all in their layer, or a layer is not square.'] });
export function renderTask(host, mode) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/sq/task?kind=${KIND[mode]}`); if (mine === n && gen === S.gen) step(host, mode, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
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
      if (r.ok) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (err) { if (gen === S.gen) out.innerHTML = `<p>${esc(err.message)}</p>`; }
  };
  el.querySelector('[data-show]').onclick = () => { out.innerHTML = list(); };
  el.querySelector('[data-open]').onclick = () => openSq(c.id); el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) return watch(b.dataset.play, b.closest('.algrow')); if (e.target.closest('[data-list]')) out.innerHTML = list(); };
}
