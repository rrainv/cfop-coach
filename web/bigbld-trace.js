// 4x4 and 5x5 blindfolded practice: the large marked net, the hold, and tracing one orbit letter by letter. The addresses
// are those of app/bigbld_api.py. The helpers at the top touch no page, so tests run them in Node.
import { api, post, esc, S } from './core.js';
import { store } from './store.js';
import { ORBIT } from './bigbld-data.js';
import { apply, solved } from './big3d.js';
import { showMemo } from './bld-suggest.js';
import { judged } from './judged.js';

export const SIZE = { fourbld: 4, fivebld: 5 };
export const NAME = { fourbld: '4x4 blindfolded', fivebld: '5x5 blindfolded' };
export const COLOUR = { W: 'white', Y: 'yellow', G: 'green', B: 'blue', R: 'red', O: 'orange' };

// ---------- no page ----------
const TURNS = ['', 'y', 'y2', "y'", 'x', 'x y', 'x y2', "x y'", 'x2', 'x2 y', 'x2 y2', "x2 y'", "x'", "x' y", "x' y2", "x' y'", 'z', 'z y', 'z y2', "z y'", "z'", "z' y", "z' y2", "z' y'"];
/** The turn of the whole cube to this hold from the way a scramble is done: white on top, green in front. */
export const turnTo = (top, front) => [...TURNS].sort((a, b) => a.split(' ').filter(Boolean).length - b.split(' ').filter(Boolean).length).find(t => { const s = apply(apply(solved(3), 'z2', 3), t, 3); return s[4] === top && s[22] === front; }) ?? '';
/** What the middle-edge parity alg does to the wings of a 5x5, on the position string: the two wings beside the middle
 *  edge of the buffer trade places with the two beside the middle edge of `last` (both are letters). */
export function edgeSwapWings(state, setup, last) {
  const { orbits } = setup, face = i => Math.floor(i / 25), beside = (i, j) => face(i) === face(j) && Math.abs(Math.floor(i % 25 / 5) - Math.floor(j % 25 / 5)) + Math.abs(i % 5 - j % 5) === 1;
  const mid = l => orbits.midge.places.find(p => p.letter === l).cells[5], a = mid(orbits.midge.places.find(p => p.speffz === orbits.midge.buffer).letter), b = mid(last), out = [...state];
  for (const side of [0, 1]) {
    const [p, q] = [a, b].map(m => orbits.wing.places.find(w => beside(w.cells[5][0], m[side])).cells[5]);
    p.forEach((i, k) => { [out[i], out[q[k]]] = [out[q[k]], out[i]]; });
  }
  return out.join('');
}
/** Every sticker of one orbit. */
export const orbitCells = (setup, orbit, n) => new Set(setup.orbits[orbit].places.flatMap(p => p.cells[n]));
/** Everything but one orbit (and the fixed centres of the 5x5) grey. */
export function onlyOrbit(state, setup, orbit, n) {
  const keep = orbitCells(setup, orbit, n), mid = n % 2 ? (n * n - 1) / 2 : -1;
  return [...state].map((c, i) => keep.has(i) || i % (n * n) === mid ? c : 'X').join('');
}
export const placeOf = (setup, orbit, letter) => setup.orbits[orbit].places.find(p => p.letter === letter);
export const bufferOf = (setup, orbit) => setup.orbits[orbit].places.find(p => p.speffz === setup.orbits[orbit].buffer);
/** Rings for the net: the buffer solid, the other places dashed, and on the lettered sticker of each their letter. */
export function ringsOf(setup, n, orbit, current = [], all = false) {
  const out = {}, put = (p, ring) => p?.cells[n].forEach((i, k) => { out[i] = { ring: ring || out[i]?.ring, text: k ? '' : p.letter }; });
  if (all) setup.orbits[orbit].places.forEach(p => { out[p.cells[n][0]] = { text: p.letter }; });
  current.forEach(l => put(placeOf(setup, orbit, l), 'to'));
  put(bufferOf(setup, orbit), 'on');
  return out;
}

