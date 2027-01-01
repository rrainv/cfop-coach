// Example solves of the 2x2, the Pyraminx and one-handed: the list under the lessons, and the page of one. The solves are in
// example-<event>.js, and tests/test_examples_<event>.py plays them. Those of the 3x3 are in example-text.js, shown by guides.js.
import { $, S, esc, head } from './core.js';
import { chunksHtml } from './cases.js';
import { habitHtml, whereHtml } from './example-page.js';
import { introHtml, textHtml } from './lesson-parts.js';
import { mirror, mirrorWords } from './oh-rules.js';
import { mountPlayer } from './cube3d.js';
import { store } from './store.js';

const FROM = {
  two: { name: '2x2 lessons', solves: () => import('./example-two.js'), hold: 'Hold yellow on top and green in front, and scramble it:', player: async () => (host, o) => mountPlayer(host, { ...o, two: true }) },
  pyra: { name: 'Pyraminx lessons', solves: () => import('./example-pyra.js'), hold: 'Hold yellow at the bottom and green in front, and scramble it:', player: async () => (await import('./pyra3d.js')).mountPyra },
  bld: { name: 'Blindfolded lessons', solves: () => import('./example-bld.js'), hold: 'Hold white on top and green in front, and scramble it:', player: async () => mountPlayer,
    note: 'The method is Old Pochmann, with the standard letters A to X and the buffers UR and LUB. If your letters or your buffers are others, the order and the reasons stay the same.' },
  oh: { name: 'One-handed lessons', solves: () => import('./example-oh.js'), hold: 'Hold yellow on top and green in front, and scramble it:', player: async () => mountPlayer } };
export const hasExamples = event => Object.hasOwn(FROM, event);

/** A solve for the other hand: left and right change places, and so do the colours on them and the PLL that are mirror images. */
const COLOUR = { red: 'orange', orange: 'red', Red: 'Orange', Orange: 'Red' }, PERM = { x: { a: 'b', b: 'a' }, G: { a: 'c', c: 'a', b: 'd', d: 'b' } };
const SWAP = { R: 'O', O: 'R' }, swapped = pair => [...pair].map(c => SWAP[c] || c).join('');
export function mirrored(g) {
  const say = text => mirrorWords(text).replace(/\b(?:[Rr]ed|[Oo]range|(?:[AJNRU][ab]|G[a-d]) perm)\b/g, m => COLOUR[m] || `${m[0]}${PERM[m[0] === 'G' ? 'G' : 'x'][m[1]]} perm`);
  return { ...g, title: say(g.title), about: say(g.about), rule: say(g.rule), scramble: mirror(g.scramble), steps: g.steps.map(s => ({ ...s, t: say(s.t), p: say(s.p), alg: mirror(s.alg), setup: mirror(s.setup),
    ...(s.solves ? { solves: swapped(s.solves) } : {}), ...(s.habit ? { habit: { ...s.habit, p: say(s.habit.p), alg: mirror(s.habit.alg) } } : {}) })) };
}
/** Loads the solves of an event. The answer gives them for the hand that is set when you ask. */
export async function loadExamples(event) {
  const { SOLVES } = await FROM[event].solves();
  return () => event === 'oh' && store.getItem('ohHand') === 'right' ? SOLVES.map(mirrored) : SOLVES;
}
export const examplesOf = async event => (await loadExamples(event))();
const seen = () => (store.getItem('guidesOpened') || '').split(',').filter(Boolean);

/** The rows under the lessons of an event. */
export async function listExamples(host, event) {
  const gen = S.gen, list = await examplesOf(event); if (gen !== S.gen || !host) return;
  host.innerHTML = `<h2>Example solves</h2><p class="muted">Whole solves to follow on your own puzzle. Each shows one good principle, and the habit it replaces.</p>
    ${list.map((g, i) => `<button class="lesson-row flesson" data-go="example:${g.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(g.title)}</b><span class="muted">${esc(g.about)}</span></span><span class="p muted">${seen().includes(g.id) ? 'Opened' : ''}</span></button>`).join('')}`;
}

/** What you keep in your head after a step, and the letters its moves solve. */
const memoHtml = s => !s.memo ? '' : `<div class="exmemo" data-raw>${s.memo.map(([l, w]) => `<div><b>${esc(l)}</b><span>${w === 'alone' ? '' : esc(w)}</span></div>`).join('')}</div>`;
const shotsHtml = s => !s.shots ? '' : `<dl class="pwhere shots">${s.shots.map(([l, setup]) => `<div><dt>${esc(l)}</dt><dd>${setup ? `<span class="alg">${esc(setup)}</span>` : 'no setup'}</dd></div>`).join('')}${s.parity ? `<div><dt>Parity</dt><dd><span class="alg">${esc(s.parity)}</span></dd></div>` : ''}</dl>`;

/** The page of one example solve. `go` opens a page of the event, `tools` stands beside the way back. */
export async function renderExample(event, id, go, tools = '') {
  const F = FROM[event], gen = S.gen, [list, player] = await Promise.all([examplesOf(event), F.player()]); if (gen !== S.gen) return;
  const g = list.find(x => x.id === id) || list[0], next = list[list.indexOf(g) + 1];
  if (!seen().includes(g.id)) store.setItem('guidesOpened', [...seen(), g.id].join(','));
  $('#view').innerHTML = `<div class="page">${head(esc(g.title), `${tools}<button class="ghost" data-printlesson>Print</button><button data-go="lessons">${F.name}</button>`)}${introHtml({ text: [g.about], cases: g.steps })}
    <p class="keep"><span class="muted">Remember</span> <b>${esc(g.rule)}</b></p>
    <div class="panel gscr"><b>Follow along on your own puzzle</b><p>${F.hold}</p><div>${chunksHtml({ alg: g.scramble })}</div>${F.note ? `<p class="muted">${F.note}</p>` : ''}</div>
    ${g.steps.map((s, i) => `<section class="gstep"><h2>${esc(s.t)}</h2>${textHtml([s.p])}${event === 'oh' ? whereHtml(s) : ''}${memoHtml(s)}${shotsHtml(s)}${s.alg ? `<div data-step="${i}"></div>` : ''}${s.habit ? habitHtml(g, i) : ''}</section>`).join('')}
    <p>${next ? `<button class="primary" data-go="example:${next.id}">Next: ${esc(next.title)}</button>` : '<button class="primary" data-go="lessons">All lessons</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-step]').forEach(el => { const s = g.steps[+el.dataset.step]; player(el, { setup: s.setup, alg: s.alg, size: 200 }); });
  $('#view').querySelectorAll('[data-habit]').forEach(d => { d.ontoggle = () => { const s = g.steps[+d.dataset.habit], at = d.lastElementChild; if (d.open && !at.firstChild) player(at, { setup: s.setup, alg: s.habit.alg, size: 200 }); }; });
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
}
