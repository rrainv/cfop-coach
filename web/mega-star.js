// The Megaminx exercise for the start of a solve: plan the star, then compare your turns with the shortest way. Nothing is saved.
import { api, esc, S } from './core.js';
import { store } from './store.js';
import { judged } from './judged.js';
import { COLOURS, NAMES, SIDES, heldAs, mountMega, parse } from './mega3d.js';
import { DONE, HOLDS, after, judgeInSteps, named, onlyStar, shortSetup, shortest, strange, turnsOf } from './star-solve.js';

const SIZES = [['2', '2 turns'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6'], ['full', 'Whole scramble']];
const HOLD = [['top', 'White on top'], ['bottom', 'White at the bottom']], LOOK = [['', 'No clock'], ['15', '15 seconds to look']];
const turns = n => `${n} turn${n === 1 ? '' : 's'}`, SECONDS = 15, MOST = 20;
const sideOf = t => SIDES[t >> 2];
/** Moves with a dot in the colour of each side, because the names of the low sides are hard to remember. */
export const dotted = (list, hold) => list.map(t => `<span class="sturn"><i style="background:${COLOURS[sideOf(t)]}" title="${NAMES[sideOf(t)]}"></i>${esc(named([t], hold))}</span>`).join(' ');
/** What the turns that brought the star no closer say, in words. `words` are the moves as they were written. */
export function lostText(r, words) {
  if (!r.lost.length) return '';
  const some = r.lost.slice(0, 4).map(i => `turn ${i + 1}, ${words[i]}`), more = r.lost.length - some.length;
  const list = more ? `${some.join('; ')}; and ${more} more` : some.length > 1 ? `${some.slice(0, -1).join('; ')}; and ${some[some.length - 1]}` : some[0];
  return `${r.lost.length === 1 ? 'One turn' : `${r.lost.length} turns`} brought the star no closer to done: ${list}.`;
}

/** `size`: the length to begin with, for a lesson about longer stars. */
export function renderStar(host, { size } = {}) {
  const gen = S.gen; let kept = {}, turn = 0, tick = null;
  try { kept = JSON.parse(store.getItem('megaStar')) || {}; } catch { /* a broken note is no note */ }
  const pick = (list, v, or) => list.some(x => x[0] === v) ? v : or;
  const now = { size: pick(SIZES, size || kept.size, '3'), hold: pick(HOLD, kept.hold, 'top'), look: pick(LOOK, kept.look, '') };
  const here = n => n === turn && gen === S.gen && host.isConnected;
  const seg = (what, list) => `<div class="seg wrapseg">${list.map(([v, l]) => `<button data-set="${what}" data-value="${v}" class="${v === now[what] ? 'on' : ''}">${l}</button>`).join('')}</div>`;

  async function next(same = null) {
    const n = ++turn; clearInterval(tick);
    host.innerHTML = `<div class="row askrow">${seg('size', SIZES)}${seg('hold', HOLD)}${seg('look', LOOK)}</div><div data-body><p class="muted">One moment</p></div>`;
    let task = same;
    host.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => {
      const { set, value } = b.dataset; if (now[set] === value) return;
      now[set] = value; store.setItem('megaStar', JSON.stringify(size ? { ...kept, hold: now.hold, look: now.look } : now)); next(set === 'size' ? null : task);
    }; });
    const body = host.querySelector('[data-body]');
    await new Promise(r => setTimeout(r, 20)); if (!here(n)) return;         // the first time, the tables take about a second to fill
    try { task ||= now.size === 'full' ? { full: true, setup: (await api('/api/scramble?event=megaminx')).scramble } : { setup: shortSetup(+now.size) }; }
    catch (e) { if (here(n)) { body.innerHTML = `<p>That did not work: ${esc(e.message)}</p><p class="row center"><button class="primary" data-again>Try again</button></p>`; body.querySelector('[data-again]').onclick = () => next(); } return; }
    if (here(n)) ask(body, task, n);
  }

  function ask(body, task, n) {
    const hold = now.hold, first = turnsOf(task.setup), star = after(DONE, first), best = shortest(star, hold), setup = named(first, hold), colours = heldAs(...HOLDS[hold]);
    let only = false, checks = 0;
    const cube = (el, o) => mountMega(el, { setup, size: 230, ...o, paint: s => only ? onlyStar(colours(s)) : colours(s) });
    body.innerHTML = `<p>${task.full ? 'Scramble a solved puzzle with white on top and green in front.' : 'Take a puzzle whose star is done, hold white on top and green in front, and do these moves.'} Or use the picture.</p>
      <div class="scrline alg${task.full ? ' lines' : ''}">${esc(task.setup)}</div>
      <p class="muted">${hold === 'top' ? task.full ? 'The scramble moves the centres. Hold white on top and green in front again, then plan the star.' : 'Plan the star with white on top and green in front.' : 'Then hold white at the bottom and light green in front, and plan the star.'}${task.full ? '' : ` It needs ${turns(best.n)}.`}</p>
      <div class="fsplit"><div data-cube></div><div data-side></div></div><div data-out aria-live="polite"></div>`;
    const side = body.querySelector('[data-side]'), out = body.querySelector('[data-out]'), pic = body.querySelector('[data-cube]');
    const picture = () => { pic.innerHTML = `<div data-puzzle></div><p class="row center"><button class="sm flip" data-only>${only ? 'Show all colours' : 'Show only the star'}</button></p>`; cube(pic.querySelector('[data-puzzle]'), { alg: '', bare: true }); pic.querySelector('[data-only]').onclick = () => { only = !only; picture(); }; };
    const covered = text => { pic.innerHTML = `<p class="muted">${text}</p>`; };

    const form = () => {
      side.innerHTML = `<form class="row"><input class="alg grow" aria-label="Your turns" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your turns, such as F2 R' DR"><button class="primary">Check</button></form>
        <p class="muted">Turn the whole puzzle with y if you like. It is not counted.</p>
        <p class="row">${task.full ? '<button data-many>How many turns</button>' : ''}<button data-first>Show the first turn</button><button data-ways>Show the shortest ways</button><button data-next>Next</button></p><p data-hint aria-live="polite"></p>`;
      const input = side.querySelector('input'), hint = side.querySelector('[data-hint]'); input.focus({ preventScroll: true });
      side.querySelector('form').onsubmit = e => { e.preventDefault(); check(input.value.trim()); };
      const count = side.querySelector('[data-many]'); if (count) count.onclick = () => { hint.textContent = `The shortest way has ${turns(best.n)}.`; };
      side.querySelector('[data-first]').onclick = () => { judged(host, false, true); hint.innerHTML = `One of the shortest ways starts with ${dotted(best.ways[0].slice(0, 1), hold)}.`; };
      side.querySelector('[data-ways]').onclick = () => { checks++; judged(host, false, true); picture(); out.innerHTML = ways(); };
      side.querySelector('[data-next]').onclick = () => next();
    };
    const row = (list, words) => `<div class="algrow"><div class="ralg"><span class="alg">${dotted(list, hold)}</span></div><span class="meta">${turns(list.length)}</span><button class="sm" type="button" data-play="${esc(words || named(list, hold))}">Watch</button></div>`;
    const ways = () => `<h3>${best.ways.length === 1 ? 'The shortest way' : 'The shortest ways, the easiest to turn first'}</h3>${best.ways.map(w => row(w)).join('')}`;

    async function check(text) {
      checks++; const odd = strange(text), mine = turnsOf(text, hold), words = parse(text).filter(m => m[0] !== 'y');
      const say = t => { out.innerHTML = `<p class="bad" role="alert">${esc(t)}</p>`; };
      if (odd.length) return say(`${odd[0]} is not a move here. Write turns such as F2, R' or DR.`);
      if (!mine.length) return say('Write your turns first.');
      if (mine.length > MOST) return say(`That is more than ${MOST} turns. The star never needs more than about eleven.`);
      const mark = ++checks; out.innerHTML = mine.length > best.n + 2 ? '<p class="muted">One moment</p>' : '';
      const r = await judgeInSteps(star, mine, () => here(n) && mark === checks); if (!r) return;
      const extra = mine.length - best.n, last = r.left[r.left.length - 1], from = r.lost[0];
      const good = from === undefined ? [] : [...mine.slice(0, from), ...shortest(after(star, mine.slice(0, from)), hold, 1).ways[0]];
      picture(); judged(host, r.ok);
      out.innerHTML = `<p>${r.ok ? `<b>The star is done in ${turns(mine.length)}.</b> ${extra ? `The shortest way has ${best.n}.` : 'There is no shorter way.'}`
        : `<b>The star is not done yet.</b> ${r.home === 1 ? 'One white edge is' : `${r.home || 'None'} of the white edges are`} in place, and it still needs ${turns(last)}.`}</p>
        ${lostText(r, words) ? `<p>${esc(lostText(r, words))}</p>` : ''}
        <p class="row"><button type="button" class="sm" data-play="${esc(parse(text).join(' '))}">Watch my turns</button><button type="button" class="sm" data-all>Show the shortest ways</button></p>
        ${from ? `<h3>Your start, then the shortest way on</h3>${row(good)}` : ''}<div data-list></div>`;
      if (r.ok) { side.querySelector('[data-next]').classList.add('primary'); side.querySelector('form button').classList.remove('primary'); }
    }
    out.onclick = e => {
      if (e.target.closest('[data-all]')) { out.querySelector('[data-list]').innerHTML = ways(); return; }
      const b = e.target.closest('[data-play]'); if (!b) return;
      // with white at the bottom it is seen from below, where the star is
      const film = out.querySelector('[data-film]') || document.createElement('div'); film.dataset.film = ''; film.ariaLive = 'off';
      (b.closest('.algrow') || b.closest('p')).after(film);
      cube(film, { alg: b.dataset.play, size: 220, below: hold === 'bottom' }).play(); film.scrollIntoView({ block: 'nearest' });
    };

    if (!now.look) { picture(); form(); return; }
    covered('The puzzle shows when you start to look.');
    side.innerHTML = `<p data-time class="clock" aria-live="off">${SECONDS}</p><p class="row"><button class="primary" data-start>Start looking</button><button data-next>Next</button></p><p class="muted">After ${SECONDS} seconds the picture goes away, and you write down what you planned.</p>`;
    side.querySelector('[data-next]').onclick = () => next();
    const over = () => { clearInterval(tick); covered('The picture comes back when you check your turns.'); form(); };
    side.querySelector('[data-start]').onclick = e => {
      picture(); const from = performance.now(), b = e.target; b.textContent = 'I have my plan'; b.onclick = over;
      tick = setInterval(() => { if (!here(n)) return clearInterval(tick); const left = SECONDS - (performance.now() - from) / 1000; if (left <= 0) over(); else side.querySelector('[data-time]').textContent = String(Math.ceil(left)); }, 100);
    };
  }
  return next();
}
