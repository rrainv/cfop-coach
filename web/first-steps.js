// The solver for the first steps, beside the Cross page: the ways to put each F2L pair in from any point, the crosses
// before that, EOCross and the two Roux blocks. Every way has been played on the simulator (pipeline/first_steps.py).
import { $, esc, api, post, S } from './core.js';
import { store } from './store.js';
import { netSvg } from './tools.js';
import { mountPlayer } from './cube3d.js';
import { steady } from './steady.js';

const COLOURS = ['white', 'yellow', 'green', 'blue', 'red', 'orange'];
const NAMES = { white: 'White', yellow: 'Yellow', green: 'Green', blue: 'Blue', red: 'Red', orange: 'Orange' };
const OPPOSITE = { white: 'yellow', yellow: 'white', green: 'blue', blue: 'green', red: 'orange', orange: 'red' };
const KINDS = [['pairs', 'F2L pairs'], ['eo', 'EOCross'], ['roux', 'Roux blocks']];
const sayMoves = n => n === 1 ? '1 move' : `${n} moves`;

/** The moves without the last line that has any. */
export const stepBack = text => {
  const lines = String(text).replace(/\s+$/, '').split('\n');
  lines.pop();
  return lines.join('\n').replace(/\s+$/, '');
};
export const addLine = (text, moves, note) => [String(text).replace(/\s+$/, ''), `${moves} // ${note}`].filter(Boolean).join('\n');

// each way: its moves, what to show in the player and what "Add" writes
function way(list, w, show, add) {
  const at = list.push({ show, add }) - 1;
  return `<div class="fsway"><div class="alg">${esc(w.moves) || '(already done)'}</div><div class="row"><span class="muted">${sayMoves(w.turns)}</span>
    <button class="sm" type="button" data-show="${at}">Show</button>${add ? `<button class="sm" type="button" data-add="${at}">Add</button>` : ''}</div></div>`;
}

export function pairsHtml(r, list) {
  if (!r.crossed) {
    return `<p>The cross is not done yet. These are the shortest crosses, ${sayMoves(r.cross.length)}.</p>
      <div class="fsslots">${r.cross.ways.map(w => `<section>${way(list, w, w.moves, [w.moves, 'cross'])}</section>`).join('')}</div>`;
  }
  const done = r.done.length ? `<p class="muted"><span>Already in:</span> ${r.done.map(n => `<span>${esc(n)} pair</span>`).join(', ')}</p>` : '';
  if (!r.slots.length) return `${done}<p class="good">The first two layers are done.</p>`;
  return `${done}<div class="fsslots">${r.slots.map(s => `<section><h3>${esc(s.colours)} pair</h3>
    <p class="muted">${s.length === null ? (s.searched > 0 ? `Nothing found in time. No way has ${s.searched} moves or fewer.` : 'Nothing found in time.') : `Shortest: ${sayMoves(s.length)}.`}${s.length !== null && !s.complete ? ' Time ran out, there may be more.' : ''}</p>
    ${s.ways.map(w => way(list, w, w.moves, [w.moves, `${s.colours} pair`])).join('')}</section>`).join('')}</div>`;
}

export function eoHtml(r, list) {
  if (!r.ways.length) return '<p>Nothing found in time. Try again.</p>';
  return `<p>Shortest EOCross: ${sayMoves(r.length)}.</p><p class="muted">${esc(r.hold)}.</p><div class="fsslots">${r.ways.map(w => `<section>${way(list, w, w.moves, null)}</section>`).join('')}</div>`;
}

export function rouxHtml(r, list) {
  if (!r.first.length) return '<p>Nothing found in time. Try again.</p>';
  const first = r.first[0].moves;
  const join = (...a) => a.filter(Boolean).join(' ');
  return `<div class="fsslots"><section><h3>First block</h3>${r.first.map(w => `<p class="muted"><span>Left side:</span> <span>${esc(NAMES[w.left])}</span>, <span>bottom:</span> <span>${esc(NAMES[w.bottom])}</span></p>${way(list, w, w.moves, [w.moves, 'first block'])}`).join('')}</section>
    <section><h3>Second block</h3><p class="muted">After the first way of the first block.</p>${r.second.length ? r.second.map(w => way(list, w, join(first, w.moves), [join(first, w.moves), 'both blocks'])).join('') : '<p class="muted">Nothing found in time.</p>'}</section></div>`;
}

const options = (list, now) => list.map(([v, l]) => `<option value="${v}" ${v === now ? 'selected' : ''}>${l}</option>`).join('');
const sides = colour => [['', 'Any side'], ...COLOURS.filter(c => c !== colour && c !== OPPOSITE[colour]).map(c => [c, NAMES[c]])];

