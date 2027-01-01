// One round of each blindfolded lesson. Every function draws one round in `host` and calls done({ ok, slip, ms }) once; the names of
// the slips are in bld-slips.js, the counting is in skill-rounds.js.
import { esc, api } from './core.js';
import { netSvg } from './tools.js';
import { mountTrace, rings } from './bld-trace.js';
import { mountRecall, mountBlind } from './bld-recall.js';
import { mountSolve } from './bld-solve.js';
import { mountFloat } from './bld-float.js';
import { mountSetups, mountHands } from './bld-hands.js';
import { SB, bldData, invert, spot } from './bld-data.js';
import { openBld } from './bld-lib.js';
import { tidy, spread } from './alg-tidy.js';
import { mountPace } from './bld-pace.js';

const pick = list => list[Math.floor(Math.random() * list.length)];
const enc = encodeURIComponent, PAUSE = 40;
const drawn = (scramble = '') => api(`/api/tools/draw?scramble=${enc(scramble)}&top=BLD`);
/** Runs `f` and offers it again when the server has no answer. */
const safely = (host, f) => { const go = async () => { try { await f(); } catch (e) { if (!host.isConnected) return; host.innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; host.querySelector('button').onclick = go; } }; return go(); };
const samePiece = (ctx, kind, a, b) => [...ctx.place(kind, a)].sort().join() === [...ctx.place(kind, b)].sort().join();

/** Several questions in a row make one round. `ask(box, answer)` draws one; answer(ok, slip, html) ends it. */
function several(host, how, count, ask) {
  let i = 0, slip = '', wrong = 0; const began = performance.now();
  const next = () => safely(host, async () => {
    host.innerHTML = `<p class="muted center">Question ${i + 1} of ${count}</p><div data-q></div><div class="center" data-out aria-live="polite"></div>`;
    const box = host.querySelector('[data-q]'); let over = false;
    await ask(box, (ok, name, html) => {
      if (over || !host.isConnected) return; over = true; i++;
      if (!ok) { wrong++; slip ||= name; }
      const last = i >= count;
      host.querySelector('[data-out]').innerHTML = `${html}<p class="row center"><button class="primary" data-on>${last ? how.fresh : 'Next question'}</button></p>`;
      const on = host.querySelector('[data-on]'); on.onclick = last ? how.next : next; on.focus({ preventScroll: true });
      if (last) how.done({ ok: !wrong, slip, ms: Math.round(performance.now() - began) });
    }, i);
  });
  return next();
}

// ---- letters: name six stickers
const STICKERS = 6;
const letters = (host, ctx, how) => safely(host, async () => {
  const net = await drawn(), began = performance.now(); if (!host.isConnected) return;
  let i = 0, slip = '', kind, want, before = '';
  host.innerHTML = `<div class="center"><div class="bnet" data-net></div><p class="muted" data-many></p><p data-say aria-live="polite"></p><div class="row center" data-ctl><input class="bletter" maxlength="1" autocomplete="off" aria-label="Letter of the ringed sticker"><button data-show>Show it</button></div></div>`;
  const q = s => host.querySelector(s), say = (t, tone = 'muted') => { q('[data-say]').className = tone; q('[data-say]').textContent = t; };
  const ask = (t = 'Which letter has the ringed sticker?', tone) => {
    kind = i % 2 ? 'corner' : 'edge'; do want = pick([...ctx.scheme[kind]]); while (want === before); before = want;
    q('[data-net]').innerHTML = netSvg(net, 330, rings(ctx, kind, want)); q('[data-many]').textContent = `Sticker ${i + 1} of ${STICKERS}`; say(t, tone);
  };
  const on = t => {
    if (++i < STICKERS) return ask(t, 'good');
    say(slip ? 'That was the last one.' : 'All of them right.', slip ? 'muted' : 'good');
    q('[data-ctl]').innerHTML = `<button class="primary" data-next>${how.fresh}</button>`; q('[data-next]').onclick = how.next; q('[data-next]').focus({ preventScroll: true });
    how.done({ ok: !slip, slip, ms: Math.round(performance.now() - began) });
  };
  q('input').oninput = e => {
    const ch = e.target.value.toUpperCase(); e.target.value = ''; if (!/^[A-Z]$/.test(ch)) return;
    if (ch === want) return on(`${ch} is right. And this one?`);
    if (!ctx.scheme[kind].includes(ch)) return say(`You do not use the letter ${ch}.`, 'bad');
    slip ||= samePiece(ctx, kind, ch, want) ? 'sticker' : 'side'; say(`${ch} is ${ctx.names(kind, ch)}. Try again.`, 'bad');
  };
  q('[data-show]').onclick = () => { slip ||= 'help'; say(`It is ${want}: ${ctx.names(kind, want)}.`); q('input').focus(); };
  ask(); q('input').focus({ preventScroll: true });
});

