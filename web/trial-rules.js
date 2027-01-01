// The rules of "Which alg is faster?", without page code, so tests/test_alg_trial.py can run them.
import { middle } from './coach-notes.js';

export const ROUNDS = 6, MOST = 4, KEPT = 60;
const ALPHA = 0.05;

/** One round: every alg once in a random order. From three algs on never the same alg twice in a row; with two that rule would leave
 *  one order only, and the second alg would always have the warmer hands. */
export function dealRound(n, last = -1, rnd = Math.random) {
  const all = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  if (n > 2 && all[0] === last) all.push(all.shift());
  return all;
}

/** How likely it is to win at least `won` of `n` rounds when both algs are equally fast. */
export function byChance(won, n) {
  let sum = 0, ways = 1;                                       // ways = n over k
  for (let k = 0; k <= n; k++) { if (k >= won) sum += ways; ways = ways * (n - k) / (k + 1); }
  return sum / 2 ** n;
}

/** `times[alg]` = the time of each round in ms. -> {mid: [ms], order: [alg, the fastest first], clear, won, rounds, behind: [alg]}
 *  `clear` only when the fastest beats every other alg in so many rounds that luck is a poor explanation. Of two
 *  algs either could have been the fastest, so it counts twice; to beat two or three others by luck is rarer already.
 *  `behind`: when it is not clear, the algs that lost to the fastest too often for luck. There are many pairs to look at, so this asks for more. */
export function verdict(times) {
  const mid = times.map(t => Math.round(middle(t))), order = mid.map((_, i) => i).sort((a, b) => mid[a] - mid[b]), rounds = Math.min(...times.map(t => t.length));
  const wins = order.slice(1).map(o => times[order[0]].slice(0, rounds).filter((t, r) => t < times[o][r]).length);
  const clear = wins.every(w => byChance(w, rounds) * (times.length === 2 ? 2 : 1) <= ALPHA);
  return { mid, order, rounds, won: Math.min(...wins), clear, behind: clear ? [] : order.slice(1).filter((_, i) => byChance(wins[i], rounds) * 4 <= ALPHA) };
}

/** The results of earlier trials, by case; the oldest ones go first when there are too many. */
export function keepResult(all, key, result) {
  const rest = Object.entries(all && typeof all === 'object' && !Array.isArray(all) ? all : {}).filter(([k]) => k !== key).slice(-(KEPT - 1));
  return Object.fromEntries([...rest, [key, result]]);
}
