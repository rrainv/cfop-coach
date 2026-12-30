// FTO: library, study plan, lessons, practice and a case finder. An event of its own, with its own puzzle.
import { $, esc, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { LESSONS } from './fto-text.js';
import { only } from './fto-rules.js';
import { FT, SETS, algHtml, picOf, player } from './fto-data.js';
import { M, renderLibrary, openFto } from './fto-lib.js';
import { renderFtoPlan } from './fto-plan.js';
import { TASKS, renderTask } from './fto-tasks.js';
import { renderFinder } from './fto-find.js';
import { algDrill, nameDrill, pick } from './event-drill.js';
import { threadDrill } from './event-thread.js';
import { movesWord } from './event-data.js';
import { nextLesson, mountStart } from './events.js';
import { renderLevels } from './levels.js';
import { doneBox, introHtml, isDone, partsHtml } from './lesson-parts.js';
import { mountLessonCases } from './lesson-cases.js';

const go = (arg = '') => switchTab('fto', arg);
const opened = () => (store.getItem('ftoOpened') || '').split(',').filter(Boolean);
const SUB = { case: 'library', lesson: 'lessons' };
/** Which entry of the menu a page of the FTO belongs to. */
export const ftoSub = arg => { const t = (arg || 'library').split(':')[0]; return SUB[t] || t; };
export function renderFto(arg = '') {
  cancelTimers(); FT.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':');
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  if (tab === 'library') { if (id !== undefined) store.setItem('ftoSet', id); return renderLibrary(); }
  if (tab === 'case') return renderLibrary(id);
  if (tab === 'plan') return renderFtoPlan();
  if (tab === 'levels') return renderLevels('fto');
  $('#view').innerHTML = `<div class="page">${head({ lessons: 'FTO lessons', practice: 'FTO practice', solver: 'FTO case finder' }[tab] || 'FTO')}<div id="fto"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ practice: renderPractice, solver: renderFinder }[tab] || renderLessons)($('#fto'), id);
}

// ---- lessons
function renderLessons(el) {
  const next = nextLesson('fto', LESSONS, id => opened().includes(id)); let level = '';
  el.innerHTML = '<div id="tstart"></div>' + LESSONS.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${isDone('fto', l.id) ? 'Done' : opened().includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
  mountStart($('#tstart'), 'fto', () => go('lessons'));
}
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('ftoOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">FTO lessons</button>')}${introHtml(l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.set ? '<div id="llist"></div>' : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('fto', l.id)}${l.link ? `<button data-go="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; player(el, { setup: c.setup, alg: c.alg, size: 220, paint: only(c.see), back: c.back }); });
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'), c = e.target.closest('[data-open]'); if (b) go(b.dataset.go); else if (c) openFto(c.dataset.open); };
  if (!l.set) return;
  await FT.load(); if (gen !== S.gen) return;
  const list = FT.cases.filter(c => c.set === l.set); mountLessonCases($('#llist'), { event: 'fto', cases: list, pic: picOf, alg: algHtml, active: FT.active, count: movesWord, views: [['flat', 'Top'], ['3d', '3D'], ['net', 'Unfolded']], home: list[0].view });
}

// ---- practice
const MODES = [['alg', 'Do the alg'], ['name', 'Which case'], ['thread', 'Pick up the thread']];
M.quiz = {
  ask: 'Which case is this? The top may be turned. Drag the puzzle to look around it.', few: 6,
  groups: () => SETS.map(([s, name]) => [s, name, FT.cases.filter(c => c.set === s)]).filter(g => g[2].length > 1),
  turned: c => c.set === 'centre3' ? '' : pick(['', 'U', "U'"]) };
async function renderPractice(el, want) {
  const gen = S.gen; await FT.load(); if (gen !== S.gen) return;
  const cases = FT.cases.length ? MODES : [];
  const mode = cases.some(m => m[0] === want) || TASKS[want] ? want : [...cases.map(m => m[0]), ...Object.keys(TASKS)].includes(store.getItem('ftoMode')) ? store.getItem('ftoMode') : 'centre';
  store.setItem('ftoMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds">${cases.length ? `<div><span class="muted">Cases</span><div class="seg wrapseg">${cases.map(tab).join('')}</div></div>` : ''}<div><span class="muted">Your own way</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>`;
  return TASKS[mode] ? renderTask($('#tq'), mode) : mode === 'name' ? nameDrill($('#tq'), M) : mode === 'thread' ? threadDrill($('#tq'), M) : algDrill($('#tq'), M);
}
