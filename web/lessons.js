// F2L lessons: one situation at a time, shown, quizzed, then timed on the cube.
import { F2L_GUIDES } from './guide-text.js';
import { SOLVES } from './example-text.js';
import { LEVELS } from './level-text.js';
import { $, esc, api, S, caseOf, cancelTimers, head, toast } from './core.js';
import { chunksHtml, applyFocus, diagram } from './cases.js';
import { openCase } from './modal.js';
import { startQuiz } from './practice-screens.js';
import { run } from './coach.js';
import { guideRows, renderGuide } from './guides.js';
import { switchTab } from './app.js';
import { routeRow, routeRows, renderRoute, open as openPage } from './route.js';
import { NEUTRAL_IDS } from './neutral-text.js';
import { depthHtml, learnLevel, rowsHtml, showDepth } from './lesson-depth.js';
import { drawFigs, thumbHtml } from './lesson-figs.js';
import { DEPTH } from './depth-text.js';
import { startFirstCase } from './first-case.js';
import { leftAt } from './atlas-guide.js';
import { renderGuideList } from './guide-list.js';
import { renderTimeGuide } from './time-guide.js';
import { loadTries } from './skills.js';
import { coursePage } from './course.js';
import { COURSE } from './start-course.js';
import { TOP_3D, lessonView, onView, viewSwitch } from './lesson-cases.js';

// lessons of the route (route-text.js) that are listed here too, by the step of a solve
export const CROSS = ['real-cross', 'cross-order', 'cross-plan', 'cross-edges', 'cross-pair', 'cross-mistakes'], PAIRS = ['pairs', 'f2l-colours', 'f2l-hide', 'f2l-white', 'f2l-stuck', 'next-pair'];
const STATE = { new: 'not tried', missed: 'missed', done: 'solved', fast: 'on target' };

export async function renderLessons(open) {
  const gen = S.gen;
  if (open?.startsWith('guide:')) return renderGuide(open.slice(6));
  if (open === 'lessons') return renderLessons();
  if (open === 'atlas') return renderGuideList();
  if (open === 'time') return renderTimeGuide();
  if (open?.startsWith('route')) return renderRoute(open.slice(6));
  if (open?.startsWith('lesson:')) return renderRoute(open.slice(7));                 // as the other events name theirs
  if (open === 'checkup' || open === 'stuck') { $('#view').innerHTML = `<div class="page">${head(open === 'stuck' ? '3x3: stuck?' : '3x3 check-up')}<div id="lcourse"></div></div>`; return coursePage($('#lcourse'), COURSE, open); }
  if (open) return renderLesson(open);
  $('#view').innerHTML = `<div class="page">${head('Lessons')}</div>`;
  const [{ lessons, next }] = await Promise.all([api('/api/lessons'), loadTries('333').catch(() => {})]);
  if (gen !== S.gen) return;
  // in the order you meet them in a solve: first solve, cross, pairs, the groups, last layer, putting it together
  $('#view').innerHTML = `<div class="page">${head('Lessons')}
    <div class="lhelp"><button data-to="checkup"><b>Check-up</b><span class="muted">Five minutes, and you know what to practise.</span></button><button data-to="stuck"><b>Stuck?</b><span class="muted">What to do when it does not get better.</span></button></div>
    ${routeRow()}
    <button class="lesson-row plain bare" data-atlas><span class="t"><b>Your first case, with Atlas</b><span class="muted">For everyone who can solve the cube with a beginner method. You do one alg yourself, step by step. About five minutes.</span></span>
      <span class="p muted">${leftAt('first-case') === 'done' ? 'done' : leftAt('first-case') ? 'go on' : ''}</span></button>
    <p class="row"><button data-time>What usually costs time</button><button data-guides>All guides with Atlas</button></p>
    <h2>Your first solve</h2>${guideRows(['moves', 'words', 'puzzle'])}
    <h2>The cross</h2>${routeRows(CROSS)}
    <h2>Colour neutral (optional)</h2><p class="muted">For later, when the cross on white is planned with ease. Nothing else depends on it.</p>${routeRows(NEUTRAL_IDS)}<p class="row"><button data-anycolour>Open the any colour cross</button></p>
    <h2>First two layers: the idea</h2>${routeRows(PAIRS)}
    <h2>The cases, one situation at a time</h2><p class="muted">One situation at a time. A case counts once you have solved it on your cube; it is on target at ${lessons[0].target} s or less.</p>
    ${lessons.map((l, i) => `<button class="lesson-row pic${l.id === next ? ' next' : ''}" data-lesson="${l.id}">
      <span class="n">${i + 1}</span>${thumbHtml(DEPTH[`group:${l.id}`]?.thumb)}<span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.look)}</span></span>
      <span class="p"><span class="progress"><i style="width:${Math.round(100 * l.done / l.total)}%"></i></span><span class="muted">${l.done} of ${l.total}${l.id === next ? ', up next' : ''}</span></span></button>`).join('')}
    <h2>Choosing pairs, and example solves</h2>${guideRows(F2L_GUIDES.map(g => g.id))}
    <h2>The last layer</h2>${guideRows(['two-look', 'reading', 'reading-pll', 'learn-alg', 'on-the-way'])}
    <h2>Putting it together</h2>${guideRows(['whole-solve', 'look-ahead', 'stuck'])}
    <h2>Example solves, two for each level</h2><p class="muted">Whole solves to follow on your own cube. Each shows one good principle, and the habit it replaces.</p>
    ${LEVELS.map((name, l) => `<h3 class="exlevel">${name}</h3>${guideRows(SOLVES.filter(s => s.level === l).map(s => s.id))}`).join('')}
    <h2>Away from home</h2>${guideRows(['competition'])}</div>`;
  drawFigs($('#view')); learnLevel();
  $('#view').onclick = e => { if (e.target.closest('[data-anycolour]')) return openPage('anycolour'); const to = e.target.closest('[data-to]'); if (to) return switchTab('lessons', to.dataset.to); if (e.target.closest('[data-atlas]')) return startFirstCase({ afresh: leftAt('first-case') === 'done' }); if (e.target.closest('[data-guides]')) return switchTab('lessons', 'atlas'); if (e.target.closest('[data-time]')) return switchTab('lessons', 'time'); const g = e.target.closest('[data-guide]'); if (g) return switchTab('lessons', 'guide:' + g.dataset.guide); const r = e.target.closest('[data-route]'); if (r) return switchTab('lessons', 'route:' + r.dataset.route); const b = e.target.closest('[data-lesson]'); if (b) { cancelTimers(); renderLesson(b.dataset.lesson); } };
}

