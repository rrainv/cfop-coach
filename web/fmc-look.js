// Two exercises in seeing for fewest moves: count what still keeps a cube from being a domino, and tell whether half turns are enough.
import { S, esc } from './core.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { movesOf } from './fmc-show.js';
import { judged } from './judged.js';

export const wayRows = best => best.map(b => `<div class="algrow"><div class="ralg"><span class="alg">${esc(b.alg)}</span><div class="muted same">${movesOf(b.moves)}</div></div><button class="sm" type="button" data-play="${esc(b.alg)}">Watch</button></div>`).join('');
const ASK = {
  see: { corners: 'Corners with white or yellow at the side', edges: 'Middle edges that are above or below the middle layer' },
  groups: { corners: 'Corners in the wrong group', edges: 'Edges of top and bottom in the wrong group', enough: 'Are half turns enough?' } };
const tally = { see: [], groups: [] };                        // since the app was opened: [right, seconds]
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/** What the exercise says when you have answered. */
export function verdict(t, given) {
  const ok = Object.keys(t.right).every(k => String(t.right[k]) === given[k]), r = t.right, first = t.best[0]?.moves;
  if (t.kind === 'see') return { ok, text: `${ok ? 'Right, it' : 'It'} is ${r.corners}c${r.edges}e. The shortest way to a domino has ${movesOf(first)}.` };
  const groups = !r.corners && !r.edges ? 'No corner and no edge is in the wrong group.' : `${many(r.corners, 'corner is', 'corners are')} in the wrong group, and ${many(r.edges, 'edge', 'edges')}.`;
  const end = r.enough === 'yes' ? 'Half turns are enough.' : `${r.corners || r.edges ? '' : 'Still, the corners are mixed inside their groups. '}Half turns are not enough yet. The shortest way there has ${movesOf(first)}.`;
  return { ok, text: `${ok ? 'Right. ' : ''}${groups} ${end}` };
}
export function look(el, t, net, next, about) {
  const given = {}, begun = performance.now(), keys = Object.keys(ASK[t.kind]);
  el.innerHTML = `<p>${about}</p><p class="alg">${esc(t.scramble)}</p><div class="ftwo"><div class="bnet" data-net>${netSvg(net, 330)}</div><div data-cube hidden></div></div><p class="muted">White on top, green in front.</p>
    ${keys.map(k => `<p>${ASK[t.kind][k]}</p><div class="seg wrapseg" role="group" aria-label="${ASK[t.kind][k]}">${t.options[k].map(v => `<button data-ask="${k}" data-v="${v}" aria-pressed="false">${v === 'yes' ? 'Yes' : v === 'no' ? 'No' : v}</button>`).join('')}</div>`).join('')}
    <div data-say aria-live="polite"></div><p class="row center"><button class="primary" data-check disabled>Check</button><button data-next>Next</button></p>`;
  const q = s => el.querySelector(s), asks = [...el.querySelectorAll('[data-ask]')]; let over = false, away = false;
  document.addEventListener('visibilitychange', () => { if (document.hidden) away = true; }, { signal: S.scope.signal });
  asks.forEach(b => { b.onclick = () => {
    if (over) return; given[b.dataset.ask] = b.dataset.v;
    asks.filter(x => x.dataset.ask === b.dataset.ask).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    q('[data-check]').disabled = keys.some(k => given[k] === undefined);
  }; });
  asks[0].focus({ preventScroll: true }); q('[data-next]').onclick = next;
  q('[data-check]').onclick = () => {
    if (over) return; over = true; const v = verdict(t, given), list = tally[t.kind]; judged(el, v.ok, false, true); list.push([v.ok, away ? null : (performance.now() - begun) / 1000]);
    asks.forEach(b => { b.disabled = true; });
    q('[data-net]').innerHTML = netSvg(net, 330, Object.fromEntries(t.marks.map(c => [c, { ring: 'to', text: '' }])));
    const right = list.filter(x => x[0]).length, times = list.map(x => x[1]).filter(x => x !== null), took = list[list.length - 1][1];
    q('[data-say]').innerHTML = `<p><b>${v.text}</b></p>${t.marks.length ? '<p class="muted">The rings show the pieces that count.</p>' : ''}<p class="muted">${took === null ? 'No time, because the app was in the background. ' : `${took.toFixed(1)} s. `}Since you opened the app: ${right} of ${list.length} right${times.length ? `, ${(times.reduce((n, x) => n + x, 0) / times.length).toFixed(1)} s on average` : ''}.</p>${wayRows(t.best)}`;
    q('[data-check]').remove(); q('[data-next]').classList.add('primary'); q('[data-next]').focus({ preventScroll: true });
  };
  q('[data-say]').onclick = e => { const b = e.target.closest('[data-play]'); if (!b) return; const c = q('[data-cube]'); c.hidden = false; mountPlayer(c, { setup: `z2 ${t.scramble}`, alg: b.dataset.play, size: 180 }).play(); c.scrollIntoView({ block: 'nearest' }); };
}
