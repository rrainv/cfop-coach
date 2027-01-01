// Practice for fewest moves: the cases of the library one by one, and short tasks on a scramble that the app can check.
import { $, esc, api, post, S, onViewKey, toast } from './core.js';
import { store } from './store.js';
import { comesNext } from './case-choice.js';
import { stages } from './fmc-plan.js';
import { inYourOrder } from './event-plan.js';
import { switchTab } from './app.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { movesOf, mono } from './fmc-show.js';
import { look, wayRows } from './fmc-look.js';
import { openFmc } from './fmc-lib.js';
import { judged } from './judged.js';
import { apply, parse, solved } from './cube3d.js';
import { FM, SETS, setName, fmcState, activeFor, isDue, setupOf, marksOf, paintOf } from './fmc-data.js';

const pick = list => list[Math.floor(Math.random() * list.length)];
export const TASKS = {
  count: ['Bad edges', 'Tap every bad edge, for front and back.'],
  block: ['A block', 'Build any 2x2x2 block. Every corner counts.'],
  eo: ['Edges right', 'Turn all edges the right way. You may choose which two sides: front and back, right and left, or top and bottom.'],
  dr: ['Domino', 'All edges are good for front and back. Reach a domino with white and yellow on top and bottom. F and B only as half turns, and a few moves are enough.'],
  see: ['Domino count', 'All edges are good for front and back. Count what still keeps this from being a domino, without turning anything.'],
  groups: ['Half-turn check', 'This is a domino. A piece belongs to the group of the place where it is solved. Corners: top right front, top left back, bottom left front and bottom right back are one group, the other four the second. Edges on top and bottom: front and back are one group, right and left the other. Count the pieces that sit in a place of the wrong group.'],
  htr: ['Half turns', 'This is a domino. Make it solvable with half turns alone. U and D turn freely, the other sides only by half turns.'],
  three: ['Three corners', 'Three corners are left: 1 has to go to 2, 2 to 3, and 3 to 1. Solve them.'],
  insert: ['An insertion', 'After the skeleton three corners are left. Insert a commutator where turns cancel, and write the whole solution.'],
  write: ['Writing it down', 'This draft switches sides. Write it as one solution for the normal scramble: first the normal moves in order, then the bracket moves backwards.'] };

export function renderFmcPractice(host, arg) {
  const picked = S.fmcIds?.filter(i => FM.by[i]); S.fmcIds = null;
  if (TASKS[arg]) { store.setItem('fmcDrill', 'task'); store.setItem('fmcTask', arg); }
  if (picked?.length) return cases(host, picked);
  const mode = store.getItem('fmcDrill') === 'case' ? 'case' : 'task';
  host.innerHTML = `<div class="seg twomodes"><button data-mode="task" class="${mode === 'task' ? 'on' : ''}">On a scramble</button><button data-mode="case" class="${mode === 'case' ? 'on' : ''}">Cases</button></div><div id="fdrill"></div>`;
  host.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { store.setItem('fmcDrill', b.dataset.mode); switchTab('fmc', 'practice'); }; });
  (mode === 'case' ? cases : tasks)($('#fdrill'));
}

