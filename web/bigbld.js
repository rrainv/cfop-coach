// 4x4 and 5x5 blindfolded (events fourbld and fivebld): the menu pages. Lessons are in bigbld-text.js, practice in bigbld-solve.js.
import { courseOf } from './bigbld-course.js';
import { courseLesson, courseList, coursePage } from './course.js';
import { bigbldSub } from './subs.js';
import { $, esc, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab, markTab } from './app.js';
import { BB, EVENT, load } from './bigbld-data.js';
import { renderLibrary, renderDrill } from './bigbld-lib.js';
import { renderPlan } from './bigbld-plan.js';
import { renderFinder } from './bigbld-find.js';
import { LESSONS } from './bigbld-text.js';
import { renderPractice } from './bigbld-solve.js';
import { mountBig, PAINT } from './big3d.js';
import { doneBox, partsHtml } from './lesson-parts.js';
import { addDepth, introOf } from './lesson-depth.js';
import { BIGBLD_DEPTH } from './depth-bigbld-text.js';
addDepth(BIGBLD_DEPTH);

const opened = event => (store.getItem(`${event}Opened`) || '').split(',').filter(Boolean);

/** The levels are drawn by another file: the library is not to redraw itself over them. */
export const leaveLibrary = () => { BB.redraw = null; };
export async function renderBigbld(event, arg = '') {
  cancelTimers(); BB.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, ...rest] = (arg || 'library').split(':'), id = rest.join(':') || undefined, go = (to = '') => switchTab(event, to), gen = S.gen;
  S.sub = bigbldSub(arg); if (S.tab === event) markTab(event);
  if (tab === 'lesson') return renderLesson(event, LESSONS[event].find(l => l.id === id) || LESSONS[event][0], go);
  if (tab === 'case') return renderLibrary(event, undefined, id);
  if (tab === 'practice') return renderPractice(event, id);
  if (tab === 'drill') return renderDrill(event);
  if (tab === 'plan') { const d = await load(event); if (gen === S.gen) return renderPlan(event, d, LESSONS[event]); return; }
  if (['lessons', 'finder', 'checkup', 'stuck'].includes(tab)) {
    $('#view').innerHTML = `<div class="page">${head(`${EVENT[event].name}: ${{ finder: 'case finder', checkup: 'check-up', stuck: 'stuck?' }[tab] || 'lessons'}`)}<div id="bbody"></div></div>`;
    return tab === 'finder' ? renderFinder($('#bbody'), event) : renderLessons($('#bbody'), event, go, tab);
  }
  return renderLibrary(event, id);
}

function renderLessons(el, event, go, tab) {
  el.onclick = e => { const b = e.target.closest('[data-go]'); if (b?.dataset.go) go(b.dataset.go); };
  return tab === 'lessons' ? courseList(el, courseOf(event), id => opened(event).includes(id)) : coursePage(el, courseOf(event), tab);
}
function renderLesson(event, l, go) {
  const list = LESSONS[event], n = list.indexOf(l), next = list[n + 1];
  if (!opened(event).includes(l.id)) store.setItem(`${event}Opened`, [...opened(event), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, `<button data-go="lessons">${EVENT[event].name} lessons</button>`)}${introOf(event, l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep" data-own-steps><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${(l.tail || []).map(p => `<p>${esc(p)}</p>`).join('')}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox(event, l.id)}${l.link ? `<button data-to="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; mountBig(el, c.n || EVENT[event].n, { setup: c.setup || '', alg: c.alg, size: 230, paint: PAINT[c.show || 'all'], note: c.note || '' }); });
  $('#view').onclick = e => {
    const x = e.target.closest('[data-go]'), to = e.target.closest('[data-to]');
    if (x?.dataset.go) go(x.dataset.go); else if (to) { const [tab, ...rest] = to.dataset.to.split('/'); switchTab(tab, rest.join('/') || undefined); }
  };
  return courseLesson(courseOf(event), l);
}
