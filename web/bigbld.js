// 4x4 and 5x5 blindfolded (events fourbld and fivebld): the menu pages. Lessons are in bigbld-text.js, practice in bigbld-solve.js.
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
import { guideRow } from './event-names.js';
import { doneBox, introHtml, isDone, partsHtml } from './lesson-parts.js';

const SUB = { case: 'library', lesson: 'lessons', drill: 'practice' }, PAGES = ['library', 'plan', 'lessons', 'practice', 'finder'];
/** Which entry of the menu a page belongs to. */
export const bigbldSub = arg => { const t = (arg || 'library').split(':')[0]; return SUB[t] || (PAGES.includes(t) ? t : 'library'); };
const opened = event => (store.getItem(`${event}Opened`) || '').split(',').filter(Boolean);

export async function renderBigbld(event, arg = '') {
  cancelTimers(); BB.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, ...rest] = (arg || 'library').split(':'), id = rest.join(':') || undefined, go = (to = '') => switchTab(event, to), gen = S.gen;
  S.sub = bigbldSub(arg); if (S.tab === event) markTab(event);
  if (tab === 'lesson') return renderLesson(event, LESSONS[event].find(l => l.id === id) || LESSONS[event][0], go);
  if (tab === 'case') return renderLibrary(event, undefined, id);
  if (tab === 'practice') return renderPractice(event, id);
  if (tab === 'drill') return renderDrill(event);
  if (tab === 'plan') { const d = await load(event); if (gen === S.gen) return renderPlan(event, d, LESSONS[event]); return; }
  if (tab === 'lessons' || tab === 'finder') {
    $('#view').innerHTML = `<div class="page">${head(`${EVENT[event].name}: ${tab === 'finder' ? 'case finder' : 'lessons'}`)}<div id="bbody"></div></div>`;
    return tab === 'finder' ? renderFinder($('#bbody'), event) : renderLessons($('#bbody'), event, go);
  }
  return renderLibrary(event, id);
}

function renderLessons(el, event, go) {
  const list = LESSONS[event], seen = opened(event), next = list.find(l => !seen.includes(l.id)); let level = '';
  el.innerHTML = guideRow(event) + list.map((l, i) => `${l.level && l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about || '')}</span></span><span class="p muted">${isDone(event, l.id) ? 'Done' : seen.includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
  el.onclick = e => { const b = e.target.closest('[data-go]'); if (b?.dataset.go) go(b.dataset.go); };
}
function renderLesson(event, l, go) {
  const list = LESSONS[event], n = list.indexOf(l), next = list[n + 1];
  if (!opened(event).includes(l.id)) store.setItem(`${event}Opened`, [...opened(event), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, `<button data-go="lessons">${EVENT[event].name} lessons</button>`)}${introHtml(l)}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${(l.tail || []).map(p => `<p>${esc(p)}</p>`).join('')}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox(event, l.id)}${l.link ? `<button data-to="${l.link[0]}">${esc(l.link[1])}</button>` : ''}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; mountBig(el, c.n || EVENT[event].n, { setup: c.setup || '', alg: c.alg, size: 230, paint: PAINT[c.show || 'all'], note: c.note || '' }); });
  $('#view').onclick = e => {
    const x = e.target.closest('[data-go]'), to = e.target.closest('[data-to]');
    if (x?.dataset.go) go(x.dataset.go); else if (to) { const [tab, ...rest] = to.dataset.to.split('/'); switchTab(tab, rest.join('/') || undefined); }
  };
}
