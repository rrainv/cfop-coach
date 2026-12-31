// The parts of an example solve that come from the cube itself: where the pieces of a pair are, and how many moves a way takes.
import { apply, solved } from './cube3d.js';
import { esc } from './html.js';

/** Where the corner and the edge of a pair ('GO') are after `setup`, in words: [corner, edge]. */
export function whereIs(setup, pair) {
  const at = new Map();
  for (const [p, n, c] of apply(solved(), setup)) { const k = String(p); if (!at.has(k)) at.set(k, { p, n: {} }); at.get(k).n[c] = n; }
  const find = colours => [...at.values()].find(x => Object.keys(x.n).length === colours.length && [...colours].every(c => x.n[c]));
  const place = ([x, y, z]) => `${y > 0 ? 'on top' : 'in the slot'}, ${[z > 0 ? 'front' : z < 0 ? 'back' : '', x > 0 ? 'right' : x < 0 ? 'left' : ''].filter(Boolean).join(' ')}`;
  return [place(find('W' + pair).p), place(find(pair).p)];
}
const marks = alg => alg.split(' ').filter(Boolean);
export const movesOf = alg => marks(alg).filter(m => !'xyz'.includes(m[0])).length;
export const turnsOf = alg => marks(alg).filter(m => 'xyz'.includes(m[0])).length;
const cost = alg => { const m = movesOf(alg), t = turnsOf(alg); return `<b>${m} moves</b>${t ? ` <span>and ${t === 1 ? 'one cube turn' : `${t} cube turns`}</span>` : ''}`; };

export function whereHtml(s) {
  if (!s.solves || s.shows) return '';
  const turn = /^(?:[xyz]['2]? )*/.exec(s.alg)[0].trim(), [corner, edge] = whereIs(`${s.setup} ${turn}`.trim(), s.solves);     // as you see it once the cube is turned
  return `${turn ? '<p class="muted">After the turn of the cube:</p>' : ''}<dl class="pwhere"><div><dt>Corner</dt><dd>${corner}</dd></div><div><dt>Edge</dt><dd>${edge}</dd></div></dl>`;
}
/** The habit a step replaces, with the moves of both ways counted. */
export function habitHtml(g, i) {
  const h = g.steps[i].habit; if (!h) return '';
  if (!h.alg) return `<aside class="habit"><h3>The habit to avoid</h3><p>${esc(h.p)}</p></aside>`;
  const good = g.steps.slice(i, i + h.over).map(s => s.alg).join(' '), steps = h.over > 1 ? `<span class="muted">${h.over === 2 ? 'This step and the next one' : `This step and the next ${h.over - 1}`}</span>` : '';
  return `<aside class="habit"><h3>The habit to avoid</h3><p>${esc(h.p)}</p>
    <dl class="pwhere"><div><dt>This way</dt><dd>${cost(good)}</dd></div><div><dt>With the habit</dt><dd>${cost(h.alg)}</dd></div>${steps}</dl>
    <details data-habit="${i}"><summary>Play the habit</summary><div></div></details></aside>`;
}
