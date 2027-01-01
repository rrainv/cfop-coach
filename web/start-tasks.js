// Exercises for the 3x3 lessons that the app can check: white edges, good and bad edges, a corner on its way through the cross,
// and pairs. The positions and the checks come from pipeline/start_tasks.py.
import { judged } from './judged.js';
import { esc, api, failed, post, S } from './core.js';
import { store } from './store.js';
import { mountPlayer } from './cube3d.js';
import { movesWord } from './event-data.js';
import { choose } from './event-drill.js';
import { only } from './step-paint.js';

const WORD = { G: 'green', O: 'orange', B: 'blue', R: 'red' };
const ASK = {
  edge: t => `Bring the ${WORD[t.want]} and white edge to its place at the bottom. The other white edges do not matter yet.`,
  edges: t => `Bring two edges to their places at the bottom: ${WORD[t.want[0]]} and white, and ${WORD[t.want[1]]} and white.`,
  order: () => 'Bring the four white edges down in the right order. The last turn of the bottom may be missing.',
  'short-cross': () => 'Solve the white cross at the bottom. Two or three turns are enough.',
  cross: () => 'Solve the white cross at the bottom. Plan all of it before you write.' };
const PAIR = 'The cross and three slots are done. Put the green and orange pair in, at the front right.';
/** Only some pieces keep their colours: `keep(colours of the piece)` says which. Centres stay. */
const paint = keep => stickers => {
  const pieces = {}; for (const [p, , c] of stickers) (pieces[p] ||= []).push(c);
  return stickers.map(s => pieces[s[0]].length === 1 || keep(pieces[s[0]]) ? s : [s[0], s[1], 'X']);
};
const same = (a, b) => [...a].sort().join('') === [...b].sort().join('');
const NEXT = '<p class="row center"><button class="primary" data-next>Next</button></p>';

export function renderTask(host, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<p class="muted">One moment</p>';
    try { const t = await api(`/api/start/task?kind=${kind}`); if (mine === n && gen === S.gen) ({ eo, follow, colours, 'next-corner': nextPair, 'next-edge': nextPair }[kind] || typed)(host, t, next); }
    catch (e) { if (mine === n && gen === S.gen) failed(host, e, next); }
  };
  return next();
}

// ---- write moves, and the app checks them
function typed(el, t, next) {
  const gen = S.gen, pair = t.kind.startsWith('pair-'), look = pair ? only('middle') : t.want.length < 4 ? paint(cs => cs.includes('W') && cs.length === 2 && cs.some(c => t.want.includes(c))) : only('cross');
  el.innerHTML = `<div class="fsplit"><div data-cube></div><div><p>${pair ? PAIR : ASK[t.kind](t)}</p><p class="muted">Yellow on top, green in front. Drag the cube to look around it.</p>
      <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${pair ? "Your moves, such as U R U' R'" : 'Your moves, such as F2 D R'}"><button class="primary">Check</button></form>
      <p class="row"><button data-show>Show short ways</button><button data-next>Next</button></p>
      <details class="bigscr"><summary class="muted">On your own cube</summary><div class="scrline alg">${esc(t.setup)}</div><p class="muted">From a solved cube with yellow on top and green in front.</p></details></div></div><div data-out aria-live="polite"></div>`;
  const out = el.querySelector('[data-out]'), input = el.querySelector('input'), cube = (box, alg, o) => mountPlayer(box, { setup: t.setup, alg, size: 230, paint: look, ...o });
  cube(el.querySelector('[data-cube]'), '', { bare: true }); input.focus({ preventScroll: true });
  const list = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg)}</span><div class="muted same">${movesWord(b.moves)}</div></div><button class="sm" type="button" data-play="${esc(b.alg)}">Watch</button></div>`).join('');
  let sent = 0;
  const send = async text => {
    const mine = ++sent;
    try {
      const r = await post('/api/start/task', { kind: t.kind, setup: t.setup, want: t.want || '', text }); if (mine !== sent || gen !== S.gen || !el.isConnected) return;
      const watch = `<button type="button" class="sm" data-play="${esc(text)}">Watch my moves</button>`;
      out.innerHTML = !text ? list(r.best) : !r.ok ? `<p>${esc(r.why)}</p><p class="row">${watch}</p>`
        : `<p><b>${movesWord(r.moves)}. That works.</b> ${esc(r.say || '')} ${pair ? r.moves <= r.short ? 'No way in the library is shorter.' : `The shortest way in the library has ${r.short}.` : r.moves + (r.say ? 1 : 0) <= r.short ? 'There is no shorter way here.' : `The shortest way has ${r.short}.`}</p><p class="row">${watch}<button type="button" class="sm" data-list>Show short ways</button></p>`;
      out.querySelector('[data-list]')?.addEventListener('click', e => { e.target.remove(); out.insertAdjacentHTML('beforeend', list(r.best)); });
      if (text) judged(el, r.ok);
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { if (mine === sent) out.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else out.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); send(''); }; el.querySelector('[data-next]').onclick = next;
  out.onclick = e => {
    const b = e.target.closest('[data-play]'); if (!b) return;
    const film = el.querySelector('[data-film]') || document.createElement('div'); film.dataset.film = ''; film.ariaLive = 'off';
    (b.closest('.algrow') || out.lastElementChild).after(film); cube(film, b.dataset.play, { size: 220 }).play(); film.scrollIntoView({ block: 'nearest' });
  };
}

// ---- look and choose
function question(el, { ask, setup, look, answers, right, after, next }) {
  el.innerHTML = `<p>${ask}</p><div data-cube class="midcube"></div><div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
  mountPlayer(el.querySelector('[data-cube]'), { setup, alg: '', size: 230, bare: true, paint: look });
  choose(el.querySelector('[data-ans]'), answers, right, ok => {
    judged(el, ok); const out = el.querySelector('[data-out]'); out.innerHTML = `<p><b>${ok ? 'Yes.' : 'Not quite.'}</b> ${after.say}</p>${after.film ? '<div data-film></div>' : ''}${NEXT}`;
    if (after.film) mountPlayer(out.querySelector('[data-film]'), { setup, alg: after.film, size: 210, paint: look });
    out.querySelector('[data-next]').onclick = next;
  }, next);
}
const eo = (el, t, next) => question(el, { next, setup: t.setup, look: paint(cs => same(cs, t.edge)), right: t.answer, answers: [['good', 'A good edge'], ['bad', 'A bad edge']],
  ask: `Here is the ${esc(t.name)} edge. Is it good or bad?`, after: { say: esc(t.why) } });