// ---- cases, with a rating
function cases(host, picked) {
  const gen = S.gen; let queue = picked ? [...picked].sort(() => Math.random() - .5) : null, from = store.getItem('fmcDrillSet') || 'corner', last = null, off = null; const total = queue?.length;
  if (!SETS.some(s => s[0] === from)) from = 'corner';
  const passed = new Set(); let order = null;                            // new ones you skipped, and the order of the study plan
  const next = () => {
    off?.(); if (gen !== S.gen) return;
    if (queue && !queue.length) { host.innerHTML = `<div class="panel drill"><h3>Done</h3><p class="muted">${total} ${total === 1 ? 'case' : 'cases'} practised.</p><p class="row center"><button data-to="library">Library</button><button class="primary" data-to="plan">Study plan</button></p></div>`; host.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => switchTab('fmc', b.dataset.to); }); return; }
    const c = last = queue ? FM.by[queue.shift()] : comesNext(FM.cases.filter(x => x.set === from), { due: isDue, status: id => fmcState(id).status, last, passed, order: order ||= inYourOrder('fmcPlan', stages()).flatMap(s => s.cases) }), a = activeFor(c), st = fmcState(c.id), fresh = !st.reps && ['unseen', 'learning'].includes(st.status);
    host.innerHTML = `<div class="panel drill">${queue ? `<p class="muted">${total - queue.length} of ${total}</p>` : `<div class="seg">${SETS.map(([k, t]) => `<button data-from="${k}" class="${k === from ? 'on' : ''}">${t}</button>`).join('')}</div>`}
      <p class="muted">${esc(setName(c.set))}. The shortest way has ${movesOf(c.moves)}.</p><div class="bnet">${netSvg(c.net, 300, marksOf(c))}</div><p>${esc(c.clue)}</p>
      <p class="row center" data-ask><button class="primary" data-show>Show the alg</button><button data-skip>Skip</button></p><div data-out></div><p class="muted">To set it up, take a solved cube with white on top and green in front and do ${mono(c.setup)}</p></div>`;
    const show = () => {
      if (!host.querySelector('[data-show]')) return;
      const out = host.querySelector('[data-out]');
      out.innerHTML = `<div class="bigalg"><span class="alg">${esc(a.alg)}</span></div><p class="muted">${movesOf(a.length)}</p>${fresh ? '<div data-player></div>' : ''}`;
      if (fresh) mountPlayer(out.querySelector('[data-player]'), { setup: setupOf(c), alg: a.alg, size: 190, paint: paintOf(c) });
      host.querySelector('[data-ask]').innerHTML = `<span class="muted">How did it go?</span>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-rate="${k}"><kbd>${k}</kbd> ${l}</button>`).join('')}<button class="ghost" data-open>Open the case</button>`;
      host.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => rate(+b.dataset.rate); }); host.querySelector('[data-open]').onclick = () => openFmc(c.id);
    };
    let saving = false;
    const rate = async r => { if (saving) return; saving = true; try { FM.states[c.id] = await post('/api/review', { stage: 'fmcalg', case_id: c.id, rating: r }); } catch (e) { saving = false; return toast(`That did not work: ${e.message}`); } if (gen === S.gen) { if (r === 1 && queue) queue.push(c.id); next(); } };
    host.querySelector('[data-show]').onclick = show; host.querySelector('[data-skip]').onclick = () => { if (st.status === 'unseen') passed.add(c.id); next(); };
    host.querySelectorAll('[data-from]').forEach(b => { b.onclick = () => { store.setItem('fmcDrillSet', from = b.dataset.from); last = null; next(); }; });
    off = onViewKey(e => { if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); show(); } else if (host.querySelector('[data-rate]') && '1234'.includes(e.key)) { e.preventDefault(); rate(+e.key); } });
  };
  next();
}

// ---- rounds of lessons only, not tabs of this page: joining lines, writing without wide turns, and a premove
const SIDES = ['U', 'R', 'F', 'D', 'L', 'B'], AXIS = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 }, TIMES = ['', '2', "'"], N = { '': 1, 2: 2, "'": 3 };
const turn = (not = []) => pick(SIDES.filter(f => !not.includes(AXIS[f]))) + pick(TIMES);
const back = m => m.endsWith('2') ? m : m.endsWith("'") ? m.slice(0, -1) : `${m}'`;
/** A run of turns, never two of one pair of sides in a row. */
const run = n => Array.from({ length: n }).reduce(out => [...out, turn(out.length ? [AXIS[out.at(-1)[0]]] : [])], []);
/** Turns of one side that meet become one, also across a turn of the opposite side. */
export function joined(moves) {
  const out = [];
  for (const m of moves) {
    let i = out.length - 1; while (i >= 0 && out[i][0] !== m[0] && AXIS[out[i][0]] === AXIS[m[0]]) i--;
    if (i < 0 || out[i][0] !== m[0]) { out.push(m); continue; }
    const n = (N[out[i].slice(1)] + N[m.slice(1)]) % 4;
    n ? out[i] = m[0] + TIMES[n - 1] : out.splice(i, 1);
  }
  return out;
}
// a wide turn is the opposite side and a turn of the whole cube; after that, each side has a new name
const WIDE = { r: ['L', 'x', ''], l: ['R', 'x', "'"], u: ['D', 'y', ''], f: ['B', 'z', ''] };
const NAMED = { x: { U: 'F', F: 'D', D: 'B', B: 'U' }, y: { F: 'R', R: 'B', B: 'L', L: 'F' }, z: { U: 'L', R: 'U', D: 'R', L: 'D' } };
/** The same turns with single sides only, for a cube that is never turned. */
export function singles(line) {
  let at = Object.fromEntries(SIDES.map(f => [f, f]));
  return parse(line).map(m => {
    const wide = WIDE[m[0]]; if (!wide) return at[m[0]] + m.slice(1);
    const [side, axis, way] = wide, out = at[side] + m.slice(1), times = N[m.slice(1)];
    for (let i = 0; i < (way ? 4 - times : times); i++) at = Object.fromEntries(SIDES.map(f => [f, at[NAMED[axis][f] || f]]));
    return out;
  }).join(' ');
}
const ROTATIONS = ['', 'y', 'y2', "y'", 'x', 'x2', "x'", 'z', "z'"].flatMap(a => ['', 'y', 'y2', "y'"].map(b => `${a} ${b}`));
const looks = stickers => stickers.map(s => `${s[0]}|${s[1]}|${s[2]}`).sort().join(' ');
/** Whether two lines of moves leave the cube the same, however it is held afterwards. */
export function sameCube(a, b) { const want = looks(apply(solved(), b)), at = apply(solved(), a); return ROTATIONS.some(r => looks(apply(at, r)) === want); }
/** A short line with wide turns, and what counts them. */
export function wideLine() {
  const wide = pick(['Rw', 'Lw', 'Uw', 'Fw']), side = wide[0], k = pick(['', "'"]);
  return pick([[`${wide}${k}`, turn([AXIS[side]]), `${wide}${k ? '' : "'"}`], [turn([AXIS[side]]), `${wide}${pick(TIMES)}`, turn([AXIS[side]])], [`${wide}${k}`, ...run(2)]]).join(' ');
}
function typed(el, say, check, next) {
  const input = el.querySelector('input'), out = el.querySelector('[data-say]'); input.focus({ preventScroll: true });
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const text = input.value.trim().replace(/[’‘]/g, "'"); if (!text) { out.innerHTML = '<p class="muted">Write your moves first.</p>'; return; }
    try {
      const why = await check(text); if (!el.isConnected) return;
      judged(el, !why); out.innerHTML = why ? `<p>${esc(why)}</p>` : '<p><b>That works.</b></p>';
      if (!why) el.querySelector('[data-next]').classList.add('primary');
    } catch (x) { out.innerHTML = `<p>${esc(x.message)}</p>`; }
  };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); out.innerHTML = `<p>One way: ${mono(say)}</p>`; };
  el.querySelector('[data-next]').onclick = next;
}
const form = `<form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves"><button class="primary">Check</button></form>
  <div data-say aria-live="polite"></div><p class="row center"><button data-show>Show the answer</button><button data-next>Next</button></p>`;
