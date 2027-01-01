// The case finder of the 4x4 to 7x7: tap what you see of the last two centres, the last two edges or the last layer.
import { esc, post, S } from './core.js';
import { store } from './store.js';
import { BIG, algHtml, picOf } from './big-data.js';
import { LIB } from './big-lib.js';
import { PAINT, mountBig, puzzle } from './big3d.js';
import { mountPlayer } from './cube3d.js';
import { movesWord } from './event-data.js';

const MODES = { four: ['centres', 'top'], five: ['centres', 'edges'], six: ['centres', 'top'], seven: ['centres', 'edges'] };
const NAME = { centres: 'Last two centres', edges: 'Last two edges', top: 'Last layer' };
const SIDE = [['G', 'Green'], ['O', 'Orange'], ['B', 'Blue'], ['R', 'Red']];
const drafts = {};                                        // kept while the app is open

export async function renderFinder(el, event) {
  const b = BIG[event], gen = S.gen, key = `${event}Find`, mode = MODES[event].includes(store.getItem(key)) ? store.getItem(key) : MODES[event][0];
  await b.D.load(); if (gen !== S.gen) return;
  el.innerHTML = `<div class="seg twomodes">${MODES[event].map(m => `<button data-mode="${m}" class="${m === mode ? 'on' : ''}">${NAME[m]}</button>`).join('')}</div><div class="bigfind"><div data-in></div><div data-out aria-live="polite"></div></div>`;
  el.querySelectorAll('[data-mode]').forEach(x => { x.onclick = () => { store.setItem(key, x.dataset.mode); renderFinder(el, event); }; });
  ({ centres, edges, top }[mode])(el.querySelector('[data-in]'), el.querySelector('[data-out]'), b);
}

let asked = 0;
async function ask(out, b, body, show) {
  const mine = ++asked, gen = S.gen; let done = false;
  // the first search builds its tables, which takes a moment
  setTimeout(() => { if (mine === asked && gen === S.gen && !done) out.innerHTML = '<p class="muted">One moment</p>'; }, 300);
  try { const r = await post(`/api/${b.event}/find`, body); done = true; if (mine === asked && gen === S.gen) show(r); }
  catch (e) { done = true; if (mine === asked && gen === S.gen) out.innerHTML = `<p role="alert">${esc(e.message)}</p>`; }
}
/** What was found: the case with its alg, and a cube that shows it on exactly what you tapped. */
function found(out, b, r, paint) {
  const rows = [...r.cases].sort((x, y) => x.moves - y.moves).slice(0, 3).map(c => ({ ...c, turn: `${c.hold || ''} ${c.turn}`.trim(), c: b.D.by[c.case] })), way = r.way && !rows.some(x => x.moves <= r.way.moves) ? r.way : null;
  if (!rows.length && !way) { out.innerHTML = '<p>No case of the library looks like this. Swap a pair or a single piece first, until one side has a full bar on the right. Then look again.</p>'; return; }
  out.innerHTML = `${rows.map((x, i) => `<div class="panel along named">${picOf(x.c, 96)}<div><b>${esc(x.c.name)}</b><div class="bigalg">${algHtml(x)}</div><p class="muted">${movesWord(x.moves)}${x.turn ? `. Do ${esc(x.turn)} first, then it looks like the picture` : ''}</p></div><span class="acts"><button data-play="${i}">Watch</button><button class="ghost" data-case="${x.case}">Open the case</button></span></div>`).join('')}
    ${way ? `<div class="algrow"><div class="ralg"><span class="alg">${esc(way.alg)}</span><div class="muted same">${movesWord(way.moves)}, ${rows.length ? 'a shorter way in small steps' : 'in small steps, found by the app'}</div></div><button class="sm" data-play="way">Watch</button></div>` : ''}<div data-film></div>`;
  const P = { ...puzzle(b.n), start: () => r.state };
  const film = alg => mountPlayer(out.querySelector('[data-film]'), { setup: '', alg, size: 220, paint, puzzle: P });
  film(rows.length ? `${rows[0].turn} ${rows[0].alg}` : way.alg);
  out.onclick = e => {
    const p = e.target.closest('[data-play]')?.dataset.play, id = e.target.closest('[data-case]')?.dataset.case;
    if (id) LIB[b.event].open(id); else if (p) { film(p === 'way' ? way.alg : `${rows[+p].turn} ${rows[+p].alg}`).play(); out.querySelector('[data-film]').scrollIntoView({ block: 'nearest' }); }
  };
}
const EMPTY = '<p class="muted">The case comes up here as soon as everything fits.</p>';

