// Skewb exercises that the app can check: a first layer on a scramble, and which corners a layer leaves.
import { esc, api, post, S } from './core.js';
import { openSkewb } from './skewb-lib.js';
import { SK, CORNERS, player } from './skewb-data.js';
import { movesWord } from './event-data.js';
import { choose } from './event-drill.js';
import { fromWca, skewbNet } from './skewb3d.js';

export const WORD = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
export const TASKS = {
  layer: ['Find a layer', 'Finish one side, with its centre and all four corners. Any colour counts, and it may end up on any side.'],
  next: ['What comes after', 'Do this layer in your head. How do the other four corners lie after it?'] };
const HOLD = 'White on top, green in front. The scramble has the letters of the WCA, everything else those of the algs.';

export function renderTask(host, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/skewb/task?kind=${kind}`); if (mine === n && gen === S.gen) (kind === 'next' ? follow : find)(host, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}
const show = (el, t) => player(el.querySelector('[data-cube]'), { setup: fromWca(t.scramble), alg: '', size: 180, bare: true });
/** Opens below the way that was clicked, or below the answer. */
const watch = (el, t, alg, row) => { const host = el.querySelector('[data-film]') || document.createElement('div'); host.dataset.film = ''; host.ariaLive = 'off'; if (row) row.after(host); else el.append(host); player(host, { setup: fromWca(t.scramble), alg, size: 210 }).play(); host.scrollIntoView({ block: 'nearest' }); };
const split = (t, work) => `<div class="fsplit"><div class="fpair"><div class="bnet">${skewbNet(t.net, 180)}</div><div data-cube></div></div><div><p>${TASKS[t.kind][1]}</p><div class="scrline alg">${esc(t.scramble)}</div><p class="muted">${HOLD}</p>${work}</div></div>
  <div data-out aria-live="polite"></div>`;

function find(el, t, next) {
  const gen = S.gen;
  el.innerHTML = split(t, `<form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves, such as r' B r"><button class="primary">Check</button></form>
    <p class="row"><button data-show>Show short ways</button><button data-next>Next</button></p>`);
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'); show(el, t); input.focus({ preventScroll: true });
  const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg) || 'nothing to do'}</span><div class="muted same">${movesWord(b.moves)}, ${WORD[b.colour].toLowerCase()}</div></div>${b.alg ? `<button class="sm" type="button" data-play="${esc(b.alg)}">Watch</button>` : ''}</div>`).join('');
  const send = async text => {
    try {
      const r = await post('/api/skewb/task', { kind: t.kind, scramble: t.scramble, text }); if (gen !== S.gen || !el.isConnected) return; const short = r.best?.[0]?.moves;
      out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p>` : `<p><b>${movesWord(r.moves)}. That works.</b> ${r.moves <= short ? 'There is no shorter way.' : `The shortest way has ${short}.`}</p><button type="button" class="sm" data-list>Show short ways</button>`;
      out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => send(''); el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) watch(el, t, b.dataset.play, b.closest('.algrow')); };
}

const SAYS = { pi: 'The corners are a Pi.', peanut: 'The corners are a Peanut.', done: 'The corners are right already.' };
function follow(el, t, next) {
  const c = SK.by[t.case];
  el.innerHTML = split(t, `<p>${WORD[t.colour]} layer: <span class="alg">${esc(t.alg)}</span></p><div class="twoans" data-ans></div>`);
  show(el, t);
  choose(el.querySelector('[data-ans]'), CORNERS, t.answer, ok => {
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes. ' : ''}${SAYS[t.answer]}</b>${c ? ` With the centres, the case is ${esc(c.name)}.` : ''}</p><p class="row center">${c ? '<button class="ghost" data-open>Open the case</button>' : ''}<button data-watch>Watch the layer</button><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-watch]').onclick = () => watch(el, t, t.alg);
    el.querySelector('[data-open]')?.addEventListener('click', () => openSkewb(c.id)); el.querySelector('[data-next]').onclick = next;
  }, next);
}
