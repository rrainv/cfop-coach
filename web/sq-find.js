// The Square-1 case finder: choose what each layer looks like, or give the colours of the edges.
import { esc, S } from './core.js';
import { store } from './store.js';
import { dressed } from './schemes.js';
import { COLOURS, solved, sqLayers } from './sq3d.js';
import { AROUND, edgeFits, wayWith } from './sq-rules.js';
import { startOf } from './events.js';
import { SQ, SETS, algHtml, layerPic, picOf } from './sq-data.js';
import { openSq } from './sq-lib.js';

const STEPS = SETS.filter(s => !['par', 'ori', 'layer'].includes(s[0])), drafts = {}, NAMES = { F: 'red', R: 'green', B: 'orange', L: 'blue' };          // drafts are kept while the app is open
const ASK = dressed('sq', { cs: 'Choose the shape of each layer. Turned another way it is still the same shape, but a mirror image is another one.', co: 'How do the corners lie that belong in the other layer? In the picture of the top they are white, in the picture of the bottom yellow.',
  eo: 'The corners are done. How do the edges lie that belong in the other layer?', cp: 'Look at the sides of each layer. Do the two corners at the ends of a side match? With Adj this is so on one side, with Opp on none.' });
export async function renderFinder(el, open) {
  if (STEPS.some(s => s[0] === open)) store.setItem('sqFind', open);
  const gen = S.gen, want = store.getItem('sqFind'), set = STEPS.some(s => s[0] === want) ? want : 'cs';
  await SQ.load(); if (gen !== S.gen) return;
  el.innerHTML = `<div class="seg wrapseg twomodes">${STEPS.map(([s, l]) => `<button data-mode="${s}" class="${s === set ? 'on' : ''}">${l}</button>`).join('')}</div><div data-body></div>`;
  el.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { store.setItem('sqFind', b.dataset.mode); renderFinder(el); }; });
  (set === 'ep' ? edges : kinds)(el.querySelector('[data-body]'), set);
}
const show = (out, c, words) => {
  const a = SQ.active(c);
  out.innerHTML = `<div class="panel along named">${picOf(c, 130)}<div><b>${esc(c.name)}</b><p class="muted">${words}</p><p>${algHtml(a)}</p></div><button data-case="${c.id}">Open the case</button></div>`;
  out.querySelector('[data-case]').onclick = () => openSq(c.id);
};

/** Pictures to choose from. The bottom offers only what can go with the chosen top. */
function kinds(el, set) {
  const mine = SQ.cases.filter(c => c.set === set), d = drafts[set] ||= { top: '', bottom: '' }, size = set === 'cs' ? 72 : 96;
  el.innerHTML = `<p>${ASK[set]}</p><div data-out aria-live="polite"></div><div class="sqpick"><section><h2>Top <span class="muted">from above, the front at the bottom of the picture</span></h2><div class="sqkinds" data-at="top"></div></section>
    <section><h2>Bottom <span class="muted">from below, the front at the top of the picture</span></h2><div class="sqkinds" data-at="bottom"></div></section></div>`;
  const other = { top: 'bottom', bottom: 'top' }, out = el.querySelector('[data-out]');
  const goes = (at, name) => !d[other[at]] || mine.some(c => c[at] === name && c[other[at]] === d[other[at]]) || name === d[other[at]] && ['Square', 'Solved'].includes(name);
  const draw = () => {
    for (const at of ['top', 'bottom']) {
      const host = el.querySelector(`[data-at="${at}"]`), names = [...new Set(mine.map(c => c[at]))];
      host.innerHTML = names.map(n => `<button data-kind="${esc(n)}" class="${d[at] === n ? 'on' : ''}" aria-pressed="${d[at] === n}" ${goes(at, n) ? '' : 'disabled'}>${layerPic(mine.find(c => c[at] === n), at, size)}<span>${esc(n)}</span></button>`).join('');
      host.onclick = e => { const b = e.target.closest('[data-kind]'); if (!b) return; d[at] = d[at] === b.dataset.kind ? '' : b.dataset.kind; draw(); [...el.querySelectorAll(`[data-at="${at}"] button`)].find(x => x.dataset.kind === b.dataset.kind)?.focus({ preventScroll: true }); if (d.top && d.bottom) out.scrollIntoView({ block: 'nearest' }); };
    }
    const c = mine.find(c => c.top === d.top && c.bottom === d.bottom);
    if (c) show(out, c, set === 'cp' ? 'Turn each layer until its matching side lies where it does in the picture. On your puzzle it can have another colour.' : 'Turn both layers until they look like this.');
    else out.innerHTML = d.top && d.bottom ? `<p>${set === 'cs' ? 'Both layers are square already. Go on with the corners.' : 'The corners are home already. Go on with the edges.'}</p>` : `<p class="muted">${d.top || d.bottom ? `Now choose the ${d.top ? 'bottom' : 'top'}. Click your choice again to take it back.` : 'Choose one picture for each layer.'}</p>`;
  };
  draw();
}

