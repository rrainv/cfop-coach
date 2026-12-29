// Exercises the app can check: put a pair in with one hand, with any moves or with two sides only.
import { esc, api, post, S } from './core.js';
import { movesWord } from './event-data.js';
import { OH, handNow, player, sideOf } from './oh-data.js';
import { openOh } from './oh-lib.js';

export const TASKS = { pair: ['Solve a pair', () => 'Put the last pair in. Write the moves you would do with one hand.'], two: ['Two sides only', () => `Put the last pair in and turn only ${sideOf()} and U.`] };
export function renderTask(el, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; el.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/oh/task?kind=${kind}&hand=${handNow()}`); if (mine === n && gen === S.gen) show(t); }
    catch (e) { if (mine === n && gen === S.gen) el.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  function show(t) {
    el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>${TASKS[kind][1]()}</p><p class="muted">The slot is at the front ${t.hand === 'left' ? 'right' : 'left'}. Drag the cube to look around it.</p>
      <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${t.hand === 'left' ? "Your moves, such as U R U' R'" : "Your moves, such as U' L' U L"}"><button class="primary">Check</button></form>
      <p class="row"><button data-show>Show good ways</button><button data-open>Open the case</button><button data-next>Next</button></p>
      <details class="bigscr"><summary class="muted">On your own cube</summary><div class="scrline alg">${esc(t.setup)}</div><p class="muted">From a solved cube with yellow on top and green in front.</p></details></div></div><div data-out aria-live="polite"></div>`;
    const out = el.querySelector('[data-out]'), input = el.querySelector('input'), cube = (host, alg, o) => player(host, { setup: t.setup, alg, size: 210, step: 'f2l', ...o });
    cube(el.querySelector('[data-cube]'), '', { bare: true }); input.focus({ preventScroll: true });
    const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg)}</span><div class="muted same">${movesWord(b.moves)}</div></div><button class="sm" type="button" data-play="${esc(b.alg)}">Watch</button></div>`).join('');
    let sent = 0;
    const send = async text => {
      const mine = ++sent, late = () => mine !== sent || gen !== S.gen || !out.isConnected;
      try {
        const r = await post('/api/oh/task', { kind, hand: t.hand, case: t.case, text }); if (late()) return; const top = r.best[0];
        const judged = r.cost <= top.cost ? 'By our count, no way in the library is easier for one hand.' : `By our count, an easier way for one hand is ${top.alg}.`;
        out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>`
          : `<p><b>${movesWord(r.moves)}. That works.</b> ${esc(judged)}</p><p class="row"><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button><button type="button" class="sm" data-list>Show good ways</button></p>`;
        out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
        if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
      } catch (e) { if (!late()) out.innerHTML = `<p>${esc(e.message)}</p>`; }
    };
    el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
    el.querySelector('[data-show]').onclick = () => send(''); el.querySelector('[data-next]').onclick = next; el.querySelector('[data-open]').onclick = () => openOh(t.case);
    out.onclick = e => {
      const b = e.target.closest('[data-play]'); if (!b) return;
      const film = el.querySelector('[data-film]') || document.createElement('div'); film.dataset.film = ''; film.ariaLive = 'off';
      (b.closest('.algrow') || out.lastElementChild).after(film); cube(film, b.dataset.play, { size: 220 }).play(); film.scrollIntoView({ block: 'nearest' });
    };
  }
  return OH.load().then(next);
}
