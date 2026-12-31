// Averages you make yourself: mo10 leaves nothing out, ao200 the usual 5% at each end, ao12x2 two solves at each end.
import { store } from './store.js';
import { trimOf } from './solve-stats.js';

export const BUILT_IN = [['mo3', 3], ['ao5', 5], ['ao12', 12], ['ao25', 25], ['ao50', 50], ['ao100', 100], ['ao1000', 1000]];
export const MOST = 12, LONGEST = 10000;

/** { key, n, trim } or null when it is no average. */
export function readKey(key) {
  const m = String(key).match(/^(mo|ao)([1-9]\d{0,4})(?:x([1-9]\d{0,3}))?$/); if (!m || m[1] === 'mo' && m[3]) return null;
  const n = +m[2], trim = m[1] === 'mo' ? 0 : m[3] ? +m[3] : n === 3 ? 0 : trimOf(n);
  return n < 2 || n > LONGEST || n <= 2 * trim ? null : { key, n, trim };
}
/** `out`: '' for the usual 5%, or the number of solves left out at each end. */
export function keyOf(n, out) {
  const key = out === '' ? `ao${n}` : +out === 0 ? `mo${n}` : +out === trimOf(+n) ? `ao${n}` : `ao${n}x${+out}`;
  return readKey(key)?.key || null;
}
export const nameOf = key => key.replace(/x(\d+)$/, ' −$1');
export const own = () => (store.getItem('timerOwnAvg') || '').split(',').filter(k => readKey(k) && !BUILT_IN.some(([b]) => b === k)).slice(0, MOST);
export const keep = keys => store.setItem('timerOwnAvg', keys.join(','));
