// The unfolded 2x2, as a picture and to fill in with the colours of a real cube.
import { esc } from './html.js';

const NAMES = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
const AT = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
const ORDER = ['U', 'F', 'R', 'B', 'L', 'D'];
const SIDE = { U: 'Top', F: 'Front', R: 'Right', B: 'Back', L: 'Left', D: 'Bottom' };

export function twoNet(faces, width = 230, now = '') {
  const s = 14, face = 2 * s + 3;
  return `<svg width="${width}" viewBox="0 0 ${4 * face - 3} ${3 * face - 3}" role="img" aria-label="Unfolded cube">${ORDER.flatMap(f => [...faces[f]].map((c, i) =>
    `<rect data-at="${f}${i}" x="${AT[f][0] * face + (i % 2) * s}" y="${AT[f][1] * face + (i >> 1) * s}" width="${s - .9}" height="${s - .9}" rx="1.6" class="ncell${now === f + i ? ' at' : ''}" fill="${c === '.' ? 'var(--raised)' : `var(--c-${c})`}"/>`)).join('')}</svg>`;
}

let draft = null;                                         // kept while the app is open
/** `done(faces)` gives back what is wrong, in words, or null. */
export function mountTwoCube(el, done) {
  const faces = draft || (draft = Object.fromEntries(ORDER.map(f => [f, [...'....']]))), all = ORDER.flatMap(f => [0, 1, 2, 3].map(i => f + i));
  const get = a => faces[a[0]][+a[1]], set = (a, c) => { faces[a[0]][+a[1]] = c; };
  let at = Math.max(0, all.findIndex(a => get(a) === '.')), say = '';
  const put = c => { set(all[at], c); say = ''; if (at < all.length - 1) at++; draw(); };
  const back = () => { if (get(all[at]) === '.' && at) at--; set(all[at], '.'); say = ''; draw(); };
  const draw = () => {
    const full = all.every(a => get(a) !== '.');
    el.innerHTML = `<p>Hold your cube any way you like and keep it there. Look straight at each side when you fill it in: <b>${SIDE[all[at][0]].toLowerCase()}</b> comes now. For the top, tip the cube towards you. For the bottom, tip it away.</p>
      <div class="twoown btap">${twoNet(faces, 300, all[at])}<div class="opal">${Object.entries(NAMES).map(([k, n]) => { const used = all.filter(a => get(a) === k).length; return `<button data-c="${k}"><i style="background:var(--c-${k})"></i>${n}<span class="muted${used > 4 ? ' bad' : ''}">${used} of 4</span></button>`; }).join('')}</div></div>
      ${say ? `<p class="ownsay" role="alert">${esc(say)}</p>` : ''}
      <p class="row"><button class="primary" data-solve ${full ? '' : 'disabled'}>Solve this cube</button><button data-back>Back one sticker</button><button class="ghost" data-clear>Clear all</button></p>
      <p class="muted">Keys: W, Y, G, B, R and O for the colours, Backspace to go back.</p>`;
    el.focus({ preventScroll: true });
  };
  el.onclick = async e => {
    const cell = e.target.closest('[data-at]'), b = e.target.closest('button');
    if (cell) { at = all.indexOf(cell.dataset.at); draw(); }
    else if (b?.dataset.c) put(b.dataset.c);
    else if (b && 'back' in b.dataset) back();
    else if (b && 'clear' in b.dataset) { draft = null; mountTwoCube(el, done); }
    else if (b && 'solve' in b.dataset) { b.disabled = true; say = await done(Object.fromEntries(ORDER.map(f => [f, faces[f].join('')]))) || ''; if (el.isConnected) draw(); }
  };
  el.tabIndex = -1;
  el.setAttribute?.('data-ownkeys', '');            // letters paint here
  el.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toUpperCase();
    if (NAMES[k]) { e.preventDefault(); put(k); } else if (e.key === 'Backspace') { e.preventDefault(); back(); }
  };
  draw();
}
