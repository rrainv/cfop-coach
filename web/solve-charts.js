// Charts of solve times as SVG strings. Colours are the variables of style.css, so they follow the theme.

import { firstView } from './charts.js';
import { t as say } from './lang.js';                       // the translator leaves drawings alone, so words in one are translated here

export const short = ms => {
  if (ms == null) return 'DNF';
  const c = Math.round(ms / 10);
  return c < 6000 ? (c / 100).toFixed(2) : `${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, '0')}`;
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = v => +v.toFixed(1);
const frame = (name, w, h, label, body) => `<svg${firstView(name)} viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px" role="img" aria-label="${esc(say(label))}">${body}</svg>`;
const text = (x, y, s, anchor = 'start', colour = 'var(--muted)') => `<text x="${n1(x)}" y="${n1(y)}" text-anchor="${anchor}" font-size="11" fill="${colour}">${esc(say(s))}</text>`;

const range = b => b.from == null ? `under ${short(b.to)}` : b.to == null ? `${short(b.from)} and over` : `${short(b.from)} to ${short(b.to)}`;

/** `hist` is what histogram() in solve-stats.js returns. */
export function histogramSvg(hist, { width = 420, height = 170 } = {}) {
  const { buckets, dnf } = hist, total = buckets.reduce((a, b) => a + b.count, 0);
  if (total < 2) return '<div class="muted">Two solves are needed for a distribution.</div>';
  const top = Math.max(...buckets.map(b => b.count)), most = buckets.find(b => b.count === top);
  const left = 8, floor = height - 20, tall = floor - 18, cw = (width - 2 * left) / buckets.length;
  const bars = buckets.map((b, i) => {
    const h = tall * b.count / top, x = left + i * cw;
    return `<rect class="bar-of" x="${n1(x + 1)}" y="${n1(floor - h)}" width="${n1(Math.max(1, cw - 2))}" height="${n1(h)}" rx="2" fill="var(--accent)" opacity="${b.from == null || b.to == null ? .4 : .75}"><title>${say(`${range(b)}: ${b.count}`)}</title></rect>`
      + (b === most ? text(x + cw / 2, floor - h - 4, String(b.count), 'middle', 'var(--fg)') : '');
  }).join('');
  // at most about five numbers under the bars, at the left edge of their bucket
  const every = Math.ceil(buckets.length / 5);
  const marks = buckets.map((b, i) => i % every || b.from == null ? '' : text(left + i * cw, height - 5, short(b.from))).join('');
  const label = `Distribution of ${total} solves. Most, ${top}, are ${range(most)}.${dnf ? ` ${dnf} DNF not shown.` : ''}`;
  return frame('spread', width, height, label, `<line x1="${left}" x2="${width - left}" y1="${floor}" y2="${floor}" stroke="var(--line)"/>${bars}${marks}`);
}

/** `trend` from trend() and `record` from records() in solve-stats.js: the median of each block, the middle half
 *  around it, and the record single as a line that steps down. */
export function trendSvg(trend, record = [], { width = 760, height = 240 } = {}) {
  const blocks = trend.blocks.filter(b => b.median != null);
  if (!blocks.length) return '<div class="muted">No solves yet.</div>';
  const n = trend.blocks[trend.blocks.length - 1].to + 1, last = blocks[blocks.length - 1], best = record.length ? record[record.length - 1] : null;
  const low = Math.min(...blocks.map(b => b.q1), best ? best.value : Infinity), high = Math.max(...blocks.map(b => b.q3));
  const room = (high - low || 1000) * .08, lo = Math.max(0, low - room), hi = high + room;
  const pad = { l: 48, r: 10, t: 22, b: 22 };
  const x = i => pad.l + (n === 1 ? .5 : i / (n - 1)) * (width - pad.l - pad.r);
  const y = v => pad.t + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (height - pad.t - pad.b);   // early records stay on the top edge
  const grid = [0, .25, .5, .75, 1].map(t => { const v = lo + (hi - lo) * t; return `<line x1="${pad.l}" x2="${width - pad.r}" y1="${n1(y(v))}" y2="${n1(y(v))}" stroke="var(--line)"/>${text(pad.l - 5, y(v) + 4, short(v), 'end')}`; }).join('');
  // the first and last block reach the ends of the axis; a single block is a flat line across it
  const line = f => (blocks.length === 1 ? [[0, blocks[0]], [n - 1, blocks[0]]]
    : blocks.map((k, i) => [i === 0 ? k.from : i === blocks.length - 1 ? k.to : (k.from + k.to) / 2, k]))
    .map(([i, k]) => `${n1(x(i))},${n1(y(k[f]))}`).join(' ');
  const upper = line('q3'), lower = line('q1').split(' ').reverse().join(' ');
  const band = `<polygon points="${upper} ${lower}" fill="var(--muted)" opacity=".22"/>`;
  const median = `<polyline pathLength="1" points="${line('median')}" fill="none" stroke="var(--accent)" stroke-width="1.8"/>`;
  let steps = '';
  record.forEach((r, i) => { steps += i ? `H${n1(x(r.index))}V${n1(y(r.value))}` : `M${n1(x(r.index))},${n1(y(r.value))}`; });
  const day = ts => ts ? `, ${String(ts).slice(0, 10)}` : '';
  const recordLine = record.length ? `<path d="${steps}H${n1(x(n - 1))}" fill="none" stroke="var(--ok)" stroke-width="1.6" stroke-dasharray="5 3"/>`
    + record.slice(-60).map(r => `<circle cx="${n1(x(r.index))}" cy="${n1(y(r.value))}" r="3" fill="var(--ok)"><title>${say(`Record ${short(r.value)}, solve ${r.index + 1}${esc(day(r.ts))}`)}</title></circle>`).join('') : '';
  const titles = trend.blocks.filter(b => b.median != null).map(b => `<rect x="${n1(x(b.from))}" y="${pad.t}" width="${n1(Math.max(1, x(b.to) - x(b.from)))}" height="${height - pad.t - pad.b}" fill="transparent"><title>${say(`Solves ${b.from + 1} to ${b.to + 1}: median ${short(b.median)}, middle half ${short(b.q1)} to ${short(b.q3)}${b.dnf ? `, ${b.dnf} DNF` : ''}`)}</title></rect>`).join('');
  const part = (s, colour) => `<tspan dx="${s === 'line: median' ? 0 : 18}" fill="${colour}">${esc(say(s))}</tspan>`;
  const legend = `<text x="${pad.l}" y="13" font-size="11">${part('line: median', 'var(--fg)')}${part('band: middle half', 'var(--muted)')}${record.length ? part('dashed: record single', 'var(--ok)') : ''}</text>`;
  const label = `Trend over ${n} solves in blocks of ${trend.size}. Latest median ${short(last.median)}.${best ? ` Record single ${short(best.value)}.` : ''}`;
  return frame('medians', width, height, label, `${grid}${band}${median}${titles}${recordLine}${legend}${text(pad.l, height - 5, 'solve 1')}${text(width - pad.r, height - 5, `solve ${n}`, 'end')}`);
}
