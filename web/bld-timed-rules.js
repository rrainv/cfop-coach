// Which pairs a timed round takes, and what your times say. Without page code, so tests/test_bld_timed.py can run it.
import { middle } from './coach-notes.js';

export const ROUND = 10, AGAIN = 2, LAST = 3, SLOW = 1.3, ENOUGH = 5;

/** {id: {ms, tries, wrong, at}}: the middle of your last three good tries of each case, and when you last timed it.
 *  `rounds` as /api/rounds gives them, oldest first: one case and one try each. */
export function timesOf(rounds) {
  const all = {};
  rounds.forEach((r, at) => { const x = all[r.ids[0]] ||= { good: [], tries: 0, wrong: 0 }; x.tries++; x.at = at; x.last = !r.wrong; if (r.wrong) x.wrong++; else x.good.push(r.ms); });
  return Object.fromEntries(Object.entries(all).map(([id, x]) => [id, { ms: x.good.length ? middle(x.good.slice(-LAST)) : null, tries: x.tries, wrong: x.wrong, at: x.at, failed: !x.last }]));
}
const shuffled = (list, rnd) => list.map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/** Up to ten cases: half of them the ones that went wrong last time and then the slowest, three you never timed, and the rest the ones you
 *  timed longest ago. */
export function dealTimed(ids, times, rnd = Math.random) {
  const out = [], take = (list, n) => { for (const x of list) { if (n <= 0 || out.length >= ROUND) return; if (!out.includes(x)) { out.push(x); n--; } } };
  const timed = ids.filter(id => times[id]), weight = id => times[id].failed || times[id].ms === null ? Infinity : times[id].ms;
  const slow = [...timed].sort((a, b) => weight(b) === weight(a) ? times[a].at - times[b].at : weight(b) - weight(a)), fresh = shuffled(ids.filter(id => !times[id]), rnd);
  take(slow, ROUND / 2); take(fresh, 3); take([...timed].sort((a, b) => times[a].at - times[b].at), ROUND); take(fresh, ROUND);
  return shuffled(out, rnd);
}
/** The two that come once more at the end: first what went wrong, then the slowest. Not in a round so short that they would follow at once. */
export const onceMore = tries => tries.length < 4 ? [] : [...tries].sort((a, b) => a.ok - b.ok || b.ms - a.ms).filter(t => t !== tries[tries.length - 1]).slice(0, AGAIN).map(t => t.id);

/** The cases that take clearly longer than your usual one, the slowest first, and that usual time. Null until five cases have a time. */
export function slowOnes(ids, times) {
  const have = ids.filter(id => times[id]?.ms != null); if (have.length < ENOUGH) return null;
  const usual = middle(have.map(id => times[id].ms));
  return { usual, timed: have.length, slow: have.filter(id => times[id].ms > usual * SLOW).sort((a, b) => times[b].ms - times[a].ms) };
}
