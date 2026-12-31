// Exercises for the 4x4 to 7x7 that the app can check: finish centres, join edge pieces, and see whether a parity is there.
import { judged } from './judged.js';
import { esc, api, post, S } from './core.js';
import { BIG } from './big-data.js';
import { LIB } from './big-lib.js';
import { PAINT, apply, mountBig, netOf, netPic, solved } from './big3d.js';
import { movesWord } from './event-data.js';
import { choose } from './event-drill.js';

const WHOLE = { 10: 'Two edges are left.', 11: 'One edge is left.', 12: 'All edges are whole.' };

const WORD = { W: 'white', Y: 'yellow', G: 'green', B: 'blue', R: 'red', O: 'orange' };
const TASKS = {
  first: ['First centre', 'Finish one centre. Every colour counts, and it may end up on any side.', "Your moves, such as Rw U' Fw"],
  two: ['Two centres', 'Finish two centres that lie across from each other, such as white and yellow.', 'Your moves for both centres'],
  edge: ['Join edges', 'The centres are finished. Join at least one more edge piece to its partner, and leave the centres finished.', "Your moves, such as Uw' R U R' Uw"],
  last: ['Last four edges', 'The centres and eight edges are finished. Bring the other four down to two, and leave the centres finished. Outer turns in between are fine.', "Your moves, such as Uw' R U R' Uw"],
  parity: ['Parity or not', 'The cube looks like a 3x3 now. Can it be solved like one, or is there a parity?'] };
const KINDS = { four: ['first', 'two', 'edge', 'parity'], five: ['first', 'two', 'edge', 'last'], six: ['first', 'edge', 'last', 'parity'], seven: ['first', 'edge', 'last'] };
export const tasksOf = event => KINDS[event].map(k => [k, ...TASKS[k]]);

