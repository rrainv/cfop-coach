// The blindfolded course: a list of lessons and where you stand in each. A lesson is read, then shown, then done in rounds
// (bld-rounds.js) until it is passed; what is passed comes back in Reviews.
import { doneBox, isDone, partsHtml as lessonParts, setDone } from './lesson-parts.js';
import { $, esc, api, S, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { beginFromTimer, nextLesson, mountStart } from './events.js';
import { appear } from './motion.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { LESSONS, MOVED, adopt } from './bld-text.js';
import { reason, labels, rings, hold } from './bld-trace.js';
import { showMemo } from './bld-suggest.js';
import { mountSteps } from './lesson-steps.js';
import { mountRounds, dots, inShort } from './skill-rounds.js';
import { comesBack, loadTries, settled, stateFor, triesOf } from './skills.js';
import { ROUNDS } from './bld-rounds.js';
import { SLIPS, lessonFor } from './bld-slips.js';
import { mountCheckup } from './checkup.js';
import { mountStuck } from './stuck.js';
import { STUCK, WATCH } from './bld-stuck.js';
import { listExamples } from './event-examples.js';
import { mountColpi } from './bld-words.js';
import { forgetWords } from './bld-suggest.js';
import { piecesHtml, waitingAt, story } from './bld-pieces.js';
import { SB, bldData, activeFor, written, where, fullName, invert, only, movesWord, spot } from './bld-data.js';
import { openBld, partsHtml } from './bld-lib.js';
import { addDepth, depthHtml, depthOf, learnLevel, row as partRow, showDepth } from './lesson-depth.js';
import { drawFigs, thumbHtml } from './lesson-figs.js';
import { BLIND } from './depth-bld-text.js';

addDepth(BLIND);

const saved = () => { try { return JSON.parse(store.getItem('bldCourse') || '{}'); } catch { return {}; } };
const keep = (id, patch) => { const all = saved(); all[id] = { ...all[id], ...patch }; store.setItem('bldCourse', JSON.stringify(all)); };
const TAB = { 'edge-new': 'Edges', 'corner-new': 'Corners', 'edge-turned': 'Edges', 'corner-turned': 'Corners', 'edge-mixed': 'Edges', 'corner-mixed': 'Corners' };
const pick = list => list[Math.floor(Math.random() * list.length)];

/** `ctx`: letters, buffers, names and picture squares of the learner's own setup (see bld.js). */
export function bldCourse(ctx, id) {
  takeOver();
  const l = LESSONS.find(x => x.id === (MOVED[id] || id));
  $('#bsetup').hidden = !!l; $('#main').scrollTop = 0;
  const gen = S.gen;
  Promise.all([loadTries('bld').catch(() => {}), beginFromTimer('bld', Object.keys(saved()))]).then(() => { if (gen !== S.gen) return; outgrown(); return l ? lesson(ctx, l) : list(ctx); });
}

/** Marks of lessons that were joined count for the lesson that took them in. */
function takeOver() {
  const old = Object.keys(MOVED), marked = old.filter(id => isDone('bld', id)), had = saved();
  if (!marked.length && !old.some(id => had[id])) return;
  const to = adopt(had, marked);
  store.setItem('bldCourse', JSON.stringify(to.course));
  to.done.forEach(id => setDone('bld', id, true)); marked.forEach(id => setDone('bld', id, false));
}

/** Results from before the rounds were kept: a lesson that worked out there counts as one you know. */
function outgrown() {
  const had = saved(); let any = false;
  for (const [id, x] of Object.entries(had)) if (x.runs) { if (x.runs.length > 3 && x.runs.filter(Boolean).length >= x.runs.length - 1) setDone('bld', id, true); delete x.runs; any = true; }
  if (any) store.setItem('bldCourse', JSON.stringify(had));
}
const opened = id => id in saved();
export const nextBld = () => nextLesson('bld', LESSONS, id => settled('bld', LESSONS.find(l => l.id === id), opened));

function list(ctx) {
  const next = nextBld(), due = LESSONS.filter(l => comesBack('bld', l) && !ROUNDS[l.id].not?.(ctx)), number = l => LESSONS.indexOf(l) + 1;
  let level = '';
  const state = l => {
    const s = l.bar && stateFor('bld', l);
    if (s && s.rounds) return `${s.passed && !s.isDue ? '' : dots(s)}<span>${inShort(s)}</span>`;
    return isDone('bld', l.id) ? 'I can do this' : l === next ? 'Up next' : !opened(l.id) ? '' : l.bar ? 'Opened' : 'Read';
  };
  const row = l => `<button class="lesson-row flesson pic${l === next ? ' next' : ''}" data-l="${l.id}"><span class="n">${number(l)}</span>${thumbHtml(depthOf(`bld:${l.id}`).thumb)}<span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.goal)}</span></span><span class="p muted">${state(l)}</span></button>`;
  const main = due[0] || next;
  $('#bldbody').innerHTML = `${main ? `<section class="gstep upnext"><div><h2>${due.length ? 'Time to check' : 'Next'}: ${esc(main.title)}</h2><p>${esc(due.length ? main.key : main.goal)}</p>${due.length > 1 ? `<p class="muted">After that: ${due.slice(1).map(l => esc(l.title)).join(', ')}.</p>` : ''}</div><button class="primary" data-l="${main.id}">${due.length ? 'Check it' : stateFor('bld', main).rounds ? 'Go on' : 'Open lesson'}</button></section>` : ''}
    <div class="lhelp"><button data-go="checkup"><b>Check-up</b><span class="muted">Five minutes, and you know what to practise.</span></button><button data-go="stuck"><b>Stuck?</b><span class="muted">What to do when it does not get better.</span></button></div><div id="bstart"></div>
    ${LESSONS.map(l => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}${row(l)}`).join('')}<div data-examples></div>`;
  drawFigs($('#bldbody')); learnLevel('bld');
  listExamples($('#bldbody [data-examples]'), 'bld').catch(() => {});
  mountStart($('#bstart'), 'bld', () => list(ctx));
  $('#bldbody').onclick = e => { const b = e.target.closest('[data-l]'), go = e.target.closest('[data-go]'); if (b) switchTab('bld', `lesson:${b.dataset.l}`); else if (go) switchTab('bld', go.dataset.go); };
}

// ---- five minutes over the skills a solve needs, and what to do when nothing gets better
const CHECK = ['setups', 'edges', 'corners', 'turned', 'words'];
const toList = () => switchTab('bld', 'course');
export function bldCheckup(ctx) {
  $('#bsetup').hidden = true;
  const gen = S.gen, open = id => switchTab('bld', `lesson:${id}`);
  return loadTries('bld').catch(() => {}).then(() => {
    if (gen !== S.gen) return;
    const next = nextBld(), n = triesOf('bld', 'turned').length;
    mountCheckup($('#bldbody'), { event: 'bld', slips: SLIPS, open, back: toList, fine: next ? [`Next lesson: ${next.title}`, () => open(next.id)] : ['Timer', () => switchTab('timer', '3bld')],
      tasks: CHECK.map(id => { const l = LESSONS.find(x => x.id === id), r = ROUNDS[id]; return { id, title: l.title, n, not: r.not?.(ctx), run: (host, how) => r.run(host, ctx, how) }; }) });
  });
}
export const bldStuck = () => { $('#bsetup').hidden = true; const gen = S.gen, el = $('#bldbody'); return mountStuck(el, { event: 'bld', topics: STUCK, watch: WATCH, back: toList }).catch(e => { if (gen === S.gen) el.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }); };

async function lesson(ctx, l) {
  const body = $('#bldbody'), gen = S.gen, method = ctx.method || 'other', next = LESSONS[LESSONS.indexOf(l) + 1];
  const m2 = l.show?.startsWith('m2'), table = m2 ? await api('/api/bld/table?method=m2') : ctx.method && (l.show === 'swap' || ['whole', 'full'].includes(l.id)) ? await api('/api/bld/table?method=' + ctx.method) : null;
  if (gen !== S.gen) return;
  if (!saved()[l.id]) keep(l.id, {});
  learnLevel('bld');
  const fill = t => esc(t).replace('{eb}', `<b>${ctx.buffer.edge}</b>`).replace('{cb}', `<b>${ctx.buffer.corner}</b>`).replace('{ebp}', ctx.place('edge', ctx.buffer.edge)).replace('{cbp}', ctx.place('corner', ctx.buffer.corner))
    .replace(/\{e:([A-X])\}/g, (_, x) => `<b>${ctx.scheme.edge['ABCDEFGHIJKLMNOPQRSTUVWX'.indexOf(x)]}</b>`)          // a sticker that is the same for everyone, in your letter
    .replace('{parity}', `<span class="alg">${esc(table?.parity || '')}</span>`);
  // the buffers of the learner in the pictures, seen from a side where they can be seen
  const mine = { O: method === 'm2' ? 'UR' : spot(ctx.names('edge', ctx.buffer.edge)), E: spot(ctx.names('edge', ctx.buffer.edge)), C: spot(ctx.names('corner', ctx.buffer.corner)) };
  const figs = JSON.parse(JSON.stringify(depthOf(`bld:${l.id}`).figs), (k, v) => {
    const b = typeof v?.p === 'string' && mine[v.p.match(/\{([ECO])\}/)?.[1]];
    return b ? { ...v, p: v.p.replace(/\{[ECO]\}/, b), left: b.includes('L'), below: b.includes('D') && !b.includes('U') } : v;
  });
  const text = [['all', l.text.all], [method, l.text[method]], ['speffz', ctx.speffz && l.text.speffz]].flatMap(([part, list]) => (list || []).map((t, i) => [t, (figs[`${part}:${method}`]?.[i] || figs[part]?.[i])]));
  const open = id => switchTab('bld', id ? `lesson:${id}` : 'course'), onward = next ? [`Next: ${LESSONS.indexOf(next) + 1}. ${next.title}`, () => open(next.id)] : ['All lessons', () => open()];
  body.onclick = e => { const b = e.target.closest('[data-go]'); if (b?.dataset.go) switchTab('bld', b.dataset.go); };          // an exercise inside the lesson has its own buttons, without a page
  body.innerHTML = `<div class="rlesson bcourse">${head(`${LESSONS.indexOf(l) + 1}. ${esc(l.title)}`, '<button id="cback">All lessons</button>')}<p class="lgoal">${esc(l.goal)}</p><div id="csteps"></div>
    <p class="row rfoot">${l.bar ? doneBox('bld', l.id).replace('I can do this', 'I know this already') : doneBox('bld', l.id)}<span class="grow"></span><button id="cnext">${esc(onward[0])}</button></p></div>`;
  $('#cback').onclick = () => open(); $('#cnext').onclick = onward[1];

  let steps;
  const read = host => { host.innerHTML = `<div class="lkey"><span>The one thing to keep</span><p>${esc(l.key)}</p></div>${depthHtml(`bld:${l.id}`, text.map(([t, f]) => partRow(Array.isArray(t) ? `<ol class="lsteps">${t.map(x => `<li>${fill(x)}</li>`).join('')}</ol>` : `<p>${fill(t)}</p>`, f)).join(''))}${lessonParts(l)}`; showDepth(host);
    if (l.id === 'words') { host.insertAdjacentHTML('beforeend', '<div data-colpi></div>'); mountColpi(host.querySelector('[data-colpi]'), forgetWords, true).catch(() => {}); } };
  const show = { swap: table && (host => swap(ctx, host, table)), letters: host => naming(ctx, host), m2: host => faster(ctx, host, l, table), m2middle: host => faster(ctx, host, l, table), m2switch: host => faster(ctx, host, l, table),
    turned: host => shows(ctx, host, l), comm: host => shows(ctx, host, l), mix: host => mix(ctx, host), commented: host => commented(ctx, host), recall: l.text.example && (host => scenes(host, l)) }[l.show]
    || (l.tasks && l.tasks[0] !== 'whole' ? host => example(ctx, host, l) : null);
  const r = ROUNDS[l.id];
  const rounds = host => {
    const not = r.not?.(ctx); if (not) { host.innerHTML = `<section class="gstep"><p>${esc(not)}</p></section>`; return; }
    host.innerHTML = `<section class="gstep">${l.text.tail ? `<p>${esc(l.text.tail)}</p>` : ''}<div data-rounds></div></section>`;
    mountRounds(host.querySelector('[data-rounds]'), { event: 'bld', skill: l.id, bar: l.bar, slips: SLIPS, warmUp: r.warmUp, after: onward, learn: () => steps.go('read'), stuck: () => switchTab('bld', 'stuck'),
      lesson: (slip, kind) => { const to = LESSONS.find(x => x.id === lessonFor(slip, kind)); return to && to !== l ? [`Open: ${to.title}`, () => open(to.id)] : null; }, run: (box, how) => r.run(box, ctx, how) });
  };
  const s = l.bar && stateFor('bld', l);
  // what you have begun goes on with the rounds; what did not stay begins with the explanation
  steps = mountSteps($('#csteps'), [['read', 'Read', read], ...(show ? [['see', l.show === 'm2switch' ? 'Switch' : 'See it', show]] : []), ...(r ? [['do', 'Do it', rounds]] : [])], s && s.rounds && !(s.again && !s.last.length) ? 'do' : 'read');
}

// ---- lesson 1: watch one letter. Only the buffer's piece and the target's are coloured.
function swap(ctx, box, table, kinds = ['edge', 'corner']) {
  if (!table) return;
  let kind = 'edge';
  box.innerHTML = `<section class="gstep"><h2>Watch one letter</h2><div class="row"><div class="seg" id="wk"${kinds.length > 1 ? '' : ' hidden'}><button data-v="edge">Edges</button><button data-v="corner">Corners</button></div><label>Letter <select id="wl"></select></label></div>
    <div id="wplay"></div><p class="muted" id="wsay"></p></section>`;
  const play = () => {
    const row = table[kind].find(r => r.letter === $('#wl').value), at = letter => [...ctx.place(kind, letter)].sort().join('');
    const pieces = [at(table.buffers[kind]), at(row.letter)];
    // white on top and green in front: which side each colour belongs to
    const side = { W: 'U', Y: 'D', G: 'F', B: 'B', R: 'R', O: 'L' };
    const paint = state => {
      const home = new Map();
      state.forEach(([p, , c]) => home.set(String(p), (home.get(String(p)) || '') + side[c]));
      return state.map(([p, n, c]) => { const h = [...home.get(String(p))].sort().join(''); return [p, n, h.length === 1 || pieces.includes(h) ? c : 'X']; });
    };
    mountPlayer($('#wplay'), { setup: 'z2', alg: row.alg, size: 220, paint });
    $('#wsay').textContent = row.setup ? `Setup ${row.setup}, then the swap, then the setup undone. The piece in the buffer and the piece at ${row.letter} trade places.` : table.method === 'm2' && kind === 'edge' && row.alg !== 'M2' ? `${row.letter} is in the middle layer itself, so it has its own sequence instead of a setup.` : `No setup needed. The piece in the buffer and the piece at ${row.letter} trade places directly.`;
  };
  const load = () => {
    box.querySelectorAll('#wk button').forEach(b => b.classList.toggle('on', b.dataset.v === kind));
    const rows = table[kind];
    $('#wl').innerHTML = rows.map(r => `<option>${esc(r.letter)}</option>`).join('');
    $('#wl').value = (rows.find(r => r.setup.split(' ').length === 1 && r.setup) || rows[0]).letter;
    play();
  };
  $('#wk').onclick = e => { const v = e.target.dataset.v; if (v && v !== kind) { kind = v; load(); } };
  $('#wl').onchange = e => { e.target.blur(); play(); };
  load();
}

// ---- M2: watch it, its middle layer, and switching over
function faster(ctx, box, l, table) {
  const middle = row => ['UF', 'UB', 'DB', 'DF'].some(p => [...p].sort().join() === [...ctx.place('edge', row.letter)].sort().join());
  if (l.show === 'm2') return swap(ctx, box, { ...table, edge: table.edge.filter(x => !middle(x)) }, ['edge']);
  if (l.show === 'm2middle') {
    const rows = table.edge.filter(middle), mine = x => ctx.scheme.edge['ABCDEFGHIJKLMNOPQRSTUVWX'.indexOf(x)];
    const pair = { [mine('C')]: mine('W'), [mine('W')]: mine('C'), [mine('I')]: mine('S'), [mine('S')]: mine('I') };
    box.innerHTML = `<section class="gstep"><h2>The six letters</h2><table class="table moves">${rows.map(x => `<tr><th>${esc(x.letter)}</th><td class="muted">${esc(x.piece)}</td><td class="alg">${esc(x.alg)}</td><td class="muted">${pair[x.letter] ? `second in a pair: moves of ${pair[x.letter]}` : 'always the same'}</td></tr>`).join('')}</table></section>
      <div id="mwatch"></div>`;
    return swap(ctx, $('#mwatch'), { ...table, edge: rows }, ['edge']);
  }
  const using = ctx.method === 'm2';
  box.innerHTML = `<section class="gstep"><h2>${using ? 'You use M2 now' : 'Switch over'}</h2><p>${using ? 'Tracing, the exercises and the moves all start from the M2 buffer. You can go back at any time.' : 'This changes your edge buffer and the solving moves in the whole Blindfolded part. Your corners, letters, words and setups stay as they are, and you can go back at any time.'}</p>
    <p class="row">${using ? '<button class="ghost" id="muse">Back to Old Pochmann</button>' : '<button class="primary" id="muse">Use M2 for my edges</button>'}<button class="ghost" id="mset">Practise the setups</button></p><p class="bad" id="merr"></p></section>`;
  $('#muse').onclick = async () => { try { await ctx.use(using ? 'op' : 'm2'); ctx.reload(l.id); } catch (e) { $('#merr').textContent = e.message; } };
  $('#mset').onclick = () => { store.setItem('bldMoves', 'm2'); switchTab('bld', 'moves'); };
}

// ---- flips, twists and commutators
const inPlay = (ctx, c) => [...(c.set === 'turned' ? [] : [ctx.place(c.kind, SB.buffers[c.kind])]), ...c.pieces];
/** Examples to watch, one after another, each with its parts. */
async function shows(ctx, box, l) {
  const gen = S.gen; await bldData(true); if (gen !== S.gen || !box.isConnected) return;
  const turned = l.show === 'turned', tabs = turned ? [['flip', 'Two edges'], ['twist', 'Two corners']] : [['corner', 'Corners'], ['edge', 'Edges']]; let kind = tabs[0][0], last = null;
  const list = () => SB.cases.filter(c => turned ? c.turn === kind && c.pieces.every(p => p[0] === 'U') : c.set === kind && c.direct === l.direct);
  box.innerHTML = `<section class="gstep"><h2>Watch one</h2><div class="row"><div class="seg" id="sk">${tabs.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('')}</div><button id="smore">Another one</button></div><div id="sbody"></div></section>`;
  const draw = () => {
    box.querySelectorAll('#sk button').forEach(b => b.classList.toggle('on', b.dataset.v === kind));
    const c = last = pick(list().filter(x => x !== last)), a = c.algs.find(x => turned || !!x.setup !== l.direct) || c.algs[0];
    $('#sbody').innerHTML = `<h3>${esc(fullName(c))}</h3><p class="muted">${esc(where(c))}</p><div class="bigalg">${written(a)}</div><div data-play></div>${partsHtml(a)}<p class="muted">Together: <span class="alg">${esc(a.alg)}</span>, ${movesWord(a.length)}.</p><p><button class="ghost" data-open>Open the case</button></p>`;
    mountPlayer($('#sbody [data-play]'), { setup: `z2 ${invert(a.alg)}`, alg: a.alg, size: 210, paint: only(inPlay(ctx, c)) });
    $('#sbody [data-open]').onclick = () => openBld(c.id, ctx);
  };
  $('#sk').onclick = e => { const v = e.target.dataset.v; if (v && v !== kind) { kind = v; last = null; draw(); } };
  $('#smore').onclick = e => { if (e.detail) e.currentTarget.blur(); draw(); };
  draw();
}
/** The same pair both ways, and the way into the plan. */
async function mix(ctx, box) {
  const gen = S.gen; await bldData(true); if (gen !== S.gen || !box.isConnected) return;
  const letter = x => SB.cases.find(c => c.set === 'letters' && c.kind === 'corner' && c.name === x); let last = null;
  box.innerHTML = `${SB.method ? '<section class="gstep"><h2>The same pair, both ways</h2><button id="mmore">Another pair</button><div id="mboth"></div></section>' : ''}<p class="row"><button class="primary" id="mplan">Open the study plan</button><button id="mlib">Look up a pair</button></p>`;
  $('#mplan').onclick = () => switchTab('bld', 'plan'); $('#mlib').onclick = () => switchTab('bld', 'library:corner');
  if (!SB.method) return;
  const draw = () => {
    const c = last = pick(SB.cases.filter(x => x.set === 'corner' && x.direct && x !== last)), two = c.letters.map(x => activeFor(letter(x))), a = activeFor(c), long = two.map(x => x.alg).join(' ');
    const line = (t, alg, n) => `<h3>${t}</h3><div class="alg">${esc(alg)}</div><p class="muted">${movesWord(n)}</p>`;
    $('#mboth').innerHTML = line(`${esc(c.letters[0])}, then ${esc(c.letters[1])}, as single letters`, long, long.split(' ').length) + line(`${esc(c.name)} as a commutator`, `${a.notation || a.alg}`, a.length) + '<p class="muted">Try both on a solved cube, white on top and green in front. You get the same cube.</p>';
  };
  $('#mmore').onclick = e => { if (e.detail) e.currentTarget.blur(); draw(); }; draw();
}

// ---- lesson 2: your letters on a solved cube
async function naming(ctx, box) {
  const gen = S.gen, net = await api('/api/tools/draw?scramble=&top=BLD');
  if (gen !== S.gen || !box.isConnected) return;
  let kind = 'edge';
  box.innerHTML = '<section class="gstep"><h2>Your letters</h2><div class="seg" id="nk"><button data-v="edge">Edges</button><button data-v="corner">Corners</button></div><div id="nmap" class="bnet"></div></section>';
  const load = () => { box.querySelectorAll('#nk button').forEach(b => b.classList.toggle('on', b.dataset.v === kind)); $('#nmap').innerHTML = netSvg(net, 400, labels(ctx, kind)); };
  $('#nk').onclick = e => { const v = e.target.dataset.v; if (v && v !== kind) { kind = v; load(); } };
  load();
}

// ---- memorising: a worked example
function scenes(box, l) {
  const { example, scenes: said, after } = l.text;
  box.innerHTML = `<section class="gstep"><h2>An example</h2><div class="rscenes">${said.map((s, i) => `<div class="panel"><div class="memo"><div class="mline">${example.slice(2 * i, 2 * i + 2).map(([p, w]) => `<span class="p">${p}<small>${w}</small></span>`).join('')}</div></div><p>${esc(s)}</p></div>`).join('')}</div><p>${esc(after)}</p><p class="row"><button class="ghost" id="rdrill">Practise your words for single pairs</button></p></section>`;
  $('#rdrill').onclick = () => { store.setItem('bldPairs', 'drill'); switchTab('bld', 'pairs'); };
}

// ---- tracing: one example with the reasons
function example(ctx, box, l) {
  let task = l.tasks[0];
  box.innerHTML = `<section class="gstep"><h2>An example</h2>${l.tasks.length > 1 ? `<div class="seg" id="ptask">${l.tasks.map(t => `<button data-v="${t}">${TAB[t]}</button>`).join('')}</div>` : ''}<div id="pwalk"></div></section>`;
  const gen = S.gen, live = el => gen === S.gen && el.isConnected;
  const draw = async () => {
    const el = $('#pwalk'), mine = task;
    box.querySelectorAll('#ptask button').forEach(b => b.classList.toggle('on', b.dataset.v === task));
    try { const r = await api(`/api/bld/exercise?example=1&task=${task}`); if (live(el) && mine === task) walk(ctx, el, r, draw); }
    catch (e) { if (live(el)) { el.innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; el.querySelector('button').onclick = draw; } }
  };
  if ($('#ptask')) $('#ptask').onclick = e => { const v = e.target.dataset.v; if (v && v !== task) { task = v; draw(); } };
  draw();
}

/** Why this letter, in one or two sentences. After the last one: why it is finished. */
function sayStep(ctx, kind, steps, i) {
  const things = kind === 'edge' ? 'edges' : 'corners';
  const s = steps[i], prev = steps[i - 1];
  if (!s) return prev.closes || prev.turned ? `That closes the cycle, and every other piece is solved or in your letters. The ${things} are done.`
    : `Look at ${prev.letter}: that is the piece that belongs in the buffer. It gets no letter. The ${things} are done.`;
  if (s.why === 'follow') return reason(ctx, kind, s);
  if (s.turned) return `The cycles are done, but the piece at ${s.letter} is in its own place the wrong way round. Start on it with ${s.letter}.`;
  return !prev ? `The buffer already holds its own piece. ${s.letter} is unsolved, so begin there.`
    : `Look at ${prev.letter}: that is the piece that belongs in the buffer, so this cycle is closed. ${s.letter} is still unsolved. Start the next cycle there.`;
}

// ---- a whole solve with its reasons
const SHAPES = [['plain', 'Plain'], ['parity', 'With parity'], ['everything', 'With everything']];
function commented(ctx, box) {
  const gen = S.gen; let shape = 'plain', asked = 0;
  box.innerHTML = `<section class="gstep"><div class="row"><div class="seg" id="ckind">${SHAPES.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('')}</div><button id="cmore">Another scramble</button><label><input type="checkbox" id="chide"> Hide the reasons until I click them</label></div><div id="cbody"></div></section>`;
  const part = (r, kind) => {
    const steps = r.walks[kind], word = kind === 'edge' ? 'Edges' : 'Corners';
    return `<h3>${word}</h3><ol class="reasons">${steps.map((s, i) => `<li><b>${esc(s.letter)}</b><button class="ghost reason">${esc(sayStep(ctx, kind, steps, i))}</button></li>`).join('')}<li><b></b><button class="ghost reason">${steps.length ? esc(sayStep(ctx, kind, steps, steps.length)) : 'They are all solved.'}</button></li></ol>`;
  };
  const draw = async () => {
    const mine = ++asked, el = box.querySelector('#cbody'); box.querySelectorAll('#ckind button').forEach(b => b.classList.toggle('on', b.dataset.v === shape));
    let r; try { r = await api('/api/bld/commented?shape=' + shape); } catch (e) { if (gen === S.gen && mine === asked) el.innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    if (gen !== S.gen || mine !== asked || !el.isConnected) return;
    const n = [r.walks.edge.length, r.walks.corner.length];
    el.innerHTML = `<div class="scr alg">${esc(r.scramble)}</div><p class="muted center">${hold(ctx)}</p><div class="bnet center">${netSvg(r.net, 360)}</div>${part(r, 'edge')}${part(r, 'corner')}
      <h3>Parity</h3><p>${n[0]} letters for the edges, ${n[1]} for the corners. ${r.parity ? 'Both are odd, so the parity alg comes between the edges and the corners.' : 'Both are even, so there is no parity.'}</p>
      <h3>What you keep in your head</h3><p class="muted">Corners first, because they wait longer. Then the edges, which you use at once.</p><div class="memo" data-c></div><div class="memo" data-e></div>
      ${r.steps.length ? `<details><summary>The moves, letter by letter</summary><table class="table moves">${r.steps.map(s => `<tr><th>${s.kind === 'parity' ? 'Parity' : esc(s.letter)}</th><td class="alg">${esc(s.alg)}</td></tr>`).join('')}</table></details>` : ''}`;
    showMemo(el.querySelector('[data-c]'), r.walks.corner.map(s => s.letter).join('')); showMemo(el.querySelector('[data-e]'), r.walks.edge.map(s => s.letter).join(''));
  };
  const hide = () => box.classList.toggle('hidereasons', box.querySelector('#chide').checked);
  box.querySelector('#chide').onchange = hide;
  box.onclick = e => { const v = e.target.closest('#ckind button')?.dataset.v, r = e.target.closest('.reason'); if (r) r.classList.add('seen'); else if (v && v !== shape) { shape = v; draw(); } };
  box.querySelector('#cmore').onclick = e => { if (e.detail) e.currentTarget.blur(); draw(); }; draw();
}

/** An example, one letter per step: where to look, what is there, and where it belongs. */
function walk(ctx, el, r, another) {
  const { kind, walk: steps } = r, things = kind === 'edge' ? 'edges' : 'corners';
  // cycles are about the pieces, so those lessons show them moving; the others only need the picture
  const view = steps.some(s => s.why === 'new') ? r.pieces : null;
  // one screen per letter, and one more for the moment a cycle ends
  const beats = steps.flatMap((s, i) => view && s.why === 'new' ? [{ i, stop: true }, { i }] : [{ i }]).concat({ i: steps.length });
  let beat = 0;
  el.innerHTML = `${view ? '<div data-pieces class="pview"></div>' : ''}<div class="bwalk"><div class="bnet" data-net></div><div><p class="muted" data-many></p><p data-say></p>${view ? '<p class="muted" data-eye></p>' : ''}<div class="memo" data-memo></div>
    <div class="row"><button data-by="-1">Back</button><button class="primary" data-by="1">Next</button><button class="ghost" data-more>Another example</button></div></div></div>
    <details class="muted"><summary>Scramble, to follow on your own cube</summary><p class="alg">${esc(r.scramble)}</p><p>${hold(ctx)}</p></details>`;
  const say = i => sayStep(ctx, kind, steps, i);
  const show = () => {
    const { i: at, stop } = beats[beat], s = steps[at], prev = steps[at - 1];
    el.querySelector('[data-net]').innerHTML = netSvg(r.net, 330, { ...labels(ctx, kind), ...(s && !stop ? rings(ctx, kind, s.look || (prev && !prev.closes && !s.turned ? prev.letter : null), s.letter, true) : {}) });
    el.querySelector('[data-many]').textContent = stop ? 'The cycle ends' : s ? `Letter ${at + 1} of ${steps.length}` : 'Finished';
    el.querySelector('[data-say]').textContent = view ? story(view, steps, at, things, stop) : say(at);
    if (view) {
      el.querySelector('[data-pieces]').innerHTML = piecesHtml(view, at, stop ? null : s?.letter, waitingAt(view, steps, at));
      el.querySelector('[data-eye]').textContent = s?.why === 'follow' ? `On the cube: ${reason(ctx, kind, { ...s, closes: false })}` : '';
    }
    showMemo(el.querySelector('[data-memo]'), steps.slice(0, at + (s && !stop ? 1 : 0)).map(x => x.letter).join(''));
    el.querySelector('[data-by="-1"]').disabled = !beat; el.querySelector('[data-by="1"]').disabled = !s;
  };
  el.onclick = e => {
    if (e.target.closest('[data-more]')) return another();
    const b = e.target.closest('[data-by]'); if (b) { beat = Math.max(0, Math.min(beats.length - 1, beat + +b.dataset.by)); show(); }
  };
  show(); appear(el);
}
