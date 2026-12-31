// Pyraminx exercises that the app can check: a V, a layer or a top on a scramble, where the last edge goes, and the last turn.
import { judged } from './judged.js';
import { $, esc, api, post, S } from './core.js';
import { openPyra } from './pyra-lib.js';
import { SP, algHtml, player } from './pyra-data.js';
import { movesWord } from './event-data.js';
import { choose, pick } from './event-drill.js';
import { apply, mountPyra, parse, pyraNet, solved, SIDES } from './pyra3d.js';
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
      if (text) judged(el, r.ok);
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); send(''); }; el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) watch(el, t.scramble, b.dataset.play, b.closest('.algrow')); };
}

// ---- the last edge of the layer during a V
const GOES = [['top', 'To the top'], ['done', 'Into its place, right'], ['flipped', 'Into its place, flipped']], SAYS = { top: 'It ends up at the top.', done: 'It ends up in its place, the right way round.', flipped: 'It ends up in its place, the wrong way round.' };
function follow(el, t, next) {
  const c = SP.by[t.case];
  el.innerHTML = `<div class="fsplit">${pics(t)}<div><p>${TASKS.next[1]}</p><div class="scrline alg">${esc(t.scramble)}</div>
    <p>${COLOUR[t.colour]} V: <span class="alg">${esc(t.alg)}</span></p><p class="muted">Follow the ${esc(t.edge)} edge.</p><div class="twoans" data-ans></div></div></div><div data-out aria-live="polite"></div>`;
  show(el, t.scramble);
  choose(el.querySelector('[data-ans]'), GOES, t.answer, ok => { judged(el, ok);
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
  choose(el.querySelector('[data-ans]'), [['', 'None'], ['U', 'U'], ["U'", "U'"]], t.last, ok => { judged(el, ok);
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes, ' : 'It is '}${t.last || 'no turn'}.</b> ${OFF[t.off]} Counting its U turns, ${SUM[t.sum]}.</p><p class="row center"><button class="ghost" data-open>Open the case</button><button data-watch>Watch</button><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-watch]').onclick = () => watch(el, t.setup, `${t.alg} ${t.last}`.trim());
    el.querySelector('[data-open]').onclick = () => openPyra(c.id); el.querySelector('[data-next]').onclick = next;
  }, next);
}

// ---- tasks of the lessons only: they are not tabs on the Practice page
const oneFace = net => SIDES.some(f => new Set([2, 5, 7].map(i => net[f][i])).size === 1);
const TURNS = ['U', 'L', 'R', 'B'];
/** The shortest turns that put the three corners of one side right. */
function cornerWay(net) {
  let best = null;
  const go = (state, at, path) => {
    if (oneFace(state) && (!best || path.length < best.length)) best = path;
    if (at < 4) for (const m of ['', TURNS[at], `${TURNS[at]}'`]) go(m ? apply(state, m) : state, at + 1, m ? [...path, m] : path);
  };
  go(net, 0, []);
  return best.join(' ');
}
export async function cornersTask(host) {
  const gen = S.gen; host.innerHTML = '<p class="muted">One moment</p>';
  let scramble, net;
  try {
    do { scramble = (await api('/api/scramble?event=pyra')).scramble.split(' ').filter(m => m[0] === m[0].toUpperCase()).join(' '); net = apply(solved(), scramble); if (gen !== S.gen) return; } while (oneFace(net));
  } catch (e) { if (gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; return; }
  const next = () => cornersTask(host);
  host.innerHTML = `<div class="fsplit">${pics({ net })}<div><p>Turn three corners so that one side has its three corners in one colour.</p><div class="scrline alg">${esc(scramble)}</div><p class="muted">Yellow at the bottom, green in front. The tips are left out here.</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves"><button class="primary">Check</button></form>
    <p class="row"><button data-show>Show a short way</button><button data-next>Next</button></p></div></div><div data-out aria-live="polite"></div>`;
  const out = host.querySelector('[data-out]'), input = host.querySelector('input'); show(host, scramble); input.focus?.({ preventScroll: true });
  host.querySelector('form').onsubmit = e => {
    e.preventDefault(); const text = input.value.trim().replace(/’/g, "'");
    if (!/^([ULRBulrb]'?\s*)+$/.test(text)) { out.innerHTML = `<p class="muted">${text ? 'Write moves with U, L, R and B, such as U R\'.' : 'Write your moves first.'}</p>`; return; }
    const ok = oneFace(apply(net, text));
    out.innerHTML = `<p>${ok ? `<b>That works.</b> ${parse(text).length} turns.` : 'No side has its three corners in one colour yet. Turn them in your head once more.'}</p>`;
    judged(host, ok);
  };
  host.querySelector('[data-show]').onclick = () => { const way = cornerWay(net); judged(host, false, true); out.innerHTML = `<p><span class="alg">${esc(way)}</span></p>`; watch(host, scramble, way); };
  host.querySelector('[data-next]').onclick = next;
}

/** A side has a bar when an edge beside the top corner has the colour of the corner. */
const bar = (net, f) => net[f][1] === net[f][2] || net[f][3] === net[f][2];
export function holdTask(host) {
  const c = pick(SP.cases.filter(x => x.set === 'l3e')), turns = `${pick(['', 'y', "y'"])} ${pick(['', 'U', "U'"])}`.trim(), net = apply(c.net, turns), barred = ['F', 'L', 'R'].filter(f => bar(net, f));
  const right = !barred.length ? 'none' : ['', 'y', "y'"].find(t => !bar(apply(net, t), 'L'));
  host.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>The yellow side is done. Count the bars. How do you turn the whole Pyraminx before the one alg?</p><div class="twoans" data-ans></div></div></div><div data-out aria-live="polite"></div>`;
  mountPyra(host.querySelector('[data-cube]'), { net, setup: '', alg: '', size: 230, bare: true });
  choose(host.querySelector('[data-ans]'), [['', 'Not at all: two sides have a bar and the third is on the left'], ['y', 'Turn it with y'], ["y'", "Turn it with y'"], ['none', 'As you like: there is no bar anywhere']], right, ok => { judged(host, ok);
    host.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes. ' : 'Not quite. '}</b>${barred.length ? 'Two sides have a bar. The side without one goes to the left.' : 'No side has a bar, so hold it as you like.'}</p><p class="row center"><button class="primary" data-next>Next</button></p>`;
    host.querySelector('[data-next]').onclick = () => holdTask(host);
  }, () => holdTask(host));
}

const PLACES = [['right', 'At the top right'], ['left', 'At the top left'], ['flipped', 'At the bottom in front, flipped'], ['done', 'At the bottom in front, right']];
const SEEN = [['top', 'A bar at the top'], ['down', 'A bar pointing down'], ['both', 'Both of them'], ['neither', 'Neither']];
export function looksTask(host) {
  const c = pick(SP.cases.filter(x => x.set === 'l3e' || x.set === 'l4e'));
  // a yellow edge at the top is turned to the front first, as the lesson says
  const net = ['', 'U', "U'"].map(t => apply(c.net, t)).find(n => n.F[1] === 'Y' || n.F[3] === 'Y') || c.net, F = net.F, up = bar(net, 'F'), down = F[6] === F[2];
  const see = up && down ? 'both' : up ? 'top' : down ? 'down' : 'neither';
  host.innerHTML = `<div class="fsplit"><div data-cube></div><div><p data-ask>Where is the yellow edge?</p><div class="twoans" data-ans></div></div></div><div data-out aria-live="polite"></div>`;
  mountPyra(host.querySelector('[data-cube]'), { net, setup: '', alg: '', size: 230, bare: true });
  const next = () => looksTask(host), ans = host.querySelector('[data-ans]'), out = host.querySelector('[data-out]');
  choose(ans, PLACES, c.yellow || 'done', first => {
    out.innerHTML = `<p><b>${first ? 'Yes.' : 'Not quite.'}</b></p><p class="row center"><button class="primary" data-go-on>Now the bars</button></p>`;
    out.querySelector('[data-go-on]').onclick = () => {
      out.innerHTML = ''; host.querySelector('[data-ask]').textContent = 'What do you see in front?';
      choose(ans, SEEN, see, second => { judged(host, first && second);
        out.innerHTML = `<p><b>${second ? 'Yes.' : 'Not quite.'}</b> The case is ${esc(c.name)}.</p><p class="row center"><button class="ghost" data-open>Open the case</button><button class="primary" data-next>Next</button></p>`;
        out.querySelector('[data-open]').onclick = () => openPyra(c.id); out.querySelector('[data-next]').onclick = next;
      }, next);
    };
  });
}
