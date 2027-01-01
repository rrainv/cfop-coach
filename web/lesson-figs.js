// The small pictures beside the words of a lesson: cubes with only the stickers a sentence is about, and plain diagrams for what
// no cube can show. The words and the choice of pictures are in depth-text.js; a figure is one of
//   { s: 'setup', p: 'paint', w: 'caption', below, left }   a cube after `setup`; the paints are listed at `paintOf`
//   '→'                                                      an arrow between two of them
//   { bars: [[name, [[width, kind, words], ...], words at the end], ...], note }     what happens when; kinds: go, wait, eye, a, b
//   { scale: [[name, number, words], ...], note }            numbers beside each other
//   { flow: [words, ...], note }                             one thing after the other
//   { chips: [moves, ...], note }                            an alg in its groups
//   { ring: 'GOBR', mid: 'W', note }                         the colours around one colour: front, right, back, left
//   { cycle: 4, apart: 3, note }                           pieces that lead to each other, the buffer in yellow; apart: a group beside it
//   { face: 'corner' | 'edge' | 'centre' | 'wing' | 'plus', note }   one side with the order of its letters; centre and wing: 4x4, plus: the t-centres of a 5x5
//   { z: 'pyra', s, p, w, cam }                             another puzzle; its paints are listed in fig-puzzles.js
//   { g: 'name' }                                            a drawing from GLYPHS, for the lists
import { esc } from './html.js';
import { CUBE } from './cube3d.js';
import { only, onlyPair } from './step-paint.js';

const KIND = { centres: 1, edges: 2, corners: 3 }, LAYER = { U: [1, 1], D: [1, -1], R: [0, 1], L: [0, -1], F: [2, 1], B: [2, -1] };
/** What is in colour, joined by +: all, centres, edges, corners, step:<a step of route-text.js>, pair:GO (cross, centres and that
 *  pair), at:UR (the piece that is at this place now), stk:FUR (only its sticker on the side named first), only:Y (stickers of that colour), layer:R (the pieces that lie there now), or a piece by its colours, such as WG. */
export function paintOf(words = 'all') {
  const parts = words.split('+').map(word => {
    const [kind, what] = word.split(':');
    if (kind === 'all') return list => list;
    if (kind === 'step') return only(what);
    if (kind === 'pair') return onlyPair(what);
    if (kind === 'only') return list => list.map(([p, n, c]) => [p, n, c === what ? c : 'X']);
    if (kind === 'layer') return list => list.map(([p, n, c]) => [p, n, p[LAYER[what][0]] === LAYER[what][1] ? c : 'X']);
    if (kind === 'at' || kind === 'stk') {
      const here = p => [...what].every(x => p[LAYER[x][0]] === LAYER[x][1]) && p.filter(Boolean).length === what.length;
      return list => list.map(([p, n, c]) => [p, n, here(p) && (kind === 'at' || n[LAYER[what[0]][0]] === LAYER[what[0]][1]) ? c : 'X']);
    }
    if (KIND[kind]) return list => list.map(([p, n, c]) => [p, n, p.filter(Boolean).length === KIND[kind] ? c : 'X']);
    const want = [...word].sort().join('');
    return list => { const of = {}; for (const [p, , c] of list) (of[p] ||= []).push(c); return list.map(([p, n, c]) => [p, n, of[p].slice().sort().join('') === want ? c : 'X']); };
  });
  return list => { const all = parts.map(f => f(list)); return list.map(([p, n], i) => [p, n, all.map(a => a[i][2]).find(c => c !== 'X') || 'X']); };
}
export const stickersOf = f => paintOf(f.p)(CUBE.apply(CUBE.start(), f.s || ''));

