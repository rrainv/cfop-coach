// What your solves say about one sitting: are the first ones slower, and do you get slower late? No page code; tests/test_sittings.py runs it.
import { median } from './forecast-rules.js';

/** `FIRST` solves at the start, the ones after them up to `SETTLED`, and the ones after `LATE`. `SITTINGS` is the fewest that can tell. */
export const FIRST = 5, SETTLED = 30, LATE = 50, SITTINGS = 8;
const REST = 10, TAIL = 15;                                     // solves a part needs in one sitting to be counted there
const SMALL = 0.01;                                             // a hundredth of your time is nothing to act on
/** Where a bar of the picture ends, counted in solves. */
export const PARTS = [5, 10, 20, 30, 50, 75, 100];

const ok = values => values.filter(v => v != null);
/** Wilcoxon signed rank, two-sided, normal approximation with ties: are these numbers around 0? */
export function signedRank(numbers) {
  const all = numbers.filter(Boolean).map(v => [Math.abs(v), v > 0]).sort((a, b) => a[0] - b[0]), n = all.length;
  let plus = 0, ties = 0;
  for (let i = 0, j; i < n; i = j) {
    for (j = i + 1; j < n && all[j][0] === all[i][0]; j++);
    const t = j - i; ties += t * t * t - t;
    for (let k = i; k < j; k++) if (all[k][1]) plus += (i + j + 1) / 2;
  }
  const variance = n * (n + 1) * (2 * n + 1) / 24 - ties / 48;
  return variance > 0 ? Math.max(0, Math.abs(plus - n * (n + 1) / 4) - 0.5) / Math.sqrt(variance) : 0;
}
const CLEAR = 1.96;
/** Two parts of every sitting held against each other: { have, part (0.04 is 4% slower), ms, clear }, or only { have } with too few sittings. */
function against(pairs) {
  if (pairs.length < SITTINGS) return { have: pairs.length };
  const logs = pairs.map(([a, b]) => Math.log(a / b)), part = Math.exp(median(logs)) - 1;
  return { have: pairs.length, part, ms: part * median(pairs.map(p => p[1])), clear: Math.abs(part) >= SMALL && signedRank(logs) > CLEAR };
}

/** `sittings` = lists of times in order, null for a DNF. { sittings, start, late, parts }: `start` is the first five against the ones after
 *  them, `late` the ones after the fiftieth against the ones from the sixth, `parts` the picture: how far each stretch is from your usual. */
export function look(sittings) {
  const cut = (s, from, to) => ok(s.slice(from, to)), pairs = (a, b, least) => sittings.map(s => [cut(s, ...a), cut(s, ...b)]).filter(([x, y]) => x.length >= least[0] && y.length >= least[1]).map(p => p.map(median));
  const start = against(pairs([0, FIRST], [FIRST, SETTLED], [FIRST - 1, REST])), late = against(pairs([LATE, Infinity], [FIRST, LATE], [TAIL, 2 * REST]));
  const parts = PARTS.map((to, i) => {
    const from = PARTS[i - 1] || 0, got = pairs([from, to], [FIRST, SETTLED], [Math.ceil((to - from) * .6), REST]);
    return got.length < SITTINGS ? null : { from: from + 1, to, have: got.length, part: Math.exp(median(got.map(([a, b]) => Math.log(a / b)))) - 1 };
  }).filter(Boolean);
  return { sittings: sittings.length, start, late, parts };
}
