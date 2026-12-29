// The Roux method, a page of the 3x3: lessons, a study plan, levels, exercises and a look-up for the last six edges.
import { $, esc, post, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { mountPlayer } from './cube3d.js';
import { LESSONS } from './roux-text.js';
import { TASKS, renderTask } from './roux-tasks.js';
import { movesWord } from './event-data.js';
import { renderLevels } from './levels.js';
import { renderRouxPlan } from './roux-plan.js';
import { doneBox, isDone, partsHtml, textHtml } from './lesson-parts.js';

const go = (arg = '') => switchTab('roux', arg);
const opened = () => (store.getItem('rouxOpened') || '').split(',').filter(Boolean);
const NAMES = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };

export function renderRoux(arg = '') {
  cancelTimers(); $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'lessons').split(':');
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  const page = ['plan', 'levels', 'practice', 'lookup'].includes(tab) ? tab : 'lessons';
  const tabs = `<div class="seg wrapseg">${[['lessons', 'Lessons'], ['plan', 'Study plan'], ['levels', 'Levels'], ['practice', 'Practice'], ['lookup', 'Last six edges']].map(([k, n]) => `<button data-go="${k}" class="${k === page ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  if (page === 'levels') return renderLevels('roux', { title: 'Roux', tabs, go });
  $('#view').innerHTML = `<div class="page">${head('Roux', tabs)}<div id="roux"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ lessons: renderLessons, plan: renderRouxPlan, practice: renderPractice, lookup: renderLookup }[page])($('#roux'), id);
}

// ---- lessons
function renderLessons(el) {
  const done = opened(), next = LESSONS.find(l => !done.includes(l.id)); let level = '';
  el.innerHTML = '<p>Two blocks, the four top corners, and the last six edges.</p>' + LESSONS.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${isDone('roux', l.id) ? 'Done' : done.includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
}
function renderLesson(l) {
  const n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('rouxOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">All lessons</button>')}${textHtml(l.text)}
    ${l.link ? `<p><button class="sm" data-to="${l.link[0]}">${esc(l.link[1])}</button></p>` : ''}
    ${l.cases.map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('roux', l.id)}${l.practice ? `<button data-go="practice:${l.practice}">Practise: ${esc(TASKS[l.practice][0].toLowerCase())}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; mountPlayer(el, { setup: c.setup, alg: c.alg, size: 190, left: !!c.left }); });
  $('#view').onclick = e => {
    const b = e.target.closest('[data-go]'), to = e.target.closest('[data-to]')?.dataset.to;
    if (b) go(b.dataset.go); else if (to) switchTab('sets', to.slice(5));
  };
}

// ---- exercises
function renderPractice(el, want) {
  const kind = TASKS[want] ? want : TASKS[store.getItem('rouxTask')] ? store.getItem('rouxTask') : 'fb';
  store.setItem('rouxTask', kind);
  el.innerHTML = `<div class="seg wrapseg twomodes">${Object.entries(TASKS).map(([k, t]) => `<button data-go="practice:${k}" class="${k === kind ? 'on' : ''}">${t[0]}</button>`).join('')}</div><div class="panel drill ftask" id="rq"></div>`;
  return renderTask($('#rq'), kind);
}

// ---- the look-up for the last six edges
const FACES = ['U', 'R', 'F', 'D', 'L', 'B'], AT = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
/** The stickers you fill in: name, then face and place in it (the twelve of the six edges, the top centre, one corner). */
export const SPOTS = { UF: 'U7', FU: 'F1', UB: 'U1', BU: 'B1', UL: 'U3', LU: 'L1', UR: 'U5', RU: 'R1', DF: 'D1', FD: 'F7', DB: 'D7', BD: 'B7', U: 'U4', FUR: 'F2' };
const SAYS = { eo: 'Turn the edges', lr: 'Left and right edges', solved: 'Last four edges' };
let filled = {}, colour = 'Y';                            // kept while the app is open

/** What is always there: the two blocks, the top corners turned to the front corner that was tapped, and the other
 *  centres, which follow from the top one. */
function fixed() {
  const home = { U: 'Y', R: 'O', F: 'G', D: 'W', L: 'R', B: 'B' }, out = {};
  for (const f of ['L', 'R']) for (const i of [3, 4, 5, 6, 7, 8]) out[`${f}${i}`] = home[f];
  for (const i of [0, 2, 3, 5, 6, 8]) out[`D${i}`] = 'W';
  for (const f of ['F', 'B']) for (const i of [3, 5, 6, 8]) out[`${f}${i}`] = home[f];
  for (const i of [0, 2, 6, 8]) out[`U${i}`] = 'Y';
  const sides = ['F', 'R', 'B', 'L'], at = sides.findIndex(f => home[f] === filled.FUR);
  if (at >= 0) sides.forEach((f, i) => { out[`${f}0`] = out[`${f}2`] = home[sides[(i + at) % 4]]; });
  const slice = ['Y', 'G', 'W', 'B'], c = slice.indexOf(filled.U);
  if (c >= 0) { out.F4 = slice[(c + 1) % 4]; out.D4 = slice[(c + 2) % 4]; out.B4 = slice[(c + 3) % 4]; }
  return out;
}
function net() {
  const s = 10, face = 3 * s + 3, known = fixed(), mine = Object.fromEntries(Object.entries(SPOTS).map(([k, at]) => [at, k]));
  return `<svg width="360" viewBox="0 0 ${4 * face - 3} ${3 * face - 3}" role="group" aria-label="Unfolded cube">${FACES.flatMap(f => [...Array(9).keys()].map(i => {
    const at = f + i, name = mine[at], c = name ? filled[name] : known[at];
    return `<rect x="${AT[f][0] * face + (i % 3) * s}" y="${AT[f][1] * face + Math.floor(i / 3) * s}" width="${s - .8}" height="${s - .8}" rx="1.4" class="ncell${name ? ' can' : ''}" ${name ? `data-spot="${name}" tabindex="0" role="button" aria-label="${name}${c ? `, ${NAMES[c]}` : ', empty'}"` : ''} fill="${c ? `var(--c-${c})` : 'var(--raised)'}" ${name && !c ? 'stroke="var(--muted)" stroke-width=".6"' : ''}/>`;
  })).join('')}</svg>`;
}

