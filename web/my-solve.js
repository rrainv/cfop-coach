// My solve, step by step: type the scramble and the moves of one solve and see where the turns go. On the Cross page nothing is
// stored; under a solve of the timer (mountSolution) your moves are kept with it.
import { $, api, esc, post, put, S, toast } from './core.js';
import { switchTab } from './app.js';
import { openCase } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { copyText } from './browse.js';
import { store } from './store.js';
import { stepTimes, timesHtml } from './solution-times.js';

const typed = { scramble: '', solution: '' };                  // kept while the app is open
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const METRIC = 'Turns are counted in the slice turn metric: every face, wide or slice turn is one, a rotation is none.';

/** What stands beside a step: the other way, in words and as moves. */
function beside(s) {
  const b = s.beside;
  if (!b) return s.together ? 'Two pairs at once, so there is no single way beside it.' : '';
  if (s.kind === 'cross') return `Shortest cross: ${b.turns} turns. ${esc(b.hold)}.<div class="alg">${b.algs.map(a => esc(a) || '(already done)').join('<br>')}</div>`;
  if (s.kind === 'pair') return `Listed for this position: ${b.turns} turns, with ${esc(b.hold)}.<div class="alg">${esc(b.alg)}</div>`;
  return `Your alg for ${esc(b.name)}: ${b.turns} turns.<div class="alg">${esc(b.alg)}</div>`;
}
const opens = (s, i) => s.case ? `<button class="sm" data-open="${i}">Open ${s.case[0] === 'f2l' ? 'F2L ' + esc(s.case[1]) : esc(`${s.case[0].toUpperCase()} ${s.case[1]}`)}</button>` : '';

/** The same split as plain text. */
export function asText(r) {
  const lines = [`Scramble: ${r.scramble}`, `Solve: ${r.moves.join(' ')}`, `${many(r.turns, 'turn')} (slice turn metric), ${many(r.rotations, 'rotation')}`];
  if (r.solved && r.steps) for (const s of r.steps)
    lines.push(`${s.name}: ${s.skip ? 'skip' : `${s.moves.join(' ')} (${many(s.turns, 'turn')}${s.rotations ? `, ${many(s.rotations, 'rotation')}` : ''})`}`);
  if (r.remarks?.length) lines.push('', ...r.remarks.map(x => x.text));
  return lines.join('\n');
}

function result(r, x) {
  const sum = `<b>${many(r.turns, 'turn')}</b> and ${many(r.rotations, 'rotation')}`;
  if (!r.solved) return `<div class="panel"><p class="bad">These moves do not solve the cube.</p><p>${esc(r.left)}</p><p class="muted">${sum}.</p></div>`;
  if (!r.steps) return `<div class="panel"><p>This solve goes neither cross, pairs, last layer nor by the Roux blocks, so it is not split into steps.</p><p>${sum}. ${METRIC}</p>
    <button class="sm" data-do-copy>Copy as text</button></div>`;
  return `<p>${sum}, ${r.roux ? 'Roux' : `${esc(r.colour)} cross`}. <span class="muted">${METRIC}</span></p>${x ? timesHtml(stepTimes(r, x)) : ''}
    ${r.remarks.length ? `<ul class="mys-remarks">${r.remarks.map((x, i) => `<li><span>${esc(x.text)}</span><button class="sm" data-go="${i}">${x.go === 'cross' ? 'Practise the cross' : x.go === 'finder' ? 'Open the F2L page' : 'Practise the case'}</button></li>`).join('')}</ul>` : ''}
    <div class="panel mys-player"><div data-play></div></div>
    <div class="tablebox"><table class="table mys-table"><tr><th>Step</th><th>Your moves</th><th>Turns</th><th>Rotations</th>${r.roux ? '' : '<th>Beside it</th>'}</tr>
    ${r.steps.map((s, i) => `<tr data-row="${i}"><td><b>${esc(s.name)}</b><div class="row">${s.skip ? '' : `<button class="sm" data-show="${i}">Show</button>`}${opens(s, i)}</div></td>
      <td class="alg">${s.skip ? '<span class="muted">skip</span>' : esc(s.moves.join(' '))}</td><td>${s.turns}</td><td>${s.rotations}</td>${r.roux ? '' : `<td>${beside(s)}</td>`}</tr>`).join('')}
    </table></div><div class="row"><button class="sm" data-do-copy>Copy as text</button></div>`;
}

