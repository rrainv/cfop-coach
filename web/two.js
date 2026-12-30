// 2x2: lessons, cases, practice and a solver. An event of its own, with its own cube.
import { $, esc, api, post, S, cancelTimers, head } from './core.js';
import { preview } from './solver-preview.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { applyFocus } from './cases.js';
import { mountPlayer, apply, solved } from './cube3d.js';
import { LESSONS } from './two-text.js';
import { TOP_3D, lessonView, onView, viewSwitch } from './lesson-cases.js';
import { mountTwoCube, twoNet } from './two-cube.js';
import { T, renderLibrary, openTwo } from './two-lib.js';
import { algDrill, nameDrill, pick } from './event-drill.js';
import { threadDrill } from './event-thread.js';
import { movesWord } from './event-data.js';
import { renderPlan2 } from './two-plan.js';
import { nextLesson, mountStart } from './events.js';
import { renderLevels } from './levels.js';
import { S2, SETS, algHtml, picOf, fullName, onlyYellow } from './two-data.js';
import { TASKS, renderTask } from './two-tasks.js';
import { doneBox, introHtml, isDone, partsHtml } from './lesson-parts.js';

const go = (arg = '') => switchTab('two', arg);
const opened = () => (store.getItem('twoOpened') || '').split(',').filter(Boolean);
const cases = async () => (await S2.load()).cases.filter(c => c.set === 'ortega');
const NAMES = { W: 'white', Y: 'yellow', G: 'green', B: 'blue', R: 'red', O: 'orange' };
const count = n => n === 0 ? 'done already' : movesWord(n);

const cube = (el, setup, { alg = '', size = 130, bare = true, grey = false, like = null } = {}) => mountPlayer(el, { setup, alg, size, bare, two: true, ...(grey ? { paint: onlyYellow } : like ? { paint: asIn(like, setup) } : {}) });
const OPPOSITE = { W: 'Y', Y: 'W', G: 'B', B: 'G', R: 'O', O: 'R' };
/** The player starts from a cube with yellow on top. This gives it the colours of the cube that was filled in. */
function asIn(faces, setup) {
  const corner = Object.fromEntries(apply(solved(), setup).filter(s => String(s[0]) === '-1,-1,-1').map(s => [String(s[1]), s[2]])), to = {};
  for (const [side, real] of [['0,-1,0', faces.D[2]], ['0,0,-1', faces.B[3]], ['-1,0,0', faces.L[2]]]) { to[corner[side]] = real; to[OPPOSITE[corner[side]]] = OPPOSITE[real]; }
  return stickers => stickers.map(s => [s[0], s[1], to[s[2]] || s[2]]);
}

