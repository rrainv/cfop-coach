// Memo practice on real scrambles: recall, trace one letter at a time (any new cycle is accepted), or spot the flips and twists.
import { store } from './store.js';
import { appear } from './motion.js';
import { netSvg } from './tools.js';
import { showMemo } from './bld-suggest.js';
import { mountRecall, mountBlind } from './bld-recall.js';
import { $, esc, api, post, S, onViewKey } from './core.js';

export const MODES = [['edge', 'Trace edges'], ['corner', 'Trace corners'], ['spot', 'Spot flips and twists'], ['recall', 'Recall letters'], ['blind', 'Recall a cube']];
const enc = encodeURIComponent;

// ---- shared with the lessons
const COLOUR = { W: 'white', Y: 'yellow', G: 'green', B: 'blue', R: 'red', O: 'orange' };
const cap = t => t[0].toUpperCase() + t.slice(1);
export const hold = ctx => `Scramble with white on top and green in front${ctx.top === 'W' && ctx.front === 'G' ? ', and hold it that way again' : `, then hold it with ${COLOUR[ctx.top]} on top and ${COLOUR[ctx.front]} in front`}.`;
/** Every letter of one kind on the picture. */
export const labels = (ctx, kind) => Object.fromEntries([...ctx.scheme[kind]].map(l => [ctx.cell(kind, l), { text: l }]));
/** A solid ring on the sticker to look at and a dashed one where it belongs. */
export const rings = (ctx, kind, from, to = null, text = false) => Object.fromEntries([[from, 'on'], [to, 'to']].filter(([l]) => l).map(([l, ring]) => [ctx.cell(kind, l), { ring, text: text ? l : '' }]));
/** Why the sticker on `look` goes to `letter`. */
export function reason(ctx, kind, s) {
  const [c, ...o] = [s.colour, ...s.others].map(x => COLOUR[x]);
  const piece = kind === 'edge' ? `the other side of its piece is ${o[0]}` : `the other two colours of its piece are ${o[0]} and ${o[1]}`;
  return `The sticker at ${s.look} is ${c}, and ${piece}. ${cap(c)} belongs on the ${c} side, ${kind === 'edge' ? `next to ${o[0]}` : `between ${o[0]} and ${o[1]}`}. That is ${s.letter}.`
    + (s.closes ? ' The buffer\u2019s piece is waiting there, so this letter ends the cycle.' : '');
}

/** Trace one kind of piece, letter by letter. `done` hears { clean, slip, ms, letters, say } once (with `left` when you went away from a round that had gone wrong); `follow` offers a next part.
 *  `alone`: nobody tells you that a cycle has ended or that everything is done; you say so with Finished. The first thing that
 *  went wrong is the slip of the round (names in bld-slips.js). `fresh` is what the button for another cube says;
 *  `trouble` hears the slip at once, for a round that is left without an end. */
