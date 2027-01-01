// Square-1: library, study plan, lessons, practice and a case finder. An event of its own, with its own puzzle.
import { COURSE } from './sq-course.js';
import { courseLesson, courseList, coursePage } from './course.js';
import { $, esc, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { LESSONS } from './sq-text.js';
import { SQ, SETS, algHtml, picOf, player, slicesWord } from './sq-data.js';
import { M, renderLibrary, openSq } from './sq-lib.js';
import { renderSqPlan } from './sq-plan.js';
import { TASKS, renderTask } from './sq-tasks.js';
import { renderFinder } from './sq-find.js';
import { renderParity } from './sq-parity.js';
import { algDrill, nameDrill, pick } from './event-drill.js';
import { examOf, renderExam } from './exam.js';
import { threadDrill } from './event-thread.js';
import { renderLevels } from './levels.js';
import { doneBox, isDone, partsHtml } from './lesson-parts.js';
import { addDepth, introOf } from './lesson-depth.js';
import { SQUARE1 } from './depth-sq-text.js';
import { mountLessonCases } from './lesson-cases.js';
addDepth(SQUARE1);

const go = (arg = '') => arg === 'timer' ? switchTab('timer', 'square1') : switchTab('sq', arg);
const opened = () => (store.getItem('sqOpened') || '').split(',').filter(Boolean);
export function renderSq(arg = '') {
  cancelTimers(); SQ.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':');
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  if (tab === 'library') { if (id !== undefined) store.setItem('sqSet', id); return renderLibrary(); }
  if (tab === 'case') return renderLibrary(id);
  if (tab === 'plan') return renderSqPlan();
  if (tab === 'levels') return renderLevels('sq');
  if (tab === 'parity') return renderParity((arg || '').split(':').slice(1));
  $('#view').innerHTML = `<div class="page">${head({ lessons: 'Square-1 lessons', checkup: 'Square-1 check-up', stuck: 'Square-1: stuck?', practice: 'Square-1 practice', solver: 'Square-1 case finder' }[tab] || 'Square-1')}<div id="sq"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ practice: renderPractice, solver: renderFinder }[tab] || (tab === 'checkup' || tab === 'stuck' ? el => coursePage(el, COURSE, tab) : renderLessons))($('#sq'), id);
}

// ---- lessons
const renderLessons = el => courseList(el, COURSE, id => opened().includes(id));
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('sqOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">Square-1 lessons</button>')}${introOf('sq', l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep" data-own-steps><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.list ? '<div id="llist"></div>' : ''}${l.tail ? `<p>${esc(l.tail)}</p>` : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('sq', l.id)}${l.link ? `<button data-go="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise the cases</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; player(el, { setup: c.setup, alg: c.alg, size: 220, step: c.step }); });
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'), c = e.target.closest('[data-open]'); if (b) go(b.dataset.go); else if (c) openSq(c.dataset.open); };
  const steps = courseLesson(COURSE, l);                       // the steps move what is on the page, and the cases below go into it
  if (!l.list) return steps;
  await SQ.load(); if (gen !== S.gen) return;
  mountLessonCases($('#llist'), { event: 'sq', cases: l.list.map(id => SQ.by[id]), pic: picOf, alg: algHtml, active: SQ.active, count: slicesWord, views: [['flat', 'Both layers'], ['3d', '3D']], home: 'flat' });
}

// ---- practice
const MODES = [['alg', 'Do the alg'], ['exam', 'Set exam'], ['name', 'Which case'], ['thread', 'Pick up the thread']];
M.midway = c => ({ case: c });            // its still picture is painted for the case
M.quiz = {
  ask: 'Which case is this? The top is on the left, seen from above, and the bottom on the right, seen from below. Either layer may be turned.', few: 6,
  groups: () => SETS.map(([s, name]) => [s, name, SQ.cases.filter(c => c.set === s)]),
  turned: () => `${pick([0, 3, 6, -3])},${pick([0, 3, 6, -3])}` };
async function renderPractice(el, want) {
  const mode = MODES.some(m => m[0] === want) || TASKS[want] ? want : store.getItem('sqMode') || 'alg', gen = S.gen; await SQ.load();
  if (gen !== S.gen) return;
  store.setItem('sqMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds"><div><span class="muted">Cases</span><div class="seg wrapseg">${MODES.map(tab).join('')}</div></div><div><span class="muted">Your own way</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>`;
  return mode === 'exam' ? renderExam($('#tq'), examOf(M)) : TASKS[mode] ? renderTask($('#tq'), mode) : mode === 'name' ? nameDrill($('#tq'), M) : mode === 'thread' ? threadDrill($('#tq'), M) : algDrill($('#tq'), M);
}