// ---- tracing: nobody says when a cycle ends
const tracing = tasks => (host, ctx, how) => safely(host, async () => {
  const r = await api('/api/bld/exercise?task=' + tasks[how.n % tasks.length]); if (!host.isConnected) return;
  mountTrace(host, { ...r, ctx, alone: true, fresh: how.fresh, again: how.next, trouble: slip => how.trouble?.(slip, r.kind), done: x => how.done({ ok: x.clean, slip: x.slip, ms: x.ms, kind: r.kind }) });
});
const whole = (host, ctx, how) => safely(host, async () => {
  const scramble = (await api('/api/bld/scramble')).scramble, net = await drawn(scramble); if (!host.isConnected) return;
  const part = (kind, more) => mountTrace(host, { scramble, net, kind, ctx, alone: true, fresh: how.fresh, again: how.next, trouble: slip => how.trouble?.(slip, kind), ...more });
  let edges;
  part('edge', { done: x => { edges = x; if (x.slip) how.done({ ok: false, slip: x.slip, ms: x.ms, kind: 'edge' }); },          // counted now; the rest is still worth doing
    follow: { label: 'Now the corners', go: () => part('corner', { done: corners => {
    const slip = edges.slip || corners.slip, odd = corners.letters.length % 2 === 1, ms = edges.ms + corners.ms;
    if (corners.left) return how.done({ ok: false, slip, ms, kind: 'corner' });
    host.innerHTML = `<div class="panel center"><p>Edges: <b>${esc(edges.letters)}</b></p><p>Corners: <b>${esc(corners.letters)}</b></p><p>Does this scramble have parity?</p><p class="row center" data-ctl><button data-odd="1">Parity</button><button data-odd="">No parity</button></p><div data-out aria-live="polite"></div></div>`;
    host.querySelectorAll('[data-odd]').forEach(b => { b.onclick = () => {
      const right = !!b.dataset.odd === odd, q = s => host.querySelector(s);
      q('[data-out]').innerHTML = `<p class="${right ? 'good' : 'bad'}">${edges.letters.length} letters for the edges and ${corners.letters.length} for the corners. ${odd ? 'Both are odd, so there is parity.' : 'Both are even, so there is no parity.'}</p>`;
      q('[data-ctl]').innerHTML = `<button class="primary" data-next>${how.fresh}</button>`; q('[data-next]').onclick = how.next; q('[data-next]').focus({ preventScroll: true });
      how.done({ ok: !slip && right, slip: slip || (right ? '' : 'parity'), ms, kind: edges.slip ? 'edge' : 'corner' });
    }; });
  } }) } });
});

// ---- M2: whose moves does a letter of the middle layer need?
const middle = (host, ctx, how) => several(host, how, 6, async (box, answer) => {
  const table = await api('/api/bld/table?method=m2'), mine = x => ctx.scheme.edge['ABCDEFGHIJKLMNOPQRSTUVWX'.indexOf(x)];
  const trade = { [mine('C')]: mine('W'), [mine('W')]: mine('C'), [mine('I')]: mine('S'), [mine('S')]: mine('I') };
  const letter = Math.random() < .7 ? pick(Object.keys(trade)) : pick(table.edge).letter, second = Math.random() < .6;
  const other = pick(table.edge.filter(x => !samePiece(ctx, 'edge', x.letter, letter))).letter, want = second && trade[letter] || letter;
  box.innerHTML = `<div class="center"><div class="memo">${(second ? [other, letter] : [letter, other]).map((x, i) => i === +second ? `<b class="mark">${esc(x)}</b>` : `<span class="muted">${esc(x)}</span>`).join('')}</div><p>Type the letter whose moves you do for the marked one.</p><p><input class="bletter" maxlength="1" autocomplete="off" aria-label="Letter whose moves you do"></p></div>`;
  const input = box.querySelector('input'); input.focus({ preventScroll: true });
  input.oninput = () => {
    const ch = input.value.toUpperCase(); if (!/^[A-Z]$/.test(ch)) { input.value = ''; return; } input.disabled = true;
    const why = !second ? 'It comes first in its pair, so nothing has changed places yet.' : trade[letter] ? `It comes second in its pair, so ${letter} needs the moves of ${want}.` : `${letter} is not one of the four that change.`;
    answer(ch === want, second && trade[letter] ? 'switch' : 'trade', `<p class="${ch === want ? 'good' : 'bad'}">${ch === want ? 'Right.' : `It is ${esc(want)}.`} ${esc(why)}</p>`);
  };
});

