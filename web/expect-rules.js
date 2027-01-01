// What to expect at a competition: rounds drawn from your own last solves and scored as a real round. No page code.
import { EVENTS, average, best, countOf } from './round-rules.js';

export const FEWEST = 20, DRAWS = 10000;
/** The same numbers each time for the same solves, so nothing on the page flickers. */
function dice(seed = 1) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
const ranked = (event, r) => ['bo3', 'bo5'].includes(EVENTS[event].format) ? best(r) : average(event, r);          // blindfolded counts by the best
const share = (list, test) => list.reduce((n, x) => n + test(x), 0) / list.length;

/** solves: ms, null for a DNF. {n, results (sorted, null last), low, mid, high, lucky, dnf} or null with too few. low to high is the middle half;
 *  a value is null where that part of the rounds is DNF. */
export function expect(event, solves, draws = DRAWS) {
  if (solves.length < FEWEST) return null;
  const roll = dice(solves.length), n = countOf(event), results = [];
  for (let i = 0; i < draws; i++) results.push(ranked(event, Array.from({ length: n }, () => solves[Math.floor(roll() * solves.length)])));
  results.sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  const at = p => results[Math.floor(p * (draws - 1))];
  return { n: solves.length, results, lucky: at(.1), low: at(.25), mid: at(.5), high: at(.75), dnf: share(results, r => r === null) };
}
/** An attempt at or over the time limit is a DNF. 0 is no limit. */
export const within = (solves, limit) => limit ? solves.map(x => x !== null && x >= limit ? null : x) : solves;
/** How often the cutoff is made: one attempt strictly under it is enough. */
export const makesCutoff = (solves, { attempts, time }) => 1 - (1 - share(solves, x => x !== null && x < time)) ** attempts;
/** How often a round ends under a time. */
export const under = (expected, ms) => share(expected.results, r => r !== null && r < ms);
/** In words that do not promise more than a draw can know. */
export const percent = p => p < .01 ? 'less than 1%' : p > .99 ? 'more than 99%' : `about ${Math.round(p * 100)}%`;
