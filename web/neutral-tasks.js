// Exercises of the course in colour neutrality, which the app checks (pipeline/neutral.py).
import { judged } from './judged.js';
import { esc, api, failed, post, S } from './core.js';
import { store } from './store.js';
import { mountPlayer } from './cube3d.js';
import { movesWord } from './event-data.js';
import { choose } from './event-drill.js';
import { netSvg } from './tools.js';

const NAME = { white: 'White', yellow: 'Yellow', green: 'Green', blue: 'Blue', red: 'Red', orange: 'Orange' };
const LETTER = { white: 'W', yellow: 'Y', green: 'G', blue: 'B', red: 'R', orange: 'O' };
export const mine = () => store.getItem('crossColours') || 'white,yellow';
/** An unfolded cube with the front and the right side named. */
export const netPicture = net => netSvg(net, 240, { F4: { text: 'F' }, R4: { text: 'R' } });
const NEXT = '<p class="row center"><button class="primary" data-next>Next</button></p>';
const swatch = c => `<i class="swatch" style="background:var(--c-${LETTER[c]})"></i>${NAME[c]}`;

export function renderNeutral(host, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const at = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/neutral/task?kind=${kind}&colours=${mine()}`); if (at === n && gen === S.gen) ({ around, compare }[kind] || typed)(host, t, next); }
    catch (e) { if (at === n && gen === S.gen) failed(host, e, next); }
  };
  return next();
}

function question(el, { ask, picture, answers, right, after, next }) {
  el.innerHTML = `<p>${ask}</p>${picture ? `<div class="midcube ncnet">${picture}</div>` : ''}<div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
  choose(el.querySelector('[data-ans]'), answers.map(c => [c, c]), right, ok => {
    judged(el, ok); const out = el.querySelector('[data-out]'); out.innerHTML = `<p><b>${ok ? 'Yes.' : 'Not quite.'}</b></p>${after}${NEXT}`;
    out.querySelector('[data-next]').onclick = next;
  }, next, swatch);
}
// colour names stand in elements of their own, so that each sentence is one whole text for the translation
const ASKS = { right: 'Which colour is on the right?', left: 'Which colour is on the left?', opposite: 'Which colour is opposite this one?' };
const holding = t => `<span class="muted">At the bottom:</span> <b>${NAME[t.cross]}</b> <span class="muted">In front:</span> <b>${NAME[t.front]}</b>`;
const around = (el, t, next) => question(el, { next, ask: `<span>${ASKS[t.ask]}</span>${t.ask === 'opposite' ? ` <b>${NAME[t.of]}</b>` : ''}</p><p>${holding(t)}`, right: t.answer, answers: t.choices, after: `<div class="midcube ncnet">${netPicture(t.net)}</div>` });
const way = w => `<div class="algrow"><div class="ralg"><b>${NAME[w.colour]}</b> <span class="muted">${movesWord(w.length)}</span> <span class="muted">${esc(w.hold)}.</span><div class="alg">${esc(w.solutions[0]) || '(already solved)'}</div></div></div>`;
const compare = (el, t, next) => question(el, { next, ask: '<span>Which of these two crosses is shorter?</span></p><p class="muted">Yellow is on top, green in front.',
  picture: netPicture(t.net), right: t.answer, answers: t.both.map(b => b.colour), after: t.both.map(way).join('') });

// ---- write moves, and the app checks them
function typed(el, t, next) {
  const gen = S.gen, letter = LETTER[t.colour], start = `${t.setup} ${t.turn}`.trim();
  // only the centres and the four edges of the cross keep their colours
  const look = stickers => {
    const pieces = {}; for (const [p, , c] of stickers) (pieces[p] ||= []).push(c);
    return stickers.map(s => { const cs = pieces[s[0]]; return cs.length === 1 || cs.length === 2 && cs.includes(letter) ? s : [s[0], s[1], 'X']; });
  };
  el.innerHTML = `<div class="fsplit"><div><div data-cube></div><p class="ncfr"><span class="muted">F, in front:</span> <b>${NAME[t.front]}</b> <span class="muted">R, on the right:</span> <b>${NAME[t.right]}</b></p></div><div>
      <p>Solve the ${esc(t.colour)} cross at the bottom.</p><p class="muted">Scramble with yellow on top and green in front, then turn the whole cube with <span class="alg">${esc(t.turn)}</span>. Write your moves as you hold it then.</p>
      <div class="scrline alg">${esc(t.setup)}</div>
      <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves, such as F2 D R"><button class="primary">Check</button></form>
      <p class="row"><button data-show>Show short ways</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'), cube = (box, alg, o) => mountPlayer(box, { setup: start, alg, size: 230, paint: look, ...o });
  cube(el.querySelector('[data-cube]'), '', { bare: true }); input.focus({ preventScroll: true });
  const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b)}</span></div><button class="sm" type="button" data-play="${esc(b)}">Watch</button></div>`).join('');
  let sent = 0;
  const send = async text => {
    const at = ++sent;
    try {
      const r = await post('/api/neutral/task', { kind: t.kind, colour: t.colour, setup: t.setup, text }); if (at !== sent || gen !== S.gen || !el.isConnected) return;
      const watch = `<button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>`;
      out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>The cross is not finished. Every edge has to match the centre beside it.</p><p class="row">${watch}</p>`
        : `<p><b>${movesWord(r.moves)}. That works.</b> ${r.moves <= r.short ? 'There is no shorter way here.' : `The shortest way has ${r.short}.`}</p><p class="row">${watch}</p>`;
      if (text) judged(el, r.ok);
    } catch (e) { if (at === sent) out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); send(''); }; el.querySelector('[data-next]').onclick = next;
  out.onclick = e => {
    const b = e.target.closest('[data-play]'); if (!b) return;
    const film = el.querySelector('[data-film]') || document.createElement('div'); film.dataset.film = ''; film.ariaLive = 'off';
    (b.closest('.algrow') || out.lastElementChild).after(film); cube(film, b.dataset.play, { size: 220 }).play(); film.scrollIntoView({ block: 'nearest' });
  };
}
