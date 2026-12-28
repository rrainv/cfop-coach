// 2x2 exercises that the app can check: a short first side, a first layer, what comes next, the last turn, and cancelling.
import { $, esc, api, post, S, onViewKey } from './core.js';
import { switchTab } from './app.js';
import { chunksHtml, applyFocus } from './cases.js';
import { mountPlayer } from './cube3d.js';
import { twoNet } from './two-cube.js';
import { openTwo } from './two-lib.js';
import { S2, known, activeFor, fullName, movesWord } from './two-data.js';

const pick = list => list[Math.floor(Math.random() * list.length)];
const COLOUR = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
export const TASKS = {
  side: ['First side', 'Finish any side in one colour. Every colour counts, and the colours around it do not have to match.'],
  layer: ['First layer', 'Finish any side, and this time the colours around it have to match too.'],
  next: ['Which top comes', 'Do this first side in your head. Which top is left?'],
  flow: ['Both steps', 'One side is done. Read the bottom layer now, before the top alg.'],
  turn: ['Last turn', 'Which turn of the top is left after the alg? Say it before you start.'],
  cancel: ['Fewer moves', 'The first part ends the first layer, the second is the alg. Write both as one and leave out what cancels.'] };

export function renderTask(host, kind) {
  const gen = S.gen; let n = 0, last = null;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    let more = '';
    if (kind === 'turn') {
      const cll = S2.cases.filter(c => c.set === 'cll'), mineKnown = cll.filter(c => known(c.id)), list = mineKnown.length > 3 ? mineKnown : cll;
      last = pick(list.filter(c => c !== last)); more = `&case=${last.id}&alg=${encodeURIComponent(activeFor(last).alg)}`;
    }
    try { const t = await api(`/api/two/task?kind=${kind}${more}`); if (mine === n && gen === S.gen) ({ next: top, flow, turn }[kind] || find)(host, t, next); }
    catch (e) { if (mine === n && gen === S.gen) host.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}
const player = (el, setup, alg = '', size = 200) => mountPlayer(el, { setup, alg, bare: !alg, size, two: true });

/** Buttons with one right answer. Number keys choose, space goes on. */
function choose(el, list, right, then, next) {
  let done = false;
  const say = v => {
    if (done) return; done = true;
    el.querySelectorAll('[data-say]').forEach(b => { b.disabled = true; b.classList.toggle('isit', b.dataset.say === right); b.classList.toggle('isnot', b.dataset.say === v && v !== right); });
    then(v === right);
  };
  el.innerHTML = list.map(([v, label], i) => `<button data-say="${v}"><span class="muted">${i + 1}</span> ${esc(label)}</button>`).join('');
  el.querySelectorAll('[data-say]').forEach(b => { b.onclick = e => { if (e.detail) b.blur(); say(b.dataset.say); }; });
  const off = onViewKey(e => {
    if (!el.isConnected) return off();
    if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!done && list[+e.key - 1]) { e.preventDefault(); say(list[+e.key - 1][0]); }
    else if (done && next && (e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); off(); next(); }
  });
}
const nextRow = '<p class="row center"><button class="primary" data-next>Next</button></p>';

// ---- write moves, and the app checks them
function find(el, t, next) {
  const gen = S.gen, joined = t.kind === 'cancel', scramble = joined ? t.setup : t.scramble, start = joined ? t.setup : `z2 ${t.scramble}`;
  el.innerHTML = `<p>${TASKS[t.kind][1]}</p>${joined ? `<div class="twoparts"><div><span class="muted">End of the first layer</span><span class="alg">${esc(t.first)}</span></div><div><span class="muted">${esc(fullName(S2.by[t.case]))}</span><span class="alg">${esc(t.alg)}</span></div></div><p class="muted">${movesWord(t.moves)} as they stand.</p>` : `<div class="scrline alg">${esc(t.scramble)}</div>`}
    <div class="ftwo">${joined ? '' : `<div class="bnet">${twoNet(t.net, 270)}</div>`}<div data-cube></div></div><p class="muted">${joined ? 'The cube is shown before the first part.' : 'White on top, green in front.'}</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves"><button class="primary">Check</button></form>
    <div data-out aria-live="polite"></div><p class="row center"><button data-show>${joined ? 'Show the answer' : 'Show short ways'}</button><button data-next>Next</button></p>`;
  const cube = (alg = '') => player(el.querySelector('[data-cube]'), start, alg, 180), out = el.querySelector('[data-out]'), input = el.querySelector('input'); cube(); input.focus({ preventScroll: true });
  const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg) || 'nothing to do'}</span><div class="muted same">${[movesWord(b.moves), COLOUR[b.colour]].filter(Boolean).join(', ')}</div></div>${b.alg ? `<button class="sm" type="button" data-play="${esc(`${b.alg} ${b.over}`.trim())}">Watch</button>` : ''}</div>`).join('');
  const send = async text => {
    try {
      const r = await post('/api/two/task', { kind: t.kind, scramble, text }); if (gen !== S.gen || !el.isConnected) return; const short = r.best?.[0]?.moves;
      out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p>` : `<p><b>${movesWord(r.moves)}. That works.</b> ${r.moves <= short ? joined ? `It saves ${movesWord(t.moves - r.moves)}.` : 'There is no shorter way.' : `The shortest way has ${short}.`}</p>${joined ? '' : '<button type="button" class="sm" data-list>Show short ways</button>'}`;
      out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => send(''); el.querySelector('[data-next]').onclick = next;
  out.onclick = e => { const b = e.target.closest('[data-play]'); if (b) { cube(b.dataset.play).play(); el.querySelector('[data-cube]').scrollIntoView({ block: 'nearest' }); } };
}

