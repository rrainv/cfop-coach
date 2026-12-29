// Fewest moves: what the attempts, the finder and the practice show in the same way.
import { esc, post } from './core.js';
import { mountPlayer } from './cube3d.js';

export const undo = moves => moves.split(' ').filter(Boolean).reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
export const movesOf = n => `${n} move${n === 1 ? '' : 's'}`;
export const mono = t => `<code class="alg">${esc(t)}</code>`;
export const EO_SIDES = { FB: 'front and back', RL: 'right and left', UD: 'top and bottom' };
const side = inv => inv ? 'inverse' : 'normal';
export function startsHtml(r) {
  return `<h3>2x2x2 blocks</h3><div class="wide"><table class="table"><tr><th>Moves</th><th></th><th>Side</th><th>Corner</th></tr>${r.blocks.slice(0, 5).map(b => `<tr><td>${b.moves}</td><td>${mono(b.alg || 'there already')}</td><td class="muted">${side(b.inverse)}</td><td class="muted">${[...b.at].map(f => ({ U: 'top', D: 'bottom', F: 'front', B: 'back', R: 'right', L: 'left' }[f])).join(', ')}</td></tr>`).join('')}</table></div>
    <h3>All edges the right way (EO)</h3><div class="wide"><table class="table"><tr><th>Moves</th><th></th><th>Side</th><th>Without quarter turns of</th></tr>${[...r.starts].sort((a, b) => a.moves - b.moves).map(x => `<tr><td>${x.moves}</td><td>${mono(x.best[0].alg || 'good already')}</td><td class="muted">${side(x.inverse)}</td><td class="muted">${EO_SIDES[x.axis]}</td></tr>`).join('')}</table></div>`;
}
const STEP = { eo: x => `All edges good for ${EO_SIDES[x.what]}`, dr: x => `Domino for ${EO_SIDES[x.what]}`, htr: () => 'Half turns are enough', end: () => 'Solved', block: x => x.what, skeleton: x => x.what };
/** What else there was for one step of an attempt. */
function other(x) {
  const top = x.best[0]; if (!top) return '';
  const way = b => `${mono(b.alg)}${b.inverse ? ' on the inverse scramble' : ''}${x.goal === 'eo' ? `, for ${EO_SIDES[b.axis]}` : ''}`;
  if (top.moves >= x.used) return 'The app found nothing shorter.';
  const same = x.goal === 'eo' && top.axis !== x.what ? x.best.find(b => b.axis === x.what) : null;
  return `${movesOf(top.moves)}: ${way(top)}.${top.moves < top.alg.split(' ').length ? ' The rest cancels.' : ''}${same && same.moves < x.used ? ` For ${EO_SIDES[x.what]}, ${same.moves}: ${mono(same.alg)}${same.inverse ? ' on the inverse scramble' : ''}.` : ''}`;
}
/** Every step of an attempt with what else there was, and how short a solution the app still finds from there. `from` is what it finds
 * from the scramble, `on` says whether the page is still open. */
