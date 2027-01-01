// Entering the stickers of a real cube, one side at a time: pick a colour and it goes to the marked place.
import { esc } from './html.js';

const NAMES = { Y: 'Yellow', W: 'White', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
// the order you enter them in, and how to hold the cube for each; read left to right, row by row, as you look straight at the side
const SIDES = [
  ['F', 'G', 'Hold yellow on top. Look at the green side.'],
  ['R', 'O', 'Yellow stays on top. Turn the cube to the orange side.'],
  ['B', 'B', 'Yellow stays on top. Turn on to the blue side.'],
  ['L', 'R', 'Yellow stays on top. Turn on to the red side.'],
  ['U', 'Y', 'Go back to the green side, then tip the cube so that you look at yellow. Green is now at the bottom.'],
  ['D', 'W', 'Go back to the green side with yellow on top, then tip the cube the other way, so that you look at white. Green is now at the top.'],
];
const PLACE = { U: [2, 1], L: [1, 2], F: [2, 2], R: [3, 2], B: [4, 2], D: [2, 3] };
let draft = null;                                         // kept while the app is open, so leaving the page loses nothing

export function mountOwnCube(el, done) {
  const faces = draft || (draft = Object.fromEntries(SIDES.map(([f, c]) => [f, [...'.........'].map((_, i) => i === 4 ? c : '')])));
  const all = SIDES.flatMap(([f]) => [0, 1, 2, 3, 5, 6, 7, 8].map(i => [f, i]));
  let at = Math.max(0, all.findIndex(([f, i]) => !faces[f][i])), marks = [], say = '';
  const full = () => all.every(([f, i]) => faces[f][i]);
  const put = c => { const [f, i] = all[at]; faces[f][i] = c; marks = []; say = ''; if (at < all.length - 1) at++; draw(); };
  async function check() {
    const r = await done(Object.fromEntries(Object.entries(faces).map(([f, v]) => [f, v.join('')])));
    if (r?.problem && el.isConnected) { say = r.problem; marks = r.marks; const first = all.findIndex(([f, i]) => marks.includes(f + i)); if (first >= 0) at = first; draw(); }
    else if (!r?.problem) draft = null;
  }
  function draw() {
    const [face, cell] = all[at], [, centre, hold] = SIDES.find(s => s[0] === face), n = SIDES.findIndex(s => s[0] === face) + 1;
    el.innerHTML = `<p><b>Side ${n} of 6, with ${NAMES[centre].toLowerCase()} in the middle.</b> <span>${esc(hold)} Go row by row, from left to right.</span></p>
      <div class="own"><div class="ownnet">${SIDES.map(([f, c]) => `<div class="oface${f === face ? ' now' : ''}" style="grid-column:${PLACE[f][0]};grid-row:${PLACE[f][1]}" aria-label="${NAMES[c]} side">${faces[f].map((v, i) =>
        `<button data-f="${f}" data-i="${i}" ${i === 4 ? 'disabled' : ''} class="${f === face && i === cell ? 'at' : ''}${marks.includes(f + i) ? ' wrong' : ''}" style="${v ? `background:var(--c-${v})` : ''}" aria-label="${v ? NAMES[v] : 'Empty'}"></button>`).join('')}</div>`).join('')}</div>
      <div class="opal">${Object.entries(NAMES).map(([k, name]) => { const used = Object.values(faces).flat().filter(x => x === k).length; return `<button data-c="${k}"><i style="background:var(--c-${k})"></i>${name}<span class="muted${used > 9 ? ' bad' : ''}">${used} of 9</span></button>`; }).join('')}</div></div>
      ${say ? `<p class="ownsay" role="alert">${esc(say)}</p>` : ''}
      <p class="row"><button class="primary" data-go ${full() ? '' : 'disabled'}>Solve this cube</button><button data-undo>Back one sticker</button><button class="ghost" data-clear>Clear all</button></p>
      <p class="muted">Keys: Y, W, G, B, R and O for the colours, Backspace to go back. This is for cubes with the usual colours: white opposite yellow, blue opposite green, orange opposite red.</p>`;
    el.focus({ preventScroll: true });                    // the keys go on working after a click
  }
  const back = () => { if (all[at] && faces[all[at][0]][all[at][1]] && at === all.length - 1) faces[all[at][0]][all[at][1]] = ''; else if (at) { at--; faces[all[at][0]][all[at][1]] = ''; } marks = []; say = ''; draw(); };
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) put(b.dataset.c);
    else if (b.dataset.f) { at = all.findIndex(([f, i]) => f === b.dataset.f && i === +b.dataset.i); draw(); }
    else if ('undo' in b.dataset) back();
    else if ('clear' in b.dataset) { draft = null; mountOwnCube(el, done); }
    else if ('go' in b.dataset) check();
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
