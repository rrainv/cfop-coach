// Pyraminx: library, study plan, lessons, practice and a solver. An event of its own, with its own puzzle.
import { $, esc, api, post, S, cancelTimers, head } from './core.js';
import { preview } from './solver-preview.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { LESSONS } from './pyra-text.js';
import { SP, SETS, algHtml, picOf, player } from './pyra-data.js';
import { P, renderLibrary, openPyra } from './pyra-lib.js';
import { renderPyraPlan } from './pyra-plan.js';
import { TASKS, renderTask } from './pyra-tasks.js';
import { algDrill, nameDrill, pick } from './event-drill.js';
import { threadDrill } from './event-thread.js';
import { movesWord } from './event-data.js';
import { nextLesson, mountStart } from './events.js';
import { renderLevels } from './levels.js';
import { mountPyra, pyraNet } from './pyra3d.js';
import { mountPyraNet } from './pyra-net.js';
import { doneBox, introHtml, isDone, partsHtml } from './lesson-parts.js';
import { mountLessonCases } from './lesson-cases.js';

const go = (arg = '') => switchTab('pyra', arg);
const opened = () => (store.getItem('pyraOpened') || '').split(',').filter(Boolean);
const SUB = { case: 'library', lesson: 'lessons' };
/** Which entry of the menu a page of the Pyraminx belongs to. */
export const pyraSub = arg => { const t = (arg || 'library').split(':')[0]; return SUB[t] || t; };
export function renderPyra(arg = '') {
  cancelTimers(); SP.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':');
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  if (tab === 'library') { if (id !== undefined) store.setItem('pyraSet', id); return renderLibrary(); }
  if (tab === 'case') return renderLibrary(id);
  if (tab === 'plan') return renderPyraPlan();
  if (tab === 'levels') return renderLevels('pyra');
  $('#view').innerHTML = `<div class="page">${head({ lessons: 'Pyraminx lessons', practice: 'Pyraminx practice', solver: 'Pyraminx solver' }[tab] || 'Pyraminx')}<div id="pyra"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ practice: renderPractice, solver: renderSolver }[tab] || renderLessons)($('#pyra'), id);
}

// ---- lessons
function renderLessons(el) {
  const next = nextLesson('pyra', LESSONS, id => opened().includes(id)); let level = '';
  el.innerHTML = '<div id="tstart"></div>' + LESSONS.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${isDone('pyra', l.id) ? 'Done' : opened().includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
  mountStart($('#tstart'), 'pyra', () => go('lessons'));
}
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('pyraOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">Pyraminx lessons</button>')}${introHtml(l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.list ? '<div id="llist"></div>' : ''}${l.tail ? `<p>${esc(l.tail)}</p>` : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('pyra', l.id)}${l.link ? `<button data-go="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise the cases</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; player(el, { setup: c.setup, alg: c.alg, size: 210 }); });
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'), c = e.target.closest('[data-open]'); if (b) go(b.dataset.go); else if (c) openPyra(c.dataset.open); };
  if (!l.list) return;
  await SP.load(); if (gen !== S.gen) return;
  mountLessonCases($('#llist'), { event: 'pyra', cases: SP.cases.filter(c => c.set === l.list), pic: picOf, alg: algHtml, active: SP.active, count: movesWord, views: [['flat', 'Unfolded'], ['3d', '3D']], home: 'flat' });
}

// ---- practice
const MODES = [['alg', 'Do the alg'], ['name', 'Which case'], ['thread', 'Pick up the thread']];
P.quiz = {
  ask: 'Which case is this? The colours can be others, and the top can be turned. Drag the puzzle to look around it.', few: c => c.set === 'vfront' ? 8 : 0,
  groups: () => [['l3e', 'Last three edges', SP.cases.filter(c => c.set === 'l3e')], ...[...new Set(SP.cases.filter(c => c.set === 'l4e').map(c => c.group))].map(g => [g, `Last four: ${g.toLowerCase()}`, SP.cases.filter(c => c.set === 'l4e' && c.group === g)]),
    ...['left', 'right'].map(y => [y, `Last four: yellow edge at the top ${y}`, SP.cases.filter(c => c.set === 'l4e' && c.yellow === y)]), ['turn', 'Turn the corners', SP.cases.filter(c => c.set === 'turn')], ['base', 'Bottom edges', SP.cases.filter(c => c.set === 'base')], ['flip', 'Flipped V edge', SP.cases.filter(c => c.set === 'flip')], ['vleft', 'Left V edge flipped', SP.cases.filter(c => c.set === 'vleft')], ['vfront', 'V edge in front', SP.cases.filter(c => c.set === 'vfront')]],
  turned: c => c.set === 'l3e' ? `${pick(['', 'y', "y'"])} ${pick(['', 'U', "U'"])}` : ['l4e', 'flip', 'vleft', 'vfront'].includes(c.set) ? pick(['', 'U', "U'"]) : pick(['', 'y', "y'"]) };
