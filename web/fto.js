// FTO: library, study plan, lessons, practice and a case finder. An event of its own, with its own puzzle.
import { COURSE } from './fto-course.js';
import { courseLesson, courseList, coursePage } from './course.js';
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
import { examOf, renderExam } from './exam.js';
import { threadDrill } from './event-thread.js';
import { movesWord } from './event-data.js';
import { renderLevels } from './levels.js';
import { doneBox, isDone, partsHtml } from './lesson-parts.js';
import { addDepth, introOf } from './lesson-depth.js';
import { FTO } from './depth-fto-text.js';
import { mountLessonCases } from './lesson-cases.js';
addDepth(FTO);

const go = (arg = '') => arg === 'timer' ? switchTab('timer', 'fto') : switchTab('fto', arg);
const opened = () => (store.getItem('ftoOpened') || '').split(',').filter(Boolean);
export function renderFto(arg = '') {
  cancelTimers(); FT.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':');
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  if (tab === 'library') { if (id !== undefined) store.setItem('ftoSet', id); return renderLibrary(); }
  if (tab === 'case') return renderLibrary(id);
  if (tab === 'plan') return renderFtoPlan();
  if (tab === 'levels') return renderLevels('fto');
  $('#view').innerHTML = `<div class="page">${head({ lessons: 'FTO lessons', checkup: 'FTO check-up', stuck: 'FTO: stuck?', practice: 'FTO practice', solver: 'FTO case finder' }[tab] || 'FTO')}<div id="fto"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ practice: renderPractice, solver: renderFinder }[tab] || (tab === 'checkup' || tab === 'stuck' ? el => coursePage(el, COURSE, tab) : renderLessons))($('#fto'), id);
}

// ---- lessons
const renderLessons = el => courseList(el, COURSE, id => opened().includes(id));
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('ftoOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">FTO lessons</button>')}${introOf('fto', l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep" data-own-steps><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.set ? '<div id="llist"></div>' : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('fto', l.id)}${l.link ? `<button data-go="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; player(el, { setup: c.setup, alg: c.alg, size: 220, paint: only(c.see), back: c.back }); });
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'), c = e.target.closest('[data-open]'); if (b) go(b.dataset.go); else if (c) openFto(c.dataset.open); };
  const steps = courseLesson(COURSE, l);                       // the steps move what is on the page, and the cases below go into it
  if (!l.set) return steps;
  await FT.load(); if (gen !== S.gen) return;
  const list = FT.cases.filter(c => c.set === l.set); mountLessonCases($('#llist'), { event: 'fto', cases: list, pic: picOf, alg: algHtml, active: FT.active, count: movesWord, views: [['flat', 'Top'], ['3d', '3D'], ['net', 'Unfolded']], home: list[0].view });
}

// ---- practice
const MODES = [['alg', 'Do the alg'], ['exam', 'Set exam'], ['name', 'Which case'], ['thread', 'Pick up the thread']];
M.quiz = {
  ask: 'Which case is this? The top may be turned. Drag the puzzle to look around it.', few: 6,
  groups: () => SETS.map(([s, name]) => [s, name, FT.cases.filter(c => c.set === s)]).filter(g => g[2].length > 1),
  turned: c => (c.like || c.set) === 'centre3' ? '' : pick(['', 'U', "U'"]) };
async function renderPractice(el, want) {
  const gen = S.gen; await FT.load(); if (gen !== S.gen) return;
  const cases = FT.cases.length ? MODES : [];
  const mode = cases.some(m => m[0] === want) || TASKS[want] ? want : [...cases.map(m => m[0]), ...Object.keys(TASKS)].includes(store.getItem('ftoMode')) ? store.getItem('ftoMode') : 'centre';
  store.setItem('ftoMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds">${cases.length ? `<div><span class="muted">Cases</span><div class="seg wrapseg">${cases.map(tab).join('')}</div></div>` : ''}<div><span class="muted">Your own way</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>`;
  return mode === 'exam' ? renderExam($('#tq'), examOf(M)) : TASKS[mode] ? renderTask($('#tq'), mode) : mode === 'name' ? nameDrill($('#tq'), M) : mode === 'thread' ? threadDrill($('#tq'), M) : algDrill($('#tq'), M);
}
