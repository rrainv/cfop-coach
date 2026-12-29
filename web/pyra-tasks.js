// Pyraminx exercises that the app can check: a V, a layer or a top on a scramble, where the last edge goes, and the last turn.
import { $, esc, api, post, S } from './core.js';
import { openPyra } from './pyra-lib.js';
import { SP, algHtml, player } from './pyra-data.js';
import { movesWord } from './event-data.js';
import { choose, pick } from './event-drill.js';
import { pyraNet } from './pyra3d.js';
import { renderInspect } from './inspect-short.js';

const COLOUR = { green: 'Green', red: 'Red', blue: 'Blue', yellow: 'Yellow', G: 'Green', R: 'Red', B: 'Blue', Y: 'Yellow' };
export const TASKS = {
  v: ['Find a V', 'Make a V: a layer with all three corners and two of its edges. Any colour counts.'],
  layer: ['A whole layer', 'Finish one layer, with all three corners and all three edges. Any colour counts.'],
  top: ['A top', 'Put the three edges around one corner. The other corners may be turned.'],
  next: ['Where it goes', 'Do this V in your head. Where does the last edge of the layer end up?'],
  turn: ['Last turn', 'Which turn of the top is left after the alg? Say it before you start.'],
  inspect: ['Inspection', 'Plan the start and see which case follows, before the first turn.'] };

export function renderTask(host, kind) {
  if (kind === 'inspect') return renderInspect(host, 'pyra');
  const gen = S.gen; let n = 0, last = null;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    let more = '';
    if (kind === 'turn') {
      const all = SP.cases.filter(c => ['l3e', 'l4e'].includes(c.set)), mineKnown = all.filter(c => SP.known(c.id)), list = mineKnown.length > 3 ? mineKnown : all;
      last = pick(list.filter(c => c !== last)); more = `&case=${last.id}&alg=${encodeURIComponent(SP.active(last).alg)}`;
    }
    try { const t = await api(`/api/pyra/task?kind=${kind}${more}`); if (mine === n && gen === S.gen) ({ next: follow, turn }[kind] || find)(host, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}
const show = (el, setup, size = 180) => player(el.querySelector('[data-cube]'), { setup, alg: '', size, bare: true });
/** Opens below the way that was clicked, or below the answer. */
const watch = (el, setup, alg, row) => { const host = el.querySelector('[data-film]') || document.createElement('div'); host.dataset.film = ''; host.ariaLive = 'off'; if (row) row.after(host); else el.append(host); player(host, { setup, alg, size: 210 }).play(); host.scrollIntoView({ block: 'nearest' }); };
const pics = t => `<div class="fpair"><div class="bnet">${pyraNet(t.net, 180)}</div><div data-cube></div></div>`;

// ---- write moves, and the app checks them
function find(el, t, next) {
  const gen = S.gen;
  el.innerHTML = `<div class="fsplit">${pics(t)}<div><p>${TASKS[t.kind][1]}</p><div class="scrline alg">${esc(t.scramble)}</div><p class="muted">Yellow at the bottom, green in front. The tips are left out here.</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves"><button class="primary">Check</button></form>
    <p class="row"><button data-show>Show short ways</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'); show(el, t.scramble); input.focus({ preventScroll: true });
  const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg) || 'nothing to do'}</span><div class="muted same">${movesWord(b.moves)}, ${t.kind === 'top' ? `across from ${COLOUR[b.colour].toLowerCase()}` : COLOUR[b.colour].toLowerCase()}</div></div>${b.alg ? `<button class="sm" type="button" data-play="${esc(b.alg)}">Watch</button>` : ''}</div>`).join('');
  const send = async text => {
    try {
      const r = await post('/api/pyra/task', { kind: t.kind, scramble: t.scramble, text }); if (gen !== S.gen || !el.isConnected) return; const short = r.best?.[0]?.moves;
      out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p>` : `<p><b>${movesWord(r.moves)}. That works.</b> ${r.moves <= short ? 'There is no shorter way.' : `The shortest way has ${short}.`}</p><button type="button" class="sm" data-list>Show short ways</button>`;
      out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => send(''); el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) watch(el, t.scramble, b.dataset.play, b.closest('.algrow')); };
}

// ---- the last edge of the layer during a V
const GOES = [['top', 'To the top'], ['done', 'Into its place, right'], ['flipped', 'Into its place, flipped']], SAYS = { top: 'It ends up at the top.', done: 'It ends up in its place, the right way round.', flipped: 'It ends up in its place, the wrong way round.' };
function follow(el, t, next) {
  const c = SP.by[t.case];
  el.innerHTML = `<div class="fsplit">${pics(t)}<div><p>${TASKS.next[1]}</p><div class="scrline alg">${esc(t.scramble)}</div>
    <p>${COLOUR[t.colour]} V: <span class="alg">${esc(t.alg)}</span></p><p class="muted">Follow the ${esc(t.edge)} edge.</p><div class="twoans" data-ans></div></div></div><div data-out aria-live="polite"></div>`;
  show(el, t.scramble);
  choose(el.querySelector('[data-ans]'), GOES, t.answer, ok => {
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes. ' : ''}${SAYS[t.answer]}</b>${c ? ` The case is ${esc(c.name)}.` : ''}</p><p class="row center">${c ? '<button class="ghost" data-open>Open the case</button>' : ''}<button data-watch>Watch the V</button><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-watch]').onclick = () => watch(el, t.scramble, t.alg);
    el.querySelector('[data-open]')?.addEventListener('click', () => openPyra(c.id)); el.querySelector('[data-next]').onclick = next;
  }, next);
}

// ---- the turn that is left after an alg
const OFF = { '': 'The top corner fits before you start.', U: 'Before you start, the top corner is one turn past its place.', "U'": 'Before you start, the top corner is one turn short of its place.' };
const SUM = { '': 'the alg brings the top back to where it was', U: 'the alg turns it one step on', "U'": 'the alg turns it one step back' };
function turn(el, t, next) {
  const c = SP.by[t.case];
  el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>${TASKS.turn[1]}</p><p class="muted">${esc(c.name)}, held so that the alg starts right away</p><div class="bigalg">${algHtml({ alg: t.alg })}</div><div class="twoans" data-ans></div></div></div><div data-out aria-live="polite"></div>`;
  show(el, t.setup, 230);
  choose(el.querySelector('[data-ans]'), [['', 'None'], ['U', 'U'], ["U'", "U'"]], t.last, ok => {
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes, ' : 'It is '}${t.last || 'no turn'}.</b> ${OFF[t.off]} Counting its U turns, ${SUM[t.sum]}.</p><p class="row center"><button class="ghost" data-open>Open the case</button><button data-watch>Watch</button><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-watch]').onclick = () => watch(el, t.setup, `${t.alg} ${t.last}`.trim());
    el.querySelector('[data-open]').onclick = () => openPyra(c.id); el.querySelector('[data-next]').onclick = next;
  }, next);
}
