// My solve, step by step: type the scramble and the moves of one solve and see where the turns go. Nothing is stored.
import { $, esc, post, S, toast } from './core.js';
import { switchTab } from './app.js';
import { openCase } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { copyText } from './browse.js';
import { store } from './store.js';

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
  if (r.solved && r.cfop) for (const s of r.steps)
    lines.push(`${s.name}: ${s.skip ? 'skip' : `${s.moves.join(' ')} (${many(s.turns, 'turn')}${s.rotations ? `, ${many(s.rotations, 'rotation')}` : ''})`}`);
  if (r.remarks?.length) lines.push('', ...r.remarks.map(x => x.text));
  return lines.join('\n');
}

function result(r) {
  const sum = `<b>${many(r.turns, 'turn')}</b> and ${many(r.rotations, 'rotation')}`;
  if (!r.solved) return `<div class="panel"><p class="bad">These moves do not solve the cube.</p><p>${esc(r.left)}</p><p class="muted">${sum}.</p></div>`;
  if (!r.cfop) return `<div class="panel"><p>This solve does not go cross, pairs, last layer, so it is not split into steps.</p><p>${sum}. ${METRIC}</p>
    <button class="sm" data-do-copy>Copy as text</button></div>`;
  return `<p>${sum}, ${esc(r.colour)} cross. <span class="muted">${METRIC}</span></p>
    ${r.remarks.length ? `<ul class="mys-remarks">${r.remarks.map((x, i) => `<li><span>${esc(x.text)}</span><button class="sm" data-go="${i}">${x.go === 'cross' ? 'Practise the cross' : x.go === 'finder' ? 'Open the F2L page' : 'Practise the case'}</button></li>`).join('')}</ul>` : ''}
    <div class="panel mys-player"><div id="mys-play"></div></div>
    <div class="tablebox"><table class="table mys-table"><tr><th>Step</th><th>Your moves</th><th>Turns</th><th>Rotations</th><th>Beside it</th></tr>
    ${r.steps.map((s, i) => `<tr data-row="${i}"><td><b>${esc(s.name)}</b><div class="row">${s.skip ? '' : `<button class="sm" data-show="${i}">Show</button>`}${opens(s, i)}</div></td>
      <td class="alg">${s.skip ? '<span class="muted">skip</span>' : esc(s.moves.join(' '))}</td><td>${s.turns}</td><td>${s.rotations}</td><td>${beside(s)}</td></tr>`).join('')}
    </table></div><div class="row"><button class="sm" data-do-copy>Copy as text</button></div>`;
}

function show(r) {
  const box = $('#mys-out');
  box.innerHTML = result(r);
  let player = null;
  if (r.solved && r.cfop) {
    const host = $('#mys-play');
    player = mountPlayer(host, { setup: `z2 ${r.scramble}`, alg: r.moves.join(' '), size: 200 });      // the scramble is made white up
    const chips = host.querySelectorAll('[data-at]');                  // a line in front of the first move of each step
    r.steps.forEach(s => { const b = chips[s.from]; if (b && !s.skip && s.from) { b.classList.add('mys-first'); b.title = s.name; } });
  }
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.doCopy !== undefined) { copyText(asText(r), b); toast('Copied'); }
    else if (d.show !== undefined) {
      const s = r.steps[+d.show], host = $('#mys-play');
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
    <p class="muted">One solve, step by step. Type or paste the scramble and the moves you made: cross on any colour, pairs, then the last layer. Rotations, wide and slice moves are fine, and anything after // is ignored.</p>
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
      if (mine === asked && gen === S.gen) show(r);
    } catch (e) { if (mine === asked && gen === S.gen) { $('#mys-out').innerHTML = ''; $('#mys-msg').textContent = e.message; } }
  };
  from.oninput = () => { typed.scramble = from.value; };
  moves.oninput = () => { typed.solution = moves.value; };
  form.onsubmit = e => { e.preventDefault(); return run(); };
  form.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } };
  if (typed.scramble && typed.solution) return run();
}
