// 2x2: lessons, cases, practice and a solver. An event of its own, with its own cube.
import { $, esc, api, post, S, cancelTimers, onViewKey, head, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { chunksHtml, applyFocus } from './cases.js';
import { mountPlayer, apply, solved } from './cube3d.js';
import { LESSONS } from './two-text.js';
import { mountTwoCube, twoNet } from './two-cube.js';
import { renderLibrary, openTwo } from './two-lib.js';
import { renderPlan2 } from './two-plan.js';
import { nextLesson, mountStart } from './events.js';
import { renderLevels } from './levels.js';
import { S2, SETS, setName, twoData, twoState, activeFor, algHtml, picOf, fullName, isDue } from './two-data.js';
import { twoCorner } from './two-pic.js';
import { TASKS, renderTask } from './two-tasks.js';

const go = (arg = '') => switchTab('two', arg);
const KINDS = { top: 'The top', bars: 'Both layers' };
const opened = () => (store.getItem('twoOpened') || '').split(',').filter(Boolean);
const cases = async () => (await twoData()).cases.filter(c => c.set === 'ortega');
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
  el.innerHTML = '<div id="tstart"></div>' + LESSONS.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${opened().includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('');
  mountStart($('#tstart'), 'two', () => go('lessons'));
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
// ---- practice
const MODES = [['alg', 'Do the alg'], ['name', 'Which kind'], ['top', 'Name the top'], ['bars', 'Read the bars']];
async function renderPractice(el, want) {
  const mode = MODES.some(m => m[0] === want) || TASKS[want] ? want : store.getItem('twoMode') || 'alg', gen = S.gen; await twoData();
  if (gen !== S.gen) return;
  store.setItem('twoMode', mode);
  const tab = ([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="twokinds"><div><span class="muted">Cases</span><div class="seg wrapseg">${MODES.map(tab).join('')}</div></div><div><span class="muted">The whole solve</span><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => tab([k, t[0]])).join('')}</div></div></div><div class="panel drill" id="tq"></div>`;
  return TASKS[mode] ? renderTask($('#tq'), mode) : mode === 'alg' ? algDrill($('#tq')) : mode === 'name' ? kinds($('#tq')) : quiz($('#tq'), S2.cases.filter(c => c.set === 'ortega' && c.kind === mode), mode);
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
/** The kinds of one shape side by side: which of them is on the cube? */
function kinds(el) {
  const shapes = S2.cases.filter(c => c.kind === 'top'); let last = null, off = null;
  const ask = () => {
    off?.(); let done = false;
    const set = store.getItem('twoKindSet') || 'cll', shape = store.getItem('twoKindShape') || 'sune', list = S2.cases.filter(c => c.set === set && c.shape === shape), c = last = pick(list.filter(x => x !== last));
    el.innerHTML = `<div class="row center"><select data-set aria-label="Set">${SETS.slice(1).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><select data-shape aria-label="Shape">${shapes.map(x => `<option value="${x.shape}">${esc(x.name)}</option>`).join('')}</select></div>
      <p>Which one is this? It can be turned, and it can have other colours.</p><div data-pic></div>
      <div class="kinds">${list.map((x, i) => `<button data-say="${x.id}">${twoCorner(x.net, 74)}<span><span class="muted">${i + 1}</span> ${esc(x.name)}</span></button>`).join('')}</div><div data-out aria-live="polite"></div>`;
    el.querySelector('[data-set]').value = set; el.querySelector('[data-shape]').value = shape;
    el.querySelector('[data-set]').onchange = e => { store.setItem('twoKindSet', e.target.value); last = null; ask(); }; el.querySelector('[data-shape]').onchange = e => { store.setItem('twoKindShape', e.target.value); last = null; ask(); };
    const turn = pick(['', 'U', 'U2', "U'"]), view = cube(el.querySelector('[data-pic]'), [pick(['', 'y', 'y2', "y'"]), c.setup, turn].filter(Boolean).join(' '), { size: 190 });
    const answer = said => {
      if (done) return; done = true;
      el.querySelectorAll('[data-say]').forEach(b => { b.disabled = true; b.classList.toggle('isit', b.dataset.say === c.id); b.classList.toggle('isnot', b.dataset.say === said && said !== c.id); });
      el.querySelector('[data-out]').innerHTML = `<p><b>${said === c.id ? `Yes, ${esc(c.name)}.` : `It is ${esc(c.name)}.`}</b> ${esc(c.hold)}</p><p>${esc(c.clue)}</p>${turn ? `<p class="muted">From the side you were looking at: ${esc(c.angles.find(a => a.turn[1] === turn[1]).clue)}</p>` : ''}<p class="row center"><button class="ghost" data-behind>See the back</button><button data-open>Open the case</button><button class="primary" data-next>Next</button></p>`;
      let back = false; el.querySelector('[data-behind]').onclick = e => { back = !back; view.look(back); e.currentTarget.textContent = back ? 'See the front' : 'See the back'; };
      el.querySelector('[data-next]').onclick = ask; el.querySelector('[data-open]').onclick = () => openTwo(c.id);
    };
    el.querySelectorAll('[data-say]').forEach(b => { b.onclick = e => { if (e.detail) b.blur(); answer(b.dataset.say); }; });
    off = onViewKey(e => {
      if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!done && list[+e.key - 1]) { e.preventDefault(); answer(list[+e.key - 1].id); }
      else if (done && (e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); ask(); }
    });
  };
  ask();
}
/** Do the alg on your own cube and say how it went. That decides when the case comes back. */
function algDrill(el) {
  const gen = S.gen, picked = S.twoIds; S.twoIds = null; let queue = picked ? [...picked].sort(() => Math.random() - .5) : null, from = store.getItem('twoDrill') || 'ortega', last = null, off = null; const total = queue?.length;
  if (!SETS.some(x => x[0] === from)) from = 'ortega';
  const next = async () => {
    off?.();
    if (queue && !queue.length) { el.innerHTML = `<h3>Done</h3><p class="muted">${total} ${total === 1 ? 'case' : 'cases'} practised.</p><p class="row center"><button data-go="library">Library</button><button class="primary" data-go="plan">Study plan</button></p>`; return; }
    const list = S2.cases.filter(c => c.set === from), due = list.filter(c => isDue(c.id)), c = last = queue ? S2.by[queue.shift()] : pick((due.length > 1 ? due : list).filter(x => x !== last));
    const { scramble } = await api(`/api/two/drill?case=${c.id}`); if (gen !== S.gen) return;
    const a = activeFor(c), fresh = !twoState(c.id).reps && ['unseen', 'learning'].includes(twoState(c.id).status);
    el.innerHTML = `${queue ? `<p class="muted">${total - queue.length} of ${total}</p>` : `<div class="seg">${SETS.map(([k, t]) => `<button data-from="${k}" class="${k === from ? 'on' : ''}">${t}</button>`).join('')}</div>`}
      <p class="muted">Start from a solved cube with yellow on top and green in front.</p><div class="scrline alg">${esc(scramble)}</div>
      <p>${c.kind === 'top' ? 'The white side is done, at the bottom. Now make the top yellow.' : c.kind === 'bars' ? 'Top and bottom are done. Finish both layers.' : `${setName(c.set)}. One alg solves the cube.`}</p><div data-out></div>
      <p class="row center" data-ask><button class="primary" data-show>Show the alg</button><button data-skip>Skip</button></p>`;
    const show = () => {
      if (!el.querySelector('[data-show]')) return;
      const out = el.querySelector('[data-out]');
      out.innerHTML = `<h3>${esc(fullName(c))}</h3>${fresh ? '<div data-player></div>' : picOf(c, 120, '3d')}<p class="muted">${esc(c.hold)}</p><p>${esc(c.clue)}</p><div class="bigalg">${algHtml(a)}</div>`;
      if (fresh) mountPlayer(out.querySelector('[data-player]'), { setup: `${c.setup} ${a.turn}`, alg: `${a.alg} ${a.last}`.trim(), size: 180, two: true });
      el.querySelector('[data-ask]').innerHTML = `<span class="muted">How did it go?</span>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-rate="${k}"><kbd>${k}</kbd> ${l}</button>`).join('')}<button class="ghost" data-open>Open the case</button>`;
      el.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => rate(+b.dataset.rate); }); el.querySelector('[data-open]').onclick = () => openTwo(c.id);
      applyFocus(out);
    };
    let saving = false;
    const rate = async r => { if (saving) return; saving = true; try { S2.states[c.id] = await post('/api/review', { stage: 'two', case_id: c.id, rating: r }); } catch (e) { saving = false; return toast(`That did not work: ${e.message}`); } if (gen === S.gen) { if (r === 1 && queue) queue.push(c.id); next(); } };
    el.querySelector('[data-show]').onclick = show; el.querySelector('[data-skip]').onclick = next;
    el.querySelectorAll('[data-from]').forEach(b => { b.onclick = () => { store.setItem('twoDrill', from = b.dataset.from); last = null; next(); }; });
    off = onViewKey(e => { if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); show(); } else if (el.querySelector('[data-rate]') && '1234'.includes(e.key)) { e.preventDefault(); rate(+e.key); } });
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
  const run = async () => { $('#tbad').textContent = ''; try { show(await solve({ scramble: $('#tscr').value.trim() })); } catch (e) { if (gen === S.gen) { $('#tbad').textContent = e.message; $('#tout').innerHTML = ''; } } };
  $('#tin form').onsubmit = e => { e.preventDefault(); run(); };
  $('#trnd').onclick = async () => { const r = await api('/api/scramble?event=2x2'); if (gen !== S.gen) return; $('#tscr').value = r.scramble; run(); };
}
const turnBack = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
