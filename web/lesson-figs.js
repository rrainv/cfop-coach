// The small pictures beside the words of a lesson: cubes with only the stickers a sentence is about, and plain diagrams for what
// no cube can show. The words and the choice of pictures are in depth-text.js; a figure is one of
//   { s: 'setup', p: 'paint', w: 'caption', below, left }   a cube after `setup`; the paints are listed at `paintOf`
//   '→'                                                      an arrow between two of them
//   { bars: [[name, [[width, kind, words], ...], words at the end], ...], note }     what happens when; kinds: go, wait, eye, a, b
//   { scale: [[name, number, words], ...], note }            numbers beside each other
//   { flow: [words, ...], note }                             one thing after the other
//   { chips: [moves, ...], note }                            an alg in its groups
//   { ring: 'GOBR', mid: 'W', note }                         the colours around one colour: front, right, back, left
//   { g: 'name' }                                            a drawing from GLYPHS, for the lists
import { esc } from './html.js';
import { CUBE } from './cube3d.js';
import { only, onlyPair } from './step-paint.js';

const KIND = { centres: 1, edges: 2, corners: 3 }, LAYER = { U: [1, 1], D: [1, -1], R: [0, 1], L: [0, -1], F: [2, 1], B: [2, -1] };
/** What is in colour, joined by +: all, centres, edges, corners, step:<a step of route-text.js>, pair:GO (cross, centres and that
 *  pair), only:Y (stickers of that colour), layer:R (the pieces that lie there now), or a piece by its colours, such as WG. */
export function paintOf(words = 'all') {
  const parts = words.split('+').map(word => {
    const [kind, what] = word.split(':');
    if (kind === 'all') return list => list;
    if (kind === 'step') return only(what);
    if (kind === 'pair') return onlyPair(what);
    if (kind === 'only') return list => list.map(([p, n, c]) => [p, n, c === what ? c : 'X']);
    if (kind === 'layer') return list => list.map(([p, n, c]) => [p, n, p[LAYER[what][0]] === LAYER[what][1] ? c : 'X']);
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
  week: [0, 1, 2, 3, 4, 5, 6].map(i => box(4 + i * 8.2, 52 - 5 * i - 8, 6.4, 5 * i + 8, i < 6 ? 'X' : 'B')).join(''),
  two: `${box(6, 16, 22, 22, 'W')}${box(36, 16, 22, 22, 'B')}<path d="M37 48l7 7 13-13" ${S}/>`,
};
const glyph = name => `<svg class="lglyph" viewBox="0 0 64 64" aria-hidden="true">${GLYPHS[name]}</svg>`;

const canvas = (f, size) => `<canvas data-fig="${esc(JSON.stringify({ s: f.s, p: f.p, below: f.below, left: f.left }))}" style="width:${size}px;height:${size}px" ${f.w ? `role="img" aria-label="${esc(f.w)}"` : 'aria-hidden="true"'}></canvas>`;
function one(f, size) {
  if (f === '→') return '<span class="larrow" aria-hidden="true">→</span>';
  if (f.g) return glyph(f.g);
  if (f.bars) { const most = Math.max(...f.bars.map(r => sum(r[1].map(x => x[0]))));
    return `<figure class="lfig wide lbars">${f.bars.map(([name, parts, end]) => `<div class="lbar"><span>${esc(name)}</span><div class="ltrack" style="width:${Math.round(100 * sum(parts.map(x => x[0])) / most)}%">${parts.map(([w, kind, words]) => `<i class="${kind}" style="flex:${w} 1 0">${words ? esc(words) : ''}</i>`).join('')}</div>${end ? `<b>${esc(end)}</b>` : ''}</div>`).join('')}${note(f)}</figure>`; }
  if (f.scale) { const most = Math.max(...f.scale.map(r => r[1]));
    return `<figure class="lfig wide lbars">${f.scale.map(([name, n, words]) => `<div class="lbar"><span>${esc(name)}</span><div class="ltrack" style="width:${Math.round(100 * n / most)}%"><i class="a" style="flex:1"></i></div><b>${esc(words ?? String(n))}</b></div>`).join('')}${note(f)}</figure>`; }
  if (f.flow) return `<figure class="lfig wide"><div class="lflow">${f.flow.map(x => `<span>${esc(x)}</span>`).join('<i aria-hidden="true">→</i>')}</div>${note(f)}</figure>`;
  if (f.chips) return `<figure class="lfig wide"><div class="lflow alg">${f.chips.map(x => `<span>${esc(x)}</span>`).join('')}</div>${note(f)}</figure>`;
  if (f.ring) return `<figure class="lfig">${ringSvg(f)}${note(f)}</figure>`;
  return `<figure class="lfig">${canvas(f, size)}${f.w ? `<figcaption>${esc(f.w)}</figcaption>` : ''}</figure>`;
}
export const figsHtml = (list, size = 96) => list?.length ? `<div class="lfigs${list.length > 5 ? ' many' : ''}">${list.map(f => one(f, size)).join('')}</div>` : '';
/** The picture of a row in a list of lessons; the row says the words. */
export const thumbHtml = f => `<span class="thumb" aria-hidden="true">${f ? f.g ? glyph(f.g) : canvas(f, 64) : ''}</span>`;
/** Draws the cubes in `root` that are not drawn yet. */
export function drawFigs(root) {
  root?.querySelectorAll('canvas[data-fig]').forEach(el => {
    if (!el.dataset.fig) return;                               // also in the made-up page of the tests, which has no canvases
    const f = JSON.parse(el.dataset.fig); el.removeAttribute('data-fig');
    CUBE.draw(el, stickersOf(f), { yaw: f.left ? -CUBE.cam.yaw : CUBE.cam.yaw, tilt: f.below ? -.6 : CUBE.cam.tilt }, null);
  });
}
