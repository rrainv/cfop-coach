// 2x2: lessons, cases, practice and a solver. An event of its own, with its own cube.
import { $, esc, api, post, S, cancelTimers, onViewKey, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { chunksHtml, applyFocus } from './cases.js';
import { mountPlayer, apply, solved } from './cube3d.js';
import { LESSONS } from './two-text.js';
import { mountTwoCube, twoNet } from './two-cube.js';

const go = (arg = '') => switchTab('two', arg);
const TABS = [['lessons', 'Lessons'], ['cases', 'Cases'], ['practice', 'Practice'], ['solver', 'Solver'], ['timer', 'Timer']];
const KINDS = { top: 'The top', bars: 'Both layers' };
const opened = () => (store.getItem('twoOpened') || '').split(',').filter(Boolean);
let known = null;                                         // the cases, loaded once
const cases = async () => known || (known = (await api('/api/two/cases')).cases);
const pick = list => list[Math.floor(Math.random() * list.length)];
const NAMES = { W: 'white', Y: 'yellow', G: 'green', B: 'blue', R: 'red', O: 'orange' };
const count = n => n === 0 ? 'done already' : `${n} move${n === 1 ? '' : 's'}`;

/** Only the yellow stickers matter for the top; the rest is grey. */
const onlyYellow = stickers => stickers.map(s => s[2] === 'Y' ? s : [s[0], s[1], 'X']);
const cube = (el, setup, { alg = '', size = 130, bare = true, grey = false, like = null } = {}) => mountPlayer(el, { setup, alg, size, bare, two: true, ...(grey ? { paint: onlyYellow } : like ? { paint: asIn(like, setup) } : {}) });
const OPPOSITE = { W: 'Y', Y: 'W', G: 'B', B: 'G', R: 'O', O: 'R' };
/** The player starts from a cube with yellow on top. This gives it the colours of the cube that was filled in. */
function asIn(faces, setup) {
  const corner = Object.fromEntries(apply(solved(), setup).filter(s => String(s[0]) === '-1,-1,-1').map(s => [String(s[1]), s[2]])), to = {};
  for (const [side, real] of [['0,-1,0', faces.D[2]], ['0,0,-1', faces.B[3]], ['-1,0,0', faces.L[2]]]) { to[corner[side]] = real; to[OPPOSITE[corner[side]]] = OPPOSITE[real]; }
  return stickers => stickers.map(s => [s[0], s[1], to[s[2]] || s[2]]);
}

export function renderTwo(arg = '') {
  cancelTimers(); $('#view').onclick = null; $('#view').onkeydown = null; $('#main').scrollTop = 0;
  const [tab, id] = (arg || S.twoSub || 'lessons').split(':');
  if (tab === 'lesson') { S.twoSub = 'lessons'; return renderLesson(LESSONS.find(l => l.id === id) || LESSONS[0]); }
  S.twoSub = tab;
  $('#view').innerHTML = `<div class="page">${head('2x2', `<div class="seg">${TABS.map(([k, l]) => `<button data-go="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>`)}<div id="two"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) b.dataset.go === 'timer' ? switchTab('timer', '2x2') : go(b.dataset.go); };
  return ({ cases: renderCases, practice: renderPractice, solver: renderSolver }[tab] || renderLessons)($('#two'), id);
}

