// Guides for people who are starting: how moves are written, 2-look, recognition, and the words cubers use.
import { $, esc, S, caseOf, cancelTimers, head, onViewKey, put, toast } from './core.js';
import { GUIDES, F2L_GUIDES, FIRST_LOOK, ELL_WAYS, LOPSIDED, LEANING, PLL_LOOKS, PLL_TABLES } from './guide-text.js';
import { introHtml, textHtml, partsHtml } from './lesson-parts.js';
import { open as openPage } from './route.js';
import { renderWords } from './words-page.js';
import { SOLVES } from './example-text.js';
import { habitHtml, whereHtml } from './example-page.js';
import { mountPlayer } from './cube3d.js';
import { activeAlg, algsOf, chunksHtml, applyFocus, diagram, tokenize } from './cases.js';
import { openCase, openCompare } from './modal.js';
import { startLookalikes } from './lookalikes.js';
import { start as startLookahead, pairHtml } from './lookahead.js';
import { PAIR } from './f2l-places.js';
import { TOP_3D, lessonView, viewSwitch, keepView } from './lesson-cases.js';
import { startDrill } from './practice-screens.js';
import { ollSvg, ollCorner, rotateMask } from './svg.js';
import { telling } from './reading.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { depthHtml, learnLevel, showDepth } from './lesson-depth.js';
import { drawFigs, figsHtml, thumbHtml } from './lesson-figs.js';
import { DEPTH } from './depth-text.js';

/** The switch of a guide: its steps are on the page already, marked data-own-steps. */
const depthOf = id => DEPTH[`guide:${id}`]?.short ? depthHtml(`guide:${id}`, '') : '';
const opened = () => (store.getItem('guidesOpened') || '').split(',').filter(Boolean);
const WORDS_ROW = { id: 'words', title: 'Words cubers use', about: 'AUF, trigger, headlights and the rest, in plain language.' };
/** Rows for some of the guides, numbered from 1, for the Lessons page. */
export const guideRows = ids => ids.map((id, i) => { const g = [...GUIDES, ...F2L_GUIDES, ...SOLVES, WORDS_ROW].find(x => x.id === id); return `<button class="lesson-row plain pic" data-guide="${g.id}"><span class="n">${i + 1}</span>${thumbHtml(DEPTH[`guide:${g.id}`]?.thumb)}<span class="t"><b>${esc(g.title)}</b><span class="muted">${esc(g.about)}</span></span>
  <span class="p muted">${opened().includes(g.id) ? 'Opened' : ''}</span></button>`; }).join('');

// the pairs still open in an example solve, shortest first, with the one that goes in marked
const slotOfPair = c => Object.keys(PAIR).find(s => PAIR[s] === c);
const openHtml = s => `<div class="gopen"><span class="muted">Moves for each open pair</span>${Object.entries(s.open).sort((a, b) => a[1] - b[1]).map(([c, n]) => `<span class="${c === s.solves ? 'now' : ''}">${pairHtml(slotOfPair(c))} <b>${n}</b></span>`).join('')}</div>`;