function renderLookup(el) {
  const gen = S.gen; let token = 0;
  const by = store.getItem('rouxLook') === 'tap' ? 'tap' : 'type';
  el.innerHTML = `<div class="seg twomodes"><button data-by="type" class="${by === 'type' ? 'on' : ''}">From a scramble</button><button data-by="tap" class="${by === 'tap' ? 'on' : ''}">From your cube</button></div>
    <p>With both blocks and the corners done, 184,320 positions of the last six edges are left. The app knows the shortest ways for every one of them. Hold the cube with yellow on top and green in front.</p><div id="rin"></div><div id="rout"></div>`;
  el.querySelectorAll('[data-by]').forEach(b => { b.onclick = () => { store.setItem('rouxLook', b.dataset.by); go('lookup'); }; });
  const solve = async body => {
    const mine = ++token; $('#rbad').textContent = '';
    try {
      const r = await post('/api/roux/lse', body); if (gen !== S.gen || mine !== token) return;
      const row = a => `<div class="algrow"><div class="ralg"><span class="alg">${esc(a) || 'nothing to do'}</span></div><span class="meta">${movesWord(a ? a.split(' ').length : 0)}</span>${a ? `<button class="sm" data-alg="${esc(a)}">Watch</button>` : ''}</div>`;
      const n = r.ways[0] ? r.ways[0].split(' ').length : 0;
      $('#rout').innerHTML = `<div id="rwatch"></div><h2>${n ? `Solved in ${movesWord(n)}` : 'These edges are solved'}</h2>${n ? `<p class="muted">No way is shorter. Where there are several, the order is our own judgement: fewer forward M turns first, then fewer half turns. It is not a measured speed.</p>${r.ways.map(row).join('')}
        <h2>In the three steps</h2><p class="muted">The way you would do it in a solve, each step as short as it can be.</p>${r.steps.map(s => `<h3>${SAYS[s.step]}</h3>${row(s.alg)}`).join('')}<p class="muted">Edges showing no white or yellow up or down: ${r.bad}.</p>` : ''}`;
      const watch = alg => mountPlayer($('#rwatch'), { setup: r.setup, alg, size: 200 });
      watch(n ? r.ways[0] : '');
      $('#rout').querySelectorAll('[data-alg]').forEach(b => { b.onclick = () => { watch(b.dataset.alg).play(); $('#rwatch').scrollIntoView({ block: 'nearest' }); }; });
    } catch (e) { if (gen === S.gen && mine === token) { $('#rbad').textContent = e.message; $('#rout').innerHTML = ''; } }
  };
  if (by === 'type') {
    $('#rin').innerHTML = `<form class="row"><input id="rscr" class="alg grow" aria-label="Scramble" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="M U M' U2 M U'"><button class="primary">Look it up</button></form><p class="muted">Moves on a solved cube that leave both blocks and the corners in place, for example M and U turns, or a corner alg.</p><p class="bad" id="rbad" role="alert"></p>`;
    $('#rin form').onsubmit = e => { e.preventDefault(); solve({ scramble: $('#rscr').value }); };
    return;
  }
  const draw = () => {
    const left = Object.keys(SPOTS).filter(k => !filled[k]).length;
    $('#rin').innerHTML = `<p>Choose a colour and tap a sticker. Fill in the twelve stickers of the six edges, the top centre, and the front sticker of the top front right corner.</p>
      <div class="twoown btap">${net()}<div class="opal">${Object.entries(NAMES).map(([k, name]) => `<button data-c="${k}" class="${k === colour ? 'primary' : ''}" aria-pressed="${k === colour}"><i style="background:var(--c-${k})"></i>${name}</button>`).join('')}</div></div>
      <p class="row"><button class="primary" data-solve ${left ? 'disabled' : ''}>Look it up</button><button class="ghost" data-clear>Clear all</button><span class="muted">${left ? `${left} still empty` : ''}</span></p><p class="bad" id="rbad" role="alert"></p>`;
  };
  const tap = name => { filled[name] = colour; draw(); $('#rout').innerHTML = ''; $(`#rin [data-spot="${name}"]`)?.focus({ preventScroll: true }); };
  $('#rin').onclick = e => {
    const spot = e.target.closest('[data-spot]')?.dataset.spot, b = e.target.closest('button');
    if (spot) tap(spot);
    else if (b?.dataset.c) { colour = b.dataset.c; draw(); }
    else if (b && 'clear' in b.dataset) { filled = {}; draw(); $('#rout').innerHTML = ''; }
    else if (b && 'solve' in b.dataset) solve({ stickers: filled });
  };
  $('#rin').onkeydown = e => {
    const spot = e.target.closest?.('[data-spot]')?.dataset.spot, k = e.key.toUpperCase();
    if (spot && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(spot); }
    else if (NAMES[k] && !e.ctrlKey && !e.metaKey) { e.preventDefault(); colour = k; if (spot) tap(spot); else draw(); }
  };
  draw();
}