// ---------- the net ----------
const SIDES = 'URFDLB', WORD = { U: 'Top', R: 'Right', F: 'Front', D: 'Bottom', L: 'Left', B: 'Back' };
const WIDE = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] }, NARROW = { U: [0, 0], F: [1, 0], L: [0, 1], R: [1, 1], B: [0, 2], D: [1, 2] };
function drawing(state, marks, at, cols, rows, head) {
  const n = Math.round(Math.sqrt(state.length / 6)), s = 10, w = n * s + 3, h = w + head;
  let body = '', over = '';
  [...SIDES].forEach((side, f) => {
    const [fx, fy] = at[side];
    if (head) body += `<text x="${fx * w}" y="${fy * h + 6}" style="font:600 6px var(--sans);fill:var(--muted)">${WORD[side]}</text>`;
    for (let k = 0; k < n * n; k++) {
      const i = f * n * n + k, x = fx * w + (k % n) * s, y = fy * h + head + Math.floor(k / n) * s, c = state[i], m = marks[i];
      body += `<rect class="ncell" x="${x}" y="${y}" width="${s - .8}" height="${s - .8}" rx="1.4" fill="${c === 'X' ? 'var(--tile-off)' : `var(--c-${c})`}"/>`;
      if (!m) continue;
      const ring = cls => `<rect class="nring ${cls}" x="${x + .4}" y="${y + .4}" width="${s - 1.6}" height="${s - 1.6}" rx="1.2"/>`;
      if (m.ring) over += ring('halo') + ring(m.ring);
      if (m.text) over += `<text class="nlet${'BR'.includes(c) ? ' light' : ''}" x="${x + s / 2 - .4}" y="${y + s / 2 + 1.5}">${esc(m.text)}</text>`;
    }
  });
  return `<svg viewBox="0 0 ${cols * w - 3} ${rows * h - 3}" role="img" aria-label="Unfolded cube">${body}${over}</svg>`;
}
let styled = false;
function style() {
  if (styled) return; styled = true;
  document.head.insertAdjacentHTML('beforeend', `<style>
.bbnet svg{display:block;width:100%;height:auto;margin:6px auto}.bbnet .wide svg{max-width:820px}.bbnet .narrow{display:none}
.bbnet .narrow svg{max-width:420px}@media(max-width:600px){.bbnet .wide{display:none}.bbnet .narrow{display:block}}
.bbp .seg{flex-wrap:wrap}.bbp [data-orbits]{margin:8px 0}.bbp .rclock{font-size:32px}.bbp p{margin-inline:auto}.bbp .rlines{max-width:620px}.bbp .rlines label{grid-template-columns:110px minmax(0,1fr)}
.bbp .bbsteps{display:grid;gap:4px;text-align:left;max-width:640px;margin:8px auto;padding:0;list-style:none}.bbp .bbsteps li b{display:inline-block;min-width:4.5em;font-family:var(--mono)}.bbp .bbsteps .alg{overflow-wrap:anywhere}
.bbp .bbholds{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:8px 0}.bbp .bbholds button{min-width:5.2em}.bbp .bbholds .on{outline:2px solid var(--fg)}
@media(max-width:600px){.bbp .rlines label{grid-template-columns:minmax(0,1fr)}}
</style>`);
}
/** All six sides, large. On a narrow screen they stand in two columns, so a sticker stays big enough to read. */
export function netHtml(state, marks = {}) {
  style();
  return `<div class="bbnet"><div class="wide">${drawing(state, marks, WIDE, 4, 3, 0)}</div><div class="narrow">${drawing(state, marks, NARROW, 2, 3, 9)}</div></div>`;
}