// ---- centres: which pieces have the colour of the other side. On the 7x7 one tap stands for a whole block.
function centres(host, out, b) {
  const m = b.n === 7 ? 3 : b.n - 2, d = drafts[`${b.event}c`] ||= { U: new Set(), F: new Set() };
  const wide = set => b.n < 7 ? [...set] : [...set].flatMap(k => { const at = [[0, 1], [2], [3, 4]]; return at[Math.floor(k / 3)].flatMap(r => at[k % 3].map(c => r * 5 + c)); });
  const grid = (f, name) => `<div class="oneside"><span class="muted">${name}</span><div class="tapgrid" style="--m:${m}">${Array.from({ length: m * m }, (_, k) => { const on = d[f].has(k), c = (f === 'U') === on ? 'G' : 'Y'; return `<button data-f="${f}" data-k="${k}" aria-pressed="${on}" aria-label="${name}, row ${Math.floor(k / m) + 1}, ${k % m + 1}" style="background:var(--c-${c})"></button>`; }).join('')}</div></div>`;
  const draw = () => {
    host.innerHTML = `<p>Hold the two centres that are left on top and in front. Here the top is yellow and the front is green, whatever your colours are. Tap every piece that has the colour of the other side.${b.n === 7 ? ' One tap stands for a block: four pieces in a corner, two in the middle of a row.' : ''}</p>${grid('U', 'Top')}${grid('F', 'Front')}<p class="row"><button class="ghost" data-clear>Clear</button></p>`;
    if (!d.U.size && !d.F.size) { asked++; out.innerHTML = EMPTY; return; }
    if (wide(d.U).length !== wide(d.F).length) { asked++; out.innerHTML = `<p class="muted">${wide(d.U).length} on top and ${wide(d.F).length} in front. It has to be the same number on both sides, so go on tapping.</p>`; return; }
    ask(out, b, { what: 'centres', front: wide(d.F), top: wide(d.U) }, r => found(out, b, r, PAINT.centres));
  };
  host.onclick = e => {
    const t = e.target.closest('[data-k]');
    if (t) { const s = d[t.dataset.f], k = +t.dataset.k; if (!s.delete(k)) s.add(k); draw(); host.querySelector(`[data-f="${t.dataset.f}"][data-k="${k}"]`).focus({ preventScroll: true }); }
    else if (e.target.closest('[data-clear]')) { d.U.clear(); d.F.clear(); draw(); }
  };
  draw();
}

// ---- edges: every piece beside a middle one can look in four ways
const LOOKS = ['YG', 'GY', 'YB', 'BY'];
function edges(host, out, b) {
  const d = drafts[`${b.event}e`] ||= { back: ['YB', 'YB'], front: ['YG', 'YG'] };
  const piece = (look, where, k, name) => { const cells = where === 'back' ? [look[1], look[0]] : [look[0], look[1]], inside = cells.map(c => `<i style="background:var(--c-${c})"></i>`).join(''); return k === null ? `<span class="epiece fixed" title="The middle piece">${inside}</span>` : `<button class="epiece" data-w="${where}" data-k="${k}" aria-label="${name}: ${look}">${inside}</button>`; };
  const row = (where, name) => `<div class="oneside"><span class="muted">${name}</span><div class="erow">${piece(d[where][0], where, 0, `${name}, left`)}${piece(where === 'back' ? 'YB' : 'YG', where, null)}${piece(d[where][1], where, 1, `${name}, right`)}</div></div>`;
  const draw = () => {
    host.innerHTML = `<p>Hold the two edges that are left on top, one in front and one at the back. The middle pieces are given: call the front one yellow and green, the back one yellow and blue, whatever your colours are. Tap the pieces beside them until they look like yours.${b.n === 7 ? ' One tap stands for the two pieces on that side. When only the outer or only the inner ones are wrong, look at “Outer wings flipped” and “Inner wings flipped” in the library.' : ''}</p>${row('back', 'Back edge, seen from above')}${row('front', 'Front edge')}<p class="row"><button class="ghost" data-clear>Clear</button></p>`;
    if (d.back.every(x => x === 'YB') && d.front.every(x => x === 'YG')) { asked++; out.innerHTML = EMPTY; return; }
    if ([...d.back, ...d.front].filter(x => x.includes('G')).length !== 2) { asked++; out.innerHTML = '<p class="muted">Two of the four pieces have green, and two have blue. Go on until that is so.</p>'; return; }
    const full = ([l, r], mid) => b.n === 7 ? [l, l, mid, r, r] : [l, mid, r];
    ask(out, b, { what: 'edges', front: full(d.front, 'YG'), back: full(d.back, 'YB') }, r => found(out, b, r, PAINT.edges));
  };
  host.onclick = e => {
    const t = e.target.closest('[data-w]');
    if (t) { const s = d[t.dataset.w], k = +t.dataset.k; s[k] = LOOKS[(LOOKS.indexOf(s[k]) + 1) % 4]; draw(); host.querySelector(`[data-w="${t.dataset.w}"][data-k="${k}"]`).focus({ preventScroll: true }); }
    else if (e.target.closest('[data-clear]')) { delete drafts[`${b.event}e`]; edges(host, out, b); }
  };
  draw();
}

