// The Megaminx case finder: tap what is grey, or give the colours around the top.
import { esc, S } from './core.js';
import { store } from './store.js';
import { say } from './schemes.js';
import { COLOURS, NAMES, megaTop, solved } from './mega3d.js';
import { BARS, RING, TOP, greyFits, homeFits, isEdge } from './mega-rules.js';
import { MG, algHtml, holdWords, picOf } from './mega-data.js';
import { openMega } from './mega-lib.js';
import { switchTab } from './app.js';

const MODES = [['grey', 'The top is not all grey'], ['home', 'The top is grey']], drafts = {};         // kept while the app is open
export async function renderFinder(el) {
  const gen = S.gen, mode = store.getItem('megaFind') === 'home' ? 'home' : 'grey';
  await MG.load(); if (gen !== S.gen) return;
  el.innerHTML = `<div class="seg twomodes">${MODES.map(([m, l]) => `<button data-mode="${m}" class="${m === mode ? 'on' : ''}">${say('mega', l)}</button>`).join('')}</div><p class="muted">This finds cases of the last layer only. For a pair below the top, see <button class="sm" data-pairs>the pairs in the library</button></p><div class="bigfind"><div data-in></div><div data-out aria-live="polite"></div></div>`;
  el.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { store.setItem('megaFind', b.dataset.mode); renderFinder(el); }; });
  el.querySelector('[data-pairs]').onclick = () => switchTab('mega', 'library:pair');
  (mode === 'grey' ? grey : home)(el.querySelector('[data-in]'), el.querySelector('[data-out]'));
}
const turnWords = turns => turns.includes('') ? 'You hold it as in the picture.' : `Turn the top first: ${turns.map(esc).join(' or ')}.`;
const show = (out, found, words) => {
  out.innerHTML = found.length ? found.map(([c, x, edge]) => { const a = MG.active(c);
    return `<div class="panel along named">${picOf(c, 110)}<div><b>${esc(c.name)}</b><p class="muted">${edge ? holdWords(x, edge) : turnWords(x)}</p><p>${algHtml(a)}</p>${a.last ? `<p class="muted">Then ${esc(a.last)}</p>` : ''}</div><button data-case="${c.id}">Open the case</button></div>`; }).join('') : `<p class="muted">${words}</p>`;
  out.querySelectorAll('[data-case]').forEach(b => { b.onclick = () => openMega(b.dataset.case); });
};
/** The top as a picture whose stickers can be tapped or reached with the Tab key. */
function board(el, state, tap, name) {
  el.innerHTML = megaTop(state, { size: 260 });
  const svg = el.querySelector('svg'); svg.removeAttribute('aria-hidden'); svg.classList.add('tapboard');
  svg.querySelectorAll('[data-at]').forEach(p => { const i = +p.dataset.at, words = name(i); if (!words) return; p.setAttribute('role', 'button'); p.setAttribute('tabindex', '0'); p.setAttribute('aria-label', words); });
  const go = e => { const p = e.target.closest('[role=button]'); if (!p) return false; const i = +p.dataset.at; tap(i); el.querySelector(`[data-at="${i}"]`)?.focus({ preventScroll: true }); return true; };
  svg.onclick = go; svg.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && go(e)) e.preventDefault(); };
}
const place = i => TOP.includes(i) ? `${isEdge(i) ? 'edge' : 'corner'} on top, ${i}` : `${isEdge(i) ? 'edge' : 'corner'} on a side, ${i}`;

function grey(el, out) {
  const on = drafts.grey ||= new Set();
  el.innerHTML = `<p>${say('mega', 'Look at the top from above and tap everything that is grey.')} The narrow ones are the sides, with the front at the bottom. The edges alone name the first step. With the corners and the sides too, you also get the one alg that does edges and corners together.</p><div data-board></div><p><button class="sm" data-clear>Start again</button></p>`;
  const draw = () => {
    board(el.querySelector('[data-board]'), solved().map((c, i) => i === 0 || on.has(i) ? 'U' : 'X'), i => { on.has(i) ? on.delete(i) : on.add(i); draw(); }, i => i && `${place(i)}${on.has(i) ? `, ${NAMES.U}` : ''}`);
    if (!on.size) { out.innerHTML = ''; return; }
    const edges = TOP.filter(i => isEdge(i) && on.has(i)).length;
    if (TOP.every(i => on.has(i))) out.innerHTML = say('mega', '<p>The top is grey already. Go on with the edges home.</p>');
    else if (edges === 2 || edges === 4) out.innerHTML = say('mega', '<p class="muted">One, three or five edges are grey. Check the top again.</p>');
    else show(out, greyFits(MG.cases, on), say('mega', 'No case looks like this yet. For the edges tap what is grey on top. When all five are, add the corners, and the grey on the sides.'));
  };
  el.querySelector('[data-clear]').onclick = () => { on.clear(); draw(); }; draw();
}

function home(el, out) {
  const row = drafts.home ||= {}; let at = drafts.at ?? -1; const order = [...BARS.filter(isEdge), ...BARS.filter(i => !isEdge(i))];
  el.innerHTML = `<p>Tap a sticker on a side, then its colour. Start with the five edges. When they are home already, the corners decide. Otherwise the edges alone name the first step, and with the corners too you also get the one alg that does both.</p><div data-board></div>
    <div class="row">${RING.map(f => `<button class="tcell" data-c="${f}" aria-label="${NAMES[f]}" title="${NAMES[f]}" style="background:${COLOURS[f]}"></button>`).join('')}<button class="sm" data-clear>Start again</button></div>`;
  const draw = () => {
    if (at < 0 || row[at]) at = order.find(i => !row[i]) ?? at;
    drafts.at = at;
    board(el.querySelector('[data-board]'), solved().map((c, i) => i < 11 ? 'U' : row[i] || 'X'), i => { delete row[i]; at = i; draw(); }, i => BARS.includes(i) && `${place(i)}${row[i] ? `, ${NAMES[row[i]]}` : ''}`);
    const mark = el.querySelector(`[data-at="${at}"]`), ring = mark.cloneNode();      // on top of its neighbours, and out of the way of a tap
    ring.classList.add('ring'); ['data-at', 'role', 'tabindex', 'aria-label'].forEach(a => ring.removeAttribute(a)); mark.parentNode.append(ring);
    const n = BARS.filter(i => isEdge(i) && row[i]).length;
    if (n < 5) { out.innerHTML = '<p class="muted">Give the five edges first.</p>'; return; }
    const found = homeFits(MG.cases, row);
    const open = found.length > 1 && found[0][0].set === 'cp';
    show(out, open ? [] : found, open ? 'The edges are home. Now give the corners until one case is left.' : 'No case looks like this. It may be solved up to a turn of the top. Otherwise check the colours.');
    if (found.clash) out.insertAdjacentHTML('beforeend', '<p class="muted">No one alg fits these corners. Check their colours.</p>');
  };
  el.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => { row[at] = b.dataset.c; draw(); }; });
  el.querySelector('[data-clear]').onclick = () => { Object.keys(row).forEach(k => delete row[k]); at = -1; draw(); }; draw();
}
