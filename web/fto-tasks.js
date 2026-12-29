// The FTO exercises that the app can check: build a block, any way you like.
import { esc, api, post, S } from './core.js';
import { dressed, say } from './schemes.js';
import { player } from './fto-data.js';
import { only } from './fto-rules.js';
import { movesWord } from './event-data.js';

// name, what to do, what is wrong otherwise, the blocks that keep their colours, the lesson
export const TASKS = dressed('fto', {
  centre: ['First centre', 'Build the orange centre: three edges and three triangles, each edge the right way round.', 'After that the orange centre is not whole.', ['cBL'], 'first-centre'],
  triple: ['One triple', 'The orange centre is done. Build the bottom left triple so that it agrees with the centre.', 'After that the orange centre and the triple are not both in place beside each other.', ['cBL', 't1'], 'first-triples'],
  finish: ['Finish a centre', 'The orange centre and two bottom triples are done. Finish the grey centre and keep the rest.', 'After that the two centres and the two triples are not all whole together.', ['cBL', 't1', 't2', 'cBR'], 'centres'] });
export function renderTask(host, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment. The first one takes a few seconds.</p>';
    try { const t = await api(`/api/fto/task?kind=${kind}`); if (mine === n && gen === S.gen) task(host, kind, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}
function task(el, kind, t, next) {
  const gen = S.gen, [, todo, not, blocks, lesson] = TASKS[kind], dim = only(blocks), view = kind === 'finish' ? 'right' : true;
  el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>${todo}</p><p class="muted">The ${view === 'right' ? say('fto', 'grey face is at the back on the right') : 'orange face is at the back on the left'}. Pieces that do not count are dimmed. Drag the puzzle to look around it.</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves, such as R U R'"><button class="primary">Check</button></form>
    <p class="row"><button data-show>Show a short way</button><button data-go="lesson:${lesson}">Lesson</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'), best = Math.min(...t.ways.map(w => w.moves));
  player(el.querySelector('[data-cube]'), { setup: t.scramble, alg: '', size: 220, bare: true, paint: dim, back: view }); input.focus({ preventScroll: true });
  const list = () => t.ways.map(w => `<div class="algrow"><div class="ralg"><span class="alg">${esc(w.alg)}</span></div><span class="meta">${movesWord(w.moves)}</span><button class="sm" type="button" data-play="${esc(w.alg)}">Watch</button></div>`).join('');
  const watch = (alg, row) => { const host = el.querySelector('[data-film]') || document.createElement('div'); host.dataset.film = ''; host.ariaLive = 'off'; if (row) row.after(host); else out.append(host); player(host, { setup: t.scramble, alg, size: 210, paint: dim, back: view }).play(); host.scrollIntoView({ block: 'nearest' }); };
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const text = input.value.trim();
    if (!text) { out.innerHTML = '<p class="muted">Write your moves first.</p>'; return; }
    try {
      const r = await post('/api/fto/task', { kind, scramble: t.scramble, text }); if (gen !== S.gen || !el.isConnected) return;
      out.innerHTML = `<p>${r.ok ? `<b>${movesWord(r.moves)}. That works.</b> The app's way has ${best}.` : not}</p><p class="row"><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>${r.ok ? '<button type="button" class="sm" data-list>Show a short way</button>' : ''}</p>`;
      if (r.ok) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (err) { if (gen === S.gen) out.innerHTML = `<p>${esc(err.message)}</p>`; }
  };
  el.querySelector('[data-show]').onclick = () => { out.innerHTML = list(); };
  el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) return watch(b.dataset.play, b.closest('.algrow')); if (e.target.closest('[data-list]')) out.innerHTML = list(); };
}
