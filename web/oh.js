// One-handed solving: library, study plan, lessons, practice and a case finder. The cases are those of the 3x3, the algs are chosen for one hand.
import { renderExample } from './event-examples.js';
import { COURSE } from './oh-course.js';
import { courseLesson, courseList, coursePage } from './course.js';
import { $, esc, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { LESSONS as ALL } from './oh-text.js';
import { OH, algHtml, depthForHand, handHtml, forHand, handNow, picOf, player, setHand } from './oh-data.js';
import { O, renderLibrary, openOh } from './oh-lib.js';
import { renderOhPlan } from './oh-plan.js';
import { TASKS, renderTask } from './oh-tasks.js';
import { renderFinder } from './oh-find.js';
import { topFirst, undone } from './reading.js';
import { algDrill, nameDrill, pick } from './event-drill.js';
import { examOf, renderExam } from './exam.js';
import { movesWord } from './event-data.js';
import { renderLevels } from './levels.js';
import { doneBox, isDone, partsHtml } from './lesson-parts.js';
import { addDepth, introOf } from './lesson-depth.js';
import { ONEHAND } from './depth-oh-text.js';
import { mountLessonCases } from './lesson-cases.js';

const go = (arg = '') => arg === 'timer' ? switchTab('timer', '3x3-oh') : switchTab('oh', arg);
let LESSONS = ALL;                                         // in the words of the hand you use
const opened = () => (store.getItem('ohOpened') || '').split(',').filter(Boolean);
let here = '';
/** The switch for the hand is on several pages, so one listener serves them all. */
$('#view').addEventListener('click', async e => {
  const b = e.target.closest('[data-hand]'); if (!b || S.tab !== 'oh') return;
  e.stopPropagation(); if (b.dataset.hand === handNow()) return;
  S.ohIds = O.left?.() || null; setHand(b.dataset.hand); await renderOh(here); $(`[data-hand="${b.dataset.hand}"]`)?.focus();
}, true);
export function renderOh(arg = '') {
  cancelTimers(); LESSONS = ALL.map(forHand); addDepth(depthForHand(ONEHAND, ALL)); OH.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':'); here = tab === 'case' ? 'library' : arg;
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  if (tab === 'example') return renderExample('oh', id, go, handHtml());
  if (tab === 'library') { if (id !== undefined) store.setItem('ohSet', id); return renderLibrary(); }
  if (tab === 'case') return renderLibrary(id);
  if (tab === 'plan') return renderOhPlan();
  if (tab === 'levels') return renderLevels('oh');
  $('#view').innerHTML = `<div class="page">${head({ lessons: 'One-handed lessons', checkup: 'One-handed check-up', stuck: 'One-handed: stuck?', practice: 'One-handed practice', solver: 'One-handed case finder' }[tab] || 'One-handed', handHtml())}<div id="oh"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ practice: renderPractice, solver: renderFinder }[tab] || (tab === 'checkup' || tab === 'stuck' ? el => coursePage(el, { ...COURSE, lessons: LESSONS }, tab) : renderLessons))($('#oh'), id);
}

// ---- lessons
const renderLessons = el => courseList(el, { ...COURSE, lessons: LESSONS }, id => opened().includes(id));
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('ohOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, `${handHtml()}<button data-go="lessons">One-handed lessons</button>`)}${introOf('oh', l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep" data-own-steps><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.list ? '<div id="llist"></div>' : ''}${l.tail ? `<p>${esc(l.tail)}</p>` : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('oh', l.id)}${l.link ? `<button data-go="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise the cases</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; player(el, { setup: c.setup, alg: c.alg, size: 210, step: c.step }); });
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'), c = e.target.closest('[data-open]'); if (b) go(b.dataset.go); else if (c) openOh(c.dataset.open); };
  const steps = courseLesson({ ...COURSE, lessons: LESSONS }, l);                       // the steps move what is on the page, and the cases below go into it
  if (!l.list) return steps;
  await OH.load(); if (gen !== S.gen) return;
  mountLessonCases($('#llist'), { event: 'oh', cases: l.list.map(id => OH.by[id]), pic: picOf, alg: algHtml, active: OH.active, count: movesWord, views: [['flat', 'From above'], ['3d', '3D']], home: '3d' });
}

// ---- practice
const MODES = [['alg', 'Do the alg'], ['exam', 'Set exam'], ['name', 'Which case']];
O.quiz = {
  ask: 'Which case is this? The top may be turned. Drag the cube to look around it.', few: 6,
  groups: () => [['pll', 'PLL', OH.cases.filter(c => c.set === 'pll')], ['oll', 'OLL', OH.cases.filter(c => c.set === 'oll')],
    ...['oll', 'f2l'].flatMap(s => [...new Set(OH.cases.filter(c => c.set === s).map(c => c.group))].map(g => [`${s}-${g}`, `${s.toUpperCase()}: ${g}`, OH.cases.filter(c => c.set === s && c.group === g)]))].filter(g => g[2].length > 1),
  extra: (c, t) => c.set === 'f2l' ? `<p><b>${topFirst(undone(t), OH.active(c).turn)}</b></p>` : '',
  alg: (c, t) => algHtml(c.set === 'f2l' ? { ...OH.active(c), turn: '' } : OH.active(c)),
  turned: c => { const after = pick(['', 'U', 'U2', "U'"]); return c.set === 'f2l' ? after : { before: pick(['', 'y', 'y2', "y'"]), after }; } };
async function renderPractice(el, want) {
  const mode = MODES.some(m => m[0] === want) || TASKS[want] ? want : store.getItem('ohMode') || 'alg', gen = S.gen; await OH.load();
  if (gen !== S.gen) return;
  store.setItem('ohMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds"><div><span class="muted">Cases</span><div class="seg wrapseg">${MODES.map(tab).join('')}</div></div><div><span class="muted">Pairs</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>
    <p class="row"><button class="ghost" data-go="timer">Time whole solves</button></p>`;
  return mode === 'exam' ? renderExam($('#tq'), examOf(O)) : TASKS[mode] ? renderTask($('#tq'), mode) : mode === 'name' ? nameDrill($('#tq'), O) : algDrill($('#tq'), O);
}