// ---------- shared by the exercises ----------
/** Is `el` still the exercise that asked? */
export function alive(el) {
  const token = el.dataset.run = String(Math.random()), gen = S.gen;
  return () => gen === S.gen && el.isConnected && el.dataset.run === token;
}
export const fail = (el, e, again) => { el.innerHTML = `<p class="bad center">${esc(e.message)}</p><p class="center"><button>Try again</button></p>`; el.querySelector('button').onclick = again; };
export const holdOf = (event) => (event === 'fourbld' ? store.getItem('bbTurn') || '' : '');
export const setHold = turn => store.setItem('bbTurn', turn);
/** The scramble and what to do with the cube afterwards. */
export function scrambleHtml(event, setup, scramble, turn = '') {
  const colours = `${COLOUR[setup.top]} on top and ${COLOUR[setup.front]} in front`, move = [turnTo(setup.top, setup.front), turn].filter(Boolean).join(' ');
  const then = event === 'fivebld' ? `Then turn the cube until the middle pieces show ${colours}.`
    : `Turns of the whole cube at the end are part of the scramble.${move ? ` Then turn it as a whole: <span class="alg">${esc(move)}</span>.` : ''}`;
  return `<div class="scr alg">${esc(scramble)}</div><p class="muted">Scramble with white on top and green in front. ${then} Or work from the picture.</p>`;
}
/** A new scramble with its memo. `want`: a test on the memo, for exercises that can not use every scramble. */
export async function deal(event, turn = '', want = null) {
  for (let i = 0; ; i++) {
    const { scramble } = await api(`/api/${event}/scramble`);
    const memo = await api(`/api/${event}/memo?${new URLSearchParams({ scramble, turn })}`);
    if (!want || want(memo) || i >= 30) return { scramble, memo };
  }
}
export const orbitSeg = (event, value, setup) => `<div class="seg" data-orbits>${setup.order[SIZE[event]].map(o => `<button data-v="${o}" class="${o === value ? 'on' : ''}">${ORBIT[o][1]}</button>`).join('')}</div>`;
export const savedOrbit = (event, setup) => { const o = store.getItem(`bbOrbit${event}`), order = setup.order[SIZE[event]]; return order.includes(o) ? o : order[0]; };
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

// ---------- trace one orbit ----------
/** `el` gets the exercise: every letter is checked as it is typed. As a round of a lesson (`lesson`) the orbit is the
 *  one given, the scramble has work for it, and "Next" appears at the end. */