// ---- two turned pieces: which corner has to go which way
const turnedPair = (host, ctx, how) => several(host, how, 3, async (box, answer, i) => {
  await bldData(); const twist = i < 2, c = pick(SB.cases.filter(x => x.turn === (twist ? 'twist' : 'flip'))), a = c.algs[0], net = await drawn(invert(a.alg)); if (!host.isConnected) return;
  const kind = twist ? 'corner' : 'edge', is = (ch, p) => [...ctx.place(kind, ch)].sort().join('') === [...p].sort().join('');
  box.innerHTML = `<div class="center"><div class="bnet" data-net>${netSvg(net, 330)}</div><p>${twist ? 'Two corners are twisted. One of them has to turn clockwise. Type one of its letters.' : 'Two edges are flipped. Type a letter of one of them.'}</p><p><input class="bletter" maxlength="1" autocomplete="off" aria-label="Letter"></p></div>`;
  const input = box.querySelector('input'); input.focus({ preventScroll: true });
  input.oninput = () => {
    const ch = input.value.toUpperCase(); input.value = ''; if (!/^[A-Z]$/.test(ch) || !ctx.scheme[kind].includes(ch)) return; input.disabled = true;
    const first = is(ch, c.pieces[0]), second = is(ch, c.pieces[1]), ok = first || !twist && second;
    const letter = p => [...ctx.scheme[kind]].find(x => is(x, p));
    box.querySelector('[data-net]').innerHTML = netSvg(net, 330, Object.fromEntries(c.pieces.map((p, j) => [ctx.cell(kind, letter(p)), { ring: j ? 'to' : 'on', text: letter(p) }])));
    answer(ok, twist && second ? 'twist' : 'turned', `<p class="${ok ? 'good' : 'bad'}">${ok ? 'Right.' : twist && second ? 'That one is twisted, but it has to turn the other way.' : 'That piece is not turned.'} ${twist ? `${esc(c.pieces[0])} turns clockwise, ${esc(c.pieces[1])} the other way.` : `${esc(c.pieces[0])} and ${esc(c.pieces[1])} are flipped.`}</p><p><span class="alg">${esc(a.notation || a.alg)}</span></p>`);
  };
});

// ---- several turned pieces: how many algs
const howMany = (host, ctx, how) => several(host, how, 3, async (box, answer, i) => {
  const kind = i === 1 ? 'edge' : 'corner', r = await api('/api/bld/turned-count?kind=' + kind); if (!host.isConnected) return;
  box.innerHTML = `<div class="center"><div class="bnet" data-net>${netSvg(r.net, 330)}</div><p>Only turned ${kind === 'edge' ? 'edges' : 'corners'} are left. How many algs for two pieces does it take?</p><p class="row center">${[1, 2, 3].map(n => `<button data-n="${n}">${n}</button>`).join('')}</p></div>`;
  box.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => {
    const ok = +b.dataset.n === r.algs, sign = p => kind === 'edge' ? '' : p.way > 0 ? ', plus' : ', minus';
    box.querySelectorAll('[data-n]').forEach(x => { x.disabled = true; x.classList.toggle('isit', +x.dataset.n === r.algs); x.classList.toggle('isnot', x === b && !ok); });
    box.querySelector('[data-net]').innerHTML = netSvg(r.net, 330, Object.fromEntries(r.pieces.map(p => [ctx.cell(kind, p.letter), { ring: p.way < 0 ? 'to' : 'on', text: p.letter }])));
    answer(ok, 'signs', `<p class="${ok ? 'good' : 'bad'}">${ok ? 'Right.' : `It takes ${r.algs}.`}</p><p>${r.pieces.map(p => `<b>${esc(p.letter)}</b>${p.buffer ? ' (the buffer)' : ''}${sign(p)}`).join('; ')}</p>`);
  }; });
});