const follow = (el, t, next) => question(el, { next, setup: t.setup, look: paint(cs => same(cs, t.corner) || cs.length === 2 && cs.includes('W')), right: t.answer, answers: t.choices.map(x => [x, x]),
  ask: `Follow the ${esc(t.name)} corner. Where is it after these moves of the cross? <span class="alg">${esc(t.alg)}</span>`, after: { say: t.from === t.answer ? 'It ends where it began.' : `It goes there: ${esc(t.answer.toLowerCase())}.`, film: t.alg } });
const nextPair = (el, t, next) => { const corner = t.piece.length === 3; return question(el, { next, setup: t.setup, look: paint(cs => same(cs, t.piece) || ['WGO', 'GO'].some(p => same(cs, p)) || cs.length === 2 && cs.includes('W')), right: t.answer, answers: t.choices.map(x => [x, x]),
  ask: `The green and orange pair goes in now. Follow the ${esc(t.name)} ${corner ? 'corner' : 'edge'}. Where is it afterwards? <span class="alg">${esc(t.alg)}</span>`, after: { say: t.from === t.answer ? 'It ends where it began.' : `It goes there: ${esc(t.answer.toLowerCase())}.`, film: t.alg } }); };
const colours = (el, t, next) => question(el, { next, setup: t.setup, look: only('middle'), right: t.answer, answers: [['same', 'Joined, away from the slot'], ['different', 'Apart, over the open slot']],
  ask: 'Look at the green and orange corner and edge. How do they come together?', after: { say: `On top the corner shows ${t.corner} and the edge ${t.edge}. ${t.answer === 'same' ? 'The same colour: they can be joined.' : 'Different colours: turning the top never joins them that way.'}` } });

// ---- on your own cube: one step of the first solve, from where it begins
export async function renderStep(host, stage) {
  const gen = S.gen; let r; host.innerHTML = '<p class="muted">One moment</p>';
  try { r = await api(`/api/beginner/practice?stage=${stage}${store.getItem('routeGentle') === '1' ? '&gentle=1' : ''}`); } catch (e) { if (gen === S.gen) failed(host, e, () => renderStep(host, stage)); return; }
  if (gen !== S.gen || !host.isConnected) return;
  const own = stage === 'cross' ? 'No solved cube? Take yours as it is, mixed in any way, and make the cross on it. "Show me how" does not fit your cube then.' : 'No solved cube? Do the steps before this one on yours first, and go on with this one. "Show me how" does not fit your cube then.';
  host.innerHTML = `<p>Take a solved cube with yellow on top and green in front, and scramble it:</p><div class="scrline alg">${esc(r.setup)}</div><p class="muted">${own} <button class="ghost sm" data-to="route:solve">Solve it together</button> <button class="ghost sm" data-to="guide:moves">How moves are written</button></p><div data-cube></div><p>Now do this step, without looking anything up.</p><p class="row center" data-ask><button class="primary" data-ok>It worked</button><button data-how>Show me how</button></p><div data-out></div>`;
  const q = s => host.querySelector(s), end = (ok, help) => { q('[data-ask]').innerHTML = '<button class="primary" data-next>Next</button>'; judged(host, ok, help); };
  mountPlayer(q('[data-cube]'), { setup: r.setup, alg: '', bare: true, size: 170 });
  host.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => import('./app.js').then(m => m.switchTab('lessons', b.dataset.to)); });
  q('[data-ok]').onclick = () => end(true);
  q('[data-how]').onclick = () => {
    let setup = r.setup; const box = q('[data-out]');
    r.steps.forEach((s, i) => { const d = document.createElement('div'); d.className = 'rpart'; d.innerHTML = `<p>${r.steps.length > 1 ? `<b>${i + 1}.</b> ` : ''}${esc(s.say)}</p><div></div>`; box.append(d); mountPlayer(d.lastChild, { setup, alg: s.alg, size: 150 }); setup += ` ${s.alg}`; });
    end(false, true);
  };
}