// ---- the last layer: the upper row of the four sides
const ORDER = ['F', 'R', 'B', 'L'];
function top(host, out, b) {
  const d = drafts[`${b.event}t`] ||= { cells: Array(12).fill('.'), at: 0 };
  const cell = i => `<button class="tcell${i === d.at ? ' at' : ''}" data-i="${i}" aria-label="${['Front', 'Right', 'Back', 'Left'][Math.floor(i / 3)]}, sticker ${i % 3 + 1}" style="${d.cells[i] === '.' ? '' : `background:var(--c-${d.cells[i]})`}"></button>`;
  const draw = () => {
    host.innerHTML = `<p>The top is all yellow and nothing fits. Go around the cube: for the front, the right, the back and the left side, fill in the left corner, the edge and the right corner of the upper row, as you look at that side.</p>
      <div class="tsides">${ORDER.map((s, k) => `<div class="oneside"><span class="muted">${{ F: 'Front', R: 'Right', B: 'Back', L: 'Left' }[s]}</span><div class="trow3">${[0, 1, 2].map(j => cell(3 * k + j)).join('')}</div></div>`).join('')}</div>
      <div class="opal">${SIDE.map(([c, n]) => `<button data-c="${c}"><i style="background:var(--c-${c})"></i>${n}<span class="muted">${d.cells.filter(x => x === c).length} of 3</span></button>`).join('')}</div><p class="row"><button data-back>Back one sticker</button><button class="ghost" data-clear>Clear</button></p><p class="muted">Keys: G, O, B and R, and Backspace to go back. If the top still has a flipped edge, that comes first: it is the OLL parity.</p>`;
    if (d.cells.includes('.')) { asked++; out.innerHTML = EMPTY; return; }
    ask(out, b, { what: 'top', row: d.cells.join('') }, r => {
      const f = r.found, c = f?.case && (b.D.by[f.case] || null);
      if (!f) { out.innerHTML = '<p>This last layer is finished. Turn the top until it fits.</p>'; return; }
      if (!f.case) { out.innerHTML = `<p><b>There is no parity.</b> This is the PLL ${esc(f.name)} of the 3x3. Its algs work here too, with outer turns.</p><p><button data-pll>Open PLL</button></p>`; out.querySelector('[data-pll]').onclick = async () => (await import('./app.js')).switchTab('pll'); return; }
      const other = BIG.four, mine = asked, gen = S.gen, show = async () => { const D = c ? b.D : (await other.D.load()); if (mine !== asked || gen !== S.gen) return; const x = c || D.by[f.case], a = D.active(x);
        out.innerHTML = `<div class="panel along named">${picOf(x, 120)}<div><b>${esc(x.name)}</b><div class="bigalg">${algHtml(a)}</div><p class="muted">${f.turn ? `Turn the top with ${esc(f.turn)} first, then it looks like the picture. ` : ''}${c ? '' : 'The alg is written for the 4x4. On this cube, turn three layers for every wide turn, and for 2R turn the two layers inside.'}</p></div><button data-case>Open the case</button></div><div data-film></div>`;
        mountBig(out.querySelector('[data-film]'), c ? b.n : 4, { setup: `${x.setup} ${a.turn}`, alg: `${a.alg} ${a.last}`.trim(), size: 220 });
        out.querySelector('[data-case]').onclick = () => LIB[c ? b.event : 'four'].open(x.id); };
      show().catch(e => { if (mine === asked && gen === S.gen) out.innerHTML = `<p role="alert">${esc(e.message)}</p>`; });
    });
  };
  const put = c => { d.cells[d.at] = c; if (d.at < 11) d.at++; draw(); }, back = () => { if (d.cells[d.at] === '.' && d.at) d.at--; d.cells[d.at] = '.'; draw(); };
  host.tabIndex = -1;
  host.onclick = e => {
    const x = e.target.closest('button'); if (!x) return;
    if (x.dataset.i) { d.at = +x.dataset.i; draw(); } else if (x.dataset.c) put(x.dataset.c); else if ('back' in x.dataset) back(); else if ('clear' in x.dataset) { delete drafts[`${b.event}t`]; return top(host, out, b); }
    host.focus({ preventScroll: true });
  };
  host.setAttribute?.('data-ownkeys', '');            // letters paint here
  host.onkeydown = e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toUpperCase(); if ('GOBR'.includes(k)) { e.preventDefault(); put(k); host.focus({ preventScroll: true }); } else if (e.key === 'Backspace') { e.preventDefault(); back(); host.focus({ preventScroll: true }); } };
  draw();
}
