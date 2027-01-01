// F2L case finder: say where the corner and the edge are, get solutions and a setup for exactly that position.
// A position is "UFR-F.UR-U": the corner's place and the side its white faces, then the edge's place and the side its
// green or blue colour faces (see pipeline/f2l_finder.py, which works out the data).
import { $, esc, api, put as save, S } from './core.js';
import { store } from './store.js';
import { SLOTS, slotNow, chunksHtml, applyFocus } from './cases.js';
import { f2lCorner } from './svg.js';
import { openCase } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { t as say } from './lang.js';
import { PAIR, turnTop, toSlot, stickers } from './f2l-places.js';

const COLOUR = { W: 'white', G: 'green', O: 'orange', B: 'blue', R: 'red' }, SIDE = { U: 'Top', D: 'Bottom', F: 'Front', B: 'Back', R: 'Right', L: 'Left' };
const nameOf = k => SLOTS.find(([s]) => s === k)[1], CORNERS = ['FR', 'FL', 'BR', 'BL'], TOP = ['UF', 'UR', 'UB', 'UL'];
let data = null, at = { corner: null, edge: null }, now = 'corner', more = false, by = 'place';

// ---- where the pieces are
const placed = kind => !!at[kind] && !at[kind].endsWith('?');       // "?": we know where it is, not yet which way it faces
const key = () => placed('corner') && placed('edge') ? `${at.corner}.${at.edge}` : null;
const take = k => { [at.corner, at.edge] = k.split('.'); };
const inSlot = piece => { const p = piece.split('-')[0]; return p[0] === 'U' ? '' : p.slice(-2); };

