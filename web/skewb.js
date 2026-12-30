// Skewb: library, study plan, lessons, practice and a solver. An event of its own, with its own puzzle.
import { $, esc, api, post, S, cancelTimers, head } from './core.js';
import { preview } from './solver-preview.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { LESSONS } from './skewb-text.js';
import { SK, algHtml, picOf, player } from './skewb-data.js';
import { K, renderLibrary, openSkewb } from './skewb-lib.js';
import { renderSkewbPlan } from './skewb-plan.js';
import { TASKS, WORD, renderTask } from './skewb-tasks.js';
import { algDrill, nameDrill, pick } from './event-drill.js';
import { threadDrill } from './event-thread.js';
import { movesWord } from './event-data.js';
import { nextLesson, mountStart } from './events.js';
import { renderLevels } from './levels.js';
import { fromWca, mountSkewb, skewbNet } from './skewb3d.js';
import { mountSkewbNet } from './skewb-net.js';
import { doneBox, introHtml, isDone, partsHtml } from './lesson-parts.js';
import { mountLessonCases } from './lesson-cases.js';

const go = (arg = '') => switchTab('skewb', arg);
const opened = () => (store.getItem('skewbOpened') || '').split(',').filter(Boolean);
const SUB = { case: 'library', lesson: 'lessons' };
/** Which entry of the menu a page of the Skewb belongs to. */
export const skewbSub = arg => { const t = (arg || 'library').split(':')[0]; return SUB[t] || t; };
export function renderSkewb(arg = '') {
  cancelTimers(); SK.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':');
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  if (tab === 'library') { if (id !== undefined) store.setItem('skewbSet', id); return renderLibrary(); }
  if (tab === 'case') return renderLibrary(id);
  if (tab === 'plan') return renderSkewbPlan();
  if (tab === 'levels') return renderLevels('skewb');
  $('#view').innerHTML = `<div class="page">${head({ lessons: 'Skewb lessons', practice: 'Skewb practice', solver: 'Skewb solver' }[tab] || 'Skewb')}<div id="skewb"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ practice: renderPractice, solver: renderSolver }[tab] || renderLessons)($('#skewb'), id);
}

// ---- lessons
function renderLessons(el) {
  const next = nextLesson('skewb', LESSONS, id => opened().includes(id)); let level = '';
  el.innerHTML = '<div id="tstart"></div>' + LESSONS.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${isDone('skewb', l.id) ? 'Done' : opened().includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
  mountStart($('#tstart'), 'skewb', () => go('lessons'));
}
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('skewbOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">Skewb lessons</button>')}${introHtml(l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.list ? '<div id="llist"></div>' : ''}${l.tail ? `<p>${esc(l.tail)}</p>` : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('skewb', l.id)}${l.link ? `<button data-go="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise the cases</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; player(el, { setup: `${fromWca(c.scramble || '')} ${c.setup}`, alg: c.alg, size: 210, left: c.left }); });
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'), c = e.target.closest('[data-open]'); if (b) go(b.dataset.go); else if (c) openSkewb(c.dataset.open); };
  if (!l.list) return;
  await SK.load(); if (gen !== S.gen) return;
  mountLessonCases($('#llist'), { event: 'skewb', cases: SK.cases.filter(c => c.set === l.list), pic: picOf, alg: algHtml, active: SK.active, count: movesWord, views: [['flat', 'From above'], ['3d', '3D']], home: 'flat' });
}

// ---- practice
const MODES = [['alg', 'Do the alg'], ['name', 'Which case'], ['thread', 'Pick up the thread']];
K.quiz = {
  ask: 'Which case is this? The puzzle may be turned to another side. Drag it to look around it.',
  groups: () => [['corners', 'Corners: Pi or Peanut', SK.cases.filter(c => c.set === 'corners')], ...['L4C', 'L5C'].map(g => [g, `Centres: ${g}`, SK.cases.filter(c => c.set === 'centres' && c.group === g)]),
    ...[...new Set(SK.cases.filter(c => c.set === 'all').map(c => c.group))].map(g => [g, `All at once: ${g}`, SK.cases.filter(c => c.set === 'all' && c.group === g)]),
    ['twist-corners', 'Twisted corner: corners first', SK.cases.filter(c => c.set === 'twist-corners')], ...['front', 'right'].map(w => [`twist-${w}`, `Twisted corner, one alg: white ${w === 'front' ? 'in front' : 'on the right'}`, SK.cases.filter(c => c.set === 'twist' && c.group.endsWith(w === 'front' ? 'in front' : 'on the right'))])].filter(g => g[2].length > 1),
  turned: c => c.set.startsWith('twist') ? '' : pick(['', 'y', "y'", 'y2']) };
