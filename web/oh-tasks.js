// Exercises the app can check: put a pair in with one hand, with any moves or with two sides only.
import { judged } from './judged.js';
import { apply, faceOf, solved } from './cube3d.js';
import { undo } from './oh-text.js';
import { esc, api, failed, post, S } from './core.js';
import { movesWord } from './event-data.js';
import { OH, handNow, player, sideOf } from './oh-data.js';
import { openOh } from './oh-lib.js';

export const TASKS = { pair: ['Solve a pair', () => 'Put the last pair in. Write the moves you would do with one hand.'], two: ['Two sides only', () => `Put the last pair in and turn only ${sideOf()} and U.`],
  cross: ['Find a cross', () => 'White is at the bottom. Write a cross your hand can turn easily. You may turn the whole cube first, that costs nothing.'] };
export function renderTask(el, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; el.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/oh/task?kind=${kind}&hand=${handNow()}`); if (mine === n && gen === S.gen) show(t); }
    catch (e) { if (mine === n && gen === S.gen) failed(el, e, next); }
  };
  function show(t) {
    el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>${TASKS[kind][1]()}</p><p class="muted">${t.kind === 'cross' ? 'Scramble your own cube, or drag this one to look around it.' : `The slot is at the front ${t.hand === 'left' ? 'right' : 'left'}. Drag the cube to look around it.`}</p>
      <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${t.hand === 'left' ? "Your moves, such as U R U' R'" : "Your moves, such as U' L' U L"}"><button class="primary">Check</button></form>
      <p class="row"><button data-show>Show good ways</button>${t.case ? '<button data-open>Open the case</button>' : ''}<button data-next>Next</button></p>
      <details class="bigscr"${t.kind === 'cross' ? ' open' : ''}><summary class="muted">On your own cube</summary><div class="scrline alg">${esc(t.setup)}</div><p class="muted">From a solved cube with yellow on top and green in front.</p></details></div></div><div data-out aria-live="polite"></div>`;
    const out = el.querySelector('[data-out]'), input = el.querySelector('input'), cube = (host, alg, o) => player(host, { setup: t.setup, alg, size: 210, step: t.kind === 'cross' ? 'cross' : 'f2l', ...o });
    cube(el.querySelector('[data-cube]'), '', { bare: true }); input.focus({ preventScroll: true });
    const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg)}</span><div class="muted same">${movesWord(b.moves)}</div></div><button class="sm" type="button" data-play="${esc(b.alg)}">Watch</button></div>`).join('');
    let sent = 0;
    const send = async text => {
      const mine = ++sent, late = () => mine !== sent || gen !== S.gen || !out.isConnected;
      try {
        const r = await post('/api/oh/task', { kind, hand: t.hand, case: t.case, setup: t.setup, text }); if (late()) return; const top = r.best[0];
        const verdict = r.cost <= top.cost ? t.kind === 'cross' ? 'By our count, we found no cross that is easier for one hand.' : 'By our count, no way in the library is easier for one hand.' : `By our count, an easier way for one hand is ${top.alg}.`;
        out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>`
          : `<p><b>${movesWord(r.moves)}. That works.</b> ${esc(verdict)}</p><p class="row"><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button><button type="button" class="sm" data-list>Show good ways</button></p>`;
        out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
        if (text) judged(el, r.ok);
        if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
      } catch (e) { if (!late()) out.innerHTML = `<p>${esc(e.message)}</p>`; }
    };
    el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
    el.querySelector('[data-show]').onclick = () => { judged(el, false, true); send(''); }; el.querySelector('[data-next]').onclick = next; if (t.case) el.querySelector('[data-open]').onclick = () => { judged(el, false, true); openOh(t.case); };
    out.onclick = e => {
      const b = e.target.closest('[data-play]'); if (!b) return;
      const film = el.querySelector('[data-film]') || document.createElement('div'); film.dataset.film = ''; film.ariaLive = 'off';
      (b.closest('.algrow') || out.lastElementChild).after(film); cube(film, b.dataset.play, { size: 220 }).play(); film.scrollIntoView({ block: 'nearest' });
    };
  }
  return OH.load().then(next);
}