export async function mountTrace(el, { event, setup, orbit: fixed, lesson = false }) {
  const live = alive(el), n = SIZE[event], orbit = fixed || savedOrbit(event, setup), turn = holdOf(event), again = () => mountTrace(el, { event, setup, orbit: fixed, lesson });
  const seg = lesson ? '' : orbitSeg(event, orbit, setup);
  el.innerHTML = `<div class="center">${seg}<p class="muted">Preparing a scramble…</p></div>`;
  const pickOrbit = () => { if (!lesson) el.querySelector('[data-orbits]').onclick = e => { const v = e.target.dataset.v; if (v && v !== orbit) { store.setItem(`bbOrbit${event}`, v); again(); } }; };
  pickOrbit();
  let scramble, memo;
  try { ({ scramble, memo } = await deal(event, turn, lesson ? m => m.orbits[orbit].letters.length > 3 : null)); } catch (e) { if (live()) fail(el, e, again); return; }
  if (!live()) return;
  const midge = n === 5 ? memo.orbits.midge.letters : null, odd = n === 5 && orbit === 'wing' && memo.parity.midge && midge.length > 0;
  const state = odd ? edgeSwapWings(memo.state, setup, midge.at(-1)) : memo.state;
  const centres = orbit === 'x' || orbit === 't', things = ORBIT[orbit][1].toLowerCase(), buffer = bufferOf(setup, orbit).letter;
  let letters = [], last = null, busy = false, over = false, show = [], told = false;
  el.innerHTML = `<div class="center">${seg}${scrambleHtml(event, setup, scramble, turn)}
    ${odd ? `<p>The middle edges are odd, so the wings are traced as they are after the parity alg. The picture already shows that: the wings beside the buffer edge and beside ${esc(midge.at(-1))} have traded places.</p>` : ''}
    <div data-net></div><p><label class="muted"><input type="checkbox" data-lab> Letters on every ${ORBIT[orbit][0]}</label> <label class="muted"><input type="checkbox" data-grey> Grey out the other pieces</label></p></div>
    <div class="panel center"><div class="memo" data-memo></div><p data-say aria-live="polite"></p>
      <div class="row center"><input class="bletter" maxlength="1" autocomplete="off" aria-label="Next letter"><button data-why>Show me</button><button data-back>Undo letter</button><button data-new>New scramble</button></div>${lesson ? '<p class="row center" data-after hidden><button class="primary" data-next>Next</button></p>' : ''}</div>`;
  pickOrbit();
  const q = s => el.querySelector(s), input = q('.bletter'), lab = q('[data-lab]'), grey = q('[data-grey]');
  lab.checked = store.getItem('bbLabels') !== '0'; grey.checked = store.getItem('bbGrey') !== '0';
  const paint = () => {
    const at = show.length ? show : [letters.at(-1)].filter(Boolean);
    q('[data-net]').innerHTML = netHtml(grey.checked ? onlyOrbit(state, setup, orbit, n) : state, ringsOf(setup, n, orbit, at, lab.checked));
  };
  const say = (text, tone = 'muted') => { q('[data-say]').className = tone; q('[data-say]').textContent = text; };
  const ask = typed => post(`/api/${event}/trace`, { scramble, turn, orbit, letters: typed, ...(midge ? { midge: midge.join('') } : {}) });
  const tell = (r, note = '', tone = 'muted') => {
    show = []; paint();
    showMemo(q('[data-memo]'), letters.join(''), { back: () => input.hidden || input.focus({ preventScroll: true }) });
    over = r.state === 'done' && !r.odd;
    input.hidden = q('[data-why]').hidden = over;
    q('[data-back]').hidden = !letters.length;
    if (over && !told) { told = true; judged(el, true); if (lesson) q('[data-after]').hidden = false; }
    const look = letters.at(-1) || buffer;
    let next;
    if (over) next = `All ${things} are done: ${letters.length} letters.${r.turned.length ? ` Still turned in their own place: ${list(r.turned)}. Those are flips or twists.` : ''}`;
    else if (r.state === 'done') next = 'All are home, but the number of letters is odd. Add one letter of a piece with the same colour as your buffer, so that the two trade places.';
    else if (r.state === 'new cycle') next = `The cycle is over${letters.length ? '' : ' before it begins: the buffer is already right'}. Start a new one on a piece that is still wrong.`;
    else next = centres ? `Look at the colour at ${look}. Send it to a wrong place of that colour.` : `Look at the piece at ${look}. Where does its lettered sticker belong?`;
    say(note ? `${note} ${next}` : next, over ? 'good' : tone);
  };
  const add = async ch => {
    if (busy || !last || over || !/^[A-Z]$/.test(ch)) return;
    busy = true;
    try {
      const r = await ask([...letters, ch].join(''));
      if (!live()) return;
      if (r.wrong !== null) { judged(el, false); return tell(last, `Not ${ch}.`, 'bad'); }
      const others = last.next.filter(x => x !== ch);
      const note = centres && last.next.includes(ch) && others.length ? `Right. ${list(others)} would have been right too.` : 'Right.';
      letters.push(ch); last = r; tell(r, note);
    } catch (e) { if (live()) say(e.message, 'bad'); } finally { busy = false; }
  };
  const undo = async () => {
    if (busy || !letters.length) return; busy = true;
    try { const r = await ask(letters.slice(0, -1).join('')); if (live()) { letters.pop(); last = r; tell(r); input.focus({ preventScroll: true }); } } catch (e) { if (live()) say(e.message, 'bad'); } finally { busy = false; }
  };
  input.oninput = () => { const ch = input.value.toUpperCase(); input.value = ''; add(ch); };
  input.onkeydown = e => { if (e.key === 'Backspace') { e.preventDefault(); undo(); } };
  lab.onchange = () => { store.setItem('bbLabels', lab.checked ? '1' : '0'); lab.blur(); paint(); };
  grey.onchange = () => { store.setItem('bbGrey', grey.checked ? '1' : '0'); grey.blur(); paint(); };
  q('[data-why]').onclick = () => {
    if (!last || over) return;
    show = last.next; paint(); judged(el, false, true);
    say(last.next.length ? `Right now: ${list(last.next)}. They have a dashed ring.` : 'Any place with the colour of your buffer will do.');
    input.focus({ preventScroll: true });
  };
  q('[data-back]').onclick = undo; q('[data-new]').onclick = again;
  paint();
  try { const r = await ask(''); if (!live()) return; last = r; tell(r); if (!over) input.focus({ preventScroll: true }); } catch (e) { if (live()) say(e.message, 'bad'); }
}