async function renderPractice(el, want) {
  const mode = MODES.some(m => m[0] === want) || TASKS[want] ? want : store.getItem('skewbMode') || 'alg', gen = S.gen; await SK.load();
  if (gen !== S.gen) return;
  store.setItem('skewbMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds"><div><span class="muted">Cases</span><div class="seg wrapseg">${MODES.map(tab).join('')}</div></div><div><span class="muted">The whole solve</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>`;
  return TASKS[mode] ? renderTask($('#tq'), mode) : mode === 'name' ? nameDrill($('#tq'), K) : mode === 'thread' ? threadDrill($('#tq'), K) : algDrill($('#tq'), K);
}

// ---- solver
function renderSolver(el) {
  const own = store.getItem('skewbSolver') === 'own', gen = S.gen;
  el.innerHTML = `<div class="seg twomodes"><button data-by="scramble" class="${own ? '' : 'on'}">From a scramble</button><button data-by="own" class="${own ? 'on' : ''}">From your Skewb</button></div>
    <p>The app knows all 3,149,280 positions. Every one can be solved in 11 moves or fewer, and it shows you the shortest ways.</p><div id="tin"></div><div id="tout"></div>`;
  el.querySelectorAll('[data-by]').forEach(b => { b.onclick = () => { store.setItem('skewbSolver', b.dataset.by); go('solver'); }; });
  const open = id => SK.by[id] ? `<button class="sm ghost" data-case="${id}">${esc(SK.by[id].name)}</button>` : '';
  const row = (alg, words, ids = []) => `<div class="algrow"><div class="ralg"><span class="alg">${esc(alg) || 'nothing to do'}</span></div><span class="meta">${esc(words)}</span>${ids.map(open).join('')}${alg ? `<button class="sm" data-alg="${esc(alg)}">Watch</button>` : ''}</div>`;
  const show = r => {
    if (gen !== S.gen) return;
    const first = r.cases[0], mine = first ? r.cases.filter(c => c.bottom === first.bottom && SK.by[c.case]) : [];
    $('#tout').innerHTML = `<div class="twoout"><div>${skewbNet(r.net)}</div><div id="twatch"></div></div>
      ${mine.map(c => { const k = SK.by[c.case]; return `<div class="panel along named">${picOf(k, 120)}<div><b>${k.set === 'corners' ? `The corners are a ${esc(k.name)}` : `This is ${esc(k.name)}`}</b><p class="muted">Hold it with ${c.bottom} at the bottom and ${c.front} in front. ${esc(k.clue)}</p></div><button data-case="${k.id}">Open the case</button></div>`; }).join('')}
      <h2>${r.moves ? `Solved in ${movesWord(r.moves)}` : 'This Skewb is solved'}</h2>${r.moves ? `<p class="muted">Hold it as in the picture. The letters are those of the algs, not those of a scramble. ${r.solutions.length === 1 ? 'There is no other way this short.' : 'All of these are equally short.'}</p>${r.solutions.slice(0, 8).map(s => row(s, '')).join('')}` : ''}
      ${r.moves > 1 ? `<h2>Short layers</h2><p class="muted">What each one leaves: the corners, and the case for one alg.</p>${r.ways.map(w => row(w.alg, `${WORD[w.colour].toLowerCase()}, ${w.moves ? movesWord(w.moves) : 'done already'}`, [w.corners, w.case])).join('')}` : ''}`;
    const watch = alg => mountSkewb($('#twatch'), { net: r.net, alg, size: 210 });
    if (r.moves) watch(r.solutions[0]);
    $('#tout').querySelectorAll('[data-case]').forEach(b => { b.onclick = () => openSkewb(b.dataset.case); });
    $('#tout').querySelectorAll('[data-alg]').forEach(b => { b.onclick = () => { watch(b.dataset.alg).play(); $('#twatch').scrollIntoView({ block: 'nearest' }); }; });
  };
  const solve = async body => { await SK.load(); return post('/api/skewb/solve', body); };
  if (own) { mountSkewbNet($('#tin'), async faces => { try { show(await solve({ faces })); $('#tout').scrollIntoView({ block: 'nearest' }); return null; } catch (e) { $('#tout').innerHTML = ''; return e.message; } }); return; }
  $('#tin').innerHTML = `<form class="row"><input id="tscr" class="alg grow" aria-label="Scramble" autocomplete="off" spellcheck="false" placeholder="R' B' L U R U' B R' U' L' R"><button class="primary">Solve it</button><button type="button" id="trnd">New scramble</button></form><p class="muted">White on top and green in front. The scramble is read with the letters of the WCA.</p><p class="bad" id="tbad" role="alert"></p>`;
  const still = preview($('#tscr'), $('#tout'), 'skewb', skewbNet, 'the Skewb');
  const run = async () => { still(); $('#tbad').textContent = ''; try { show(await solve({ scramble: $('#tscr').value.trim() })); } catch (e) { if (gen === S.gen) { $('#tbad').textContent = e.message; } } };
  $('#tin form').onsubmit = e => { e.preventDefault(); run(); };
  $('#trnd').onclick = async () => { const r = await api('/api/scramble?event=skewb'); if (gen !== S.gen) return; $('#tscr').value = r.scramble; run(); };
}