export function mountTrace(el, { scramble, net, kind, ctx, focus = true, again, done, follow, alone = false, fresh = 'New scramble', trouble }) {
  const things = kind === 'edge' ? 'edges' : 'corners';
  let letters = '', last = null, busy = false, clean = true, over = false, marks = {}, slip = '';
  const began = performance.now(), slipped = name => { clean = false; if (!slip) { slip = name; trouble?.(name); } };
  const starts = [];                                            // where each new cycle began, counted in letters
  const same = (a, b) => [...ctx.place(kind, a)].sort().join() === [...ctx.place(kind, b)].sort().join();
  el.innerHTML = `<div class="btrace"><div class="center"><div class="scr alg">${esc(scramble)}</div><p class="muted">${hold(ctx)} Or work from the picture.</p>
    <div class="bnet" data-net></div><label class="muted"><input type="checkbox" data-lab> Show the letters of the ${things} on the picture</label></div>
    <div class="panel center"><div class="memo" data-memo></div><p data-say aria-live="polite"></p>
      <div class="row center"><input class="bletter" maxlength="1" autocomplete="off" aria-label="Next letter">${alone ? '<button class="primary" data-end>Finished</button>' : ''}<button data-why>Show me</button><button data-back>Undo letter</button><button data-new>${fresh}</button></div></div></div>`;
  const q = s => el.querySelector(s), input = q('.bletter'), lab = q('[data-lab]');
  lab.checked = store.getItem('bldLabels') !== '0';
  const alive = () => el.isConnected && input.isConnected;
  const say = (text, tone = 'muted') => { q('[data-say]').className = tone; q('[data-say]').textContent = text; };
  const paint = () => { const out = lab.checked ? labels(ctx, kind) : {}; for (const [k, m] of Object.entries(marks)) out[k] = { ...out[k], ...m, text: out[k]?.text || m.text }; q('[data-net]').innerHTML = netSvg(net, 330, out); };
  const ask = typed => post('/api/bld/trace', { scramble, kind, letters: typed });
  const onlyTurned = r => r.turned.length && r.next.every(x => r.turned.flat().includes(x));
  const closed = () => starts.length ? 'You are back where the buffer\u2019s piece was waiting, so this cycle is over. ' : `The piece at ${letters.at(-1)} is the buffer\u2019s own and gets no letter, so this cycle is over. `;
  /** What Finished was too early for. */
  const leftOver = r => r.state === 'follow' ? starts.length && same(letters[starts.at(-1)], r.next[0]) ? `This cycle still needs its last letter. The buffer\u2019s piece is waiting at ${letters[starts.at(-1)]}. Look at the sticker at ${letters.at(-1)}: where does it belong?`
      : `The cycle goes on. Look at the sticker at ${letters.at(-1) || ctx.buffer[kind]}: where does it belong?`
    : onlyTurned(r) ? `${r.turned.length === 1 ? 'One piece is in its' : `${r.turned.length} pieces are in their`} own place the wrong way round. Find ${r.turned.length === 1 ? 'it and give it' : 'them and give each one'} two letters.`
    : 'Other pieces are still wrong. Start a new cycle on any of them.';
  /** The name of what went wrong with letter `ch`. */
  const nameOf = (r, ch) => {
    const at = letters.at(-1), begun = starts.at(-1) === letters.length - 1;
    if (same(ch, ctx.buffer[kind])) return 'buffer';
    if (r.state !== 'follow') return r.state === 'done' ? 'late' : 'solved';
    if (begun && same(at, r.next[0])) return 'twist';
    return same(ch, r.next[0]) ? 'sticker' : 'side';
  };
  let ended = false;
  const show = (r, wrong, stopped = false) => {
    marks = {}; paint();
    showMemo(q('[data-memo]'), letters, { back: () => input.hidden || input.focus({ preventScroll: true }) });
    const finished = r.state === 'done' && (!alone || ended);
    input.hidden = q('[data-why]').hidden = finished; if (alone) q('[data-end]').hidden = finished;
    q('[data-back]').hidden = !letters || over;
    if (finished) {
      say(`All ${things} are done: ${letters.length} letters.`, 'good');
      if (!over) {
        over = true; q('[data-back]').hidden = true;
        done?.({ clean, slip, ms: Math.round(performance.now() - began), letters, say: t => say(t, 'good') });
        const go = q('[data-new]'); go.classList.add('primary');
        if (follow) { go.classList.remove('primary'); go.insertAdjacentHTML('beforebegin', `<button class="primary" data-follow>${follow.label}</button>`); q('[data-follow]').onclick = () => follow.go({ clean, letters }); q('[data-follow]').focus({ preventScroll: true }); }
        else go.focus({ preventScroll: true });
      }
      return;
    }
    const where = letters.at(-1) || ctx.buffer[kind];
    if (alone && !wrong && !stopped) return say(letters ? `${letters.length} ${letters.length === 1 ? 'letter' : 'letters'}. Go on, or press Finished when everything is done.` : `Begin at your buffer, ${where}.`);
    if (r.state === 'done') return say(`Everything is solved without ${wrong}. Press Finished.`, 'bad');
    if (stopped) say(leftOver(r), 'bad');
    else if (wrong && !ctx.scheme[kind].includes(wrong)) say(`You do not use the letter ${wrong} for ${things}.`, 'bad');
    else if (r.state === 'new cycle') {
      if (wrong) say((alone && letters ? closed() : '') + (letters.includes(wrong) ? `${wrong} is already dealt with. Start on a piece that is still unsolved.` : `The piece at ${wrong} is solved or is your buffer. Start on a piece that is still unsolved.`), 'bad');
      else if (onlyTurned(r)) say(`${letters ? closed() : ''}What is left is in its own place the wrong way round: ${r.turned.length === 1 ? 'one piece' : `${r.turned.length} pieces`}, two letters each. Which letter do you start on?`);
      else say(letters ? `${closed()}Other pieces are still unsolved. Reach in: which letter do you start on?` : 'The buffer already holds its own piece. Which letter do you start on?');
    }
    else if (wrong) say(`Not ${wrong}. Look at the sticker at ${where} again. Which side has its colour, and ${kind === 'edge' ? 'which colour is on the other side of the piece' : 'which two other colours does the piece have'}?`, 'bad');
    else if (starts.length && starts.at(-1) === letters.length - 1) say(`The buffer\u2019s piece waits there now. Look at ${where}. Where does that sticker belong?`);
    else say(letters ? `Right. Now look at ${where}. Where does that sticker belong?` : `Look at your buffer, ${where}. Where does that sticker belong?`);
  };
  const add = async ch => {
    if (busy || !last || over || !/^[A-Z]$/.test(ch)) return;
    if (!ctx.scheme[kind].includes(ch)) return show(last, ch);
    busy = true;
    try {
      const r = await ask(letters + ch); if (!alive()) return;
      if (r.wrong === null) { if (last.state === 'new cycle') starts.push(letters.length); letters += ch; last = r; show(r); } else { slipped(nameOf(last, ch)); show(last, ch); }
    } finally { busy = false; }
  };
  const undo = async () => { if (busy || !letters || over) return; busy = true; try { const r = await ask(letters.slice(0, -1)); if (alive()) { letters = letters.slice(0, -1); if (starts.at(-1) >= letters.length) starts.pop(); last = r; show(r); input.focus(); } } finally { busy = false; } };
  if (alone) q('[data-end]').onclick = () => {
    if (!last || busy || over) return;
    if (last.state === 'done') { ended = true; return show(last); }
    slipped(last.state === 'new cycle' ? onlyTurned(last) ? 'turned' : 'early' : starts.length && same(letters[starts.at(-1)], last.next[0]) ? 'back' : 'early');
    show(last, null, true); input.focus({ preventScroll: true });
  };
  input.oninput = () => { const ch = input.value.toUpperCase(); input.value = ''; add(ch); };
  input.onkeydown = e => { if (e.key === 'Backspace') { e.preventDefault(); undo(); } else if (e.key === 'Enter' && alone) { e.preventDefault(); q('[data-end]').click(); } };
  lab.onchange = () => { store.setItem('bldLabels', lab.checked ? '1' : '0'); lab.blur(); paint(); };
  q('[data-why]').onclick = () => {
    if (!last) return;
    slipped('help'); if (last.state === 'done') return say('Nothing is left. Press Finished.'); const to = last.next[0];
    if (last.state === 'follow') { marks = rings(ctx, kind, last.look.look, to, true); say(reason(ctx, kind, { ...last.look, letter: to, closes: starts.length > 0 && same(letters[starts.at(-1)], to) })); }
    else { marks = Object.fromEntries(last.next.map(x => [ctx.cell(kind, x), { ring: 'to', text: x }])); say(onlyTurned(last) ? `The dashed stickers belong to pieces that are turned in their own place. Start on any of them, for example ${to}.` : `Any dashed sticker is on an unsolved piece. Start on one of them, for example ${to}.`); }
    paint(); input.focus({ preventScroll: true });
  };
  q('[data-back]').onclick = undo;
  // a round that already went wrong counts, also when you leave it
  q('[data-new]').onclick = () => { if (!over && slip) { over = true; done?.({ clean, slip, ms: Math.round(performance.now() - began), letters, left: true, say: () => {} }); } again(); };
  paint();
  ask('').then(r => { if (alive()) { last = r; show(r); if (focus && !over) input.focus({ preventScroll: true }); } }, e => { if (alive()) say(e.message, 'bad'); });
}