// ---- the board: the cube from above, its four slots at the corners
const SQ = 58, X0 = 74, Y0 = 74, END = X0 + 3 * SQ, W = X0 * 2 + 3 * SQ;
const rect = (x, y, w, h, colour, cls = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" class="${cls}" ${colour ? `style="fill:var(--c-${colour})"` : ''}/>`;
function spot(kind, place, slot) {
  const here = at[kind]?.split('-')[0] === place, st = here && placed(kind) ? stickers(kind, at[kind], slot) : {}, live = now === kind;
  if (!live && !here && place[0] !== 'U') return '';
  const x = place.includes('R') ? 1 : place.includes('L') ? -1 : 0, z = place.includes('F') ? 1 : place.includes('B') ? -1 : 0;
  let g;
  if (place[0] === 'U') {
    const px = X0 + (x + 1) * SQ, py = Y0 + (z + 1) * SQ;
    g = rect(px + 2, py + 2, SQ - 4, SQ - 4, st.U, 'face');
    if (z) g += rect(px + 4, z > 0 ? END + 3 : Y0 - 15, SQ - 8, 12, st[z > 0 ? 'F' : 'B'], 'edge');
    if (x) g += rect(x > 0 ? END + 3 : X0 - 15, py + 4, 12, SQ - 8, st[x > 0 ? 'R' : 'L'], 'edge');
    if (here && !placed(kind)) g += `<text class="ask" x="${px + SQ / 2}" y="${py + SQ / 2 + 7}">?</text>`;
  } else {
    const px = x > 0 ? END + 20 : 2, py = (z > 0 ? END + 20 : 2) + (kind === 'corner' ? 23 : 0), h = kind === 'corner' ? 28 : 20;
    const [a, b] = z > 0 ? (x > 0 ? 'FR' : 'LF') : (x > 0 ? 'BR' : 'LB');
    g = rect(px, py, 52, h, '', 'face');
    if (here && placed(kind)) g += rect(px + 2, py + 2, 23, 16, st[a], 'edge') + rect(px + 27, py + 2, 23, 16, st[b], 'edge') + (kind === 'corner' ? rect(px + 2, py + 20, 48, 6, st.D, 'edge') : '');
    else g += `<text x="${px + 26}" y="${py + h / 2 + 4}">${here ? '?' : say('in slot')}</text>`;
  }
  const where = place[0] === 'U' ? `on top, ${[...place.slice(1)].map(f => SIDE[f].toLowerCase()).join(' ')}` : `in the ${nameOf(place.slice(-2)).toLowerCase()} slot`;
  return live ? `<g class="spot${here ? ' here' : ''}" role="button" tabindex="0" data-place="${place}" aria-pressed="${here}" aria-label="${kind === 'corner' ? 'Corner' : 'Edge'} ${where}">${g}</g>` : `<g class="still">${g}</g>`;
}
function boardHtml(slot) {
  const corners = [...CORNERS.map(c => 'U' + c), ...CORNERS.map(c => 'D' + c)].map(p => spot('corner', p, slot)), edges = [...TOP, ...CORNERS].map(p => spot('edge', p, slot));
  return `<svg class="f2lboard" viewBox="0 0 ${W} ${W}" role="group" aria-label="The cube from above">${rect(X0 + SQ + 2, Y0 + SQ + 2, SQ - 4, SQ - 4, 'Y', 'mid')}
    ${now === 'corner' ? edges.join('') + corners.join('') : corners.join('') + edges.join('')}<text x="${W / 2}" y="${Y0 - 24}">${say('Back side')}</text><text x="${W / 2}" y="${END + 32}">${say('Front side')}</text></svg>`;
}
const swatch = c => `<i class="sw" style="background:var(--c-${c})"></i>`;
function askHtml(slot) {
  const [a, b] = PAIR[slot], piece = at[now], place = piece?.split('-')[0], face = piece?.split('-')[1];
  const tab = (kind, text) => `<button data-now="${kind}" class="${now === kind ? 'on' : ''}">${text}</button>`;
  const title = now === 'corner' ? `Where is the ${COLOUR.W}, ${COLOUR[a]} and ${COLOUR[b]} corner?` : `Where is the ${COLOUR[a]} and ${COLOUR[b]} edge?`;
  let turn = '';
  if (piece) {
    const sides = [...place], ask = now === 'corner' ? 'Which side is white on?' : `Which side is ${COLOUR[a]} on?`;
    turn = `<b>${ask}</b><div class="seg" id="fturn">${sides.map(f => `<button data-face="${f}" class="${f === face ? 'on' : ''}">${SIDE[f]}</button>`).join('')}</div>`;
  }
  return `<div class="seg" id="fpiece">${tab('corner', `Corner ${swatch('W')}${swatch(a)}${swatch(b)}`)}${tab('edge', `Edge ${swatch(a)}${swatch(b)}`)}</div>
    <h2>${title}</h2>${boardHtml(slot)}<div class="fturn">${turn || `<span class="muted">Click its square, or "in slot" if it sits in a slot.</span>`}</div>`;
}

// ---- the 41 cases as pictures, in the chosen slot
function picturesHtml(slot) {
  const all = Object.entries(data.slots[slot]).filter(([, e]) => e.case), groups = [...new Set(S.data.stages.f2l.map(c => c.group))];
  return `<h2>Which one do you have?</h2><p class="muted">Turning the top doesn't matter here, you can do that afterwards. If a piece sits in another slot, use "Place the pieces".</p>${groups.map(g => `<b>${esc(g)}</b><div class="fpics">${S.data.stages.f2l.filter(c => c.group === g).map(c => {
    const mine = all.filter(([, e]) => e.case === String(c.id)), [k, e] = mine.find(([, e]) => e.view === c.slots[slot]?.view) || mine[0], on = mine.some(([x]) => x === key());
    return `<button class="ghost${on ? ' on' : ''}" data-key="${k}" aria-pressed="${on}">${picture(e, 66, slot === 'BL' ? 2 : 0)}<span>${c.id}</span></button>`; }).join('')}</div>`).join('')}`;
}
export const picture = (e, size, turn = 0) => f2lCorner(e.view, e.sides, { turn, flaps: e.flaps.filter(([f]) => f === (turn + 2) % 4 || f === (turn + 3) % 4) }, size);

// ---- the answer
const FROM = { library: 'From SpeedCubeDB', speedcubedb: 'From SpeedCubeDB, advanced F2L', expert: 'From Expert F2L by Viktor Danilov', zz: 'From the ZZ sheet by Brant Holbein', search: 'Found by search, so try it slowly first' };
function about(s, slot) {
  const toks = s.alg.split(' '), has = r => toks.some(t => r.test(t)), out = [`${toks.filter(t => !/^[xyz]/.test(t)).length} moves`];
  if (has(/^[xyz]/)) out.push('turns the cube');
  if (has(/^[rlfbud]|w/)) out.push('wide move');
  if (has(/^[MSE]/)) out.push('slice move');
  return `${out.join(', ')}. ${s.source === 'takeout' ? 'Takes the piece out first' : s.source ? FROM[s.source] : `Only if the ${nameOf(s.slot).toLowerCase()} slot is still empty`}.`;
}
const wide = s => /(^| )([rlfbud]|[RLFBUD]w)/.test(s.alg), slices = s => /(^| )[MSE]/.test(s.alg);
const liked = s => !(wide(s) && store.getItem('f2lWide') === '0') && !(slices(s) && store.getItem('f2lSlices') === '0');
const easy = s => s.alg.split(' ').every(t => 'RUFL'.includes(t[0]));
function answerHtml(slot) {
  const k = key(), e = k && data.slots[slot][k];
  if (!k) return `<div class="fempty"><h2>${placed('corner') ? 'Now place the edge' : placed('edge') ? 'Now place the corner' : 'Your solution shows up here'}</h2><p class="muted">As soon as both pieces are placed, you get the best way to solve them and the moves to set the case up on your cube.</p></div>`;
  if (!e) return '<div class="fempty"><h2>This pair is solved</h2><p class="muted">Move the corner or the edge.</p></div>';
  const low = [at.corner, at.edge].map(inSlot).filter(Boolean), behind = low.some(s => s !== 'FR') || slot === 'BL', opened = [...new Set(low.filter(s => s !== slot))];
  const [best, ...rest] = [...e.solutions.filter(liked), ...e.solutions.filter(s => !liked(s))], calm = easy(best) ? null : rest.find(easy), left = rest.filter(s => s !== calm);
  const line = (s, i, big = '') => `<div class="fsol ${big}"><div>${chunksHtml(s)}</div><span class="muted">${about(s, slot)}</span><button class="sm" data-watch="${esc(s.alg)}">Watch</button></div>`;
  return `<div class="ftop"><figure>${picture(e, 138)}</figure>${behind ? `<figure>${picture(e, 104, 2)}<figcaption class="muted">From behind</figcaption></figure>` : ''}</div>
    <div class="row"><button class="sm" id="ftop">Turn the top</button>${e.case ? `<button class="sm" id="fcase">Open F2L ${e.case}</button>` : ''}<button class="sm ghost" id="fclear">Start over</button></div>
    <h3>Set it up</h3><div class="fsol"><div>${chunksHtml({ alg: e.setup })}</div><span class="muted">From a solved cube with yellow on top and green in front.${opened.length ? ` This also opens the ${opened.map(s => nameOf(s).toLowerCase()).join(' and ')} slot.` : ''}</span></div>
    <h3>Best solution</h3>${line(best, 0, 'big')}${calm ? `<h3>Only R, U, F and L</h3>${line(calm)}` : ''}
    ${e.empty.length ? `<h3>Shorter, if you have another empty slot</h3>${e.empty.map(s => line(s)).join('')}` : ''}
    ${left.length ? `<details id="fmore" ${more ? 'open' : ''}><summary>${left.length} more</summary>${left.map(s => line(s)).join('')}</details>` : ''}<div id="fplay"></div>`;
}

// open the finder at one of the 41 cases, in the slot you were looking at
export async function findCase(id, slot) {
  data ||= await api('/api/f2l/finder');
  const mine = Object.entries(data.slots[slot]).filter(([, e]) => e.case === String(id)), view = S.data.stages.f2l.find(c => String(c.id) === String(id)).slots[slot].view;
  take((mine.find(([, e]) => e.view === view) || mine[0])[0]); by = 'place';
  store.setItem('f2lSlot', slot); store.setItem('f2lMode', 'find');
}

// ---- the page
export async function renderFinder(modeHtml, wireMode, redraw) {
  const gen = S.gen;
  data ||= await api('/api/f2l/finder');
  if (gen !== S.gen || S.tab !== 'f2l') return;
  const slotted = slotNow();
  $('#view').innerHTML = `<div class="page finder"><div class="head"><h1>F2L</h1><div class="grow"></div>${modeHtml()}</div>
    <p>Stuck on a pair? Show where its two pieces are. You get the solution and the moves to set the case up.</p>
    <div class="fbar"><b>Slot to fill</b><div class="seg" id="fslot">${SLOTS.map(([k, l]) => `<button data-v="${k}" class="${k === slotted ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="grow"></div><div class="seg" id="fby">${[['place', 'Place the pieces'], ['pictures', 'Pick a picture']].map(([k, l]) => `<button data-v="${k}" class="${k === by ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="fbar"><span class="muted">Suggest algs with</span>${[['f2lWide', 'wide turns (r)'], ['f2lSlices', 'slices (M, S)']].map(([k, l]) => `<label><input type="checkbox" data-hand="${k}" ${store.getItem(k) !== '0' ? 'checked' : ''}> ${l}</label>`).join('')}</div>
    <div class="fcols"><section class="panel" id="fask"></section><section class="panel" id="fanswer" aria-live="polite"></section></div></div>`;
  wireMode(redraw);
  const seg = (id, v) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  const ask = () => { const list = $('#fask .fscroll')?.scrollTop || 0; $('#fask').innerHTML = by === 'place' ? askHtml(slotNow()) : `<div class="fscroll">${picturesHtml(slotNow())}</div>`; if (list && by !== 'place') $('#fask .fscroll').scrollTop = list; };
  const answer = () => { $('#fanswer').innerHTML = answerHtml(slotNow()); applyFocus($('#fanswer')); $('#fmore')?.addEventListener('toggle', e => { more = e.target.open; }); };
  const all = () => { ask(); answer(); };
  const put = place => {
    const was = at[now]?.split('-'), faces = [...place];
    if (was?.[0] === place) return;
    // it keeps facing the same way if it can; otherwise the page asks
    at[now] = `${place}-${was && faces.includes(was[1]) ? was[1] : '?'}`;
    all(); $(`#fask [data-place="${place}"]`)?.focus({ preventScroll: true });
  };
  $('#fslot').onclick = e => { const v = e.target.dataset.v, k = key(), from = slotNow(); if (!v || v === from) return; if (k) take(toSlot(k, from, v)); else at = { corner: null, edge: null }; store.setItem('f2lSlot', v); seg('#fslot', v); all(); };
  $('#view .finder').onchange = e => { const k = e.target.dataset.hand; if (!k) return; store.setItem(k, e.target.checked ? '1' : '0'); save('/api/prefs', { [k]: store.getItem(k) }); answer(); };
  $('#fby').onclick = e => { const v = e.target.dataset.v; if (!v || v === by) return; by = v; seg('#fby', v); ask(); };
  $('#fask').onclick = e => {
    const pic = e.target.closest('[data-key]'), tab = e.target.closest('[data-now]'), face = e.target.closest('[data-face]'), place = e.target.closest('.spot');
    if (pic) { take(pic.dataset.key); all(); }
    else if (tab) { now = tab.dataset.now; ask(); }
    else if (face) { at[now] = `${at[now].split('-')[0]}-${face.dataset.face}`; if (now === 'corner' && !placed('edge')) now = 'edge'; else if (now === 'edge' && !placed('corner')) now = 'corner'; all(); }
    else if (place) put(place.dataset.place);
  };
  $('#fask').onkeydown = e => { const g = e.target.closest?.('.spot'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); put(g.dataset.place); } };
  $('#fanswer').onclick = e => {
    const slot = slotNow(), entry = key() && data.slots[slot][key()], b = e.target.closest('button'); if (!b) return;
    if (b.id === 'ftop') { take(turnTop(key())); all(); }
    else if (b.id === 'fclear') { at = { corner: null, edge: null }; now = 'corner'; all(); }
    else if (b.id === 'fcase') { S.slot = slot; openCase('f2l', entry.case); }
    else if (b.dataset.watch) { b.closest('.fsol').after($('#fplay')); mountPlayer($('#fplay'), { setup: entry.setup, alg: b.dataset.watch, size: 190 }).play(); $('#fplay').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  };
  all();
}
