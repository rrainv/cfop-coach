// The FTO exercises that the app can check: build a block, any way you like.
import { judged } from './judged.js';
import { esc, api, post, S } from './core.js';
import { dressed, say } from './schemes.js';
import { FT, player } from './fto-data.js';
import { BLOCKS, PIECES, only } from './fto-rules.js';
import { apply, parse, solved, undo } from './fto3d.js';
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
      judged(el, r.ok);
      if (r.ok) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (err) { if (gen === S.gen) out.innerHTML = `<p>${esc(err.message)}</p>`; }
  };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); out.innerHTML = list(); };
  el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) return watch(b.dataset.play, b.closest('.algrow')); if (e.target.closest('[data-list]')) out.innerHTML = list(); };
}

// ---------- rounds of the lessons, judged here on the copy of the simulator ----------
const HOME = solved(), BOTTOM = ['cBL', 'cBR', 'cU', 'cF', 't1', 't2'];
const placed = (s, blocks) => blocks.every(b => BLOCKS[b].every(i => s[i] === HOME[i]));
/** Whether the yellow triangle sits beside the yellow sticker of the last bottom corner. */
export const yellowOn = s => { const corner = PIECES.find(p => p.length === 4 && p.map(i => s[i]).sort().join(' ') === 'BR D F R'), k = corner.find(i => s[i] === 'D'); return s[k + 6] === 'D'; };
const whole = a => [a.turn, a.alg, a.last].filter(Boolean).join(' ');            // an alg with its turns of U
const any = list => list[Math.floor(Math.random() * list.length)], set = (...ids) => FT.cases.filter(c => ids.includes(c.set));
/** what to do, make a position, is it right, what is wrong otherwise, the lesson */
export const OWN = dressed('fto', {
  green: { todo: 'White is whole and three green edges are in a ring. Make the green centre whole and keep the rest. Say which way the edges have to go before you type.', not: 'After that the centres and the two bottom triples are not all whole.',
    make: () => { const answer = any(["BL F BL'", "BL F' BL'"]), top = any(set('triple')); return { setup: `${top.setup} ${undo(answer)}`, answer }; }, ok: s => placed(s, BOTTOM) },
  onto: { todo: 'Get the yellow triangle onto the yellow side of the last bottom corner. The orange centre, the grey centre and the two bottom triples have to stay. The white centre may still be turned.', not: 'After that the yellow triangle is not on the corner, or something you built came apart.',
    make: () => { const c = any(set('join').filter(x => x.clue.includes('Its R triangle is on it'))); return { setup: c.setup, answer: whole(c.algs[0]), whole: true }; }, ok: s => placed(s, ['cBL', 'cBR', 'cF', 't1', 't2']) && yellowOn(s) },
  slot: { todo: 'Put the last bottom triple into the slot and keep everything below the top. The white centre has to be right again at the end.', not: 'After that the triple is not in the slot with everything else in place.',
    make: () => { const c = any([...set('insert'), ...set('join').filter(x => x.algs[0].moves <= 6)]); return { setup: c.setup, answer: whole(c.algs[0]) }; }, ok: s => placed(s, [...BOTTOM, 't3']) },
});
export async function renderOwn(el, kind) {
  const gen = S.gen; await FT.load(); if (gen !== S.gen) return;
  const task = OWN[kind], next = () => {
    const t = task.make(), at = apply(solved(), t.setup);
    el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>${task.todo}</p><p class="muted">Drag the puzzle to look around it.</p>
      <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves, such as R U R'"><button class="primary">Check</button></form>
      <p class="row"><button data-show>Show a short way</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
    const out = el.querySelector('[data-out]'), input = el.querySelector('input'), watch = alg => { const film = document.createElement('div'); film.dataset.film = ''; out.append(film); player(film, { setup: t.setup, alg, size: 210 }); };
    player(el.querySelector('[data-cube]'), { setup: t.setup, alg: '', size: 220, bare: true });
    el.querySelector('form').onsubmit = e => {
      e.preventDefault(); const words = input.value.trim().split(/\s+/).filter(Boolean);
      if (!words.length) { out.innerHTML = '<p class="muted">Write your moves first.</p>'; return; }
      if (words.some(w => parse(w).length !== 1)) { out.innerHTML = '<p>The app cannot read these moves. Use the faces U, F, R, L, B, D, BR and BL, with a prime for back.</p>'; return; }
      const ok = task.ok(apply(at, words.join(' ')));
      out.innerHTML = `<p>${ok ? '<b>That works.</b>' : task.not}</p>`; watch(words.join(' ')); judged(el, ok);
    };
    el.querySelector('[data-show]').onclick = () => { judged(el, false, true); out.innerHTML = `<p>${t.whole ? 'This way joins it and puts the triple in as well.' : 'One way.'} <span class="alg">${esc(t.answer)}</span></p>`; watch(t.answer); };
    el.querySelector('[data-next]').onclick = next;
  };
  next();
}
