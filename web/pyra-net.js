// Fill in the colours of a real Pyraminx, one side at a time, the way you see it.
import { esc } from './html.js';
import { pyraNet, sideView, SIDES } from './pyra3d.js';

const NAMES = { G: 'Green', R: 'Red', B: 'Blue', Y: 'Yellow' };
const HOLD = { F: ['front', 'Look straight at the side that faces you.'], L: ['left', 'Turn the puzzle a little until the left side faces you. The top corner stays up.'], R: ['right', 'Turn it until the right side faces you. The top corner stays up.'],
  D: ['bottom', 'With the front facing you, tip the top away from you until you see the bottom. The edge that was in front is now up.'] };
const ORDER = SIDES.flatMap(f => (f === 'D' ? [8, 7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7, 8]).map(i => f + i));
let draft = null;                                         // kept while the app is open
/** `done(faces)` gives back what is wrong, in words, or null. */
export function mountPyraNet(el, done) {
  const faces = draft || (draft = Object.fromEntries(SIDES.map(f => [f, [...'.........']]))), get = a => faces[a[0]][+a[1]], set = (a, c) => { faces[a[0]][+a[1]] = c; };
  let at = Math.max(0, ORDER.findIndex(a => get(a) === '.')), say = '';
  const put = c => { set(ORDER[at], c); say = ''; if (at < ORDER.length - 1) at++; draw(); };
  const back = () => { if (get(ORDER[at]) === '.' && at) at--; set(ORDER[at], '.'); say = ''; draw(); };
  const draw = () => {
    const now = ORDER[at], [name, hold] = HOLD[now[0]];
    el.innerHTML = `<p>Hold your Pyraminx with one side flat at the bottom. Now the <b>${name}</b> side. ${hold}</p>
      <div class="twoown btap"><div class="oneside"><span class="muted">${name[0].toUpperCase()}${name.slice(1)}, as you see it</span>${sideView(faces, now[0], 190, now)}</div>
        <div class="opal">${Object.entries(NAMES).map(([k, n]) => { const used = ORDER.filter(a => get(a) === k).length; return `<button data-c="${k}"><i style="background:var(--c-${k})"></i>${n}<span class="muted${used > 9 ? ' bad' : ''}">${used} of 9</span></button>`; }).join('')}</div>
        <div class="oneside"><span class="muted">All four sides, folded out from the front</span>${pyraNet(faces, 220, now)}</div></div>
      ${say ? `<p class="ownsay" role="alert">${esc(say)}</p>` : ''}
      <p class="row"><button class="primary" data-solve ${ORDER.every(a => get(a) !== '.') ? '' : 'disabled'}>Solve it</button><button data-back>Back one sticker</button><button class="ghost" data-clear>Clear all</button></p>
      <p class="muted">Keys: G, R, B and Y for the colours, Backspace to go back. Tap any sticker to change it.</p>`;
    el.focus({ preventScroll: true });
  };
  el.onclick = async e => {
    const cell = e.target.closest('[data-at]'), b = e.target.closest('button');
    if (cell) { at = ORDER.indexOf(cell.dataset.at); draw(); }
    else if (b?.dataset.c) put(b.dataset.c);
    else if (b && 'back' in b.dataset) back();
    else if (b && 'clear' in b.dataset) { draft = null; mountPyraNet(el, done); }
    else if (b && 'solve' in b.dataset) { b.disabled = true; say = await done(Object.fromEntries(SIDES.map(f => [f, faces[f].join('')]))) || ''; if (el.isConnected) draw(); }
  };
  el.tabIndex = -1;
  el.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toUpperCase();
    if (NAMES[k]) { e.preventDefault(); put(k); } else if (e.key === 'Backspace') { e.preventDefault(); back(); }
  };
  draw();
}