async function renderLesson(id) {
  const gen = S.gen; $('#view').onclick = null;
  const l = await api(`/api/lessons/${id}`);
  if (gen !== S.gen) return;
  const view = lessonView('f2l', S.views.f2l === 'top' ? 'top' : '3d', TOP_3D), pic = (s, v) => diagram('f2l', caseOf('f2l', s.case_id), null, v === '3d' ? 104 : 92, v, 0, 'FR');
  $('#view').innerHTML = `<div class="page">${head(esc(l.title), '<button class="ghost" data-printlesson>Print</button><button id="lback">All lessons</button><button id="lquiz">Recognition quiz</button><button class="primary" id="lgo">Practise on my cube</button>')}
    ${depthHtml(`group:${l.id}`, rowsHtml([l.how], DEPTH[`group:${l.id}`]?.figs))}<p><button data-ideas>The ideas behind these</button></p><p class="muted"><span>How to spot it:</span> <span>${esc(l.look)}</span> <span>Hold the cube yellow on top with the slot at front-right.</span></p><div id="lsteps">${viewSwitch(TOP_3D, view)}
    ${l.steps.map(s => `<div class="step" data-case="${esc(s.case_id)}">
      <button class="pic" title="Open the case">${pic(s, view)}</button>
      <div class="how"><b>F2L ${esc(s.case_id)}</b>
        <div><span class="muted">Make the pair</span>${s.pair ? chunksHtml({ alg: s.pair }) : '<span>already paired</span>'}</div>
        <div><span class="muted">Insert it</span>${chunksHtml({ alg: s.insert })}</div></div>
      <span class="state ${s.state}">${STATE[s.state]}</span></div>`).join('')}</div></div>`;
  applyFocus($('#view')); showDepth($('#view'));
  onView($('#lsteps'), 'f2l', v => {
    $('#lsteps').querySelectorAll('.pic').forEach((b, i) => { b.innerHTML = pic(l.steps[i], v); });
    $('#lsteps').querySelectorAll('[data-pics]').forEach(b => { b.classList.toggle('on', b.dataset.pics === v); b.setAttribute('aria-pressed', b.dataset.pics === v); });
  });
  $('#lback').onclick = () => { cancelTimers(); renderLessons(); };
  $('#lquiz').onclick = () => startQuiz('f2l', null, false, l.steps.map(s => String(s.case_id)));
  $('#lgo').onclick = async () => {
    const items = await api(`/api/lessons/${id}/practice`);
    if (gen !== S.gen) return;
    items.length ? run(items, 'lesson', ['lessons', id]) : toast('Nothing to practise.');
  };
  $('#view').onclick = e => { if (e.target.closest('[data-ideas]')) return switchTab('lessons', 'route:f2l-colours'); const c = e.target.closest('.pic')?.closest('[data-case]')?.dataset.case; if (c) openCase('f2l', c); };
}