const note = f => f.note ? `<figcaption>${esc(f.note)}</figcaption>` : '', sum = list => list.reduce((a, b) => a + b, 0);
function ringSvg(f) {
  const at = [[34, 66], [66, 34], [34, 2], [2, 34]], tile = (c, x, y) => `<rect x="${x}" y="${y}" width="28" height="28" rx="5" fill="var(--c-${c})"/>`;
  return `<svg viewBox="-2 -2 100 100" width="104" height="104" aria-hidden="true">${tile(f.mid, 34, 34)}${[...f.ring].map((c, i) => tile(c, ...at[i])).join('')}
    <g fill="none" stroke="var(--muted)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M70 84Q84 84 84 70M79.500 74l4.500-5 4.500 5"/><path d="M84 26Q84 12 70 12M74.500 7.500l-5 4.500 5 4.500"/><path d="M26 12Q12 12 12 26M7.500 21.500l4.500 5 4.500-5"/></g></svg>`;
}
/** Dots in a ring with arrows from each to the next. Yellow is the buffer. */
function cycleSvg({ cycle, apart }) {
  const ring = (n, cx, buffer) => [...Array(n).keys()].map(i => {
    const at = k => { const a = 2 * Math.PI * k / n - Math.PI / 2; return [cx + 34 * Math.cos(a), 46 + 34 * Math.sin(a)].map(v => +v.toFixed(1)); }, [x, y] = at(i), [fx, fy] = at(i + .5 - .17 * n / 4), [tx, ty] = at(i + .5 + .17 * n / 4);
    const a = Math.atan2(ty - fy, tx - fx), wing = s => `${(tx - 7 * Math.cos(a + s)).toFixed(1)} ${(ty - 7 * Math.sin(a + s)).toFixed(1)}`;
    return `<circle cx="${x}" cy="${y}" r="9" fill="${buffer && !i ? 'var(--c-Y)' : 'var(--muted)'}"/><path d="M${fx} ${fy}L${tx} ${ty}M${wing(.55)}L${tx} ${ty}L${wing(-.55)}" fill="none" stroke="var(--fg)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');
  const w = apart ? 210 : 96; return `<svg viewBox="0 0 ${w} 92" width="${w}" height="92" aria-hidden="true">${ring(cycle, 48, true)}${apart ? ring(apart, 162, false) : ''}</svg>`;
}
/** One side of the cube with 1 to 4 where its letters go. */
function faceSvg(kind) {
  const [size, x0, y0] = { corner: [3, 0, 0], edge: [3, 1, 0], centre: [4, 1, 1], wing: [4, 1, 0], plus: [5, 2, 1] }[kind], all = [...Array(size).keys()], wide = size * 32;
  const spots = [[x0, y0]]; while (spots.length < 4) { const [x, y] = spots.at(-1); spots.push([size - 1 - y, x]); }        // a quarter turn from each to the next
  const n = (x, y) => spots.findIndex(([a, b]) => a === x && b === y), middle = v => size % 2 && v === (size - 1) / 2;
  return `<svg viewBox="0 0 ${wide} ${wide}" width="96" height="96" aria-hidden="true">${all.flatMap(y => all.map(x => { const i = n(x, y); return `<rect x="${x * 32 + 1}" y="${y * 32 + 1}" width="30" height="30" rx="4" fill="var(--c-${i < 0 && !(middle(x) && middle(y)) ? 'X' : 'G'})"/>${i < 0 ? '' : `<text x="${x * 32 + 16}" y="${y * 32 + 22}" text-anchor="middle" font-size="17" font-weight="600" fill="#121214">${i + 1}</text>`}`; })).join('')}</svg>`;
}
const S = 'fill="none" stroke="var(--muted)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"', box = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.500" fill="var(--c-${c})"/>`;
/** Drawings for lessons no cube stands for. */
export const GLYPHS = {
  screw: `<circle cx="32" cy="32" r="17" ${S}/><path d="M24 40l16-16" ${S}/><path d="M12 20a24 24 0 0 1 14-11M52 44a24 24 0 0 1-14 11" ${S}/>${box(28, 2, 8, 6, 'Y')}`,
  timer: `<rect x="5" y="22" width="54" height="24" rx="5" ${S}/><rect x="22" y="28" width="20" height="11" rx="2" ${S}/>${box(9, 29, 9, 9, 'G')}${box(46, 29, 9, 9, 'G')}`,
  flat: `<path d="M8 8v48h48" ${S}/><path d="M14 20l7 9 7 4 7 1 7-1 12 0" ${S.replace('var(--muted)', 'var(--c-Y)')}/>`,
  parts: `${box(5, 27, 8, 11, 'W')}${box(15, 27, 24, 11, 'G')}${box(41, 27, 8, 11, 'Y')}${box(51, 27, 8, 11, 'O')}<path d="M5 47h54" ${S}/>`,
  eye: `<path d="M5 32q27-31 54 0q-27 31-54 0z" ${S}/><circle cx="32" cy="32" r="8" fill="var(--c-G)"/><path d="M46 12h10m-4-4l4 4-4 4" ${S}/>`,
  groups: `${box(5, 15, 24, 9, 'G')}${box(5, 28, 38, 9, 'O')}${box(5, 41, 30, 9, 'Y')}<path d="M52 15v35m-4-4l4 4 4-4" ${S}/>`,
  words: `<path d="M32 15q-12-7-25-3v38q13-4 25 3q12-7 25-3V12q-13-4-25 3zM32 15v38M14 22q6-1 11 1M14 31q6-1 11 1M39 23q5-2 11-1M39 32q5-2 11-1" ${S}/>`,
  scales: `${box(8, 14, 46, 9, 'W')}${box(8, 28, 41, 9, 'Y')}${box(8, 42, 34, 9, 'G')}`,
  cycles: `<g fill="none" stroke="var(--muted)" stroke-width="2.600" stroke-linecap="round"><path d="M12 14A14 14 0 1 1 8 30M44 40A11 11 0 1 1 40 54M12 8v7h7M44 34v7h7"/></g><circle cx="20" cy="10" r="5" fill="var(--c-Y)"/><circle cx="33" cy="24" r="5" fill="var(--c-G)"/><circle cx="58" cy="50" r="4.500" fill="var(--c-O)"/>`,
  rooms: `<path d="M8 56V20L24 8l16 12v36zM40 30h16v26H40" ${S}/>${box(19, 36, 10, 20, 'O')}${box(45, 38, 6, 8, 'Y')}`,
  closed: `<path d="M6 30q26 24 52 0M14 39l-5 7M25 44l-2 8M39 44l2 8M50 39l5 7" ${S}/>${box(27, 14, 10, 10, 'G')}`,
  flow: `${box(4, 18, 16, 10, 'G')}${box(22, 18, 16, 10, 'G')}${box(40, 18, 16, 10, 'G')}${box(12, 36, 16, 10, 'B')}${box(30, 36, 16, 10, 'B')}${box(48, 36, 12, 10, 'B')}`,
  comm: `${box(6, 12, 22, 16, 'G')}${box(36, 12, 22, 16, 'O')}${box(6, 36, 22, 16, 'G')}${box(36, 36, 22, 16, 'O')}<path d="M12 44h10M42 44h10M15 41l-3 3 3 3M45 41l-3 3 3 3" stroke="#121214" stroke-width="2.200" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  cubes: `${box(5, 32, 15, 15, 'G')}${box(24, 32, 15, 15, 'O')}${box(43, 32, 15, 15, 'B')}${box(14, 14, 15, 15, 'Y')}${box(33, 14, 15, 15, 'W')}`,
  again: `<path d="M52 32a20 20 0 1 1-6-14M47 8v11H36" ${S}/>${box(26, 26, 12, 12, 'Y')}`,
  order: `${box(6, 38, 11, 11, 'G')}${box(21, 38, 11, 11, 'G')}${box(36, 38, 11, 11, 'G')}${box(51, 38, 9, 11, 'Y')}<path d="M55 30q-22-24-44-2m-1-8v9h9" ${S}/>`,
  plus: `${box(6, 26, 14, 14, 'G')}${box(23, 26, 14, 14, 'G')}<path d="M50 23v20M40 33h20" ${S}/>`,
  clock: `<circle cx="32" cy="33" r="23" ${S}/><path d="M32 33V16a17 17 0 0 1 15 25z" fill="var(--c-B)"/><path d="M32 18v15l10 6" ${S}/>`,
  gap: `${box(5, 25, 13, 14, 'G')}<rect x="22" y="25" width="13" height="14" rx="2.500" fill="none" stroke="var(--bad)" stroke-width="2.400" stroke-dasharray="4 3"/>${box(39, 25, 13, 14, 'G')}<path d="M56 32h4" ${S}/>`,
  week: [0, 1, 2, 3, 4, 5, 6].map(i => box(4 + i * 8.2, 52 - 5 * i - 8, 6.4, 5 * i + 8, i < 6 ? 'X' : 'B')).join(''),
  two: `${box(6, 16, 22, 22, 'W')}${box(36, 16, 22, 22, 'B')}<path d="M37 48l7 7 13-13" ${S}/>`,
};
const glyph = name => `<svg class="lglyph" viewBox="0 0 64 64" aria-hidden="true">${GLYPHS[name]}</svg>`;

const canvas = (f, size) => `<canvas data-fig="${esc(JSON.stringify({ z: f.z, s: f.s, p: f.p, below: f.below, left: f.left, cam: f.cam, held: f.held, see: f.see, flat: f.flat, rest: f.rest }))}" style="width:${size}px;height:${size}px" ${f.w ? `role="img" aria-label="${esc(f.w)}"` : 'aria-hidden="true"'}></canvas>`;
function one(f, size) {
  if (f === '→') return '<span class="larrow" aria-hidden="true">→</span>';
  if (f.g) return glyph(f.g);
  if (f.bars) { const most = Math.max(...f.bars.map(r => sum(r[1].map(x => x[0]))));
    return `<figure class="lfig wide lbars">${f.bars.map(([name, parts, end]) => `<div class="lbar"><span>${esc(name)}</span><div class="ltrack" style="width:${Math.round(100 * sum(parts.map(x => x[0])) / most)}%">${parts.map(([w, kind, words]) => `<i class="${kind}" style="flex:${w} 1 0">${words ? esc(words) : ''}</i>`).join('')}</div>${end ? `<b>${esc(end)}</b>` : ''}</div>`).join('')}${note(f)}</figure>`; }
  if (f.scale) { const most = Math.max(...f.scale.map(r => r[1]));
    return `<figure class="lfig wide lbars">${f.scale.map(([name, n, words]) => `<div class="lbar"><span>${esc(name)}</span><div class="ltrack" style="width:${Math.round(100 * n / most)}%"><i class="a" style="flex:1"></i></div><b>${esc(words ?? String(n))}</b></div>`).join('')}${note(f)}</figure>`; }
  if (f.cycle) return `<figure class="lfig${f.apart ? ' two' : ''}">${cycleSvg(f)}${note(f)}</figure>`;
  if (f.face) return `<figure class="lfig">${faceSvg(f.face)}${note(f)}</figure>`;
  if (f.flow) return `<figure class="lfig wide"><div class="lflow">${f.flow.map(x => Array.isArray(x) ? `<span><b>${esc(x[0])}</b><small>${esc(x[1])}</small></span>` : `<span>${esc(x)}</span>`).join('<i aria-hidden="true">→</i>')}</div>${note(f)}</figure>`;
  if (f.chips) return `<figure class="lfig wide"><div class="lflow alg">${f.chips.map(x => `<span>${esc(x)}</span>`).join('')}</div>${note(f)}</figure>`;
  if (f.ring) return `<figure class="lfig">${ringSvg(f)}${note(f)}</figure>`;
  return `<figure class="lfig${f.flat && f.z === 'sq' ? ' duo' : ''}">${canvas(f, size)}${f.w ? `<figcaption>${esc(f.w)}</figcaption>` : ''}</figure>`;
}
export const figsHtml = (list, size = 96) => list?.length ? `<div class="lfigs${list.length > 4 ? ' many' : ''}${list.length > 6 && list.includes('→') ? ' four' : ''}">${list.map(f => one(f, size)).join('')}</div>` : '';
/** The picture of a row in a list of lessons; the row says the words. */
export const thumbHtml = f => `<span class="thumb" aria-hidden="true">${f ? f.g ? glyph(f.g) : canvas(f, 64) : ''}</span>`;
/** Draws the cubes in `root` that are not drawn yet. */
export function drawFigs(root) {
  root?.querySelectorAll('canvas[data-fig]').forEach(el => {
    if (!el.dataset.fig) return;                               // also in the made-up page of the tests, which has no canvases
    const f = JSON.parse(el.dataset.fig); el.removeAttribute('data-fig');
    if (f.z) return void import('./fig-puzzles.js').then(m => m.drawPuzzle(el, f));
    CUBE.draw(el, stickersOf(f), { yaw: f.left ? -CUBE.cam.yaw : CUBE.cam.yaw, tilt: f.below ? -.6 : CUBE.cam.tilt }, null);
  });
}
