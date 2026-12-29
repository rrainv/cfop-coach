// The one-handed case finder: say where the pair is, tap the yellow stickers, or give the colours of two sides.
import { esc, S } from './core.js';
import { store } from './store.js';
import { WAY, ollFits, pairAt, pllFits } from './oh-rules.js';
import { OH, algHtml, handNow, picOf } from './oh-data.js';
import { openOh } from './oh-lib.js';

const TURNS = ['', 'U', 'U2', "U'"], SIDE = [['G', 'Green'], ['O', 'Orange'], ['B', 'Blue'], ['R', 'Red']];
const MODES = [['f2l', 'F2L'], ['oll', 'OLL'], ['pll', 'PLL']];

const drafts = {};                                        // kept while the app is open
export async function renderFinder(el) {
  const gen = S.gen, said = store.getItem('ohFind'), mode = MODES.some(m => m[0] === said) ? said : 'oll';
  await OH.load(); if (gen !== S.gen) return;
  el.innerHTML = `<div class="seg twomodes">${MODES.map(([m, l]) => `<button data-mode="${m}" class="${m === mode ? 'on' : ''}">${l}</button>`).join('')}</div><div class="bigfind"><div data-in></div><div data-out aria-live="polite"></div></div>`;
  el.querySelectorAll('[data-mode]').forEach(x => { x.onclick = () => { store.setItem('ohFind', x.dataset.mode); renderFinder(el); }; });
  ({ f2l: pair, oll, pll })[mode](el.querySelector('[data-in]'), el.querySelector('[data-out]'));
}
const first = r => r.length === 4 ? 'It looks like this from every side.' : r.includes(0) ? 'You hold it as in the picture.' : `Turn the top first: ${r.map(k => TURNS[k]).join(' or ')}.`;
function show(out, found, none) {
  if (found.length > 12) { out.innerHTML = `<p class="muted">${found.length} cases fit so far. Go on until fewer are left.</p>`; return; }
  out.innerHTML = found.map(([c, r]) => { const a = OH.active(c); return `<div class="panel along named">${picOf(c, 110)}<div><b>${esc(c.name)}</b><p class="muted">${esc(first(r))}</p><p>${algHtml(a)}</p></div><button data-case="${c.id}">Open the case</button></div>`; }).join('') || `<p>${none}</p>`;
  out.querySelectorAll('[data-case]').forEach(b => { b.onclick = () => openOh(b.dataset.case); });
}
const of = set => OH.cases.filter(c => c.set === set);

function oll(el, out) {
  const on = drafts.oll ||= new Set([4]), cell = (i, side) => `<button class="ollcell${side ? ' side' : ''}${on.has(i) ? ' on' : ''}" data-i="${i}" aria-pressed="${on.has(i)}" aria-label="${side || 'top'} ${side ? '' : i + 1}"${i === 4 ? ' disabled' : ''}></button>`;
  const draw = () => {
    const rows = [['', ...[9, 10, 11].map(i => cell(i, 'back')), '']];
    for (let z = 0; z < 3; z++) rows.push([cell(18 + z, 'left'), ...[0, 1, 2].map(x => cell(z * 3 + x)), cell(12 + z, 'right')]);
    rows.push(['', ...[15, 16, 17].map(i => cell(i, 'front')), '']);
    el.innerHTML = `<p>Look at the top from above and tap everything that is yellow. The narrow ones are the sides, with the front at the bottom.</p><div class="ollgrid">${rows.flat().map(x => x || '<span></span>').join('')}</div><p><button class="sm" data-clear>Start again</button></p>`;
    el.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { const i = +b.dataset.i; on.has(i) ? on.delete(i) : on.add(i); draw(); el.querySelector(`[data-i="${i}"]`).focus(); }; });
    el.querySelector('[data-clear]').onclick = () => { on.clear(); on.add(4); draw(); };
    const bits = [...Array(21)].map((_, i) => on.has(i) ? '1' : '0').join(''), top = bits.slice(0, 9), found = of('oll').map(c => [c, ollFits(c.pic.mask, top, bits.slice(9))]).filter(x => x[1].length);
    if (on.size === 9 && top === '111111111') out.innerHTML = '<p>The top is yellow already. Go on with PLL.</p>';
    else show(out, found, 'No case looks like this. Check the first two layers and tap again.');
  };
  draw();
}

