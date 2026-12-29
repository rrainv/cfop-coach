// Practice for fewest moves: the cases of the library one by one, and short tasks on a scramble that the app can check.
import { $, esc, api, post, S, onViewKey, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { movesOf, mono } from './fmc-show.js';
import { look, wayRows } from './fmc-look.js';
import { openFmc } from './fmc-lib.js';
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
  const next = () => {
    off?.(); if (gen !== S.gen) return;
    if (queue && !queue.length) { host.innerHTML = `<div class="panel drill"><h3>Done</h3><p class="muted">${total} ${total === 1 ? 'case' : 'cases'} practised.</p><p class="row center"><button data-to="library">Library</button><button class="primary" data-to="plan">Study plan</button></p></div>`; host.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => switchTab('fmc', b.dataset.to); }); return; }
    const list = FM.cases.filter(c => c.set === from), due = list.filter(c => isDue(c.id)), met = list.filter(c => fmcState(c.id).status !== 'unseen');
    const c = last = queue ? FM.by[queue.shift()] : pick([due, met, list].find(l => l.length > 1).filter(x => x !== last)), a = activeFor(c), st = fmcState(c.id), fresh = !st.reps && ['unseen', 'learning'].includes(st.status);
    host.innerHTML = `<div class="panel drill">${queue ? `<p class="muted">${total - queue.length} of ${total}</p>` : `<div class="seg">${SETS.map(([k, t]) => `<button data-from="${k}" class="${k === from ? 'on' : ''}">${t}</button>`).join('')}</div>`}
      <p class="muted">${esc(setName(c.set))}. The shortest way has ${movesOf(c.moves)}.</p><div class="bnet">${netSvg(c.net, 300, marksOf(c))}</div><p>${esc(c.clue)}</p>
      <div data-out></div><p class="row center" data-ask><button class="primary" data-show>Show the alg</button><button data-skip>Skip</button></p><p class="muted">To set it up, take a solved cube with white on top and green in front and do ${mono(c.setup)}</p></div>`;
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
    host.querySelector('[data-show]').onclick = show; host.querySelector('[data-skip]').onclick = next;
    host.querySelectorAll('[data-from]').forEach(b => { b.onclick = () => { store.setItem('fmcDrillSet', from = b.dataset.from); last = null; next(); }; });
    off = onViewKey(e => { if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); show(); } else if (host.querySelector('[data-rate]') && '1234'.includes(e.key)) { e.preventDefault(); rate(+e.key); } });
  };
  next();
}

// ---- tasks on a scramble
const ORDER = [...'ULFRBD'].flatMap(f => [...'012345678'].map(i => f + i));
function tasks(host) {
  const gen = S.gen; let kind = TASKS[store.getItem('fmcTask')] ? store.getItem('fmcTask') : 'count', n = 0;
  const next = async () => {
    const mine = ++n;
    host.innerHTML = `<div class="panel drill ftask"><div class="seg wrapseg">${Object.entries(TASKS).map(([k, t]) => `<button data-kind="${k}" class="${k === kind ? 'on' : ''}">${t[0]}</button>`).join('')}</div><div data-body><p class="muted">Making a scramble</p></div></div>`;
    host.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => { store.setItem('fmcTask', kind = b.dataset.kind); next(); }; });
    let t, net;
    try { t = await api(`/api/fmc/task?kind=${kind}`); net = await api(`/api/tools/draw?top=W&scramble=${encodeURIComponent(`${t.scramble} ${t.skeleton || ''}`.trim())}`); }
    catch (e) { if (mine === n && gen === S.gen) host.querySelector('[data-body]').innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; return; }
    if (mine !== n || gen !== S.gen) return;
    (kind === 'count' ? count : t.right ? look : find)(host.querySelector('[data-body]'), t, net, next, TASKS[kind][1]);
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
    const missed = t.bad.filter(p => !on.has(p)), extra = [...on].filter(p => !t.bad.includes(p)); over = true; e.currentTarget.remove(); el.querySelector('[data-next]').classList.add('primary'); draw();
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
      say.querySelector('[data-list]')?.addEventListener('click', () => { say.insertAdjacentHTML('beforeend', wayRows(r.best)); say.querySelector('[data-list]').remove(); });
      if (r.ok && text) { el.querySelector('[data-next]').classList.add('primary'); el.querySelector('form button').classList.remove('primary'); }
    } catch (e) { say.innerHTML = `<p>${esc(e.message)}</p>`; }
  };
  el.querySelector('form').onsubmit = e => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); else say.innerHTML = '<p class="muted">Write your moves first.</p>'; };
  el.querySelector('[data-show]').onclick = () => send(''); el.querySelector('[data-next]').onclick = next;
  say.onclick = e => { const b = e.target.closest('[data-play]'); if (b) { cube(b.dataset.play).play(); el.querySelector('[data-cube]').scrollIntoView({ block: 'nearest' }); } };
}
