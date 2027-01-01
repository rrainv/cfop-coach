// Tiny dependency-free SVG charts.
import { t as say } from './lang.js';
const sec = v => (v / 1000).toFixed(2);
const drawn = new Set();                                       // charts that have drawn themselves once
export const firstView = name => drawn.has(name) ? '' : (drawn.add(name), ' class="drawin"');

/** The lowest and highest time the scale shows. One time far from all others (a start by mistake, a cube that fell apart)
 *  would press the rest into a line, so the scale ends three middle halves away from the middle half. */
export function scaleOf(values) {
  const v = values.filter(t => t != null).sort((a, b) => a - b), at = p => v[Math.round(p * (v.length - 1))];
  if (v.length < 12) return [v[0], v.at(-1)];
  const room = 3 * Math.max(at(.75) - at(.25), at(.5) * .05), lo = at(.25) - room, hi = at(.75) + room;
  return [v.find(t => t >= lo), v.findLast(t => t <= hi)];
}
/** Trend chart: raw solves as dots, a small arrow at the edge for one outside the scale, ao5 / ao12 / ao100 as lines. DNF (null) = red tick on the baseline. */
export function trendChart(s, w = 926, h = 240) {
  const n = s.times.length; if (!n) return '<div class="muted">No solves yet.</div>';
  const all = [...s.times, ...s.ao5, ...s.ao12, ...s.ao100].filter(v => v != null);
  const [lo, hi] = scaleOf(s.times.some(v => v != null) ? s.times : all), pad = { l: 44, r: 10, t: 28, b: 24 };
  const x = i => pad.l + (n === 1 ? (w - pad.l - pad.r) / 2 : i * (w - pad.l - pad.r) / (n - 1));
  const y = v => pad.t + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / ((hi - lo) || 1)) * (h - pad.t - pad.b);
  const arrow = (v, i) => { const up = v > hi ? 1 : -1, yy = y(v); return `<path class="offscale" d="M${(x(i) - 4).toFixed(1)},${yy + 3 * up}h8l-4,${-7 * up}z" fill="var(--muted)"><title>${sec(v)}</title></path>`; };
  const line = (arr, col) => { let d = '', pen = false; arr.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }); return d ? `<path d="${d}" pathLength="1" fill="none" stroke="${col}" stroke-width="1.8"/>` : ''; };
  const grid = [0, .25, .5, .75, 1].map(t => { const v = lo + (hi - lo) * t, yy = y(v); return `<line x1="${pad.l}" x2="${w - pad.r}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${pad.l - 4}" y="${yy + 3}" text-anchor="end" font-size="12" fill="var(--muted)">${sec(v)}</text>`; }).join('');
  const dots = s.times.map((v, i) => v == null ? `<line class="dnf" x1="${x(i)}" x2="${x(i)}" y1="${h - pad.b - 8}" y2="${h - pad.b}" stroke="var(--bad)"/>` : v < lo || v > hi ? arrow(v, i) : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2" fill="var(--muted)"/>`).join('');
  const pbs = s.pbs.filter(p => p.index >= 0).map(p => `<circle cx="${x(p.index).toFixed(1)}" cy="${y(p.time_ms).toFixed(1)}" r="4" fill="none" stroke="var(--ok)" stroke-width="1.6"><title>PB ${sec(p.time_ms)}</title></circle>`).join('');
  return `<svg${firstView('trend')} viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px">${grid}${dots}${line(s.ao100, 'var(--k-pll)')}${line(s.ao12, 'var(--k-sune)')}${line(s.ao5, 'var(--accent)')}${pbs}
    <text x="${pad.l}" y="${h - 4}" font-size="12" fill="var(--muted)">${say(`solve 1 … ${n}`)}</text>
    <g font-size="12"><text x="${w - 236}" y="14" fill="var(--accent)">— ao5</text><text x="${w - 174}" y="14" fill="var(--k-sune)">— ao12</text><text x="${w - 105}" y="14" fill="var(--k-pll)">— ao100</text><text x="${w - 34}" y="14" fill="var(--ok)">◯ PB</text></g></svg>`;
}

export function histogram(times, w = 380, h = 150) {
  const v = times.filter(t => t != null); if (v.length < 2) return '<div class="muted">Need 2+ solves.</div>';
  const lo = Math.min(...v), hi = Math.max(...v), bins = Math.min(14, Math.max(4, Math.round(Math.sqrt(v.length)))), bw = ((hi - lo) || 1) / bins;
  const c = Array(bins).fill(0); v.forEach(t => c[Math.min(bins - 1, Math.floor((t - lo) / bw))]++);
  const m = Math.max(...c), cw = (w - 20) / bins;
  return `<svg${firstView('histogram')} viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px">${c.map((k, i) => `<rect class="bar-of" x="${10 + i * cw}" y="${h - 20 - (h - 34) * k / m}" width="${cw - 2}" height="${(h - 34) * k / m}" fill="var(--accent)" opacity=".75"><title>${sec(lo + i * bw)}–${sec(lo + (i + 1) * bw)}s: ${k}</title></rect>`).join('')}
    <text x="10" y="${h - 4}" font-size="12" fill="var(--muted)">${sec(lo)}</text><text x="${w - 10}" y="${h - 4}" font-size="12" text-anchor="end" fill="var(--muted)">${sec(hi)}</text></svg>`;
}

/** Recognising time and doing time as two lines on one scale that starts at 0. Each is its own last answers, newest at
 *  the right. A line needs two values. */
export function twoLines(recog, exec, w = 220, h = 44) {
  const lines = [['recog', 'Recognising', recog, 'var(--muted)', '4 3'], ['exec', 'Doing the alg', exec, 'var(--accent)', '']].filter(l => l[2]?.length > 1);
  if (!lines.length) return '';
  const hi = Math.max(...lines.flatMap(l => l[2])) || 1, n = Math.max(...lines.map(l => l[2].length));
  const x = i => 2 + i * (w - 4) / (n - 1), y = v => h - 2 - v / hi * (h - 4);
  const path = v => v.map((t, i) => `${i ? 'L' : 'M'}${x(n - v.length + i).toFixed(1)},${y(t).toFixed(1)}`).join('');
  return `<div class="lines"><svg width="${w}" height="${h}" role="img" aria-label="Recognising and doing times">${lines.map(l => `<path d="${path(l[2])}" fill="none" stroke="${l[3]}" stroke-width="1.6" stroke-dasharray="${l[4]}"/>`).join('')}</svg>
    <div class="muted">${lines.map(l => `<span><svg width="18" height="8" aria-hidden="true"><path d="M0,4H18" stroke="${l[3]}" stroke-width="1.6" stroke-dasharray="${l[4]}"/></svg> ${l[1]}, last ${l[2].length}, average ${sec(l[2].reduce((a, b) => a + b, 0) / l[2].length)} s</span>`).join('')}</div></div>`;
}

/** Sparkline of a list of ms values (per-case telemetry). */
export function spark(vals, w = 160, h = 34) {
  if (!vals || vals.length < 2) return '<span class="muted">not enough data</span>';
  const lo = Math.min(...vals), hi = Math.max(...vals), x = i => 2 + i * (w - 4) / (vals.length - 1), y = v => 2 + (1 - (v - lo) / ((hi - lo) || 1)) * (h - 4);
  return `<svg width="${w}" height="${h}"><path d="${vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}" fill="none" stroke="var(--accent)" stroke-width="1.6"/></svg>`;
}