export async function lookBack(host, a, from, on) {
  const r = await post('/api/fmc/steps', { scramble: a.scramble, draft: a.draft, solution: a.solution });
  if (!on() || !r.rows.length) return;
  const named = (x, i) => r.own ? x.first === x.last ? `Line ${x.first + 1}` : `Lines ${x.first + 1} to ${x.last + 1}` : `Step ${i + 1}`;
  const how = r.own ? '' : `There was no draft to read, so the app cut your solution where something was finished.${r.inverse ? ' Its steps show on the inverse scramble, so they stand in brackets.' : ''}${r.turned ? ' Wide moves and turns of the cube are written as the turns they come to.' : ''} `;
  host.innerHTML = `<h2>Your steps</h2><p>${how}The last column is the shortest whole solution the app finds from there, and yours counts as well. Where the number goes up, a shorter way was lost.</p>
    <div class="wide"><table class="table fsteps"><tr><th>Step</th><th>Moves</th><th>A shorter way for this step</th><th>From here</th></tr>
    <tr><td>The scramble</td><td></td><td></td><td data-on="-1"></td></tr>${r.rows.map((x, i) => `<tr><td><b>${named(x, i)}</b><div>${mono(x.text)}</div><div class="muted">${esc(x.goal ? STEP[x.goal](x) : 'Nothing finished yet')}</div></td><td>${x.used}</td><td>${other(x)}</td><td data-on="${i}"><span class="muted">Looking</span></td></tr>`).join('')}</table></div>
    ${r.stopped === null ? '' : `<p class="muted">The app stopped at line ${r.stopped + 1}, because it could not read it or it goes past 80 moves.</p>`}<p data-most aria-live="polite"></p><div data-film></div><p class="muted">The app looks through EO, domino and half turns, and through insertions when six pieces or fewer are left. A person can find shorter ones, above all with blocks.</p>`;
  host.onclick = e => { const b = e.target.closest('[data-film-of]'); if (!b) return; const film = host.querySelector('[data-film]'); film.className = 'panel'; mountPlayer(film, { setup: `z2 ${a.scramble}`, alg: b.dataset.filmOf, size: 210 }); film.scrollIntoView({ block: 'nearest' }); };
  const found = [from], shorter = (x, y) => y && (!x || y.moves < x.moves) ? y : x;
  const show = () => {
    // what is found later was there earlier as well, and so was the solution you handed in
    const best = found.map((_, i) => found.slice(i).reduce(shorter, r.end && i <= r.end.from + 1 ? r.end : null));
    best.forEach((b, i) => { host.querySelector(`[data-on="${i - 1}"]`).innerHTML = b ? `${b.moves} <button class="sm" data-film-of="${esc(b.solution)}">Show</button>` : '<span class="muted">Not found</span>'; });
    return best;
  };
  show();
  for (const x of r.rows) {
    found.push(await post('/api/fmc/onward', { scramble: a.scramble, normal: x.normal, inverse: x.inverse }).catch(() => null)); if (!on()) return; show();
  }
  const best = show(), cost = r.rows.map((x, i) => best[i + 1] && best[i] ? best[i + 1].moves - best[i].moves : 0), most = Math.max(...cost), at = cost.indexOf(most);
  host.querySelector('[data-most]').textContent = most > 0 ? `The number goes up most at ${named(r.rows[at], at).toLowerCase()}, by ${movesOf(most)}.` : 'The number never goes up.';
}
const CHAIN = ['All edges the right way', 'Domino reduction', 'Down to half turns', 'The finish'];
/** The solution the app found step by step. `host` gets the cube that plays it. */
export function showChain(host, scramble, c) {
  host.innerHTML = `<h2>A solution in ${movesOf(c.moves)}</h2><p>The app found it step by step, the way the last lessons describe${c.inverse ? ', on the inverse scramble. Written for the normal side, the moves run backwards' : ''}. Where two steps meet, turns can cancel. It is not the shortest there is.</p>
    <div class="wide"><table class="table">${c.steps.map((s, i) => `<tr><td>${CHAIN[i]}</td><td>${s ? mono(c.inverse ? `(${s})` : s) : '<span class="muted">done already</span>'}</td><td class="muted">${s ? s.split(' ').length : 0}</td></tr>`).join('')}</table></div><div class="panel" data-chain></div>`;
  mountPlayer(host.querySelector('[data-chain]'), { setup: `z2 ${scramble}`, alg: c.solution, size: 210 });
}
/** The best insertions into the shortest unfinished lines of a draft. */
export async function insertionsHtml(scramble, draft) {
  const { lines } = await post('/api/fmc/draft', { scramble, draft });
  const open = lines.map((x, i) => ({ ...x, i })).filter(x => x.pieces && x.pieces <= 6).sort((a, b) => a.pieces - b.pieces || a.total - b.total).slice(0, 2);
  const parts = await Promise.all(open.map(async x => {
    const skeleton = `${x.normal} ${undo(x.inverse)}`.trim(), r = await post('/api/fmc/insertions', { scramble, skeleton });
    const top = `<p><b>Line ${x.i + 1}</b>, ${movesOf(r.skeleton ?? x.total)}. ${esc(r.left || '')}.</p>`;
    if (!r.found) return `${top}<p>${esc(r.why)}</p>`;
    return `${top}<ol class="fins">${r.found.slice(0, 3).map(f => `<li><b>${f.moves}</b><div>${f.steps.map(s => `<p>${s.before ? `After ${mono(s.before)} insert` : 'At the very start, insert'} ${mono(s.alg)}. ${s.cancelled ? `${s.cancelled} moves cancel.` : 'Nothing cancels.'}</p>`).join('')}<p>${mono(f.solution)} <button class="sm" data-play="${esc(f.solution)}">Show</button></p><div></div></div></li>`).join('')}</ol>`;
  }));
  return parts.join('');
}
/** Makes the Show buttons of insertionsHtml work. */
export const plays = (root, scramble) => { root.onclick = e => {
  const b = e.target.closest('[data-play]'); if (!b) return;
  mountPlayer(b.closest('p').nextElementSibling, { setup: `z2 ${scramble}`, alg: b.dataset.play, size: 200 }); b.remove();
}; };