const TWO = ['ep-9', 'ep-10'], onlyTwo = () => (store.getItem('sqTwo') ?? (startOf('sq') === 'new' ? '1' : '0')) === '1';
const held = x => `Turn the top until its ${NAMES[x.top]} corners are in front, and the bottom until its ${NAMES[x.bottom]} corners are.`;
/** The whole way with the two algs somebody knows from the lessons. */
const showWay = (out, way) => {
  out.innerHTML = `<p>${way.length === 1 ? 'One alg does it.' : `Do these ${way.length} algs one after the other. If you get lost, give the edges again.`}</p>${way.map((x, i) => `<div class="panel along named">${picOf(x.case, 96)}<div><b>${i + 1}. ${esc(x.case.name)}</b><p class="muted">${held(x)}</p><p>${algHtml(SQ.active(x.case))}</p></div></div>`).join('')}`;
};

/** The colours of the edges, side by side. The last one of a layer fills itself in. */
function edges(el) {
  const d = drafts.ep ||= { t: [null, null, null, null], b: [null, null, null, null], at: ['t', 0] }, words = { t: 'top', b: 'bottom' };
  el.innerHTML = `<p>All corners are home. Turn each layer until its red corners are in front. Then tap an edge and its colour.</p><div class="bigfind"><div data-in><div data-board></div><p class="muted">On the left is the top from above. On the right is the bottom from below, with the front up.</p>
    <div class="row">${AROUND.map((f, i) => `<button class="tcell" data-c="${i}" aria-label="${NAMES[f]}" title="${NAMES[f]}" style="background:${COLOURS[f]}"></button>`).join('')}<button class="sm" data-clear>Start again</button></div>
    <label><input type="checkbox" data-two ${onlyTwo() ? 'checked' : ''}> Use only the two short algs of the first solve</label></div><div data-out aria-live="polite"></div></div>`;
  const out = el.querySelector('[data-out]'), board = el.querySelector('[data-board]');
  const paint = s => ({ t: s.t.map((u, i) => u % 3 ? null : { top: d.t[i / 3] === null ? 'X' : 'U', side: d.t[i / 3] === null ? 'X' : AROUND[d.t[i / 3]] }), b: s.b.map((u, i) => u % 3 ? null : { top: d.b[i / 3] === null ? 'X' : 'D', side: d.b[i / 3] === null ? 'X' : AROUND[d.b[i / 3]] }) });
  const choose = (l, i, focus) => { d.at = [l, i]; draw(); if (focus) board.querySelector(`[data-layer="${l}"][data-at="${3 * i}"]`)?.focus({ preventScroll: true }); };
  const draw = () => {
    board.innerHTML = sqLayers(solved(), { size: 170, paint });
    const svg = board.querySelector('svg'); svg.removeAttribute('aria-hidden'); svg.classList.add('tapboard');
    svg.querySelectorAll('[data-layer]').forEach(p => {
      const l = p.dataset.layer, i = p.dataset.at / 3; if (!Number.isInteger(i)) return;
      p.setAttribute('role', 'button'); p.setAttribute('tabindex', '0'); p.setAttribute('aria-label', `${words[l]}, ${['front', 'right', 'back', 'left'][i]} edge${d[l][i] === null ? '' : `, ${NAMES[AROUND[d[l][i]]]}`}`);
      if (d.at[0] === l && d.at[1] === i) { const ring = p.cloneNode(); ring.classList.add('ring'); ['data-layer', 'data-at', 'role', 'tabindex', 'aria-label'].forEach(a => ring.removeAttribute(a)); svg.append(ring); }
      p.onclick = () => choose(l, i); p.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(l, i, true); } };
    });
    if ([...d.t, ...d.b].includes(null)) { out.innerHTML = '<p class="muted">Three edges of a layer are enough. The fourth follows from them.</p>'; return; }
    const got = edgeFits(SQ.cases, d.t, d.b);
    if (got.done) out.innerHTML = '<p>All edges are home. If only the middle is turned over, see the lesson about it.</p>';
    else if (onlyTwo() && !got.parity) showWay(out, wayWith(TWO.map(id => SQ.by[id]), d.t, d.b));
    else if (got.case && !(onlyTwo() && got.case.id !== 'par-3')) show(out, got.case, `${got.parity ? 'This is parity. ' : ''}${held(got)}`);
    else show(out, SQ.by['par-3'], onlyTwo() ? 'This is parity. Do this one with the layers any way you like, then give the edges again.' : 'This is parity, and no single alg of the library solves it. Do this one with the layers any way you like, then give the edges again.');
  };
  el.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => {
    const [l, i] = d.at, v = +b.dataset.c, was = d[l].indexOf(v); if (was >= 0) d[l][was] = null;
    d[l][i] = v;
    const open = d[l].map((x, k) => x === null ? k : -1).filter(k => k >= 0);
    if (open.length === 1) d[l][open[0]] = [0, 1, 2, 3].find(x => !d[l].includes(x));
    const next = [l, l === 't' ? 'b' : 't'].flatMap(k => [0, 1, 2, 3].map(j => [k, j])).find(([k, j]) => d[k][j] === null);
    if (next) d.at = next; draw();
  }; });
  el.querySelector('[data-two]').onchange = e => { store.setItem('sqTwo', e.target.checked ? '1' : '0'); draw(); };
  el.querySelector('[data-clear]').onclick = () => { d.t.fill(null); d.b.fill(null); d.at = ['t', 0]; draw(); }; draw();
}