// ---- the top that follows a first side
function top(el, t, next) {
  const c = S2.by[t.top];
  el.innerHTML = `<p>${TASKS.next[1]}</p><div class="scrline alg">${esc(t.scramble)}</div><div class="ftwo"><div class="bnet">${twoNet(t.net, 270)}</div><div data-cube></div></div>
    <p>First side: <span class="alg">${esc(t.alg)}</span>${t.over ? ` <span class="muted">then ${esc(t.over)}, so that it is at the bottom</span>` : ''}</p><p class="muted">${COLOUR[t.colour]} becomes the side. Follow the corners that are not part of it.</p><div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
  const all = `${t.alg} ${t.over}`.trim(); player(el.querySelector('[data-cube]'), `z2 ${t.scramble}`, '', 180);
  choose(el.querySelector('[data-ans]'), S2.cases.filter(x => x.kind === 'top').map(x => [x.id, x.name]), t.top, ok => {
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes, ' : 'It is '}${esc(c.name)}.</b> ${esc(c.clue)}</p><p class="row center"><button data-watch>Watch the first side</button><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-watch]').onclick = () => { player(el.querySelector('[data-cube]'), `z2 ${t.scramble}`, all, 180).play(); el.querySelector('[data-cube]').scrollIntoView({ block: 'nearest' }); };
    el.querySelector('[data-next]').onclick = next;
  }, next);
}

// ---- the bottom layer before the top alg, the last case after it
const LAYER = { solved: 'It is finished', bar: 'One bar', none: 'No bar' }, SAYS = { solved: 'The bottom layer is finished.', bar: 'The bottom layer has one bar.', none: 'The bottom layer has no bar.' };
function flow(el, t, next) {
  const c = S2.by[t.end], ends = S2.cases.filter(x => x.kind === 'bars');
  el.innerHTML = `<p>${TASKS.flow[1]}</p><div data-cube></div><p data-ask>What does the bottom layer have?</p><div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
  let view = player(el.querySelector('[data-cube]'), t.setup, '', 210); const out = el.querySelector('[data-out]');
  choose(el.querySelector('[data-ans]'), Object.entries(LAYER), t.bottom, ok => {
    out.innerHTML = `<p><b>${ok ? 'Yes. ' : ''}${SAYS[t.bottom]}</b> The top is ${esc(S2.by[t.top].name)}. Its alg leaves the bottom layer as it is, so now you only have to read the top layer.</p><div class="bigalg">${chunksHtml({ alg: t.alg })}</div><p class="row center"><button class="primary" data-do>Do the top alg</button></p>`; applyFocus(out);
    out.querySelector('[data-do]').onclick = () => {
      out.innerHTML = ''; view = player(el.querySelector('[data-cube]'), t.setup, t.alg, 210); view.play(); el.querySelector('[data-ask]').textContent = 'Which case is it now?';
      choose(el.querySelector('[data-ans]'), ends.map(x => [x.id, x.name]), t.end, right => {
        out.innerHTML = `<p><b>${right ? 'Yes' : 'This is it'}: ${esc(c.name)}.</b> ${esc(c.clue)}</p><div>${chunksHtml(activeFor(c))}</div>${nextRow}`; out.querySelector('[data-next]').onclick = next; applyFocus(out);
      }, next);
    };
  });
}

// ---- the turn that is left after a CLL alg
function turn(el, t, next) {
  const c = S2.by[t.case];
  el.innerHTML = `<p>${TASKS.turn[1]}</p><div data-cube></div><p class="muted">${esc(fullName(c))}, held so that the alg starts right away</p><div class="bigalg">${chunksHtml({ alg: t.alg })}</div><div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
  player(el.querySelector('[data-cube]'), t.setup, '', 210);
  choose(el.querySelector('[data-ans]'), [['', 'None'], ['U', 'U'], ['U2', 'U2'], ["U'", "U'"]], t.last, ok => {
    el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes, ' : 'It is '}${t.last || 'no turn'}.</b> This alg takes the corner at the ${t.from} to the ${t.to}. ${t.home === t.to ? 'That is where it belongs.' : `It belongs at the ${t.home}.`}</p><p class="row center"><button class="ghost" data-open>Open the case</button><button data-watch>Watch</button><button class="primary" data-next>Next</button></p>`;
    el.querySelector('[data-watch]').onclick = () => { player(el.querySelector('[data-cube]'), t.setup, `${t.alg} ${t.last}`.trim(), 210).play(); el.querySelector('[data-cube]').scrollIntoView({ block: 'nearest' }); };
    el.querySelector('[data-open]').onclick = () => openTwo(c.id); el.querySelector('[data-next]').onclick = next;
  }, next);
  applyFocus(el);
}