function pll(el, out) {
  const row = drafts.pll ||= Array(6).fill('.'); let at = Math.max(0, row.indexOf('.'));
  const draw = () => {
    el.innerHTML = `<p>Give the upper row of the front and of the right side. Tap a sticker, then its colour.</p><div class="tsides">${['Front', 'Right'].map((n, k) => `<div><span class="muted">${n}</span><div class="trow3">${[0, 1, 2].map(j => { const i = k * 3 + j, c = row[i]; return `<button class="tcell${i === at ? ' at' : ''}" data-i="${i}" aria-label="${n} ${j + 1}${c === '.' ? '' : `, ${SIDE.find(s => s[0] === c)[1]}`}"${c === '.' ? '' : ` style="background:var(--c-${c})"`}></button>`; }).join('')}</div></div>`).join('')}</div>
      <div class="row">${SIDE.map(([c, n]) => `<button class="tcell" data-c="${c}" aria-label="${n}" title="${n}" style="background:var(--c-${c})"></button>`).join('')}<button class="sm" data-clear>Start again</button></div>`;
    el.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { at = +b.dataset.i; draw(); }; });
    el.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => { row[at] = b.dataset.c; const open = row.indexOf('.'); at = open < 0 ? (at + 1) % 6 : open; draw(); }; });
    el.querySelector('[data-clear]').onclick = () => { row.fill('.'); at = 0; draw(); };
    const given = row.filter(x => x !== '.').length, bars = row.slice(0, 3).every(x => x === row[0]) && row.slice(3).every(x => x === row[3]);
    if (given < 3) out.innerHTML = '<p class="muted">Give at least three stickers.</p>';
    else show(out, of('pll').map(c => [c, pllFits(c.pic, row)]).filter(x => x[1].length), given === 6 && bars ? 'Two full bars: the cube is solved, or the top only needs a turn.' : 'No case looks like this. Check the colours, and that the top is all yellow.');
  };
  draw();
}

let places = {};
function pair(el, out) {
  const hand = handNow(), x = hand === 'left' ? 1 : -1, key = 'f2l', side = hand === 'left' ? 'orange' : 'red';
  const table = places[hand] ||= of('f2l').flatMap(c => TURNS.map((t, r) => [pairAt(`${c.setup} ${t}`, hand).join('|'), c, r]));
  const CORNER = [[`${x},-1,1`, 'In the slot'], [`${x},1,1`, 'Above the slot'], [`${-x},1,1`, 'In front, on the other side'], [`${x},1,-1`, 'At the back, on the side of the slot'], [`${-x},1,-1`, 'At the back, on the other side']];
  const EDGE = [[`${x},0,1`, 'In the slot'], ['0,1,1', 'On top, in front'], [`${x},1,0`, `On top, on the ${hand === 'left' ? 'right' : 'left'}`], ['0,1,-1', 'On top, at the back'], [`${-x},1,0`, `On top, on the ${hand === 'left' ? 'left' : 'right'}`]];
  const looks = p => { const [a, b, c] = p.split(',').map(Number); return [a && `${a},0,0`, b && `0,${b},0`, c && `0,0,${c}`].filter(Boolean).map(n => WAY[n]); };
  const d = drafts[key + hand] ||= { corner: CORNER[1][0], white: 'up', edge: EDGE[1][0], green: 'up' };
  const draw = () => {
    const pick = (k, list) => `<select data-k="${k}">${list.map(([v, l]) => `<option value="${v}"${v === d[k] ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    el.innerHTML = `<p>The open slot is at the front ${hand === 'left' ? 'right' : 'left'}, with green in front and ${side} beside it. Where are its two pieces?</p>
      <label>The corner with white, green and ${side}<br>${pick('corner', CORNER)}</label><label>Its white looks<br>${pick('white', looks(d.corner).map(w => [w, w]))}</label>
      <label>The edge with green and ${side}<br>${pick('edge', EDGE)}</label><label>Its green looks<br>${pick('green', looks(d.edge).map(w => [w, w]))}</label>`;
    el.querySelectorAll('select').forEach(s => { s.onchange = () => { d[s.dataset.k] = s.value; if (!looks(d.corner).includes(d.white)) d.white = looks(d.corner)[0]; if (!looks(d.edge).includes(d.green)) d.green = looks(d.edge)[0]; draw(); el.querySelector(`[data-k="${s.dataset.k}"]`).focus(); }; });
    const want = [d.corner, d.white, d.edge, d.green].join('|'), hits = {};
    for (const [k, c, r] of table) if (k === want) (hits[c.id] ||= [c, []])[1].push((4 - r) % 4);
    show(out, Object.values(hits), 'This pair is solved already.');
  };
  draw();
}
