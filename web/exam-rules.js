// The rules of a set exam, without page code, so tests/test_exam.py can run them.
import { middle } from './coach-notes.js';

export const SIZES = [10, 20, 50, 100], MOST = 300, LONGEST = 3600000;
export const ENOUGH = 5;                                           // fewer good cases than this have no usual pace
const SEEING = 6, SLOW = 1.5;                                      // seeing the case takes about as long as this many moves

/** The cases of an exam in the order they come: all of them, or `n` picked at random. */
export function deal(cases, n = MOST, rnd = Math.random) {
  const out = [...cases];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, Math.min(n || MOST, MOST));
}
/** How each case went, from `tries` = [{ms, moves, wrong}] with ms null when the clock was interrupted: 'fine', 'slow' or 'wrong'.
 *  Slow is measured against your own middle pace in this exam, with the length of the alg counted in. */
export function judge(tries) {
  const pace = t => t.ms / (t.moves + SEEING), good = tries.filter(t => !t.wrong && t.ms), usual = good.length >= ENOUGH ? middle(good.map(pace)) : Infinity;
  return tries.map(t => t.wrong ? 'wrong' : t.ms && pace(t) > SLOW * usual ? 'slow' : 'fine');
}
/** The time for the whole set, or null when a case has none. */
export const wholeTime = tries => tries.length && tries.every(t => t.ms) ? tries.reduce((n, t) => n + t.ms, 0) : null;
