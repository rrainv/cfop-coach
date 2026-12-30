// The 4x4, 5x5, 6x6 and 7x7: library, study plan, lessons, practice and case finder. Four events with the same pages.
import { $, esc, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { BIG, algHtml, picOf } from './big-data.js';
import { LIB } from './big-lib.js';
import { LESSONS } from './big-text.js';
import { PAINT, mountBig } from './big3d.js';
import { renderBigPlan } from './big-plan.js';
import { renderTask, tasksOf } from './big-tasks.js';
import { renderFinder } from './big-find.js';
import { algDrill, nameDrill } from './event-drill.js';
import { threadDrill } from './event-thread.js';
import { movesWord } from './event-data.js';
import { nextLesson, mountStart } from './events.js';
import { renderLevels } from './levels.js';
import { doneBox, introHtml, isDone, partsHtml } from './lesson-parts.js';
import { mountLessonCases } from './lesson-cases.js';

const SUB = { case: 'library', lesson: 'lessons' };
/** Which entry of the menu a page belongs to. */
export const bigSub = arg => { const t = (arg || 'library').split(':')[0]; return SUB[t] || t; };
const opened = event => (store.getItem(`${event}Opened`) || '').split(',').filter(Boolean);
export function renderBig(event, arg = '') {
  const b = BIG[event], go = (to = '') => switchTab(event, to);
  cancelTimers(); b.D.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':');
  if (tab === 'lesson') return renderLesson(event, LESSONS[event].find(l => l.id === id) || LESSONS[event][0], go);
  if (tab === 'library') { if (id !== undefined) store.setItem(`${event}Set`, id); return LIB[event].renderLibrary(); }
  if (tab === 'case') return LIB[event].renderLibrary(id);
  if (tab === 'plan') return renderBigPlan(event);
  if (tab === 'levels') return renderLevels(event);
  $('#view').innerHTML = `<div class="page">${head(`${b.name} ${{ practice: 'practice', solver: 'case finder' }[tab] || 'lessons'}`)}<div id="big"></div></div>`;
  $('#view').onclick = e => { const x = e.target.closest('[data-go]'); if (x) go(x.dataset.go); };
  return tab === 'practice' ? renderPractice($('#big'), event, id) : tab === 'solver' ? renderFinder($('#big'), event) : renderLessons($('#big'), event, go);
}

function renderLessons(el, event, go) {
  const list = LESSONS[event], seen = opened(event), next = nextLesson(event, list, id => seen.includes(id)); let level = '';
  el.innerHTML = '<div id="tstart"></div>' + list.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${isDone(event, l.id) ? 'Done' : seen.includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
  mountStart($('#tstart'), event, () => go('lessons'));
}
async function renderLesson(event, l, go) {
  const gen = S.gen, b = BIG[event], list = LESSONS[event], n = list.indexOf(l), next = list[n + 1];
  if (!opened(event).includes(l.id)) store.setItem(`${event}Opened`, [...opened(event), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, `<button data-go="lessons">${b.name} lessons</button>`)}${introHtml(l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.list ? '<div id="llist"></div>' : ''}${(l.tail || []).map(p => `<p>${esc(p)}</p>`).join('')}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox(event, l.id)}${l.link ? `<button data-to="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; mountBig(el, c.n || b.n, { setup: c.setup || '', alg: c.alg, size: 230, paint: PAINT[c.show || 'all'], note: c.note || '' }); });
  $('#view').onclick = e => {
    const x = e.target.closest('[data-go]'), c = e.target.closest('[data-open]'), to = e.target.closest('[data-to]');
    if (x) go(x.dataset.go); else if (c) LIB[event].open(c.dataset.open); else if (to) { const [tab, ...rest] = to.dataset.to.split('/'); switchTab(tab, rest.join('/') || undefined); }
  };
  if (!l.list) return;
  await b.D.load(); if (gen !== S.gen) return;
  mountLessonCases($('#llist'), { event: event, cases: b.D.cases.filter(l.list), pic: picOf, alg: algHtml, active: b.D.active, count: movesWord, views: [['flat', 'Flat'], ['3d', '3D']], home: 'flat' });
}

async function renderPractice(el, event, want) {
  const b = BIG[event], cases = [['alg', 'Do the alg'], ['name', 'Which case'], ['thread', 'Pick up the thread']], tasks = tasksOf(event), all = [...cases, ...tasks].map(m => m[0]), saved = store.getItem(`${event}Mode`), gen = S.gen;
  const mode = all.includes(want) ? want : all.includes(saved) ? saved : 'alg'; await b.D.load(); if (gen !== S.gen) return;
  store.setItem(`${event}Mode`, mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds"><div><span class="muted">Cases</span><div class="seg wrapseg">${cases.map(tab).join('')}</div></div><div><span class="muted">The whole solve</span><div class="seg wrapseg">${tasks.map(tab).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>`;
  return mode === 'name' ? nameDrill($('#tq'), LIB[event]) : mode === 'thread' ? threadDrill($('#tq'), LIB[event]) : mode === 'alg' ? algDrill($('#tq'), LIB[event]) : renderTask($('#tq'), event, mode);
}
