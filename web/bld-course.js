// The blindfolded course: a list of lessons, each with an example you step through and exercises on short scrambles.
import { doneBox, isDone, partsHtml as lessonParts, setDone } from './lesson-parts.js';
import { $, esc, api, S, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { nextLesson, mountStart } from './events.js';
import { appear } from './motion.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { LESSONS, MOVED, adopt } from './bld-text.js';
import { mountTrace, reason, labels, rings, hold } from './bld-trace.js';
import { showMemo } from './bld-suggest.js';
import { mountRecall, mountBlind } from './bld-recall.js';
import { mountFloat } from './bld-float.js';
import { mountSolve } from './bld-solve.js';
import { piecesHtml, waitingAt, story } from './bld-pieces.js';
import { SB, bldData, activeFor, written, where, fullName, invert, only, movesWord, spot } from './bld-data.js';
import { openBld, partsHtml } from './bld-lib.js';

const saved = () => { try { return JSON.parse(store.getItem('bldCourse') || '{}'); } catch { return {}; } };
const keep = (id, patch) => { const all = saved(); all[id] = { ...all[id], ...patch }; store.setItem('bldCourse', JSON.stringify(all)); };
const KEEP = 5;
const TAB = { 'edge-new': 'Edges', 'corner-new': 'Corners', 'edge-turned': 'Edges', 'corner-turned': 'Corners' };
const pick = list => list[Math.floor(Math.random() * list.length)];

/** `ctx`: letters, buffers, names and picture squares of the learner's own setup (see bld.js). */
export function bldCourse(ctx, id) {
  takeOver();
  const l = LESSONS.find(x => x.id === (MOVED[id] || id));
  $('#bsetup').hidden = !!l; $('#main').scrollTop = 0;
  return l ? lesson(ctx, l) : list(ctx);
}

/** Marks of lessons that were joined count for the lesson that took them in. */
function takeOver() {
  const old = Object.keys(MOVED), marked = old.filter(id => isDone('bld', id)), had = saved();
  if (!marked.length && !old.some(id => had[id])) return;
  const to = adopt(had, marked);
  store.setItem('bldCourse', JSON.stringify(to.course));
  to.done.forEach(id => setDone('bld', id, true)); marked.forEach(id => setDone('bld', id, false));
}

function list(ctx) {
  const done = saved(), next = nextLesson('bld', LESSONS, i => done[i]);
  let level = '';
  const state = l => {
    const runs = done[l.id]?.runs || [];
    if (l.pieces !== undefined && runs.length) return runs.length > 1 ? `${runs.filter(Boolean).length} of your last ${runs.length} solved` : runs[0] ? 'Solved once' : 'Tried once';
    if (runs.length === 1) return `${l.did || 'Traced'} once${runs[0] ? ', no mistakes' : ''}`;
    if (runs.length) return `${runs.filter(Boolean).length} of your last ${runs.length} without a mistake`;
    return isDone('bld', l.id) ? 'Done' : done[l.id] ? 'Opened' : l === next ? 'Up next' : '';
  };
  $('#bldbody').innerHTML = `<p>From your first letter to a whole scramble in your head. The lessons use your own buffers and letters, which you can change under Setup.</p><div id="bstart"></div>
    ${LESSONS.map(l => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-l="${l.id}"><span class="n">${LESSONS.indexOf(l) + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${state(l)}</span></button>`).join('')}`;
  mountStart($('#bstart'), 'bld', () => list(ctx));
  $('#bldbody').onclick = e => { const b = e.target.closest('[data-l]'); if (b) bldCourse(ctx, b.dataset.l); };
}

async function lesson(ctx, l) {
  const body = $('#bldbody'), gen = S.gen, method = ctx.method || 'other', next = LESSONS[LESSONS.indexOf(l) + 1];
  const m2 = l.show?.startsWith('m2'), table = m2 ? await api('/api/bld/table?method=m2') : ctx.method && (l.show === 'swap' || ['whole', 'full'].includes(l.id)) ? await api('/api/bld/table?method=' + ctx.method) : null;
  if (gen !== S.gen) return;
  if (!saved()[l.id]) keep(l.id, {});
  const fill = t => esc(t).replace('{eb}', `<b>${ctx.buffer.edge}</b>`).replace('{cb}', `<b>${ctx.buffer.corner}</b>`).replace('{ebp}', ctx.place('edge', ctx.buffer.edge)).replace('{cbp}', ctx.place('corner', ctx.buffer.corner))
    .replace(/\{e:([A-X])\}/g, (_, x) => `<b>${ctx.scheme.edge['ABCDEFGHIJKLMNOPQRSTUVWX'.indexOf(x)]}</b>`)          // a sticker that is the same for everyone, in your letter
    .replace('{parity}', `<span class="alg">${esc(table?.parity || '')}</span>`);
  const text = [...l.text.all, ...(l.text[method] || []), ...(ctx.speffz ? l.text.speffz || [] : [])];
  body.onclick = e => { const b = e.target.closest('[data-go]'); if (b?.dataset.go) switchTab('bld', b.dataset.go); };          // an exercise inside the lesson has its own buttons, without a page
  body.innerHTML = `<div class="rlesson bcourse">${head(`${LESSONS.indexOf(l) + 1}. ${esc(l.title)}`, '<button id="cback">All lessons</button>')}${text.map(t => Array.isArray(t) ? `<ol class="lsteps">${t.map(x => `<li>${fill(x)}</li>`).join('')}</ol>` : `<p>${fill(t)}</p>`).join('')}<div id="cbody"></div>
    ${lessonParts(l)}<p class="row rfoot">${doneBox('bld', l.id)}<span class="grow"></span>${next ? `<button id="cnext">Next: ${LESSONS.indexOf(next) + 1}. ${esc(next.title)}</button>` : '<button id="cnext">All lessons</button>'}</p></div>`;
  $('#cback').onclick = () => bldCourse(ctx); $('#cnext').onclick = () => bldCourse(ctx, next?.id);
  const box = $('#cbody');
  if (l.show === 'swap') swap(ctx, box, table);
  else if (l.show === 'letters') naming(ctx, box);
  else if (l.show === 'solve') solves(ctx, box, l);
  else if (m2) faster(ctx, box, l, table);
  else if (l.quiz) { box.innerHTML = '<div></div><div></div>'; swapQuiz(ctx, box.firstElementChild); shows(ctx, box.lastElementChild, l); }
  else if (l.show === 'turned' || l.show === 'comm') shows(ctx, box, l);
  else if (l.show === 'mix') mix(ctx, box);
  else if (l.show === 'float') mountFloat(box, { ctx, tail: l.text.tail, done: clean => keep(l.id, { runs: [...(saved()[l.id]?.runs || []), clean ? 1 : 0].slice(-KEEP) }) });
  else if (l.show === 'recall' || l.show === 'blind') memory(ctx, box, l);
  else practice(ctx, box, l);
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

// ---- whole solves, in stages
function solves(ctx, box, l) {
  box.innerHTML = '<section class="gstep"><h2>Your turn</h2><div id="stry"></div></section>';
  mountSolve($('#stry'), { ctx, pieces: l.pieces, done: ok => keep(l.id, { runs: [...(saved()[l.id]?.runs || []), ok ? 1 : 0].slice(-KEEP) }) });
}

// ---- M2: watch it, its middle layer, and switching over
function faster(ctx, box, l, table) {
  const middle = row => ['UF', 'UB', 'DB', 'DF'].some(p => [...p].sort().join() === [...ctx.place('edge', row.letter)].sort().join());
  if (l.show === 'm2') return swap(ctx, box, { ...table, edge: table.edge.filter(x => !middle(x)) }, ['edge']);
  if (l.show === 'm2middle') {
    const rows = table.edge.filter(middle), mine = x => ctx.scheme.edge['ABCDEFGHIJKLMNOPQRSTUVWX'.indexOf(x)];
    const pair = { [mine('C')]: mine('W'), [mine('W')]: mine('C'), [mine('I')]: mine('S'), [mine('S')]: mine('I') };
    box.innerHTML = `<section class="gstep"><h2>The six letters</h2><table class="table moves">${rows.map(x => `<tr><th>${esc(x.letter)}</th><td class="muted">${esc(x.piece)}</td><td class="alg">${esc(x.alg)}</td><td class="muted">${pair[x.letter] ? `second in a pair: moves of ${pair[x.letter]}` : 'always the same'}</td></tr>`).join('')}</table></section>
      <section class="gstep"><h2>Whose moves?</h2><div class="panel center"><div class="memo" id="mqp"></div><p id="mqs" class="muted" aria-live="polite"></p><div class="row center"><input class="bletter" id="mqi" maxlength="1" autocomplete="off" aria-label="Letter whose moves you do"></div></div></section><div id="mwatch"></div>`;
    swap(ctx, $('#mwatch'), { ...table, edge: rows }, ['edge']);
    let letter, second;
    const ask = (text = 'Type the letter whose moves you do for the marked one.', tone = 'muted') => {
      // mostly the ones that change, and the other place in a pair is any other piece
      letter = Math.random() < .7 ? pick(Object.keys(pair)) : pick(table.edge).letter; second = Math.random() < .6;
      const other = pick(table.edge.filter(x => [...ctx.place('edge', x.letter)].sort().join() !== [...ctx.place('edge', letter)].sort().join())).letter;
      $('#mqp').innerHTML = (second ? [other, letter] : [letter, other]).map((x, i) => i === +second ? `<b class="mark">${esc(x)}</b>` : `<span class="muted">${esc(x)}</span>`).join('');
      $('#mqs').className = tone; $('#mqs').textContent = text;
    };
    $('#mqi').oninput = e => {
      const ch = e.target.value.toUpperCase(), want = second && pair[letter] || letter; e.target.value = ''; if (!/^[A-Z]$/.test(ch)) return;
      if (ch === want) ask(`${ch} is right. And here?`, 'good');
      else { $('#mqs').className = 'bad'; $('#mqs').textContent = !second ? `It comes first in its pair, so nothing has changed places yet.` : pair[letter] ? 'It comes second, so its piece has changed places. Which letter is there now?' : `${letter} is not one of the four that change.`; }
    };
    return ask();
  }
  const using = ctx.method === 'm2';
  box.innerHTML = `<section class="gstep"><h2>${using ? 'You use M2 now' : 'Switch over'}</h2><p>${using ? 'Tracing, the exercises and the moves all start from the M2 buffer. You can go back at any time.' : 'This changes your edge buffer and the solving moves in the whole Blindfolded part. Your corners, letters, words and setups stay as they are, and you can go back at any time.'}</p>
    <p class="row">${using ? '<button class="ghost" id="muse">Back to Old Pochmann</button>' : '<button class="primary" id="muse">Use M2 for my edges</button>'}<button class="ghost" id="mset">Practise the setups</button></p><p class="bad" id="merr"></p></section>${using ? '<section class="gstep"><h2>Edges only, with M2</h2><div id="stry"></div></section>' : ''}`;
  $('#muse').onclick = async () => { try { await ctx.use(using ? 'op' : 'm2'); ctx.reload(l.id); } catch (e) { $('#merr').textContent = e.message; } };
  $('#mset').onclick = () => { store.setItem('bldMoves', 'm2'); switchTab('bld', 'moves'); };
  if (using) mountSolve($('#stry'), { ctx, pieces: 'edges', done: ok => keep(l.id, { runs: [...(saved()[l.id]?.runs || []), ok ? 1 : 0].slice(-KEEP) }) });
}

// ---- flips, twists and commutators
const inPlay = (ctx, c) => [...(c.set === 'turned' ? [] : [ctx.place(c.kind, SB.buffers[c.kind])]), ...c.pieces];
/** Examples to watch, one after another, each with its parts. */
async function shows(ctx, box, l) {
  const gen = S.gen; await bldData(true); if (gen !== S.gen || !box.isConnected) return;
  const turned = l.show === 'turned', tabs = turned ? [['flip', 'Two edges'], ['twist', 'Two corners']] : [['corner', 'Corners'], ['edge', 'Edges']]; let kind = tabs[0][0], last = null;
  const list = () => SB.cases.filter(c => turned ? c.turn === kind && c.pieces.every(p => p[0] === 'U') : c.set === kind && c.direct === l.direct);
  box.innerHTML = `<section class="gstep"><h2>Watch one</h2><div class="row"><div class="seg" id="sk">${tabs.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('')}</div><button id="smore">Another one</button></div><div id="sbody"></div></section>${l.text.tail ? `<p>${esc(l.text.tail)}</p>` : ''}`;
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
/** Three stickers: which turn brings one of them to another? */
async function swapQuiz(ctx, box) {
  const gen = S.gen, live = () => gen === S.gen && box.isConnected, net = await api('/api/tools/draw?scramble=&top=BLD'); await bldData(true); if (!live()) return;
  let kind = 'corner';
  box.innerHTML = '<section class="gstep"><h2>Which turn is the interchange?</h2><div class="seg" id="qk"><button data-v="corner">Corners</button><button data-v="edge">Edges</button></div><div id="qbody"></div></section>';
  const ask = async () => {
    box.querySelectorAll('#qk button').forEach(b => b.classList.toggle('on', b.dataset.v === kind));
    const mine = kind; let q; try { q = await api('/api/bld/swap-question?kind=' + kind); } catch (e) { if (live()) $('#qbody').innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    if (!live() || mine !== kind) return;
    const three = [q.buffer, q.first, q.second];
    $('#qbody').innerHTML = `<div class="center"><div class="bnet">${netSvg(net, 330, Object.fromEntries(three.map((x, i) => [ctx.cell(kind, x), { ring: i ? 'to' : 'on', text: x }])))}</div><p>Your stickers are ${three.map((x, i) => `<b>${esc(x)}</b> (${esc(spot(ctx.names(kind, x)))}${i ? '' : ', your buffer'})`).join(', ')}.</p>
      <div class="twoans">${q.options.map(o => `<button data-say="${esc(o)}" class="alg">${esc(o)}</button>`).join('')}</div><div data-out aria-live="polite"></div></div>`;
    $('#qbody').querySelectorAll('[data-say]').forEach(b => { b.onclick = () => {
      const right = q.options.find(o => q.links[o]), [from, to] = q.links[right], third = three.find(x => x !== from && x !== to);
      $('#qbody').querySelectorAll('[data-say]').forEach(x => { x.disabled = true; x.classList.toggle('isit', x.dataset.say === right); x.classList.toggle('isnot', x === b && b.dataset.say !== right); });
      $('#qbody [data-out]').innerHTML = `<p><b>${b.dataset.say === right ? `Yes, ${esc(right)}.` : `It is ${esc(right)}.`}</b> It brings the sticker at ${esc(from)} to ${esc(to)}. So ${esc(third)} is the one to insert.</p><p>One way to finish it: <span class="alg">${esc(q.alg.notation)}</span></p><p class="row center"><button class="ghost" data-open>Open the case</button><button class="primary" data-next>Next</button></p>`;
      $('#qbody [data-next]').onclick = ask; $('#qbody [data-next]').focus({ preventScroll: true }); $('#qbody [data-open]').onclick = () => openBld(q.id, ctx);
    }; });
  };
  $('#qk').onclick = e => { const v = e.target.dataset.v; if (v && v !== kind) { kind = v; ask(); } };
  ask();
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

// ---- lesson 2: name the ringed sticker of a solved cube
async function naming(ctx, box) {
  const gen = S.gen, net = await api('/api/tools/draw?scramble=&top=BLD');
  if (gen !== S.gen || !box.isConnected) return;
  let kind = 'edge', want = '', before = '';
  box.innerHTML = `<section class="gstep"><h2>Your letters</h2><div class="seg" id="nk"><button data-v="edge">Edges</button><button data-v="corner">Corners</button></div><div id="nmap" class="bnet"></div></section>
    <section class="gstep"><h2>Name the sticker</h2><div class="center"><div id="nnet" class="bnet"></div><p id="nsay" aria-live="polite"></p>
    <div class="row center"><input id="nin" class="bletter" maxlength="1" autocomplete="off" aria-label="Letter of the ringed sticker"><button id="nshow">Show it</button></div></div></section>`;
  const say = (t, tone = 'muted') => { $('#nsay').className = tone; $('#nsay').textContent = t; };
  const ask = (t = 'Which letter has the ringed sticker?', tone) => {
    do want = pick([...ctx.scheme[kind]]); while (want === before);
    before = want; $('#nnet').innerHTML = netSvg(net, 330, rings(ctx, kind, want)); say(t, tone);
  };
  const load = () => {
    box.querySelectorAll('#nk button').forEach(b => b.classList.toggle('on', b.dataset.v === kind));
    $('#nmap').innerHTML = netSvg(net, 400, labels(ctx, kind)); ask();
  };
  $('#nk').onclick = e => { const v = e.target.dataset.v; if (v && v !== kind) { kind = v; load(); } };
  $('#nin').oninput = e => {
    const ch = e.target.value.toUpperCase(); e.target.value = '';
    if (!/^[A-Z]$/.test(ch)) return;
    if (ch === want) ask(`${ch} is right. And this one?`, 'good');
    else say(ctx.scheme[kind].includes(ch) ? `${ch} is ${ctx.names(kind, ch)}. Try again.` : `You do not use the letter ${ch}.`, 'bad');
  };
  $('#nshow').onclick = () => { say(`It is ${want}: ${ctx.names(kind, want)}.`); $('#nin').focus(); };
  load();
}

// ---- memorising: a worked example where there is one, then your turn
function memory(ctx, box, l) {
  const { example, scenes, after, tail } = l.text;
  box.innerHTML = `${example ? `<section class="gstep"><h2>An example</h2><div class="rscenes">${scenes.map((s, i) => `<div class="panel"><div class="memo"><div class="mline">${example.slice(2 * i, 2 * i + 2).map(([p, w]) => `<span class="p">${p}<small>${w}</small></span>`).join('')}</div></div><p>${esc(s)}</p></div>`).join('')}</div><p>${esc(after)}</p></section>` : ''}
    <section class="gstep"><h2>Your turn</h2>${tail ? `<p>${esc(tail)}</p>` : ''}<div id="rtry"></div>${example ? '<p class="row"><button class="ghost" id="rdrill">Practise your words for single pairs</button></p>' : ''}</section>`;
  const done = clean => keep(l.id, { runs: [...(saved()[l.id]?.runs || []), clean ? 1 : 0].slice(-KEEP) });
  if (example) $('#rdrill').onclick = () => { store.setItem('bldPairs', 'drill'); switchTab('bld', 'pairs'); };
  if (l.show === 'blind') mountBlind($('#rtry'), { ctx, done }); else mountRecall($('#rtry'), { sizes: l.sizes, key: 'bldSize:' + l.id, done });
}

// ---- tracing: one example with the reasons, then your turn
function practice(ctx, box, l) {
  let task = l.tasks[0];
  box.innerHTML = `${l.tasks.length > 1 ? `<div class="seg" id="ptask">${l.tasks.map(t => `<button data-v="${t}">${TAB[t]}</button>`).join('')}</div>` : ''}
    ${task === 'whole' ? '' : '<section class="gstep"><h2>An example</h2><div id="pwalk"></div></section>'}
    <section class="gstep"><h2>Your turn</h2>${l.text.tail ? `<p>${esc(l.text.tail)}</p>` : ''}<div id="ptry"></div></section>`;
  const gen = S.gen, live = el => gen === S.gen && el.isConnected;
  const record = clean => keep(l.id, { runs: [...(saved()[l.id]?.runs || []), clean ? 1 : 0].slice(-KEEP) });
  const failed = (el, e, again) => { if (!live(el)) return; el.innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; el.querySelector('button').onclick = again; };

  const example = async () => {
    const el = $('#pwalk'), mine = task;
    try { const r = await api(`/api/bld/exercise?example=1&task=${task}`); if (live(el) && mine === task) walk(ctx, el, r, example); } catch (e) { failed(el, e, example); }
  };
  const turn = async (focus = false) => {
    const el = $('#ptry'), mine = task;
    const again = () => turn(true);
    try {
      if (task !== 'whole') {
        const r = await api('/api/bld/exercise?task=' + task);
        if (live(el) && mine === task) mountTrace(el, { ...r, ctx, focus, again, done: x => record(x.clean) });
        return;
      }
      const sc = await api('/api/bld/scramble'), net = await api(`/api/tools/draw?scramble=${encodeURIComponent(sc.scramble)}&top=BLD`);
      if (!live(el)) return;
      const part = (kind, more) => mountTrace(el, { scramble: sc.scramble, net, kind, ctx, again, ...more });
      part('edge', { focus, follow: { label: 'Now the corners', go: first => part('corner', { focus: true, done: x => {
        record(first.clean && x.clean);
        x.say(`Edges ${first.letters.length} letters, corners ${x.letters.length}. ${x.letters.length % 2 ? 'Both odd: this scramble has parity.' : 'Both even: no parity.'}`);
      } }) } });
    } catch (e) { failed(el, e, () => turn(focus)); }
  };
  const load = () => { box.querySelectorAll('#ptask button').forEach(b => b.classList.toggle('on', b.dataset.v === task)); if ($('#pwalk')) example(); turn(); };
  if ($('#ptask')) $('#ptask').onclick = e => { const v = e.target.dataset.v; if (v && v !== task) { task = v; load(); } };
  load();
}

/** An example, one letter per step: where to look, what is there, and where it belongs. */
function walk(ctx, el, r, another) {
  const { kind, walk: steps } = r, things = kind === 'edge' ? 'edges' : 'corners';
  // cycles are about the pieces, so those lessons show them moving; the others only need the picture
  const view = steps.some(s => s.why === 'new') ? r.pieces : null;
  // one screen per letter, and one more for the moment a cycle ends
  const beats = steps.flatMap((s, i) => view && s.why === 'new' ? [{ i, stop: true }, { i }] : [{ i }]).concat({ i: steps.length });
  let beat = 0;
  el.innerHTML = `${view ? '<div data-pieces class="pview"></div>' : ''}<div class="bwalk"><div class="bnet" data-net></div><div><p class="muted" data-count></p><p data-say></p>${view ? '<p class="muted" data-eye></p>' : ''}<div class="memo" data-memo></div>
    <div class="row"><button data-by="-1">Back</button><button class="primary" data-by="1">Next</button><button class="ghost" data-more>Another example</button></div></div></div>
    <details class="muted"><summary>Scramble, to follow on your own cube</summary><p class="alg">${esc(r.scramble)}</p><p>${hold(ctx)}</p></details>`;
  const say = i => {
    const s = steps[i], prev = steps[i - 1];
    if (!s) return prev.closes || prev.turned ? `That closes the cycle, and every other piece is solved or in your letters. The ${things} are done.`
      : `Look at ${prev.letter}: that is the piece that belongs in the buffer. It gets no letter. The ${things} are done.`;
    if (s.why === 'follow') return reason(ctx, kind, s);
    if (s.turned) return `The cycles are done, but the piece at ${s.letter} is in its own place the wrong way round. Start on it with ${s.letter}.`;
    return !prev ? `The buffer already holds its own piece. ${s.letter} is unsolved, so begin there.`
      : `Look at ${prev.letter}: that is the piece that belongs in the buffer, so this cycle is closed. ${s.letter} is still unsolved. Start the next cycle there.`;
  };
  const show = () => {
    const { i: at, stop } = beats[beat], s = steps[at], prev = steps[at - 1];
    el.querySelector('[data-net]').innerHTML = netSvg(r.net, 330, { ...labels(ctx, kind), ...(s && !stop ? rings(ctx, kind, s.look || (prev && !prev.closes && !s.turned ? prev.letter : null), s.letter, true) : {}) });
    el.querySelector('[data-count]').textContent = stop ? 'The cycle ends' : s ? `Letter ${at + 1} of ${steps.length}` : 'Finished';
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