// ---------- the slot that is not in front: a round of the lesson about turning the cube, judged here ----------
const ROT = ['y', 'y2', "y'"];
const at = (all, p, n) => all.find(s => String(s[0]) === String(p) && String(s[1]) === String(n));
/** Every piece without yellow is beside the centre of its colour, however the cube is turned. */
export const lowDone = all => {
  const centre = n => faceOf(all, n).find(s => String(s[0]) === String(n))[2];
  return all.every(s => all.some(o => String(o[0]) === String(s[0]) && o[2] === 'Y') || s[2] === centre(s[1]));
};
/** The slot that is open: [x, z] of its place. */
export const openSlot = all => [[1, 1], [1, -1], [-1, -1], [-1, 1]].find(([x, z]) => [[[x, 0, z], [x, 0, 0]], [[x, 0, z], [0, 0, z]], [[x, -1, z], [0, -1, 0]], [[x, -1, z], [x, 0, 0]], [[x, -1, z], [0, 0, z]]]
  .some(([p, n]) => at(all, p, n)[2] !== faceOf(all, n).find(s => String(s[0]) === String(n))[2]));
export const slotName = ([x, z]) => `${z > 0 ? 'front' : 'back'} ${x > 0 ? 'right' : 'left'}`;
/** The moves as typed, or null when the app cannot read them. */
export const typed = text => { const words = text.replace(/[’]/g, "'").trim().split(/\s+/).filter(Boolean); return words.length && words.every(w => /^([RLUDFBrludfbMESxyz])w?(2'|2|'|3)?$/.test(w)) ? words.join(' ') : null; };
export async function renderSlot(el) {
  const gen = S.gen; await OH.load(); if (gen !== S.gen) return;
  const next = () => {
    const hand = handNow(), easy = sideOf(hand), palm = hand === 'left' ? 'L' : 'R', only = c => OH.algs(c).find(a => a.alg.split(' ').every(m => m[0] === easy || m[0] === 'U'));
    const list = OH.cases.filter(c => c.set === 'f2l' && only(c)), c = list[Math.floor(Math.random() * list.length)], rots = ROT.filter(r => r !== (hand === 'left' ? 'y' : "y'")), rot = rots[Math.floor(Math.random() * rots.length)];          // the one left out ends at the other good place
    const setup = `${rot} ${c.setup} ${undo(rot)}`, start = apply(solved(), setup), where = slotName(openSlot(start)), answer = [rot, only(c).turn, only(c).alg].filter(Boolean).join(' ');
    el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>The open slot is not at your best place. Turn the whole cube so that it comes there, and put the pair in.</p>
      <p class="muted">The open slot is at the ${where}. Yellow stays on top. Drag the cube to look around it.</p>
      <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${hand === 'left' ? "Your moves, such as y U R U' R'" : "Your moves, such as y U' L' U L"}"><button class="primary">Check</button></form>
      <p class="row"><button data-show>Show good ways</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
    const out = el.querySelector('[data-out]'), input = el.querySelector('input'), watch = alg => { const film = document.createElement('div'); out.append(film); player(film, { setup, alg, size: 210, step: 'f2l' }); };
    player(el.querySelector('[data-cube]'), { setup, alg: '', size: 210, step: 'f2l', bare: true });
    el.querySelector('form').onsubmit = e => {
      e.preventDefault(); const moves = typed(input.value);
      if (!moves) { out.innerHTML = '<p class="muted">Write your moves in cube notation, such as y R U R\'.</p>'; return; }
      const turns = moves.split(' ').some(m => m[0] === palm || m[0] === palm.toLowerCase()), ok = !turns && lowDone(apply(start, moves));
      out.innerHTML = `<p>${ok ? '<b>That works.</b>' : turns ? 'That turns the side under your palm. Turn the whole cube instead.' : 'The first two layers are not finished after that.'}</p>`; watch(moves); judged(el, ok);
    };
    el.querySelector('[data-show]').onclick = () => { judged(el, false, true); out.innerHTML = `<p><span class="alg">${esc(answer)}</span></p>`; watch(answer); };
    el.querySelector('[data-next]').onclick = next;
  };
  next();
}