async function renderPractice(el, want) {
  const mode = MODES.some(m => m[0] === want) || TASKS[want] ? want : store.getItem('pyraMode') || 'alg', gen = S.gen; await SP.load();
  if (gen !== S.gen) return;
  store.setItem('pyraMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds"><div><span class="muted">Cases</span><div class="seg wrapseg">${MODES.map(tab).join('')}</div></div><div><span class="muted">The whole solve</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>`;
  return TASKS[mode] ? renderTask($('#tq'), mode) : mode === 'name' ? nameDrill($('#tq'), P) : mode === 'thread' ? threadDrill($('#tq'), P) : algDrill($('#tq'), P);
}

// ---- solver
const WAY = { v: ['Short Vs', 'A layer without one edge, then one alg for the last four.'], layer: ['Whole layers', 'Then one alg for the last three edges.'], top: ['Tops', 'Three edges around one corner, then the corners below, then the bottom edges.'] };
function renderSolver(el) {
  const own = store.getItem('pyraSolver') === 'own', gen = S.gen;
  el.innerHTML = `<div class="seg twomodes"><button data-by="scramble" class="${own ? '' : 'on'}">From a scramble</button><button data-by="own" class="${own ? 'on' : ''}">From your Pyraminx</button></div>
    <p>The app knows all 933,120 positions of the corners and edges. Every one can be solved in 11 moves or fewer, tips not counted, and it shows you the shortest ways.</p><div id="tin"></div><div id="tout"></div>`;
  el.querySelectorAll('[data-by]').forEach(b => { b.onclick = () => { store.setItem('pyraSolver', b.dataset.by); go('solver'); }; });
  const row = (alg, words, leaves) => `<div class="algrow"><div class="ralg"><span class="alg">${esc(alg) || 'nothing to do'}</span></div><span class="meta">${esc(words)}</span>${SP.by[leaves] ? `<button class="sm ghost" data-case="${leaves}">${esc(SP.by[leaves].name)}</button>` : ''}${alg ? `<button class="sm" data-alg="${esc(alg)}">Watch</button>` : ''}</div>`;
  const show = r => {
    if (gen !== S.gen) return;
    const first = r.cases[0], named = first && SP.by[first.case], all = s => `${s} ${r.tips}`.trim();
    $('#tout').innerHTML = `<div class="twoout"><div>${pyraNet(r.net)}</div><div id="twatch"></div></div>
      ${named ? `<div class="panel along named">${picOf(named, 120)}<div><b>This is ${esc(named.name)}</b><p class="muted">Hold it with ${first.bottom} at the bottom and ${first.front} in front. ${esc(named.clue)}</p></div><button class="primary" data-case="${named.id}">Open the case</button></div>` : ''}
      <h2>${r.moves ? `Solved in ${movesWord(r.moves)}` : r.tips ? 'Only tips are left' : 'This Pyraminx is solved'}</h2>${r.moves || r.tips ? `<p class="muted">Hold it as in the picture.${r.tips ? ' The small letters at the end are the tips. They do not count here.' : ''} ${r.moves ? r.solutions.length === 1 ? 'There is no other way this short.' : 'All of these are equally short.' : ''}</p>${(r.moves ? r.solutions.slice(0, 8) : ['']).map(s => row(all(s), '')).join('')}` : ''}
      ${r.moves > 1 ? Object.entries(WAY).map(([k, [t, about]]) => `<h2>${t}</h2><p class="muted">${about}</p>${r.ways[k].map(w => row(w.alg, `${k === 'top' ? 'across from ' : ''}${{ G: 'green', R: 'red', B: 'blue', Y: 'yellow' }[w.colour]}, ${w.moves ? movesWord(w.moves) : 'done already'}`, w.case)).join('')}`).join('') : ''}`;
    const watch = alg => mountPyra($('#twatch'), { net: r.net, alg, size: 210 });
    if (r.moves || r.tips) watch(all(r.solutions[0]));
    $('#tout').querySelectorAll('[data-case]').forEach(b => { b.onclick = () => openPyra(b.dataset.case); });
    $('#tout').querySelectorAll('[data-alg]').forEach(b => { b.onclick = () => { watch(b.dataset.alg).play(); $('#twatch').scrollIntoView({ block: 'nearest' }); }; });
  };
  const solve = async body => { await SP.load(); return post('/api/pyra/solve', body); };
  if (own) { mountPyraNet($('#tin'), async faces => { try { show(await solve({ faces })); $('#tout').scrollIntoView({ block: 'nearest' }); return null; } catch (e) { $('#tout').innerHTML = ''; return e.message; } }); return; }
  $('#tin').innerHTML = `<form class="row"><input id="tscr" class="alg grow" aria-label="Scramble" autocomplete="off" spellcheck="false" placeholder="L' U' B R L' B U' B U R' U l b'"><button class="primary">Solve it</button><button type="button" id="trnd">New scramble</button></form><p class="muted">Yellow at the bottom and green in front.</p><p class="bad" id="tbad" role="alert"></p>`;
  const still = preview($('#tscr'), $('#tout'), 'pyra', pyraNet, 'the Pyraminx');
  const run = async () => { still(); $('#tbad').textContent = ''; try { show(await solve({ scramble: $('#tscr').value.trim() })); } catch (e) { if (gen === S.gen) { $('#tbad').textContent = e.message; } } };
  $('#tin form').onsubmit = e => { e.preventDefault(); run(); };
  $('#trnd').onclick = async () => { const r = await api('/api/scramble?event=pyra'); if (gen !== S.gen) return; $('#tscr').value = r.scramble; run(); };
}