const SMALL = {
  cancel(el, next) {
    let a, b, want;
    do {
      a = run(5); const end = pick([1, 2]);
      b = [...a.slice(-end).reverse().map((m, i) => i === end - 1 ? m[0] + pick(TIMES.filter(t => m[0] + t !== back(m))) : back(m)), ...run(3)];
      want = joined([...a, ...b]);
    } while (want.length >= a.length + b.length || want.length < 3);
    el.innerHTML = `<p>Two lines of a draft. Write them as one solution, with every turn that cancels or joins done.</p><p class="alg">${esc(a.join(' '))}</p><p class="alg">${esc(b.join(' '))}</p>${form}`;
    typed(el, want.join(' '), async text => {
      const r = await post('/api/fmc/check', { scramble: [...a, ...b].reverse().map(back).join(' '), solution: text });
      return !r.ok ? r.why : r.shorter || r.moves > want.length ? 'It solves, but turns still meet. Look where one side is turned twice.' : '';
    }, next);
  },
  plain(el, next) {
    const line = wideLine(), want = line.split(' ').length, answer = singles(line);
    el.innerHTML = `<p>Write this line with turns of single sides only, so that the cube is never turned. It should do the same to the cube.</p><p class="alg">${esc(line)}</p>${form}`;
    typed(el, answer, async text => {
      if (!/^([URFDLB](2|')?\s*)+$/.test(text)) return 'Use only U, R, F, D, L and B, with no wide turns and no turns of the cube.';
      return parse(text).length > want ? 'That is longer than it needs to be. Each wide turn is one turn of a side.' : sameCube(text, line) ? '' : 'It does not do the same. Name each side as the cube is held before the wide turn, and rename what follows.';
    }, next);
  },
  premove(el, next) {
    const before = turn(), found = run(3);
    while (AXIS[found.at(-1)[0]] === AXIS[before[0]]) found[2] = turn([AXIS[found[1][0]]]);
    const want = [...found, before].join(' ');
    el.innerHTML = `<p>You put a premove in front of the scramble, and on that cube these moves finish the job. Write the solution for the scramble as it was given.</p><p>Premove: ${mono(before)}</p><p>Found: ${mono(found.join(' '))}</p>${form}`;
    typed(el, want, async text => parse(text).join(' ') === want ? '' : 'Not yet. The premove is done after the last move of what you found, as it stands.', next);
  } };

// ---- tasks on a scramble
const draw = async kind => { const t = await api(`/api/fmc/task?kind=${kind}`); return [t, await api(`/api/tools/draw?top=W&scramble=${encodeURIComponent(`${t.scramble} ${t.skeleton || ''}`.trim())}`)]; };
const pageOf = t => t.kind === 'count' ? count : t.right ? look : find;
/** One exercise alone, as a round of a lesson. */
export function renderTask(host, kind) {
  const gen = S.gen; let n = 0;
  const next = async () => {
    const mine = ++n; host.innerHTML = '<div class="ftask"><p class="muted">Making a scramble</p></div>';
    const box = host.querySelector('.ftask'); if (SMALL[kind]) return SMALL[kind](box, next);
    try { const [t, net] = await draw(kind); if (mine === n && gen === S.gen) pageOf(t)(box, t, net, next, TASKS[kind][1]); }
    catch (e) { if (mine === n && gen === S.gen) box.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  };
  return next();
}
const ORDER = [...'ULFRBD'].flatMap(f => [...'012345678'].map(i => f + i));
function tasks(host) {
  const gen = S.gen; let kind = TASKS[store.getItem('fmcTask')] ? store.getItem('fmcTask') : 'count', n = 0;
  const next = async () => {
    const mine = ++n;
    host.innerHTML = `<div class="panel drill ftask"><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => `<button data-kind="${k}" class="${k === kind ? 'on' : ''}">${t[0]}</button>`).join('')}</div><div data-body><p class="muted">Making a scramble</p></div></div>`;
    host.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => { store.setItem('fmcTask', kind = b.dataset.kind); next(); }; });
    let t, net;
    try { [t, net] = await draw(kind); }
    catch (e) { if (mine === n && gen === S.gen) host.querySelector('[data-body]').innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; return; }
    if (mine !== n || gen !== S.gen) return;
    pageOf(t)(host.querySelector('[data-body]'), t, net, next, TASKS[kind][1]);
  };
  next();
}
function count(el, t, net, next) {
  const on = new Set(), cells = Object.fromEntries(Object.entries(t.cells).map(([p, c]) => [c, p]));
  el.innerHTML = `<p>${TASKS.count[1]}</p><p class="alg">${esc(t.scramble)}</p><div class="bnet" data-net></div><p data-say class="muted" aria-live="polite">Look at the stickers on top and underneath, and at the four beside the middle in front and at the back.</p><p class="row center"><button class="primary" data-check>Check</button><button data-next>Next</button></p>`;
  let over = false;
  const draw = () => {
    const rings = {}; for (const [c, p] of Object.entries(cells)) if (over ? t.bad.includes(p) || on.has(p) : on.has(p)) rings[c] = { ring: over && t.bad.includes(p) !== on.has(p) ? 'to' : 'on', text: '' };
    el.querySelector('[data-net]').innerHTML = netSvg(net, 330, rings);
    el.querySelectorAll('.ncell').forEach((r, i) => { if (!over && cells[ORDER[i]]) { r.classList.add('can'); r.dataset.cell = ORDER[i]; } });
  };
  el.querySelector('[data-net]').onclick = e => { const p = cells[e.target.dataset?.cell]; if (!p || over) return; on.has(p) ? on.delete(p) : on.add(p); draw(); };
  el.querySelector('[data-next]').onclick = next;
  el.querySelector('[data-check]').onclick = e => {
    const missed = t.bad.filter(p => !on.has(p)), extra = [...on].filter(p => !t.bad.includes(p)); judged(el, !missed.length && !extra.length, false, true); over = true; e.currentTarget.remove(); el.querySelector('[data-next]').classList.add('primary'); draw();
    el.querySelector('[data-say]').innerHTML = missed.length || extra.length ? `${[missed.length && `Also bad: <b>${missed.join(', ')}</b>.`, extra.length && `Good after all: <b>${extra.join(', ')}</b>.`].filter(Boolean).join(' ')} There are ${t.bad.length}.` : `All right. There are ${t.bad.length} bad edges.`;
  };
  draw();
}
function find(el, t, net, next) {
  const gen = S.gen, k = t.kind, marks = Object.fromEntries(Object.entries(t.marks || {}).map(([c, text]) => [c, { ring: 'to', text }])), start = `z2 ${t.scramble} ${t.skeleton || ''}`.trim();
  el.innerHTML = `<p>${TASKS[k][1]}</p><p class="alg">${esc(t.scramble)}</p>${t.skeleton ? `<p>Skeleton: ${mono(t.skeleton)}</p>` : ''}${t.lines ? `<pre class="alg flinesto">${esc(t.lines.join('\n'))}</pre>` : ''}
    <div class="ftwo"><div class="bnet">${netSvg(net, 300, marks)}</div><div data-cube></div></div><p class="muted">${t.skeleton ? 'The pictures show the cube after the skeleton.' : 'White on top, green in front.'}</p>
    <form class="row"><input class="alg grow" aria-label="Your moves" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your moves"><button class="primary">Check</button></form>
    <div data-say aria-live="polite"></div><p class="row center"><button data-show>Show ${k === 'write' ? 'the answer' : 'short ways'}</button><button data-next>Next</button></p>`;
  const cube = (alg = '') => mountPlayer(el.querySelector('[data-cube]'), { setup: alg ? `z2 ${t.scramble}` : start, alg, bare: !alg, size: 180 });
  cube(); const input = el.querySelector('input'), say = el.querySelector('[data-say]'); input.focus({ preventScroll: true });
  const send = async text => {
    try { const r = await post('/api/fmc/task', { ...t, text }); if (gen !== S.gen || !el.isConnected) return; const short = r.best?.length ? Math.min(...r.best.map(b => b.moves)) : null;
      say.innerHTML = !text ? r.best.length ? wayRows(r.best) : '<p class="muted">It is there already.</p>' : !r.ok ? `<p>${esc(r.why)}</p>`
        : `<p><b>${movesOf(r.moves)}. That works.</b> ${k === 'write' || short === null ? '' : r.moves <= short ? 'The app found nothing shorter.' : `The app found a way with ${short}.`}</p>${k === 'write' ? '' : `<button type="button" class="sm" data-list>Show short ways</button>`}`;
      if (text) judged(el, r.ok);
      say.querySelector('[data-list]')?.addEventListener('click', () => { say.insertAdjacentHTML('beforeend', wayRows(r.best)); say.querySelector('[data-list]').remove(); });
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { say.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else say.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => { judged(el, false, true); send(''); }; el.querySelector('[data-next]').onclick = next;
  say.onclick = e => { const b = e.target.closest('[data-play]'); if (b) { cube(b.dataset.play).play(); el.querySelector('[data-cube]').scrollIntoView({ block: 'nearest' }); } };
}