export async function renderFirstSteps(el, redraw, gen) {
  const kept = key => store.getItem(key) || '';
  const kind = KINDS.some(([k]) => k === kept('fsKind')) ? kept('fsKind') : 'pairs';
  const colour = COLOURS.includes(kept('fsColour')) ? kept('fsColour') : 'white';
  el.innerHTML = `<h2>Solver for the first steps</h2>
    <p class="muted">Type a scramble, white on top and green in front. Add what you have done so far, or leave it empty.</p>
    <form id="fsform" class="panel">
      <label class="fsfield">Scramble <span class="row"><input id="fsscr" autocomplete="off" spellcheck="false"><button type="button" id="fsnew">New scramble</button></span></label>
      <label class="fsfield">Moves done so far <textarea id="fsdone" rows="4" spellcheck="false" placeholder="x2 D R' F // cross"></textarea></label>
      <div class="fbar"><div class="seg" id="fskind" role="group" aria-label="What to find">${KINDS.map(([k, l]) => `<button type="button" data-v="${k}" class="${k === kind ? 'on' : ''}" aria-pressed="${k === kind}">${l}</button>`).join('')}</div>
        <label>Cross colour <select id="fscolour">${options(COLOURS.map(c => [c, NAMES[c]]), colour)}</select></label>
        <label ${kind === 'roux' ? '' : 'hidden'}>Left side <select id="fsleft">${options(sides(colour), kept('fsLeft'))}</select></label></div>
      <div class="fbar"><button class="primary" id="fsgo">Find the ways</button><button type="button" id="fsback">Step back</button></div>
    </form>
    <div class="fsgrid"><div id="fsout" aria-live="polite"></div><aside><div id="fsnet"></div><div id="fsplay"></div></aside></div>`;
  const scramble = $('#fsscr'), done = $('#fsdone'), out = $('#fsout');
  scramble.value = kept('fsScramble');
  done.value = kept('fsMoves');
  done.disabled = $('#fsback').disabled = kind === 'eo';         // EOCross is found from the scramble alone
  const hold = steady(out);
  let ways = [], setup = '', asked = 0;
  const keep = () => { store.setItem('fsScramble', scramble.value); store.setItem('fsMoves', done.value); };
  const find = async () => {
    keep();
    const mine = ++asked;
    if (!scramble.value.trim()) { out.innerHTML = ''; return; }
    out.innerHTML = '<p class="muted">Searching...</p>'; hold();
    const body = { scramble: scramble.value, moves: done.value, color: $('#fscolour').value, ...(kind === 'roux' ? { left: $('#fsleft').value } : {}) };
    try {
      const r = await post(`/api/first/${{ pairs: 'pairs', eo: 'eocross', roux: 'roux' }[kind]}`, body);
      if (gen !== S.gen || mine !== asked) return;
      ways = []; setup = r.setup;
      out.innerHTML = { pairs: pairsHtml, eo: eoHtml, roux: rouxHtml }[kind](r, ways);
      $('#fsnet').innerHTML = r.net ? netSvg(r.net, 240) : '';
      $('#fsplay').innerHTML = '';
    } catch (err) {
      if (gen !== S.gen || mine !== asked) return;
      ways = []; $('#fsnet').innerHTML = ''; $('#fsplay').innerHTML = '';
      out.innerHTML = `<p class="bad">${esc(err.message)}</p>`;
    }
    hold();
  };
  $('#fsform').onsubmit = e => { e.preventDefault(); return find(); };
  out.onclick = e => {
    const show = e.target.closest('[data-show]'), add = e.target.closest('[data-add]');
    if (show) mountPlayer($('#fsplay'), { setup, alg: ways[+show.dataset.show].show, size: 220 });
    if (add) { const [moves, note] = ways[+add.dataset.add].add; done.value = addLine(done.value, moves, note); return find(); }
  };
  $('#fsback').onclick = () => { done.value = stepBack(done.value); return find(); };
  $('#fskind').onclick = e => { const v = e.target.dataset.v; if (v) { keep(); store.setItem('fsKind', v); redraw(); } };
  $('#fscolour').onchange = () => { keep(); store.setItem('fsColour', $('#fscolour').value); store.setItem('fsLeft', ''); redraw(); };
  $('#fsleft').onchange = () => { store.setItem('fsLeft', $('#fsleft').value); return find(); };
  $('#fsnew').onclick = async () => {
    const r = await api('/api/first/scramble');
    if (gen !== S.gen) return;
    scramble.value = r.scramble; done.value = '';
    return find();
  };
  if (!scramble.value) {
    const r = await api('/api/first/scramble');
    if (gen !== S.gen) return;
    scramble.value = r.scramble;
  }
  await find();
}
