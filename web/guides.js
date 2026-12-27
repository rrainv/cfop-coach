// Guides for people who are starting: how moves are written, a first solve, 2-look, and the words cubers use.
import { $, esc, S, caseOf, cancelTimers, head, onViewKey } from './core.js';
import { GUIDES, FIRST_LOOK } from './guide-text.js';
import { WORDS } from './glossary.js';
import { mountPlayer } from './cube3d.js';
import { activeAlg, chunksHtml, applyFocus, diagram } from './cases.js';
import { openCase } from './modal.js';
import { startDrill } from './practice-screens.js';
import { ollSvg, rotateMask } from './svg.js';
import { store } from './store.js';
import { switchTab } from './app.js';

const opened = () => (store.getItem('guidesOpened') || '').split(',').filter(Boolean);
export const guideRows = () => `${GUIDES.map(g => `<button class="lesson-row" data-guide="${g.id}"><span class="n"></span><span class="t"><b>${esc(g.title)}</b><span class="muted">${esc(g.about)}</span></span>
  <span class="p muted">${opened().includes(g.id) ? 'opened' : ''}</span></button>`).join('')}
  <button class="lesson-row" data-guide="words"><span class="n"></span><span class="t"><b>Words cubers use</b><span class="muted">AUF, trigger, headlights and the rest, in plain language.</span></span><span></span></button>`;

export function renderGuide(id) {
  cancelTimers(); $('#view').onclick = null; $('#main').scrollTop = 0;
  const back = '<button id="gback">All lessons</button>', done = () => { $('#gback').onclick = () => switchTab('lessons'); };
  if (id === 'words') {
    $('#view').innerHTML = `<div class="page">${head('Words cubers use', back)}<p class="muted">Dotted words anywhere in the app show the same explanation when you point at them.</p>
      <dl class="words">${Object.values(WORDS).sort((a, b) => a[0].localeCompare(b[0])).map(([name, what, use, slip]) => `<dt>${esc(name)}</dt><dd>${esc(what)}</dd><dd class="muted">${esc(use)}</dd>${slip ? `<dd class="muted">Usual slip: ${esc(slip)}</dd>` : ''}`).join('')}</dl></div>`;
    return done();
  }
  const g = GUIDES.find(x => x.id === id) || GUIDES[0];
  if (!opened().includes(g.id)) store.setItem('guidesOpened', [...opened(), g.id].join(','));
  if (g.id === 'two-look') return renderTwoLook(g, back, done);
  const next = GUIDES[GUIDES.indexOf(g) + 1];
  $('#view').innerHTML = `<div class="page">${head(esc(g.title), back)}<p>${esc(g.about)}</p>
    ${g.steps.map((s, i) => `<section class="gstep"><h2>${esc(s.t)}</h2><p>${esc(s.p)}</p>${s.alg ? `<div data-step="${i}"></div>` : ''}</section>`).join('')}
    ${next ? `<p><button class="primary" id="gnext">Next: ${esc(next.title)}</button></p>` : ''}</div>`;
  $('#view').querySelectorAll('[data-step]').forEach(el => mountPlayer(el, { ...g.steps[+el.dataset.step], size: 200 }));
  if (next) $('#gnext').onclick = () => switchTab('lessons', 'guide:' + next.id);
  done();
}

