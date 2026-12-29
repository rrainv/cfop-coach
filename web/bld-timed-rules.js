// Which pairs a timed round takes, and what your times say. Without page code, so tests/test_bld_timed.py can run it.
import { middle } from './coach-notes.js';

/** How long an alg of `moves` turns takes next to one of `usual` turns: a fixed part for recalling and starting it, and the rest by its turns. */
const share = (moves, usual) => moves && usual ? .4 + .6 * moves / usual : 1;
const usualMoves = (ids, moves) => ids.length ? middle(ids.map(id => moves[id] || 0)) : 0;

export const ROUND = 10, AGAIN = 2, LAST = 3, SLOW = 1.3, ENOUGH = 5;

/** {id: {ms, tries, wrong, at}}: the middle of your last three good tries of each case, and when you last timed it.
 *  `rounds` as /api/rounds gives them, oldest first: one case and one try each. */
export function timesOf(rounds) {
  const all = {};
  rounds.forEach((r, at) => { const x = all[r.ids[0]] ||= { good: [], tries: 0, wrong: 0 }; x.tries++; x.at = at; x.last = !r.wrong; if (r.wrong) x.wrong++; else x.good.push(r.ms); });
  return Object.fromEntries(Object.entries(all).map(([id, x]) => [id, { ms: x.good.length ? middle(x.good.slice(-LAST)) : null, tries: x.tries, wrong: x.wrong, at: x.at, failed: !x.last }]));
}
const shuffled = (list, rnd) => list.map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/** Up to ten cases: half of them the ones that went wrong last time and then the slowest for their length, three you never timed, and
 *  the rest the ones you timed longest ago. `moves` is {id: number of turns}. */
export function dealTimed(ids, times, moves = {}, rnd = Math.random) {
  const out = [], take = (list, n) => { for (const x of list) { if (n <= 0 || out.length >= ROUND) return; if (!out.includes(x)) { out.push(x); n--; } } };
  const timed = ids.filter(id => times[id]), mid = usualMoves(ids, moves), weight = id => times[id].failed || times[id].ms === null ? Infinity : times[id].ms / share(moves[id], mid);
  const slow = [...timed].sort((a, b) => weight(b) === weight(a) ? times[a].at - times[b].at : weight(b) - weight(a)), fresh = shuffled(ids.filter(id => !times[id]), rnd);
  take(slow, ROUND / 2); take(fresh, 3); take([...timed].sort((a, b) => times[a].at - times[b].at), ROUND); take(fresh, ROUND);
  return shuffled(out, rnd);
}
/** The two that come once more at the end: first what went wrong, then the slowest. The last one of the round comes second, so
 *  that it does not follow at once. A round of three or fewer has none. */
export function onceMore(tries, moves = {}) {
  if (tries.length < 4) return [];
  const mid = usualMoves(tries.map(t => t.id), moves), took = t => t.ms / share(moves[t.id], mid), last = tries[tries.length - 1];
  return [...tries].sort((a, b) => a.ok - b.ok || took(b) - took(a)).slice(0, AGAIN).sort((a, b) => (a === last) - (b === last)).map(t => t.id);
}

/** The cases that take clearly longer than is usual for you at their length, the slowest first, and your usual time for an alg of `moves` turns. Null until five cases have a time. */
export function slowOnes(ids, times, moves = {}) {
  const have = ids.filter(id => times[id]?.ms != null); if (have.length < ENOUGH) return null;
  const mid = usualMoves(have, moves), took = id => times[id].ms / share(moves[id], mid), usual = middle(have.map(took));
  return { usual, moves: Math.round(mid), timed: have.length, slow: have.filter(id => took(id) > usual * SLOW).sort((a, b) => took(b) - took(a)) };
}