// ---- the Practice tab
export function bldTrain(ctx) {
  const body = $('#bldbody');
  let mode = store.getItem('bldTrain') || 'edge', extra = store.getItem('bldTrainExtra') === '1';
  if (!MODES.some(([k]) => k === mode)) mode = 'edge';
  body.innerHTML = `<div class="row" style="justify-content:space-between"><div class="seg" id="tmode">${MODES.map(([k, l]) => `<button data-v="${k}">${l}</button>`).join('')}</div>
    <label id="textra"><input type="checkbox" ${extra ? 'checked' : ''}> Only scrambles that need a new cycle</label></div>
    <div id="tbody" aria-live="polite"></div>`;
  const gen = S.gen;
  let asked = 0;

  const start = async () => {
    const mine = ++asked, box = $('#tbody');
    onViewKey(() => {});
    body.querySelectorAll('#tmode button').forEach(b => b.classList.toggle('on', b.dataset.v === mode));
    $('#textra').hidden = !['edge', 'corner'].includes(mode);
    if (mode === 'recall') return mountRecall(box, { sizes: [2, 4, 6, 'whole'], key: 'bldSize' });
    if (mode === 'blind') return mountBlind(box, { ctx });
    box.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
    // spotting needs something to spot; tracing can ask for at least one extra cycle
    const want = mode === 'spot' ? (Math.random() < .5 ? { flips_min: 1 } : { twists_min: 1 }) : extra ? { [`${mode}_breaks_min`]: 1 } : {};
    let sc, net;
    try {
      sc = await api('/api/bld/scramble?' + new URLSearchParams(want));
      net = await api(`/api/tools/draw?scramble=${enc(sc.scramble)}&top=BLD`);
    } catch (e) { if (mine === asked && box.isConnected) box.innerHTML = `<p class="bad center">${esc(e.message)}</p>`; return; }
    if (mine !== asked || gen !== S.gen || !box.isConnected) return;
    if (mode !== 'spot') { mountTrace(box, { scramble: sc.scramble, net, kind: mode, ctx, again: start }); return appear(box); }
    box.innerHTML = `<div class="center"><div class="scr alg">${esc(sc.scramble)}</div><p class="muted">${hold(ctx)} Or work from the picture.</p>${netSvg(net)}</div><div id="twork"></div>`;
    spot(sc.scramble);
    appear(box);
  };

  function spot(scramble) {
    const work = $('#twork');
    work.innerHTML = `<div class="panel"><p>Which pieces are in their own place but flipped or twisted? Type one letter from each, away from your buffers.</p>
      <div class="field">Flipped edges <input id="sflip" autocomplete="off"></div><div class="field">Twisted corners <input id="stwist" autocomplete="off"></div>
      <div class="row"><button class="primary" id="schk">Check</button><button id="snew">New scramble</button></div><div id="sres"></div></div>`;
    $('#snew').onclick = start;
    $('#schk').onclick = async e => {
      const m = await api('/api/bld/memo?scramble=' + enc(scramble));
      if (!work.isConnected) return;
      const part = (name, input, pieces, fixes, buffer) => {
        // the buffer's own piece needs no letters: it comes right by itself once the others are done
        const want = pieces.filter(p => !p.cubie.includes(buffer));
        const typed = [...new Set([...$(input).value.toUpperCase()].filter(c => /[A-Z]/.test(c)))];
        const ok = typed.length === want.length && want.every(p => typed.some(c => p.cubie.includes(c)));
        return `<p class="${ok ? 'good' : 'bad'}">${name}: ${ok ? 'right' : want.length ? 'the pieces are ' + want.map(p => [...p.cubie].join('/')).join(', ') : 'there are none'}</p>
          ${fixes.length ? `<p>Solve them by shooting <span class="alg">${fixes.map(f => esc(f.join(''))).join(' ')}</span>: into the piece, then where that sticker belongs.</p>` : ''}`;
      };
      $('#sres').innerHTML = part('Edges', '#sflip', m.edge_flips, m.edge_fixes, m.scheme.edge_buffer) + part('Corners', '#stwist', m.corner_twists, m.corner_fixes, m.scheme.corner_buffer);
      appear($('#sres'));
    };
    work.onkeydown = e => { if (e.key === 'Enter') $('#schk').click(); };
    $('#sflip').focus();
  }

  $('#tmode').onclick = e => { const v = e.target.dataset.v; if (v) { mode = v; store.setItem('bldTrain', v); start(); } };
  $('#textra input').onchange = e => { extra = e.target.checked; store.setItem('bldTrainExtra', extra ? '1' : '0'); e.target.blur(); start(); };
  start();
}
