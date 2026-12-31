// The arithmetic of the two questions on Statistics: when could you reach a time, and which of two sessions is faster. No page code.

export const WEEKS = 6, SPAN = 8, SOLVES = 100;
const FAR = 1096;                                              // days: three years
const DAY = 86400000, OLD = 63;                                // days since the start of your last week with enough solves

/** The value at a part `p` (0 to 1) of a list, between the two nearest ones. */
export function quantile(values, p) {
  const s = [...values].sort((a, b) => a - b), at = (s.length - 1) * p, low = Math.floor(at);
  return s[low] + (s[Math.min(low + 1, s.length - 1)] - s[low]) * (at - low);
}
export const median = values => quantile(values, 0.5);

/** When the time `goal` (ms) could be reached, from [{week: 'YYYY-MM-DD', n, median}] in order of time. Days are counted from now.
 *  kind: weeks {have}, span, solves, old (none lately), reached, flat (no faster lately), far, past, early {from}, range {from, to}. */
export function forecast(weeks, goal, now = Date.now()) {
  if (weeks.length < WEEKS) return { kind: 'weeks', have: weeks.length };
  const days = weeks.map(w => Math.round((Date.parse(w.week) - Date.parse(weeks[0].week)) / DAY));
  const span = days[days.length - 1];
  if (span / 7 + 1 < SPAN) return { kind: 'span' };
  if (weeks.reduce((n, w) => n + w.n, 0) < SOLVES) return { kind: 'solves' };
  if (now - Date.parse(weeks[weeks.length - 1].week) > OLD * DAY) return { kind: 'old' };      // what you can do today is not known
  const logs = weeks.map(w => Math.log(w.median)), slopes = [];
  for (let i = 0; i < weeks.length; i++) for (let j = i + 1; j < weeks.length; j++) if (days[j] !== days[i]) slopes.push((logs[j] - logs[i]) / (days[j] - days[i]));
  const level = median(weeks.slice(-3).map(w => w.median));
  if (level <= goal) return { kind: 'reached', level };
  const flat = -1e-9, mid = median(slopes), fast = quantile(slopes, 0.2), slow = quantile(slopes, 0.8);
  if (!(mid < flat)) return { kind: 'flat', level };
  const need = Math.log(goal / level), from = need / Math.min(fast, mid), to = slow < flat ? need / slow : Infinity;
  if (from > FAR) return { kind: 'far', level };
  if (from > 2 * span) return { kind: 'past', level };       // you improve more slowly as you get faster: no further than twice what is known
  return to > Math.min(2 * span, FAR) ? { kind: 'early', from, level } : { kind: 'range', from, to, level };
}

/** Mann-Whitney U, two-sided, normal approximation with the correction for ties. */
export function mannWhitney(a, b) {
  const n = a.length, m = b.length, all = [...a.map(v => [v, 0]), ...b.map(v => [v, 1])].sort((x, y) => x[0] - y[0]);
  let ranks = 0, ties = 0;
  for (let i = 0, j; i < all.length; i = j) {
    for (j = i + 1; j < all.length && all[j][0] === all[i][0]; j++);
    const rank = (i + j + 1) / 2, t = j - i;                   // places i+1 to j share their middle rank
    ties += t * t * t - t;
    for (let k = i; k < j; k++) if (!all[k][1]) ranks += rank;
  }
  const u = ranks - n * (n + 1) / 2, N = n + m, variance = n * m / 12 * (N + 1 - ties / (N * (N - 1)));
  if (!(variance > 0)) return { u, z: 0, p: 1 };
  const z = Math.max(0, Math.abs(u - n * m / 2) - 0.5) / Math.sqrt(variance);
  return { u, z, p: erfc(z / Math.SQRT2) };
}
function erfc(x) {                                             // Numerical Recipes, good to 1.2e-7
  const t = 1 / (1 + Math.abs(x) / 2);
  const r = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

export const LAST = 100, FEWEST = 5;
/** The last 100 solves of each without DNFs (null), their medians, and whether the difference is clear; null with too few. */
export function compare(first, second) {
  const [a, b] = [first, second].map(x => x.filter(v => v != null).slice(-LAST));
  if (a.length < FEWEST || b.length < FEWEST) return null;
  const x = median(a), y = median(b);
  return { a: { n: a.length, median: x }, b: { n: b.length, median: y }, difference: x - y, clear: mannWhitney(a, b).p < 0.05 };
}