// ---- lessons
function renderLessons(el) {
  const next = LESSONS.find(l => !opened().includes(l.id)); let level = '';
  el.innerHTML = LESSONS.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${opened().includes(l.id) ? 'Opened' : ''}</span></button>`).join('');
}
async function renderLesson(l) {
  const gen = S.gen, n = LESSONS.indexOf(l), next = LESSONS[n + 1];
  if (!opened().includes(l.id)) store.setItem('twoOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${n + 1}. ${esc(l.title)}`, '<button data-go="lessons">2x2 lessons</button>')}${l.text.map(p => `<p>${esc(p)}</p>`).join('')}
    ${l.link ? `<p><button class="sm" data-to="${l.link[0]}">${esc(l.link[1])}</button></p>` : ''}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.list ? '<div id="llist"></div>' : ''}${l.tail ? `<p>${esc(l.tail)}</p>` : ''}
    <p class="row rfoot"><button data-go="solver">Try it on a scramble</button><span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${n + 2}. ${esc(next.title)}</button>` : '<button class="primary" data-go="practice">Practise the cases</button>'}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; cube(el, c.setup, { alg: c.alg, size: 190, bare: false }); });
  $('#view').onclick = e => {
    const b = e.target.closest('[data-go]'), to = e.target.closest('[data-to]')?.dataset.to;
    if (b) go(b.dataset.go); else if (to) to.startsWith('guide:') ? switchTab('lessons', to) : go(to);
  };
  if (l.list) { const all = await cases(); if (gen === S.gen) mountCases($('#llist'), all.filter(c => c.kind === l.list)); }
}

// ---- cases
function mountCases(el, list) {
  el.innerHTML = list.map(c => `<section class="twocase" data-id="${c.id}"><div data-pic></div><div><h3>${esc(c.name)}</h3><p>${esc(c.clue)}</p><p class="muted">${esc(c.hold)}</p>
    ${c.algs.map((a, i) => `<div class="algrow"><div class="ralg">${a.turn ? `<span class="pre" title="Turn first">${esc(a.turn)}</span> ` : ''}${chunksHtml(a)}</div><span class="meta">${count(a.moves)}</span><button class="sm" data-watch="${i}">Watch</button></div>`).join('')}
    <div data-under></div></div></section>`).join('');
  el.querySelectorAll('.twocase').forEach(box => {
    const c = list.find(x => x.id === box.dataset.id), under = box.querySelector('[data-under]');
    cube(box.querySelector('[data-pic]'), c.setup, { grey: c.kind === 'top' });
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-watch]'); if (!b) return;
      const again = under.dataset.at === b.dataset.watch; under.innerHTML = ''; under.className = ''; under.dataset.at = '';
      if (again) return;
      const a = c.algs[+b.dataset.watch]; under.dataset.at = b.dataset.watch; under.className = 'panel under';
      cube(under, `${c.setup} ${a.turn}`, { alg: `${a.alg} ${a.last}`, size: 170, bare: false }).play();
      under.scrollIntoView({ block: 'nearest' });
    });
  });
  applyFocus(el);
}
async function renderCases(el) {
  const gen = S.gen, all = await cases(); if (gen !== S.gen) return;
  el.innerHTML = `<p>The 12 cases of Ortega. First the seven tops, once one side is done. Then the five cases that finish both layers.</p>${Object.entries(KINDS).map(([k, t]) => `<h2>${t}</h2><div data-kind="${k}"></div>`).join('')}`;
  el.querySelectorAll('[data-kind]').forEach(b => mountCases(b, all.filter(c => c.kind === b.dataset.kind)));
}

// ---- practice
const MODES = [['top', 'Name the top'], ['bars', 'Read the bars'], ['alg', 'Do the alg']];
async function renderPractice(el, want) {
  const mode = MODES.some(m => m[0] === want) ? want : store.getItem('twoMode') || 'top', gen = S.gen, all = await cases();
  if (gen !== S.gen) return;
  store.setItem('twoMode', mode);
  el.innerHTML = `<div class="seg twomodes">${MODES.map(([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`).join('')}</div><div class="panel drill" id="tq"></div>`;
  return mode === 'alg' ? algDrill($('#tq'), all) : quiz($('#tq'), all.filter(c => c.kind === mode), mode);
}
function quiz(el, list, mode) {
  let last = null, done = false;
  const ask = () => {
    const c = last = pick(list.filter(x => x !== last)); done = false;
    const flip = mode === 'bars' ? pick(['', 'x2']) : '', setup = [c.setup, flip, pick(['', 'y', 'y2', "y'"]), pick(['', 'U', 'U2', "U'"])].filter(Boolean).join(' ');
    el.innerHTML = `<p>${mode === 'top' ? 'The side below is done. Which top is this?' : 'Top and bottom are one colour each. What do you see?'}</p><div data-pic></div>
      <div class="twoans">${list.map((x, i) => `<button data-say="${x.id}"><span class="muted">${i + 1}</span> ${esc(x.name)}</button>`).join('')}</div><div data-out aria-live="polite"></div>`;
    const view = cube(el.querySelector('[data-pic]'), setup, { size: 210, grey: mode === 'top' });
    el.querySelectorAll('[data-say]').forEach(b => { b.onclick = e => { if (e.detail) b.blur(); answer(b.dataset.say); }; });
    function answer(said) {
      if (done) return; done = true;
      el.querySelectorAll('[data-say]').forEach(b => { b.disabled = true; b.classList.toggle('isit', b.dataset.say === c.id); b.classList.toggle('isnot', b.dataset.say === said && said !== c.id); });
      el.querySelector('[data-out]').innerHTML = `<p><b>${said === c.id ? `Yes, ${esc(c.name)}.` : `It is ${esc(c.name)}.`}</b> ${esc(c.clue)}</p><div>${chunksHtml(c.algs[0])}</div>
        <p class="row center"><button class="ghost" data-behind>See the back</button><button class="primary" data-next>Next</button></p>`;
      let back = false; el.querySelector('[data-behind]').onclick = e => { back = !back; view.look(back); e.currentTarget.textContent = back ? 'See the front' : 'See the back'; };
      el.querySelector('[data-next]').onclick = ask; applyFocus(el);
    }
    el.answer = answer;
  };
  onViewKey(e => {
    if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = +e.key - 1;
    if (!done && list[i]) { e.preventDefault(); el.answer(list[i].id); }
    else if (done && (e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); ask(); }
  });
  ask();
}
function algDrill(el, all) {
  const gen = S.gen; let kind = store.getItem('twoDrill') || 'all', last = null;
  const next = async () => {
    const list = all.filter(c => kind === 'all' || c.kind === kind), c = last = pick(list.filter(x => x !== last));
    const { scramble } = await api(`/api/two/drill?case=${c.id}`); if (gen !== S.gen) return;
    el.innerHTML = `<div class="seg">${[['all', 'All 12'], ...Object.entries(KINDS)].map(([k, t]) => `<button data-kind="${k}" class="${k === kind ? 'on' : ''}">${t}</button>`).join('')}</div>
      <p class="muted">Start from a solved cube with yellow on top and green in front.</p><div class="scrline alg">${esc(scramble)}</div>
      <p>${c.kind === 'top' ? 'White is one colour at the bottom. Make the top yellow.' : 'Top and bottom are done. Finish both layers.'}</p>
      <div data-out></div><p class="row center"><button data-show>Show the alg</button><button class="primary" data-next>Next</button></p>`;
    el.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => { store.setItem('twoDrill', kind = b.dataset.kind); last = null; next(); }; });
    el.querySelector('[data-next]').onclick = next;
    el.querySelector('[data-show]').onclick = e => {
      e.currentTarget.disabled = true;
      const out = el.querySelector('[data-out]'); out.innerHTML = `<h3>${esc(c.name)}</h3><div data-pic></div><p class="muted">${esc(c.hold)}</p><div>${chunksHtml(c.algs[0])}</div>`;
      cube(out.querySelector('[data-pic]'), c.setup, { size: 150, grey: c.kind === 'top' }); applyFocus(out);
    };
  };
  return next();
}

// ---- solver
function renderSolver(el) {
  const own = store.getItem('twoSolver') === 'own', gen = S.gen;
  el.innerHTML = `<div class="seg twomodes"><button data-by="scramble" class="${own ? '' : 'on'}">From a scramble</button><button data-by="own" class="${own ? 'on' : ''}">From your cube</button></div>
    <p>The app knows all 3,674,160 positions of the 2x2. Every one can be solved in 11 moves or fewer, and it shows you the shortest ways.</p><div id="tin"></div><div id="tout"></div>`;
  el.querySelectorAll('[data-by]').forEach(b => { b.onclick = () => { store.setItem('twoSolver', b.dataset.by); go('solver'); }; });
  const show = r => {
    if (gen !== S.gen) return;
    const start = r.start, tops = Object.fromEntries((known || []).map(c => [c.id, c.name]));
    $('#tout').innerHTML = `<div class="twoout"><div>${twoNet(r.net)}</div><div id="twatch"></div></div>
      <h2>${r.moves ? `Solved in ${count(r.moves)}` : 'This cube is solved'}</h2>${r.moves ? `<p class="muted">Hold the cube as in the picture. ${r.solutions.length === 1 ? 'There is no other way this short.' : 'All of these are equally short.'}</p>${r.solutions.map(s => row(s, '')).join('')}` : ''}
      ${r.moves ? `<h2>Short first sides</h2><p class="muted">For Ortega. The letters x and z turn the whole cube, so that the side ends up at the bottom.</p>${r.faces.map(f => row(`${f.alg} ${f.over}`.trim(), `${NAMES[f.colour]}, ${count(f.moves)}. ${f.top ? `Leaves the top ${tops[f.top]}` : 'The top is done too'}`)).join('')}` : ''}`;
    const watch = alg => cube($('#twatch'), start, { alg, size: 190, bare: false, like: r.net });
    if (r.moves) watch(r.solutions[0]);
    $('#tout').querySelectorAll('[data-alg]').forEach(b => { b.onclick = () => { watch(b.dataset.alg).play(); $('#twatch').scrollIntoView({ block: 'nearest' }); }; });
  };
  const row = (alg, words) => `<div class="algrow"><div class="ralg"><span class="alg">${esc(alg) || 'nothing to do'}</span></div><span class="meta">${esc(words)}</span>${alg ? `<button class="sm" data-alg="${esc(alg)}">Watch</button>` : ''}</div>`;
  const solve = async body => { await cases(); const r = await post('/api/two/solve', body); if (r.moves > 0 || body.scramble) r.start = body.scramble ? `z2 ${body.scramble}` : turnBack(r.solutions[0]); return r; };
  if (own) { mountTwoCube($('#tin'), async faces => { try { show(await solve({ faces })); return null; } catch (e) { $('#tout').innerHTML = ''; return e.message; } }); return; }
  $('#tin').innerHTML = `<form class="row"><input id="tscr" class="alg grow" aria-label="Scramble" autocomplete="off" spellcheck="false" placeholder="R U' F2 R U2 F' R2 U F U2 R'"><button class="primary">Solve it</button><button type="button" id="trnd">New scramble</button></form><p class="muted">White on top and green in front, as in a competition.</p><p class="bad" id="tbad" role="alert"></p>`;
  const run = async () => { $('#tbad').textContent = ''; try { show(await solve({ scramble: $('#tscr').value.trim() })); } catch (e) { if (gen === S.gen) { $('#tbad').textContent = e.message; $('#tout').innerHTML = ''; } } };
  $('#tin form').onsubmit = e => { e.preventDefault(); run(); };
  $('#trnd').onclick = async () => { const r = await api('/api/scramble?event=2x2'); if (gen !== S.gen) return; $('#tscr').value = r.scramble; run(); };
}
const turnBack = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
