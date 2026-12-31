// Statistics over a list of solve times. Pure functions, no page code.
// A time is milliseconds with any +2 already added; null is a DNF. Lists run oldest first.
// An average is null when it is a DNF. Where there are not enough solves for it, the whole entry is null.

export const effective = s => s.penalty === 'DNF' ? null : s.time_ms + (s.penalty === '+2' ? 2000 : 0);

/** Solves dropped at each end, as in app/stats.py: 5% rounded up, at least one. */
export const trimOf = n => Math.max(1, Math.ceil(n * 0.05));

// [name, length, dropped at each end]; a mean of 3 drops nothing
export const KINDS = [['mo3', 3, 0], ['ao5', 5, 1], ['ao12', 12, 1], ['ao50', 50, 3], ['ao100', 100, 5], ['ao1000', 1000, 50]];
const kindOf = n => n === 3 ? 0 : trimOf(n);

const key = v => v == null ? Infinity : v;
const numeric = (a, b) => a < b ? -1 : a > b ? 1 : 0;           // Infinity - Infinity is not a number

export function average(values, trim = trimOf(values.length)) {
  const n = values.length;
  if (!n || n <= 2 * trim) return null;
  const kept = values.map(key).sort(numeric).slice(trim, n - trim);
  if (kept[kept.length - 1] === Infinity) return null;
  return kept.reduce((a, b) => a + b, 0) / kept.length;
}

const place = (sorted, v) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return lo; };

/** The average ending at each solve: undefined until there are n of them. The window is kept sorted as it slides. */
export function rolling(times, n, trim = kindOf(n)) {
  const out = new Array(times.length), sorted = [];
  let total = 0, dnf = 0;
  for (let i = 0; i < times.length; i++) {
    if (i >= n) {
      const old = key(times[i - n]);
      sorted.splice(place(sorted, old), 1);
      if (old === Infinity) dnf--; else total -= old;
    }
    const v = key(times[i]);
    sorted.splice(place(sorted, v), 0, v);
    if (v === Infinity) dnf++; else total += v;
    if (i < n - 1) continue;
    if (dnf > trim) { out[i] = null; continue; }
    let sum = total;
    for (let k = 0; k < trim; k++) {
      sum -= sorted[k];
      if (sorted[n - 1 - k] !== Infinity) sum -= sorted[n - 1 - k];
    }
    out[i] = sum / (n - 2 * trim);
  }
  return out;
}

// the first of equals keeps the record
function lowest(values) {
  let at = -1;
  values.forEach((v, i) => { if (v != null && (at < 0 || v < values[at])) at = i; });
  return at;
}
const span = (value, end, n) => ({ value, start: end - n + 1, end });

/** Current and best single, mo3, ao5 ... ao1000, each with the first and last solve it covers (counted from 0). */
export function averages(times) {
  const out = {};
  for (const [name, n, trim] of [['single', 1, 0], ...KINDS]) {
    if (times.length < n) { out[name] = { n, current: null, best: null }; continue; }
    const all = n === 1 ? times : rolling(times, n, trim), at = lowest(all);
    out[name] = { n, current: span(all[all.length - 1], times.length - 1, n), best: at < 0 ? null : span(all[at], at, n) };
  }
  return out;
}

const tail = (times, n) => times.length < n - 1 ? null : times.slice(times.length - (n - 1));

/** Best and worst the running average of n can be after the next solve. */
export function possible(times, n) {
  const w = tail(times, n);
  if (!w) return null;
  return { best: average([...w, 0], kindOf(n)), worst: average([...w, null], kindOf(n)) };
}

/** What a solve made better. `was` and `now`: the statistics of the session before and after it. A first value is no record,
 *  and neither is one that reads the same: `step` is the smallest part on the screen, a single is cut off there and an average rounded. */
export function newBests(was, now, step = 1) {
  const read = (k, v) => k === 'best' ? Math.floor(v / step + 1e-6) : Math.round(v / step);
  return [['single', 'best'], ...[5, 12, 50, 100].map(n => [`ao${n}`, `best_ao${n}`])].filter(([, k]) => was[k] != null && now[k] != null && read(k, now[k]) < read(k, was[k]))
    .map(([name, k]) => ({ name, was: was[k], now: now[k] }));
}

/** What the next solve has to be for the running average of n to end at `target` or under.
 *  `cut`: the clock keeps more than it shows, so every time that reads as the answer has to do.
 *  {kind: 'any'} even a DNF will do, {kind: 'none'} no time will do, {kind: 'time', ms} that time or faster. */