const SUB = { case: 'library', lesson: 'lessons' };
/** Which entry of the menu a page of the 2x2 belongs to. */
export const twoSub = arg => { const t = (arg || 'library').split(':')[0]; return SUB[t] || t; };
export function renderTwo(arg = '') {
  cancelTimers(); S2.redraw = null; $('#view').onclick = $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || 'library').split(':');
  if (tab === 'lesson') return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]);
  if (tab === 'library') { if (id !== undefined) store.setItem('twoSet', id); return renderLibrary(); }
  if (tab === 'case') return renderLibrary(id);
  if (tab === 'plan') return renderPlan2();
  if (tab === 'levels') return renderLevels('two');
  $('#view').innerHTML = `<div class="page">${head({ lessons: '2x2 lessons', practice: '2x2 practice', solver: '2x2 solver' }[tab] || '2x2')}<div id="two"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  return ({ practice: renderPractice, solver: renderSolver }[tab] || renderLessons)($('#two'), id);
}

// ---- lessons
function renderLessons(el) {
  const next = nextLesson('two', LESSONS, id => opened().includes(id)); let level = '';
  el.innerHTML = '<div id="tstart"></div>' + LESSONS.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${isDone('two', l.id) ? 'Done' : opened().includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
  mountStart($('#tstart'), 'two', () => go('lessons'));
}
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('twoOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">2x2 lessons</button>')}${introHtml(l)}
    ${l.link ? `<p><button class="sm" data-to="${l.link[0]}">${esc(l.link[1])}</button></p>` : ''}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.list ? '<div id="llist"></div>' : ''}${l.tail ? `<p>${esc(l.tail)}</p>` : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('two', l.id)}<button data-go="solver">Try it on a scramble</button><span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise the cases</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; cube(el, c.setup, { alg: c.alg, size: 190, bare: false }); });
  $('#view').onclick = e => {
    const b = e.target.closest('[data-go]'), to = e.target.closest('[data-to]')?.dataset.to;
    if (b) go(b.dataset.go); else if (to) to.startsWith('guide:') ? switchTab('lessons', to) : go(to);
  };
  if (l.list) { const all = await cases(); if (gen === S.gen) mountCases($('#llist'), all.filter(c => c.kind === l.list)); }
}

// ---- cases
function mountCases(el, list) {
  const views = TOP_3D;
  el.innerHTML = viewSwitch(views, lessonView('two', '3d', views)) + list.map(c => `<section class="twocase" data-id="${c.id}"><div data-pic></div><div><h3>${esc(c.name)}</h3><p>${esc(c.clue)}</p><p class="muted">${esc(c.hold)}</p>
    ${c.algs.map((a, i) => `<div class="algrow"><div class="ralg">${algHtml(a)}</div><span class="meta">${count(a.moves)}</span><button class="sm" data-watch="${i}">Watch</button></div>`).join('')}
    <div data-under></div></div></section>`).join('');
  el.querySelectorAll('.twocase').forEach(box => {
    const c = list.find(x => x.id === box.dataset.id), under = box.querySelector('[data-under]');
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-watch]'); if (!b) return;
      const again = under.dataset.at === b.dataset.watch; under.innerHTML = ''; under.className = ''; under.dataset.at = '';
      if (again) return;
      const a = c.algs[+b.dataset.watch]; under.dataset.at = b.dataset.watch; under.className = 'panel under';
      cube(under, `${c.setup} ${a.turn}`, { alg: `${a.alg} ${a.last}`, size: 170, bare: false }).play();
      under.scrollIntoView({ block: 'nearest' });
    });
  });
  const draw = (view = lessonView('two', '3d', views)) => {
    el.querySelectorAll('[data-pics]').forEach(b => { b.classList.toggle('on', b.dataset.pics === view); b.setAttribute('aria-pressed', b.dataset.pics === view); });
    el.querySelectorAll('.twocase').forEach(box => {
      const c = list.find(x => x.id === box.dataset.id), pic = box.querySelector('[data-pic]');
      if (view === '3d') cube(pic, c.setup, { grey: c.kind === 'top' }); else pic.innerHTML = picOf(c, 130, 'top');
    });
  };
  onView(el, 'two', draw); draw();
  applyFocus(el);
}
// ---- practice
const MODES = [['alg', 'Do the alg'], ['name', 'Which kind'], ['top', 'Name the top'], ['bars', 'Read the bars'], ['thread', 'Pick up the thread']];
const ortega = kind => () => [[kind, '', S2.cases.filter(c => c.set === 'ortega' && c.kind === kind)]], Y = ['', 'y', 'y2', "y'"], U = ['', 'U', 'U2', "U'"];
const QUIZ = {
  name: { ask: 'Which one is this? It can be turned, and it can have other colours.', turned: () => ({ before: pick(Y), after: pick(U) }),
    groups: () => SETS.filter(s => ['cll', 'eg1', 'eg2'].includes(s[0])).flatMap(([set, name]) => S2.cases.filter(c => c.kind === 'top').map(x => [`${set}-${x.shape}`, `${name}: ${x.name}`, S2.cases.filter(c => c.set === set && c.shape === x.shape)])),
    extra: (c, { after }) => after ? `<p class="muted">From the side you were looking at: ${esc(c.angles.find(a => a.turn[1] === after[1]).clue)}</p>` : '' },
  top: { ask: 'The side below is done. Which top is this?', words: true, groups: ortega('top'), turned: () => `${pick(Y)} ${pick(U)}` },
  bars: { ask: 'Top and bottom are one colour each. What do you see?', words: true, groups: ortega('bars'), turned: () => `${pick(['', 'x2'])} ${pick(Y)} ${pick(U)}` } };
async function renderPractice(el, want) {
  const mode = MODES.some(m => m[0] === want) || TASKS[want] ? want : store.getItem('twoMode') || 'alg', gen = S.gen; await S2.load();
  if (gen !== S.gen) return;
  store.setItem('twoMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds"><div><span class="muted">Cases</span><div class="seg wrapseg">${MODES.map(tab).join('')}</div></div><div><span class="muted">The whole solve</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill ftask" id="tq"></div>`;
  return TASKS[mode] ? renderTask($('#tq'), mode) : QUIZ[mode] ? nameDrill($('#tq'), { ...T, quiz: QUIZ[mode] }) : mode === 'thread' ? threadDrill($('#tq'), T) : algDrill($('#tq'), { ...T, view: () => '3d' });            // from above you would not see the lower layer
}