export function renderTask(host, event, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/${event}/task?kind=${kind}`); if (mine === n && gen === S.gen) (kind === 'parity' ? parity : find)(host, event, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}

function find(el, event, t, next) {
  const gen = S.gen, { n } = BIG[event], last = t.kind === 'last', edges = last || t.kind === 'edge', paint = edges ? PAINT.edges : PAINT.centres, can = edges || n === 4, state = paint(apply(solved(n), t.setup, n));
  el.innerHTML = `<div class="fsplit"><div class="fpair"><div class="bnet">${netPic(netOf(state), 250)}</div><div data-cube></div></div><div><p>${TASKS[t.kind][1]}</p>${t.done ? `<p class="muted">You go on after ${movesWord(t.done)}.</p>` : ''}
    <details class="bigscr"><summary class="muted">Scramble for your own cube (${t.scramble.trim().split(/\s+/).length} moves)</summary><div class="scrline alg">${esc(t.scramble)}</div><p class="muted">${edges ? 'From a solved cube with yellow on top and green in front.' : 'Scramble with white on top and green in front, then turn the cube upside down with z2.'}</p></details>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(TASKS[t.kind][2])}"><button class="primary">Check</button></form>
    <p class="row">${can ? '<button data-show>Show short ways</button>' : ''}<button data-next>Next</button></p><p class="muted">${t.done ? '' : 'Yellow on top, green in front. '}Drag the cube to look around it.</p></div></div><div data-out aria-live="polite"></div>`;
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'), cube = (host, alg = '', o = {}) => mountBig(host, n, { setup: t.setup, alg, size: 200, bare: !alg, paint, ...o });
  cube(el.querySelector('[data-cube]')); input.focus({ preventScroll: true });
  const words = b => [movesWord(b.moves), b.colour && WORD[b.colour], b.more && `${b.more} more joined`, b.rounds && `${b.rounds} ${b.rounds === 1 ? 'round' : 'rounds'}`].filter(Boolean).join(', ');
  const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg) || 'nothing to do'}</span><div class="muted same">${words(b)}</div></div>${b.alg ? `<button class="sm" type="button" data-play="${esc(b.alg)}">Watch</button>` : ''}</div>`).join('') || '<p>There is no short way here. Turn an outer side first, and look again.</p>';
  const ends = steps => steps.map((s, i) => `<div class="algrow"><div class="ralg">${steps.length > 1 ? `<p>${i ? 'Then the outer pieces.' : n === 6 ? 'First the inner pieces, two of each edge.' : 'First the three middle pieces of each edge.'}</p>` : ''}<span class="alg">${esc(`${s.turn} ${s.alg}`.trim())}</span>
    <div class="muted same">${s.turn ? `${esc(s.turn)} brings the edges into place. ` : ''}The case is ${esc(s.name)} of the ${s.from === 'four' ? '4x4' : '5x5'}${/\d\w*w/.test(s.alg) && n > 5 ? ', with thicker layers' : ''}.</div></div><button class="sm" type="button" data-play="${esc(`${s.turn} ${s.alg}`.trim())}" data-from="${esc(s.setup)}">Watch</button></div>`).join('') || '<p>No way was found.</p>';
  /** Adds something below the answer, which stays. */
  const more = async (button, ask, show) => {
    const mine = sent; button.disabled = true; let html;
    try { html = show(await post(`/api/${event}/task`, { kind: t.kind, setup: t.setup, ...ask })); button.remove(); } catch (e) { html = `<p>${esc(e.message)}</p>`; button.disabled = false; }
    if (mine === sent && gen === S.gen && out.isConnected) out.insertAdjacentHTML('beforeend', html);
  };
  let sent = 0;
  const send = async text => {
    if (last && !text) out.innerHTML = '<p class="muted">Looking for short ways. This takes a few seconds.</p>';
    const show = el.querySelector('[data-show]'); if (last && !text) show.disabled = true;
    const mine = ++sent, late = () => mine !== sent || gen !== S.gen || !out.isConnected;
    try {
      const r = await post(`/api/${event}/task`, { kind: t.kind, setup: t.setup, text }); if (late()) return; const short = r.best?.[0]?.moves;
      out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>${r.go ? ' <button type="button" class="sm" data-on>Go on from here</button>' : ''}`
        : `<p><b>${movesWord(r.moves + (t.done || 0))}. That works.</b> ${last ? WHOLE[r.whole] : edges ? `${r.more} more joined.` : `The ${WORD[r.colour]} centre is done.`}${short && !edges ? r.moves <= short ? ' There is no shorter way.' : ` A short way has ${short}.` : ''}</p><p class="row"><button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>${can ? '<button type="button" class="sm" data-list>Show short ways</button>' : ''}${last && r.whole < 12 ? ' <button type="button" class="sm" data-end>How to finish</button>' : ''}</p>`;
      out.querySelector('[data-on]')?.addEventListener('click', () => find(el, event, { ...t, setup: `${t.setup} ${r.text}`, scramble: `${t.scramble} ${r.text}`, done: (t.done || 0) + r.moves }, next));
      out.querySelector('[data-list]')?.addEventListener('click', e => { if (last) return more(e.target, { text: '' }, x => list(x.best)); e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
      out.querySelector('[data-end]')?.addEventListener('click', e => more(e.target, { text, finish: true }, x => ends(x.steps)));
      if (text && !r.go) judged(el, r.ok);                          // a good step on the way is neither right nor wrong
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { if (!late()) out.innerHTML = `<p>${esc(e.message)}</p>`; }
    finally { if (last && !text) show.disabled = false; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]')?.addEventListener('click', () => { judged(el, false, true); send(''); }); el.querySelector('[data-next]').onclick = next;
  out.onclick = e => {
    const b = e.target.closest('[data-play]'); if (!b) return;
    const film = el.querySelector('[data-film]') || document.createElement('div'); film.dataset.film = ''; film.ariaLive = 'off';
    (b.closest('.algrow') || out.lastElementChild).after(film); cube(film, b.dataset.play, { size: 220, bare: false, ...(b.dataset.from ? { setup: b.dataset.from } : {}) }).play(); film.scrollIntoView({ block: 'nearest' });
  };
}

function parity(el, event, t, next) {
  const { n, D } = BIG[event], oll = t.stage === 'oll', paint = oll ? PAINT.yellow : PAINT.all;
  el.innerHTML = `<p>${TASKS.parity[1]}</p><p class="muted">${oll ? 'First the top: count the edges that show yellow upwards.' : 'The top is yellow. Look at the sides.'}</p><div data-cube></div><div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
  const view = mountBig(el.querySelector('[data-cube]'), n, { setup: t.setup, alg: '', size: 230, bare: true, paint });
  choose(el.querySelector('[data-ans]'), [['no', 'Like a 3x3'], ['yes', 'There is a parity']], t.answer, async ok => { judged(el, ok);
    await D.load(); const c = t.case && D.by[t.case], here = D.by[oll ? 'oll-front' : t.case] || D.by['pll-opposite-edges'];
    const why = oll ? `${t.up === 1 ? 'One edge shows' : `${['No', 'One', 'Two', 'Three', 'Four'][t.up]} edges show`} yellow upwards. ${t.up % 2 ? 'On a 3x3 that number is always even, so one edge is flipped.' : 'An even number is what a 3x3 has, so there is no parity.'}`
      : t.answer === 'yes' ? `No PLL of the 3x3 looks like this.${c ? ` The case is ${c.name}.` : ' Two edges have to change places, and after that it is a normal PLL.'}` : `This is the PLL ${t.name}.`;
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes. ' : 'Not this time. '}</b>${esc(why)}</p><p class="row center"><button class="ghost" data-behind>See the back</button>${t.answer === 'yes' ? '<button data-open>Open the parity</button>' : ''}<button class="primary" data-next>Next</button></p>`;
    let back = false; el.querySelector('[data-behind]').onclick = e => { back = !back; view.look(back); e.currentTarget.textContent = back ? 'See the front' : 'See the back'; };
    el.querySelector('[data-open]')?.addEventListener('click', () => LIB[event].open(here.id)); el.querySelector('[data-next]').onclick = next;
  }, next);
}
