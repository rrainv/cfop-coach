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
