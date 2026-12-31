// The Megaminx exercises that the app can check: put a pair in, any way you like. The other one, the star, is in mega-star.js.
import { judged } from './judged.js';
import { esc, api, post, S } from './core.js';
import { openMega } from './mega-lib.js';
import { MG, player } from './mega-data.js';
import { movesWord } from './event-data.js';
import { renderStar } from './mega-star.js';

export const TASKS = { star: ['Plan the star'], pair: ['Solve a pair', 'Put the last pair in. Everything below the top has to be solved afterwards.'] };
export function renderTask(host, mode) {
  if (mode === 'star') return renderStar(host);
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api('/api/mega/task'); if (mine === n && gen === S.gen) pair(host, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}
function pair(el, t, next) {
  const gen = S.gen, c = MG.by[t.case];
  el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>${TASKS.pair[1]}</p><p class="muted">The slot is below the front and the right side. Drag the puzzle to look around it.</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves, such as U R U' R'"><button class="primary">Check</button></form>
    <p class="row"><button data-show>Show good ways</button><button data-open>Open the case</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'), best = Math.min(...t.ways.map(w => w.moves));
  player(el.querySelector('[data-cube]'), { setup: t.setup, alg: '', size: 200, bare: true, step: 'pair' }); input.focus({ preventScroll: true });
  const list = () => t.ways.map(w => `<div class="algrow"><div class="ralg"><span class="alg">${esc(w.alg)}</span></div><span class="meta">${movesWord(w.moves)}</span><button class="sm" type="button" data-play="${esc(w.alg)}">Watch</button></div>`).join('');
  const watch = (alg, row) => { const host = el.querySelector('[data-film]') || document.createElement('div'); host.dataset.film = ''; host.ariaLive = 'off'; if (row) row.after(host); else out.append(host); player(host, { setup: t.setup, alg, size: 210, step: 'pair' }).play(); host.scrollIntoView({ block: 'nearest' }); };
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const text = input.value.trim();
    if (!text) { out.innerHTML = '<p class="muted">Write your moves first.</p>'; return; }
    try {
      const r = await post('/api/mega/task', { case: t.case, setup: t.setup, text }); if (gen !== S.gen || !el.isConnected) return;
      out.innerHTML = `<p>${r.ok ? `<b>${movesWord(r.moves)}. That works.</b> ${r.moves <= best ? 'No way in the library is shorter.' : `The shortest way in the library has ${best}.`}` : 'After that, not everything below the top is solved.'}</p><p class="row"><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>${r.ok ? '<button type="button" class="sm" data-list>Show good ways</button>' : ''}</p>`;
      judged(el, r.ok);
      if (r.ok) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (err) { if (gen === S.gen) out.innerHTML = `<p>${esc(err.message)}</p>`; }
  };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); out.innerHTML = list(); };
  el.querySelector('[data-open]').onclick = () => { judged(el, false, true); openMega(c.id); }; el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) return watch(b.dataset.play, b.closest('.algrow')); if (e.target.closest('[data-list]')) out.innerHTML = list(); };
}