export function renderGuide(id) {
  cancelTimers(); $('#view').onclick = null; $('#main').scrollTop = 0;
  if (id === 'first-solve') return switchTab('lessons', 'route');
  const back = '<button class="ghost" data-printlesson>Print</button><button id="gback">All lessons</button>', done = () => { $('#gback').onclick = () => switchTab('lessons'); };
  if (id === 'words') return renderWords(back, done);
  const list = [F2L_GUIDES, SOLVES].find(l => l.some(x => x.id === id)) || GUIDES, g = list.find(x => x.id === id) || GUIDES[0];
  if (!opened().includes(g.id)) store.setItem('guidesOpened', [...opened(), g.id].join(','));
  if (g.id === 'two-look') return renderTwoLook(g, back, done);
  if (g.id === 'reading') return renderReading(g, back, done);
  if (g.id === 'reading-pll') return renderPllReading(g, back, done);
  const next = list[list.indexOf(g) + 1];
  $('#view').innerHTML = `<div class="page">${head(esc(g.title), back)}${introHtml({ text: [g.about], cases: g.steps, slips: g.slips, slipsName: g.slipsName, doit: g.doit })}${depthOf(g.id)}
    ${g.rule ? `<p class="keep"><span class="muted">Remember</span> <b>${esc(g.rule)}</b></p>` : ''}
    ${g.scramble ? `<div class="panel gscr" data-own-steps><b>Follow along on your own cube</b><p>Hold yellow on top and green in front, and scramble it:</p><div>${chunksHtml({ alg: g.scramble })}</div></div>` : ''}
    ${g.steps.map((s, i) => `<section class="gstep" data-own-steps><h2>${esc(s.t)}</h2>${textHtml([s.p])}${figsHtml(DEPTH[`guide:${g.id}`]?.figs?.[i])}${s.open ? openHtml(s) : ''}${g.rule ? whereHtml(s) : ''}${s.alg ? `<div data-step="${i}"></div>` : ''}${s.drill ? `<p><button data-ahead="${s.drill}">Start that drill</button></p>` : ''}${s.habit ? habitHtml(g, i) : ''}</section>`).join('')}
    ${partsHtml(g)}
    ${next ? `<p><button class="primary" id="gnext">Next: ${esc(next.title)}</button></p>` : ''}</div>`;
  $('#view').querySelectorAll('[data-step]').forEach(el => mountPlayer(el, { ...g.steps[+el.dataset.step], size: 200 }));
  $('#view').querySelectorAll('[data-habit]').forEach(d => { d.ontoggle = () => { const s = g.steps[+d.dataset.habit], at = d.lastElementChild; if (d.open && !at.firstChild) mountPlayer(at, { setup: s.setup, alg: s.habit.alg, size: 200 }); }; });
  $('#view').onclick = e => { const to = e.target.closest('[data-go]')?.dataset.go, d = e.target.dataset.ahead || (to?.startsWith('ahead:') && to.slice(6));
    if (d) startLookahead(d, () => switchTab('lessons', 'guide:' + g.id)).catch(() => toast('The drill could not be loaded'));
    else if (to) openPage(to); };
  if (next) $('#gnext').onclick = () => switchTab('lessons', 'guide:' + next.id);
  done(); showDepth($('#view')); learnLevel();
}

// ---------- recognising PLL ----------
function renderPllReading(g, back, done) {
  $('#view').innerHTML = `<div class="page">${head(esc(g.title), back)}<p>${esc(g.about)}</p>${depthOf(g.id)}
    <section class="gstep" data-own-steps><h2>Look at two sides only</h2>${textHtml([['Hold the cube so that you see the top, the front and the right. The top is all yellow and tells you nothing.', 'Read the front from left to right, then the right side from left to right as if it faced you. The corner between them belongs to both.', 'Say what each side shows: headlights, a bar, a left block, a right block, or nothing.', 'Find that pair in the tables. It names the cases you can have, and often only one or two.']])}</section>
    <section class="gstep" data-own-steps><h2>The four patterns</h2><p class="muted">Each picture shows the pattern on the front.</p><div class="landrow">${PLL_LOOKS.map(([, name, text], i) => `<figure><div data-look="${i}"></div><b>${esc(name)}</b><figcaption><span>${esc(text)}</span></figcaption></figure>`).join('')}</div></section>
    ${PLL_TABLES.map(([title, list]) => `<section class="gstep" data-own-steps><h2>${esc(title)}</h2>${textHtml([{ table: [['Front', 'Right', 'It can be'], ...list] }])}</section>`).join('')}
    ${partsHtml({ slips: ['No pattern fits: check that the top is all yellow and the two layers below are finished.', 'Two names are left: turn the top once and look again, or compare the two cases in the PLL library.'], doit: [['atlas:read-pll', 'Learn the shapes with Atlas', 'Five cubes to read at the end, about six minutes.'], ['flash:333:pll', 'Open the Recognition trainer', 'Name each case from the front and the right.'], ['lookalikes:pll', 'Compare PLL lookalikes', 'For the cases that keep fooling you.']] })}</div>`;
  $('#view').querySelectorAll('[data-look]').forEach(el => mountPlayer(el, { setup: PLL_LOOKS[+el.dataset.look][3], alg: '', bare: true, size: 130 }));
  $('#view').onclick = e => { const to = e.target.closest('[data-go]')?.dataset.go; if (to) openPage(to); };
  done(); showDepth($('#view'));
}