// ---- solver
function renderSolver(el) {
  const own = store.getItem('twoSolver') === 'own', gen = S.gen;
  el.innerHTML = `<div class="seg twomodes"><button data-by="scramble" class="${own ? '' : 'on'}">From a scramble</button><button data-by="own" class="${own ? 'on' : ''}">From your cube</button></div>
    <p>The app knows all 3,674,160 positions of the 2x2. Every one can be solved in 11 moves or fewer, and it shows you the shortest ways.</p><div id="tin"></div><div id="tout"></div>`;
  el.querySelectorAll('[data-by]').forEach(b => { b.onclick = () => { store.setItem('twoSolver', b.dataset.by); go('solver'); }; });
  const show = r => {
    if (gen !== S.gen) return;
    const start = r.start, named = S2.by[r.case];
    $('#tout').innerHTML = `<div class="twoout"><div>${twoNet(r.net)}</div><div id="twatch"></div></div>
      ${named ? `<div class="panel along named">${picOf(named, 72, '3d')}<div><b>This is ${esc(fullName(named))}</b><p class="muted">${esc(named.hold)} ${esc(named.clue)}</p></div><button class="primary" data-case="${named.id}">Open the case</button></div>` : ''}<h2>${r.moves ? `Solved in ${count(r.moves)}` : 'This cube is solved'}</h2>${r.moves ? `<p class="muted">Hold the cube as in the picture. ${r.solutions.length === 1 ? 'There is no other way this short.' : 'All of these are equally short.'}</p>${r.solutions.map(s => row(s, '')).join('')}` : ''}
      ${r.moves ? `<h2>Short first sides</h2><p class="muted">For Ortega. The letters x and z turn the whole cube, so that the side ends up at the bottom. Next to each one is the case it leaves.</p>${r.faces.map(f => row(`${f.alg} ${f.over}`.trim(), `${NAMES[f.colour]}, ${count(f.moves)}`, f.case)).join('')}` : ''}`;
    const watch = alg => cube($('#twatch'), start, { alg, size: 190, bare: false, like: r.net });
    if (r.moves) watch(r.solutions[0]);
    $('#tout').querySelectorAll('[data-case]').forEach(b => { b.onclick = () => openTwo(b.dataset.case); });
    $('#tout').querySelectorAll('[data-alg]').forEach(b => { b.onclick = () => { watch(b.dataset.alg).play(); $('#twatch').scrollIntoView({ block: 'nearest' }); }; });
  };
  const row = (alg, words, leaves = '') => `<div class="algrow"><div class="ralg"><span class="alg">${esc(alg) || 'nothing to do'}</span></div><span class="meta">${esc(words)}</span>${S2.by[leaves] ? `<button class="sm ghost" data-case="${leaves}">${esc(fullName(S2.by[leaves]))}</button>` : leaves === 'solved' ? '<span class="meta">Solved</span>' : ''}${alg ? `<button class="sm" data-alg="${esc(alg)}">Watch</button>` : ''}</div>`;
  const solve = async body => { await cases(); const r = await post('/api/two/solve', body); if (r.moves > 0 || body.scramble) r.start = body.scramble ? `z2 ${body.scramble}` : turnBack(r.solutions[0]); return r; };
  if (own) { mountTwoCube($('#tin'), async faces => { try { show(await solve({ faces })); return null; } catch (e) { $('#tout').innerHTML = ''; return e.message; } }); return; }
  $('#tin').innerHTML = `<form class="row"><input id="tscr" class="alg grow" aria-label="Scramble" autocomplete="off" spellcheck="false" placeholder="R U' F2 R U2 F' R2 U F U2 R'"><button class="primary">Solve it</button><button type="button" id="trnd">New scramble</button></form><p class="muted">White on top and green in front, as in a competition.</p><p class="bad" id="tbad" role="alert"></p>`;
  const still = preview($('#tscr'), $('#tout'), '2x2', twoNet, 'the 2x2');
  const run = async () => { still(); $('#tbad').textContent = ''; try { show(await solve({ scramble: $('#tscr').value.trim() })); } catch (e) { if (gen === S.gen) { $('#tbad').textContent = e.message; } } };
  $('#tin form').onsubmit = e => { e.preventDefault(); run(); };
  $('#trnd').onclick = async () => { const r = await api('/api/scramble?event=2x2'); if (gen !== S.gen) return; $('#tscr').value = r.scramble; run(); };
}
const turnBack = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