// ---- questions with a reason, several to a round
const asks = (list, slip) => (host, ctx, how) => { let bag = []; return several(host, how, 3, async (box, answer) => {
  if (!bag.length) bag = list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const [q, answers, why] = bag.pop(), order = answers.map((x, i) => [Math.random(), x, i]).sort((a, b) => a[0] - b[0]);
  box.innerHTML = `<div class="center"><p class="qask">${esc(q)}</p><div class="twoans">${order.map(([, x, i]) => `<button data-i="${i}">${esc(x)}</button>`).join('')}</div></div>`;
  box.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => {
    const ok = b.dataset.i === '0'; box.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; x.classList.toggle('isit', x.dataset.i === '0'); x.classList.toggle('isnot', x === b && !ok); });
    answer(ok, slip, `<p>${esc(why)}</p>`);
  }; });
}); };
// the first answer is the right one; they are shown in another order each time
const SWAPPED = 'Two edges and two corners are wrong. Everything else is right.';
const FIRST_AFTER = {
  op: [[SWAPPED, ['The parity, or a letter you left out', 'Two letters in the wrong order', 'A turned piece you did not see'], 'Every swap of Old Pochmann moves two edges and two corners, and so does the parity. Whichever is missing, these four are left.']],
  m2: [[SWAPPED, ['A corner letter you left out', 'The parity', 'A wrong edge letter'], 'The swap for a corner moves two edges as well. When the parity is missing, the middle layer is off instead.'],
    ['The middle layer is off. You turn it back, and three edges are wrong.', ['The parity, or an edge letter you left out', 'A wrong corner letter', 'A twisted corner you did not see'], 'Leaving the parity out, or doing it without need, leaves exactly this. An edge letter you left out moves the middle layer too, but mostly with another number of edges wrong.']],
  other: [[SWAPPED, ['The parity', 'One wrong letter', 'A turned piece you did not see'], 'The parity swaps two edges and two corners. Leaving it out, or doing it without need, leaves exactly these four.']] };
export const after = method => [...FIRST_AFTER[method] || FIRST_AFTER.other, ...AFTER];
export const AFTER = [
  ['Three corners are in the wrong place, and all edges are right.', ['One letter, or the order of two', 'The parity', 'A setup that was not undone'], 'One wrong letter sends one piece astray and leaves a circle of three. Two letters in the wrong order do the same.'],
  ['Four edges and four corners are wrong.', ['A setup that was not undone', 'One wrong letter', 'A twisted corner you did not see'], 'One turn of a setup that stays moves a whole side: four edges and four corners. Two turns leave even more wrong.'],
  ['Two corners are in their places, but twisted. Everything else is right.', ['The wrong sticker, or a twist you did not see', 'Two letters in the wrong order', 'The parity'], 'The place was right and the side was not. That is a sticker mistake or a turned piece without letters.'],
  ['Two edges are flipped, everything else is right.', ['The wrong sticker, or a flip you did not see', 'The parity', 'A setup that was not undone'], 'Each edge has two stickers. With the other one the piece arrives the wrong way round, and the buffer\u2019s piece turns with it.'],
  ['You say the letters again, and they are other letters than those you find on the scramble.', ['Tracing or memory', 'Your hands', 'The parity'], 'The letters were wrong before your hands did anything.'],
  ['You say the letters again, and they are exactly those of the scramble.', ['Your hands', 'Tracing', 'Memory'], 'The memo was right, so one of the swaps was not.'],
  ['The corners are all right, three edges are not, and one pair of your edge memo came back the other way round.', ['Memory: a word that does not say which letter is first', 'Hands: a setup', 'Tracing: the wrong sticker'], 'Take a word that begins with the first letter of the pair.'],
];
export const RATES = [
  ['The first of three solves worked. What about the next one?', ['Go faster', 'The same pace', 'Slower, to be sure'], 'You have a result. A miss now costs nothing.'],
  ['The first of three solves did not work. What about the next one?', ['The same pace', 'Much slower', 'Faster, to make up for it'], 'It is the pace you practised. Another one is new for you on the worst day for it.'],
  ['At home three of ten solves work. What do you change first?', ['Slow down for a while', 'Turn faster', 'Learn commutators'], 'With three of ten, one round in three ends without a result.'],
  ['At home nine of ten solves work. What now?', ['Take a little time off the memo', 'Keep that pace for ever', 'Go over the memo once more'], 'You have more safety than you need. Give some of it for speed.'],
  ['Half of your solves work. How often does at least one of three work?', ['About seven rounds in eight', 'About half of the rounds', 'In every round'], 'All three fail only when each of them does: a half of a half of a half, which is one in eight.'],
  ['How should most of your practice at home go?', ['At the pace that works', 'As fast as you can', 'Slower every day'], 'What you repeat is what you learn. Practise the edge only now and then.'],
  ['You are at a pace where seven of ten work, and the last two solves missed. What does that mean?', ['Nothing yet, look at the last twenty', 'The pace is too fast', 'You are tired and should stop'], 'With seven of ten, two misses in a row are quite normal.'],
];