export function needed(times, n, target, step = 10, cut = false) {
  const w = tail(times, n);
  if (!w) return null;
  const trim = kindOf(n), after = x => average([...w, x], trim);
  const fits = v => v != null && v <= target + 1e-6;
  if (fits(after(null))) return { kind: 'any' };
  if (!fits(after(0))) return { kind: 'none' };
  let lo = 0, hi = Math.ceil((n - 2 * trim) * target / step) + 1;      // in whole steps, 10 for hundredths; the average only grows with the time
  while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (fits(after(m * step + (cut ? step - 1 : 0)))) lo = m; else hi = m - 1; }
  return { kind: 'time', ms: lo * step };
}

/** Each time the record improved, oldest first. n = 1 for singles. `ts` (same order as times) gives the dates. */
export function records(times, n = 1, ts = []) {
  const all = n === 1 ? times : rolling(times, n), out = [];
  let best = Infinity;
  all.forEach((v, i) => { if (v != null && v < best) { best = v; out.push({ index: i, value: v, ts: ts[i] ?? null }); } });
  return out;
}

// linear between the two nearest, from a sorted list
const quantile = (sorted, q) => {
  const h = (sorted.length - 1) * q, i = Math.floor(h);
  return i + 1 < sorted.length ? sorted[i] + (h - i) * (sorted[i + 1] - sorted[i]) : sorted[i];
};
const solved = times => times.filter(t => t != null).sort((a, b) => a - b);

/** Spread and consistency of the last `last` solves (all of them if left out). Half the solves lie between q1 and q3. */
export function spread(times, last) {
  const part = last ? times.slice(-last) : times, v = solved(part), n = v.length;
  const base = { count: part.length, ok: n, dnf: part.length - n };
  if (!n) return { ...base, best: null, worst: null, mean: null, sd: null, median: null, q1: null, q3: null, iqr: null, relative: null };
  const mean = v.reduce((a, b) => a + b, 0) / n;
  const median = quantile(v, .5), q1 = quantile(v, .25), q3 = quantile(v, .75);
  return { ...base, best: v[0], worst: v[n - 1], mean, sd: n > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null,
    median, q1, q3, iqr: q3 - q1, relative: median ? (q3 - q1) / median : null };
}

const WIDTHS = [10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 15000, 20000, 30000, 60000, 120000, 300000, 600000, 1800000, 3600000];

/** Buckets of a round width. A few solves far from the rest go in an open bucket at that end, so they do not flatten the others. */
export function histogram(times, { max = 16 } = {}) {
  const v = solved(times), dnf = times.length - v.length;
  if (!v.length) return { width: null, buckets: [], dnf };
  const q1 = quantile(v, .25), q3 = quantile(v, .75), reach = 3 * (q3 - q1);
  const near = v.length >= 8 && reach > 0 ? v.filter(t => t >= q1 - reach && t <= q3 + reach) : v;
  const lo = near[0], hi = near[near.length - 1];
  const most = Math.min(max, Math.max(6, Math.round(Math.sqrt(v.length))));
  const width = WIDTHS.find(w => Math.floor(hi / w) - Math.floor(lo / w) + 1 <= most) || WIDTHS[WIDTHS.length - 1];
  const start = Math.floor(lo / width) * width, count = Math.floor(hi / width) - Math.floor(lo / width) + 1, end = start + count * width;
  const buckets = Array.from({ length: count }, (_, i) => ({ from: start + i * width, to: start + (i + 1) * width, count: 0 }));
  let under = 0, over = 0;
  for (const t of v) { if (t < start) under++; else if (t >= end) over++; else buckets[Math.floor((t - start) / width)].count++; }
  if (under) buckets.unshift({ from: null, to: start, count: under });
  if (over) buckets.push({ from: end, to: null, count: over });
  return { width, buckets, dnf };
}

const SIZES = [5, 10, 12, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000];

/** The session cut into blocks of equal length, counted back from the newest so the last block is full.
 *  `change` is the median of the last block less the one before (negative: faster). */
export function trend(times, { size } = {}) {
  const n = times.length, step = size || SIZES.find(s => n / s <= 30) || SIZES[SIZES.length - 1], blocks = [];
  for (let to = n; to > 0; to -= step) {
    const from = Math.max(0, to - step), s = spread(times.slice(from, to));
    blocks.unshift({ from, to: to - 1, count: s.count, dnf: s.dnf, best: s.best, mean: s.mean, median: s.median, q1: s.q1, q3: s.q3 });
  }
  const [a, b] = blocks.slice(-2);
  const change = b && a.count === step && a.median != null && b.median != null ? b.median - a.median : null;
  return { size: step, blocks, change };
}