function show(r, box, x) {
  box.innerHTML = result(r, x);
  let player = null;
  if (r.solved && r.steps) {
    const host = box.querySelector('[data-play]');
    player = mountPlayer(host, { setup: `z2 ${r.scramble}`, alg: r.moves.join(' '), size: 200 });      // the scramble is made white up
    const chips = host.querySelectorAll('[data-at]');                  // a line in front of the first move of each step
    r.steps.forEach(s => { const b = chips[s.from]; if (b && !s.skip && s.from) { b.classList.add('mys-first'); b.title = s.name; } });
  }
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.doCopy !== undefined) { copyText(asText(r), b); toast('Copied'); }
    else if (d.show !== undefined) {
      const s = r.steps[+d.show], host = box.querySelector('[data-play]');
      (s.from ? host.querySelector(`[data-at="${s.from}"]`) : host.querySelector('[data-do=start]'))?.click();
      box.querySelectorAll('[data-row]').forEach(x => x.classList.toggle('mys-now', x.dataset.row === d.show));
      host.scrollIntoView({ block: 'nearest' });
    } else if (d.open !== undefined) openCase(...r.steps[+d.open].case);
    else if (d.go !== undefined) {
      const x = r.remarks[+d.go], s = r.steps[x.step];
      if (x.go === 'cross') { store.setItem('crossPage', ''); switchTab('cross'); }
      else if (x.go === 'finder') switchTab('f2l');
      else openCase(...(x.case || s.case));
    }
  };
  return player;
}

/** The Cross page draws its heading and calls this for the part below it. */
export function renderMySolve(body) {
  body.innerHTML = `<div class="mys">
    <p class="muted">One solve, step by step. Type or paste the scramble and the moves you made: cross on any colour, pairs, then the last layer, or the Roux blocks. Rotations, wide and slice moves are fine, and anything after // is ignored.</p>
    <form id="mys-form">
      <label for="mys-scramble">Scramble, made with white on top and green in front</label>
      <textarea id="mys-scramble" rows="2" spellcheck="false" autocomplete="off">${esc(typed.scramble)}</textarea>
      <label for="mys-solution">Your moves, starting from that same hold, with the rotations you made</label>
      <textarea id="mys-solution" rows="6" spellcheck="false" autocomplete="off">${esc(typed.solution)}</textarea>
      <div class="row"><button class="primary" type="submit" id="mys-split">Split the solve</button><span class="muted">Ctrl + Enter</span></div>
    </form>
    <div class="bad" id="mys-msg" role="alert"></div><div id="mys-out"></div></div>`;
  const form = $('#mys-form'), from = $('#mys-scramble'), moves = $('#mys-solution');
  let asked = 0;
  const run = async () => {
    const mine = ++asked, gen = S.gen;
    Object.assign(typed, { scramble: from.value, solution: moves.value });
    $('#mys-msg').textContent = '';
    try {
      const r = await post('/api/my-solve', typed);
      if (mine === asked && gen === S.gen) show(r, $('#mys-out'));
    } catch (e) { if (mine === asked && gen === S.gen) { $('#mys-out').innerHTML = ''; $('#mys-msg').textContent = e.message; } }
  };
  from.oninput = () => { typed.scramble = from.value; };
  moves.oninput = () => { typed.solution = moves.value; };
  form.onsubmit = e => { e.preventDefault(); return run(); };
  form.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } };
  if (typed.scramble && typed.solution) return run();
}

/** The moves say which OLL and PLL it was, so nobody has to pick them. One you picked yourself stays. */
async function nameCases(r, x) {
  for (const stage of ['oll', 'pll']) {
    // two looks: the case is the one before both of them, not the second look
    const id = r.steps.map(s => 'whole' in s ? s.whole?.case : s.case).find(c => c?.[0] === stage)?.[1];
    if (!id || x.extra?.met?.[stage]) continue;
    const got = await put(`/api/met/${x.id}`, { stage, case: id, auto: true }).catch(() => null);
    if (got) x.extra = { ...x.extra, met: got.met };
  }
}

/** Your moves under one solve of the timer: typed, split into steps, and kept with the solve. `x`: the solve. `saved(text)` after each save. */
export function mountSolution(host, x, saved) {
  const had = x.extra?.solution || '';
  host.innerHTML = `<form class="solution"><label class="muted">Your moves, from white on top and green in front, with the rotations you made
      <textarea rows="3" spellcheck="false" autocomplete="off" maxlength="4000">${esc(had)}</textarea></label>
    <div class="row"><button class="primary sm" type="submit">Save and split</button><span class="muted">Ctrl + Enter</span></div><div class="bad" role="alert"></div></form><div class="mys-out"></div>`;
  const form = host.querySelector('form'), box = host.querySelector('textarea'), why = host.querySelector('[role=alert]'), out = host.querySelector('.mys-out');
  let asked = 0;
  const run = async keep => {
    const mine = ++asked, text = box.value.trim(); why.textContent = '';
    try {
      if (!text) { out.innerHTML = ''; if (!keep || !x.extra?.solution) return; }
      const r = text ? await post('/api/my-solve', { scramble: x.scramble, solution: text }) : null;      // what cannot be read is not kept
      if (keep) { await api(`/api/solve-list/solve/${x.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ solution: text }) });
        x.extra = { ...x.extra, solution: text }; if (!text) delete x.extra.solution; saved?.(text); }
      if (keep && r?.solved && r.steps && !r.roux) await nameCases(r, x);
      if (r && mine === asked && host.isConnected) show(r, out, x);
    } catch (e) { if (mine === asked) { out.innerHTML = ''; why.textContent = e.message; } }
  };
  form.onsubmit = e => { e.preventDefault(); return run(true); };
  form.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(true); } };
  if (had) return run(false);
}