// ---- commutators: turn the brackets into moves
const writeOut = short => (host, ctx, how) => several(host, how, 1, async (box, answer) => {
  await bldData();
  const c = pick(SB.cases.filter(x => ['corner', 'edge'].includes(x.set) && x.algs.some(a => a.notation && !!a.setup === short))), a = c.algs.find(x => x.notation && !!x.setup === short);
  const all = spread(a.notation), best = tidy(all);
  box.innerHTML = `<div class="panel center"><div class="bigalg alg">${esc(a.notation)}</div><p>${short ? 'Type all the moves, with those already joined that melt together.' : 'Type all the moves, one after another.'}</p><p class="row center"><input class="alg" data-in autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="All the moves"><button class="primary" data-check>Check</button><button class="ghost" data-show>Show me</button></p></div>`;
  const q = s => box.querySelector(s), input = q('[data-in]'), long = `<p>Written out: <span class="alg">${esc(all.join(' '))}</span></p>${all.length > best.length ? `<p>Joined: <span class="alg">${esc(best.join(' '))}</span></p>` : ''}`;
  const end = (ok, slip, html) => { box.querySelectorAll('input,button').forEach(x => { x.disabled = true; }); answer(ok, slip, html); };
  const check = () => {
    const typed = input.value.replace(/[\u2019\u2018`]/g, "'").trim().split(/\s+/).filter(Boolean); if (!typed.length) return input.focus();
    const same = tidy(typed).join(' ') === best.join(' ');
    if (same && short && typed.length > best.length) return end(false, 'cancel', `<p>Those are the right moves, but there are ${typed.length} of them. ${best.length} are enough.</p>${long}`);
    end(same, 'moves', `<p class="${same ? 'good' : 'bad'}">${same ? 'Right.' : 'Not the same moves.'}</p>${same && !short ? '' : long}`);
  };
  q('[data-check]').onclick = check; q('[data-show]').onclick = () => end(false, 'help', long);
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); check(); } }; input.focus({ preventScroll: true });
});

// ---- three stickers: which turn links two of them?
const interchange = (host, ctx, how) => several(host, how, 2, async (box, answer, i) => {
  const kind = (how.n + i) % 2 ? 'edge' : 'corner', [r, net] = await Promise.all([api('/api/bld/swap-question?kind=' + kind), drawn(), bldData()]); if (!host.isConnected) return;
  const three = [r.buffer, r.first, r.second];
  box.innerHTML = `<div class="center"><div class="bnet">${netSvg(net, 330, Object.fromEntries(three.map((x, j) => [ctx.cell(kind, x), { ring: j ? 'to' : 'on', text: x }])))}</div><div class="row center">${three.map((x, j) => `<span class="sthree"><b>${esc(x)}</b><small>${esc(spot(ctx.names(kind, x)))}</small>${j ? '' : '<small>your buffer</small>'}</span>`).join('')}</div><p>Which turn is the interchange?</p>
    <div class="twoans">${r.options.map(o => `<button data-say="${esc(o)}" class="alg">${esc(o)}</button>`).join('')}</div></div>`;
  box.querySelectorAll('[data-say]').forEach(b => { b.onclick = () => {
    const right = r.options.find(o => r.links[o]), [from, to] = r.links[right], third = three.find(x => x !== from && x !== to), ok = b.dataset.say === right;
    box.querySelectorAll('[data-say]').forEach(x => { x.disabled = true; x.classList.toggle('isit', x.dataset.say === right); x.classList.toggle('isnot', x === b && !ok); });
    answer(ok, 'link', `<p><b>${ok ? `Yes, ${esc(right)}.` : `It is ${esc(right)}.`}</b> It brings the sticker at <b>${esc(from)}</b> to <b>${esc(to)}</b>. So <b>${esc(third)}</b> is the one to insert.</p><p>One way to finish it: <span class="alg">${esc(r.alg.notation)}</span> <button class="ghost sm" data-open>Open the case</button></p>`);
    host.querySelector('[data-open]').onclick = () => openBld(r.id, ctx);
  }; });
});

const recall = (sizes, small) => (host, ctx, how) => mountRecall(host, { sizes: [how.warm ? small : sizes], pause: sizes === 'whole' ? PAUSE : 0, done: how.done, next: how.next, fresh: how.fresh });
const solving = pieces => (host, ctx, how) => mountSolve(host, { ctx, pieces, done: how.done, why: how.why, next: how.next, fresh: how.fresh });
const setups = kinds => (host, ctx, how) => mountSetups(host, { ctx, kinds, done: how.done, next: how.next, fresh: how.fresh });

const HOLD = 'This exercise works with white on top, green in front and the Old Pochmann or M2 buffers. Your setup is another one, so tick the lesson when you can do it.';
const usual = ctx => ctx.method ? '' : HOLD, white = ctx => ctx.top === 'W' && ctx.front === 'G' ? '' : HOLD;
/** lesson id: { run(host, ctx, how), not(ctx): why it cannot be done with this setup, warmUp } */
export const ROUNDS = {
  letters: { run: letters }, setups: { run: setups(['edge', 'corner']), not: usual }, hands: { run: (host, ctx, how) => mountHands(host, { ctx, ...how }), not: usual },
  edges: { run: tracing(['edge-first']) }, corners: { run: tracing(['corner-first']) }, new: { run: tracing(['edge-new', 'corner-new']) }, turned: { run: tracing(['corner-turned', 'edge-turned']) }, whole: { run: whole },
  mixed: { run: tracing(['corner-mixed', 'edge-mixed']) }, 'twist-ways': { run: howMany },
  after: { run: (host, ctx, how) => asks(after(ctx.method), 'what')(host, ctx, how) }, pace: { run: asks(RATES, 'rate') },
  once: { run: (host, ctx, how) => mountPace(host, how, { size: 4, mode: 'once' }) }, steady: { run: (host, ctx, how) => mountPace(host, how, { size: 5, mode: 'steady' }) },
  words: { run: recall(4, 2), warmUp: true }, places: { run: recall(6, 4), warmUp: true }, recall: { run: recall('whole', 6), warmUp: true },
  blind: { run: (host, ctx, how) => mountBlind(host, { ctx, done: how.done, next: how.next, fresh: how.fresh }) },
  'edges-only': { run: solving('edges') }, 'corners-only': { run: solving('corners') }, full: { run: solving('') },
  m2: { run: (host, ctx, how) => mountSetups(host, { ctx: { ...ctx, method: 'm2' }, kinds: ['edge'], done: how.done, next: how.next, fresh: how.fresh }), not: ctx => ctx.method === 'm2' ? '' : 'Switch your edges to M2 first, in the lesson "Switching over". Until then, read this lesson and tick it when it is clear.' },
  'm2-middle': { run: middle }, 'm2-switch': { run: solving('edges'), not: ctx => ctx.method === 'm2' ? '' : 'Switch to M2 in step 2, then the rounds begin.' },
  'turned-algs': { run: turnedPair, not: white }, 'comm-idea': { run: writeOut(false) }, 'three-find': { run: interchange }, 'three-setup': { run: writeOut(true) },
  floating: { run: (host, ctx, how) => mountFloat(host, { ctx, kind: how.n % 2 ? 'corner' : 'edge', done: how.done, next: how.next, fresh: how.fresh }) },
};
