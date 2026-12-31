// Skewb exercises that the app can check: a first layer on a scramble, and which corners a layer leaves.
import { judged } from './judged.js';
import { esc, api, post, S } from './core.js';
import { openSkewb } from './skewb-lib.js';
import { SK, CORNERS, player } from './skewb-data.js';
import { movesWord } from './event-data.js';
import { choose, pick } from './event-drill.js';
import { apply, fromWca, mountSkewb, only, skewbNet, solved, SIDES, WCA } from './skewb3d.js';

export const WORD = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
export const TASKS = {
  layer: ['Find a layer', 'Finish one side, with its centre and all four corners. Any colour counts, and it may end up on any side.'],
  next: ['What comes after', 'Do this layer in your head. How do the other four corners lie after it?'] };
const HOLD = 'White on top, green in front. The scramble has the letters of the WCA, everything else those of the algs.';

/** `over`: how many moves more than the shortest way still count. Without it any way counts. */
export function renderTask(host, kind, { over = Infinity } = {}) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/skewb/task?kind=${kind}`); if (mine === n && gen === S.gen) (kind === 'next' ? follow : find)(host, { ...t, over }, next); }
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
      out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p>` : `<p><b>${movesWord(r.moves)}. That works.</b> ${r.moves <= short ? 'There is no shorter way.' : `The shortest way has ${short}.${r.moves > short + (t.over ?? Infinity) ? ' That is too long for this lesson. Look for a shorter one.' : ''}`}</p><button type="button" class="sm" data-list>Show short ways</button>`;
      out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
      if (text) judged(el, r.ok && (!(short >= 0) || r.moves <= short + (t.over ?? Infinity)));
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); send(''); }; el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) watch(el, t, b.dataset.play, b.closest('.algrow')); };
}

const SAYS = { pi: 'The corners are a Pi.', peanut: 'The corners are a Peanut.', done: 'The corners are right already.' };
function follow(el, t, next) {
  const c = SK.by[t.case];
  el.innerHTML = split(t, `<p>${WORD[t.colour]} layer: <span class="alg">${esc(t.alg)}</span></p><div class="twoans" data-ans></div>`);
  show(el, t);
  choose(el.querySelector('[data-ans]'), CORNERS, t.answer, ok => { judged(el, ok);
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes. ' : ''}${SAYS[t.answer]}</b>${c ? ` With the centres, the case is ${esc(c.name)}.` : ''}</p><p class="row center">${c ? '<button class="ghost" data-open>Open the case</button>' : ''}<button data-watch>Watch the layer</button><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-watch]').onclick = () => watch(el, t, t.alg);
    el.querySelector('[data-open]')?.addEventListener('click', () => openSkewb(c.id)); el.querySelector('[data-next]').onclick = next;
  }, next);
}

// ---- tasks of the lessons only: they are not tabs on the Practice page
const nextRow = '<p class="row center"><button class="primary" data-next>Next</button></p>';
const picture = (el, net) => mountSkewb(el.querySelector('[data-cube]'), { net, setup: '', alg: '', size: 220, bare: true });
/** A question with one answer about a Skewb, with its picture. */
function question(host, { net, ask, more = '', choices, right, why, again }) {
  host.innerHTML = `<div class="fsplit"><div><div data-cube></div>${more}</div><div><p>${ask}</p><div class="twoans" data-ans></div></div></div><div data-out aria-live="polite"></div>`;
  picture(host, net);
  choose(host.querySelector('[data-ans]'), choices, right, ok => { judged(host, ok);
    host.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes. ' : 'Not quite. '}</b>${why}</p>${nextRow}`; host.querySelector('[data-next]').onclick = again;
  }, again);
}
const AT = { R: 'the lower corner at the back right', U: 'the upper corner at the back left', L: 'the lower corner at the front left', B: 'the lower corner at the back left' };
export function lettersTask(host) {
  const letter = pick([...'RULB']), mark = pick(['', "'"]);
  question(host, { net: solved(), ask: `The scramble says <span class="alg">${letter}${mark}</span>. Which turn is that in the letters of the algs?`, more: '<p class="muted">White on top, green in front.</p>',
    choices: Object.values(WCA).map(x => [`${x}${mark}`, `${x}${mark}`]), right: `${WCA[letter]}${mark}`, why: `In a scramble, ${letter} is ${AT[letter]}.`, again: () => lettersTask(host) });
}

/** The layer is behind, the last side in front: two yellow stickers next to each other must go to the left. */
export function turnFirstTask(host) {
  const holds = ['', 'z', "z'", 'z2'], from = apply(solved(), `z2 x' H ${pick(holds)}`);
  const fine = net => SIDES.every(f => new Set([0, 1, 3, 4].map(i => net[f][i])).size === 1);
  const right = holds.find(h => fine(apply(from, `${h} S`))), net = only(from, p => p.length === 3);
  question(host, { net, ask: 'The white layer is behind. How do you turn the whole puzzle before you do S?', more: skewbNet(net, 180),
    choices: [['', 'Not at all'], ['z', 'With z'], ["z'", "With z'"], ['z2', 'With z2']], right, why: 'The two yellow stickers that are next to each other go to the left.', again: () => turnFirstTask(host) });
}

/** Where each centre belongs: the lower corners of a side have its colour, the top has the one that is left. */
const homeOf = net => { const side = Object.fromEntries([...'FRBL'].map(f => [net[f][3], f])); return f => side[net[f][2]] || 'U'; };
const NAMES = { U: 'top', F: 'front', R: 'right', B: 'back', L: 'left' };
const centreCase = () => { const c = pick(SK.cases.filter(x => x.set === 'centres')); return { c, net: apply(c.net, pick(['', 'y', "y'", 'y2'])) }; };
export function homeTask(host) {
  const { net } = centreCase(), goes = homeOf(net), wrong = [...'FUR'].filter(f => goes(f) !== f), at = pick(wrong.length ? wrong : [...'FUR']);
  question(host, { net, ask: `All corners are right. Where does the ${NAMES[at]} centre belong?`, choices: [['F', 'In front'], ['U', 'On top'], ['R', 'On the right'], ['B', 'At the back'], ['L', 'On the left']], right: goes(at),
    why: 'A centre belongs to the side whose corners have its colour.', again: () => homeTask(host) });
}

const KINDS = { 3: 'Three go round', 4: 'Two pairs trade places', 5: 'All five move' };
export function kindTask(host) {
  const { c, net } = centreCase(), goes = homeOf(net), moved = [...'UFRBL'].filter(f => goes(f) !== f).length;
  question(host, { net, ask: 'All corners are right. Look at the three centres. Which kind of case is it?', choices: Object.entries(KINDS), right: String(moved),
    why: `It is ${esc(c.name)}: ${KINDS[moved].toLowerCase()}.`, again: () => kindTask(host) });
}

export function cornerKindTask(host) {
  const want = pick(['pi', 'peanut', 'done']), c = want === 'done' ? pick(SK.cases.filter(x => x.set === 'centres')) : SK.cases.find(x => x.id === `corners-${want}`);
  const net = only(apply(c.net, pick(['', 'y', "y'", 'y2'])), p => p.length === 3);
  question(host, { net, ask: 'The white layer is at the bottom. Look at the yellow of the upper corners. What are they?', more: skewbNet(net, 180), choices: CORNERS, right: want,
    why: 'Two yellow corners on top, across from each other, are a Peanut. None at all is a Pi.', again: () => cornerKindTask(host) });
}