// ---------- 2-look ----------
const EDGES_ONLY = mask => [...mask].map((b, i) => [1, 3, 4, 5, 7].includes(i) ? b : '0').join('');
const CROSS = ['27', '26', '21', '23', '24', '25', '22'], PLL = [['T', 'Y'], ['Ua', 'Ub', 'H', 'Z']];
const lookView = () => lessonView('two-look', 'top', TOP_3D), edgesPic = mask => lookView() === '3d' ? ollCorner(EDGES_ONLY(mask), undefined, 84) : ollSvg(EDGES_ONLY(mask), 84, '2d');
const card = (puzzle, id, name, text = '', svg) => { const c = caseOf(puzzle, id), a = activeAlg(puzzle, c); return `<button class="look" data-open="${puzzle}:${id}">${svg || diagram(puzzle, c, a, 84, lookView())}<b>${esc(name)}</b>${chunksHtml(a)}${text ? `<span class="muted">${esc(text)}</span>` : ''}</button>`; };
/** The L can be done from two sides. Both are algs of the same case, so a click only changes which one you use. */
function ellHtml() {
  const c = caseOf('oll', '44'), now = activeAlg('oll', c);
  return `<h3>Two ways to do the L</h3><p>Both make the same cross, so one is enough. Take the one you find easier to remember.</p><div class="looks">${ELL_WAYS.map(([alg, hold, why]) => {
    const i = algsOf('oll', c).findIndex(a => a.alg === alg), a = algsOf('oll', c)[i];
    return `<div class="look">${edgesPic(a.exec_mask)}<b>${esc(hold)}</b>${chunksHtml(a)}<span class="muted">${esc(why)}</span>${a === now ? '<span class="muted">This is the one you use.</span>' : `<button class="sm" data-ell="${i}">Use this one</button>`}</div>`; }).join('')}</div>`;
}
function renderTwoLook(g, back, done) {
  const firstLook = FIRST_LOOK.map(f => card('oll', f.oll, f.name, `Hold it ${f.hold}.`, edgesPic(activeAlg('oll', caseOf('oll', f.oll)).exec_mask || caseOf('oll', f.oll).canonical_mask))).join('');
  $('#view').innerHTML = `<div class="page">${head(esc(g.title), `${back}<button class="primary" id="gdrill">Drill these 16</button>`)}
    <p>${esc(g.about)} Each step is one look and one alg, with nothing to repeat. Click a case for more algs, or to watch it.</p>${depthOf(g.id)}<div data-own-steps>${viewSwitch(TOP_3D, lookView())}
    <section class="gstep"><h2>First look: a yellow cross</h2><p>Look only at the yellow edges and ignore the corners. There are three shapes. If the cross is already there, skip this look.</p><div class="looks">${firstLook}</div>${ellHtml()}
      <p><button id="gshape">Practise telling them apart</button></p><div id="gquiz"></div></section>
    <section class="gstep"><h2>Second look: the whole top</h2><p>With the cross done, seven cases are left. Start with the first two: the Sune and Anti-Sune also help you in many other algs.</p><div class="looks">${CROSS.map(id => card('oll', id, caseOf('oll', id).name)).join('')}</div></section>
    <section class="gstep"><h2>Third look: the corners</h2><p>Find two corners of the same colour on one side. If a side has them, it is the T perm. If no side does, it is the Y perm. If every side does, the corners are done.</p><div class="looks">${PLL[0].map(id => card('pll', id, `${id} perm`)).join('')}</div></section>
    <section class="gstep"><h2>Fourth look: the edges</h2><p>One finished side: a U perm, and the three other edges go round one way or the other. No finished side: H if the edges swap straight across, Z if they swap with a neighbour.</p><div class="looks">${PLL[1].map(id => card('pll', id, `${id} perm`)).join('')}</div></section></div></div>`;
  applyFocus($('#view')); done(); showDepth($('#view'));
  $('#view').onclick = async e => {
    const b = e.target.closest('[data-open]'), way = e.target.closest('[data-ell]'), pics = e.target.closest('[data-pics]')?.dataset.pics;
    if (pics) { keepView('two-look', pics); const at = $('#main').scrollTop; renderTwoLook(g, back, done); $('#main').scrollTop = at; return $(`[data-pics="${pics}"]`)?.focus({ preventScroll: true }); }
    if (b) return openCase(...b.dataset.open.split(':'));
    if (!way) return;
    way.disabled = true;
    const gen = S.gen;
    try { S.user['oll:44'] = await put('/api/state/oll/44', { active_alg: +way.dataset.ell }); } catch { way.disabled = false; return toast('That could not be saved.'); }
    if (gen !== S.gen) return;
    const at = $('#main').scrollTop; renderTwoLook(g, back, done); $('[data-ell]')?.focus({ preventScroll: true }); $('#main').scrollTop = at; toast('Changed. Practice and Reviews use it from now on.');
  };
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
    $('#gquiz').innerHTML = `<div class="panel center">${ollSvg(mask, 130, '2d')}<div class="rate">${names.map(([k, l], i) => `<button data-shape="${k}">${i + 1} <span>${l}</span></button>`).join('')}</div><p class="muted" id="gsay">${asked ? `${right} of ${asked} right` : 'What do the yellow edges make? Keys 1 to 4.'}</p></div>`;
    const say = k => {
      if (answered) return; answered = true; asked++; if (k === kind) right++;
      $('#gsay').textContent = k === kind ? 'Right.' : `It is ${{ dot: 'a dot', ell: 'an L', line: 'a line', cross: 'a cross' }[kind]}.`;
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

// ---------- recognising every OLL ----------
const held = (id, r) => { const m = rotateMask(caseOf('oll', id).algs[0].exec_mask, r); return ollCorner(m, { turn: 0, flap: null, mark: telling(m) }, 112); };
const fig = ([id, r, name, text]) => `<figure>${held(id, r)}<b>${esc(name)}</b><figcaption><span>${esc(text)}</span></figcaption></figure>`;
function renderReading(g, back, done) {
  const shapes = S.data.shapes, alone = shapes.filter(s => !s.rule), rest = shapes.filter(s => s.rule);
  const top = s => ollSvg((activeAlg('oll', caseOf('oll', s.ids[0])).exec_mask || caseOf('oll', s.ids[0]).canonical_mask).slice(0, 9) + '0'.repeat(12), 72);   // only the top: the sides differ per case
  $('#view').innerHTML = `<div class="page">${head(esc(g.title), back)}<p>You hold the cube at an angle, so you see the top, the front and the right. That is always enough. No two cases look the same from there, whichever way they land, so you never need to turn the top just to look.</p>
    <p class="row"><button data-go="atlas:read-oll">Practise it with Atlas</button></p>${depthOf(g.id)}<div data-own-steps>
    <section class="gstep"><h2>Start with the shape on top</h2><p>The 57 cases have only ${shapes.length} different tops. These five belong to one case each and look like nothing else, so a name is all you need.</p>
      <div class="looks">${alone.map(s => `<button class="look" data-open="oll:${s.ids[0]}">${top(s)}<b>${esc(s.name)}, OLL ${s.ids[0]}</b><span class="muted">${esc(s.look)}</span></button>`).join('')}</div></section>
    <section class="gstep"><h2>First question: is a side lopsided?</h2><p>A side is lopsided when its yellow sits to one half: a block of two, or a single tile at a corner. A full bar, headlights, a middle tile and an empty side are balanced.</p>
      <p>Many lookalikes split here. One of them always shows you a lopsided side, and the other never does.</p>
      <div class="landrow">${LOPSIDED.map(fig).join('')}</div></section>
    <section class="gstep"><h2>Second question: which way does it lean?</h2><p>Some lookalikes are both lopsided. Read each side as if it were straight in front of you, from left to right. If the blocks and corner tiles sit on the right half, the case leans right. For eight pairs that is all you need, because each case leans the same way however it lands.</p>
      <div class="landrow">${LEANING.map(fig).join('')}</div></section>
    <section class="gstep"><h2>Then turn once</h2><p>When two lookalikes have algs that start from the same position, turn right away and check on the way. With the usual algs a T always goes with its two yellow corners on the right, and by the time it is there you know which one it is. When the algs start from different positions, decide first. Each case says which kind it is, for the algs you use.</p></section>
    <section class="gstep"><h2>The other shapes</h2><div class="shapes">${rest.map((s, i) => `<article class="panel shape">${top(s)}<div><b>${esc(s.name)}</b> <span class="muted">${s.ids.map(n => `OLL ${n}`).join(', ')}</span><p class="muted">${esc(s.look)}</p><p>${tokenize(s.rule)}</p>
      <button class="sm" data-shape-at="${i}">${s.ids.length > 1 ? 'Compare them' : 'Open'}</button>${s.ids.length > 1 ? `<button class="sm" data-drill-at="${i}">Drill them</button>` : ''}</div></article>`).join('')}</div></section></div></div>`;
  done(); showDepth($('#view'));
  $('#view').onclick = e => {
    const b = e.target.closest('[data-open]'), s = rest[e.target.dataset.shapeAt], to = e.target.closest('[data-go]')?.dataset.go;
    if (to) return openPage(to);
    const d = rest[e.target.dataset.drillAt];
    if (b) openCase(...b.dataset.open.split(':'));
    else if (d) startLookalikes('oll', d.ids, d.name, ['Back to the lesson', () => switchTab('lessons', 'guide:reading')]);
    else if (s) s.ids.length > 1 ? openCompare('oll', s.name, s.ids) : openCase('oll', String(s.ids[0]));
  };
}