// ---------- 2-look ----------
const EDGES_ONLY = mask => [...mask].map((b, i) => [1, 3, 4, 5, 7].includes(i) ? b : '0').join('');
const CROSS = ['27', '26', '21', '23', '24', '25', '22'], PLL = [['T', 'Y'], ['Ua', 'Ub', 'H', 'Z']];
const card = (puzzle, id, name, text = '', svg) => { const c = caseOf(puzzle, id), a = activeAlg(puzzle, c); return `<button class="look" data-open="${puzzle}:${id}">${svg || diagram(puzzle, c, a, 84, 'top')}<b>${esc(name)}</b>${chunksHtml(a)}${text ? `<span class="muted">${esc(text)}</span>` : ''}</button>`; };
function renderTwoLook(g, back, done) {
  const firstLook = FIRST_LOOK.map(f => card('oll', f.oll, f.name, `Hold it ${f.hold}.`, ollSvg(EDGES_ONLY(activeAlg('oll', caseOf('oll', f.oll)).exec_mask || caseOf('oll', f.oll).canonical_mask), 84, '2d'))).join('');
  $('#view').innerHTML = `<div class="page">${head(esc(g.title), `${back}<button class="primary" id="gdrill">Drill these 16</button>`)}
    <p>${esc(g.about)} Each step is one look and one alg, with nothing to repeat. Click a case for more algs, or to watch it.</p>
    <section class="gstep"><h2>First look: a yellow cross</h2><p>Look only at the yellow edges and ignore the corners. There are three shapes. If the cross is already there, skip this look.</p><div class="looks">${firstLook}</div>
      <p><button id="gshape">Practise telling them apart</button></p><div id="gquiz"></div></section>
    <section class="gstep"><h2>Second look: the whole top</h2><p>With the cross done, seven cases are left. Start with the first two: the Sune and Anti-Sune also help you in many other algs.</p><div class="looks">${CROSS.map(id => card('oll', id, caseOf('oll', id).name)).join('')}</div></section>
    <section class="gstep"><h2>Third look: the corners</h2><p>Find two corners of the same colour on one side. If a side has them, it is the T perm. If no side does, it is the Y perm. If every side does, the corners are done.</p><div class="looks">${PLL[0].map(id => card('pll', id, `${id} perm`)).join('')}</div></section>
    <section class="gstep"><h2>Fourth look: the edges</h2><p>One finished side: a U perm, and the three other edges go round one way or the other. No finished side: H if the edges swap straight across, Z if they swap with a neighbour.</p><div class="looks">${PLL[1].map(id => card('pll', id, `${id} perm`)).join('')}</div></section></div>`;
  applyFocus($('#view')); done();
  $('#view').onclick = e => { const b = e.target.closest('[data-open]'); if (b) openCase(...b.dataset.open.split(':')); };
  $('#gdrill').onclick = () => startDrill([...FIRST_LOOK.map(f => ['oll', f.oll]), ...CROSS.map(id => ['oll', id]), ...PLL.flat().map(id => ['pll', id])].map(([stage, case_id]) => ({ kind: 'review', stage, case_id, reason: '2-look' })));
  $('#gshape').onclick = shapeQuiz;
}
/** Any OLL from any side: which first alg does it need? Nothing is logged; this is only for the eyes. */
export const shapeOf = mask => { const up = [1, 3, 5, 7].map(i => mask[i] === '1'), n = up.filter(Boolean).length; return n === 4 ? 'cross' : !n ? 'dot' : up[0] === up[3] ? 'line' : 'ell'; };
function shapeQuiz() {
  const names = [['dot', 'Dot'], ['ell', 'L'], ['line', 'Line'], ['cross', 'Cross, skip it']]; let right = 0, asked = 0;
  $('#gshape').hidden = true;
  const next = () => {
    const kind = names[Math.floor(Math.random() * 4)][0], pool = S.data.stages.oll.filter(c => shapeOf(c.canonical_mask) === kind);
    const mask = rotateMask(pool[Math.floor(Math.random() * pool.length)].canonical_mask, Math.floor(Math.random() * 4)); let answered = false;
    $('#gquiz').innerHTML = `<div class="panel center">${ollSvg(mask, 130, '2d')}<div class="rate">${names.map(([k, l], i) => `<button data-shape="${k}">${i + 1} ${l}</button>`).join('')}</div><p class="muted" id="gsay">${asked ? `${right} of ${asked} right` : 'What do the yellow edges make? Keys 1 to 4.'}</p></div>`;
    const say = k => {
      if (answered) return; answered = true; asked++; if (k === kind) right++;
      $('#gsay').textContent = k === kind ? 'Right' : `It is ${{ dot: 'a dot', ell: 'an L', line: 'a line', cross: 'a cross' }[kind]}`;
      $(`#gquiz [data-shape="${kind}"]`).style.borderColor = 'var(--ok)';
      const gen = S.gen; setTimeout(() => gen === S.gen && $('#gquiz') && next(), k === kind ? 500 : 1600);
    };
    current = say;
    $('#gquiz').onclick = e => { const k = e.target.closest('[data-shape]')?.dataset.shape; if (k) say(k); };
  };
  let current = () => {};
  onViewKey(e => { const i = '1234'.indexOf(e.key); if (i >= 0) current(names[i][0]); });
  next();
}
