// How a time is written everywhere: two decimals or three, as chosen in Settings. Times are kept to the thousandth either way.
import { S } from './core.js';

const digitsNow = () => S.settings?.time_digits === 3 ? 3 : 2;

/** An average or another worked out time, rounded. `digits` when a page has its own rule, such as the competition rounds. */
export const fmt = (ms, digits = digitsNow()) => {
  if (ms == null) return '—';
  const unit = 10 ** digits, n = Math.round(ms * unit / 1000), whole = 60 * unit;      // rounded first, so it never reads 60.00 or 1:60.00
  return n < whole ? (n / unit).toFixed(digits) : `${Math.floor(n / whole)}:${(n % whole / unit).toFixed(digits).padStart(digits + 3, '0')}`;
};
/** The time of one solve: cut off where the decimals end, never rounded up. */
export const single = (ms, digits = digitsNow()) => { if (ms == null) return '—'; const step = 10 ** (3 - digits); return fmt(Math.floor(ms / step + 1e-6) * step, digits); };
/** A time you chose, such as a goal: a third decimal only when it has one. */
export const plainTime = ms => fmt(ms, ms % 10 ? 3 : 2);
export const solveStr = s => s.penalty === 'DNF' ? 'DNF' : single(s.time_ms + (s.penalty === '+2' ? 2000 : 0)) + (s.penalty === '+2' ? '+' : '');
/** Your usual time when `now` is far from it: a start by mistake, or a clock nobody stopped. Else null. `before`: the times of the
 *  solves before it, the newest first, null for a DNF. It takes eight of them to know what is usual. */
export function farOff(now, before) {
  const t = before.filter(x => x != null).slice(0, 12).sort((a, b) => a - b); if (now == null || t.length < 8) return null;
  const usual = t[t.length >> 1]; return now < usual * .4 || now > usual * 5 ? usual : null;
}
/** The smallest step a written time can take, in ms. */
export const step = () => digitsNow() === 3 ? 1 : 10;

export const RUNNING = ['tenths', 'hundredths', 'seconds', 'inspection', 'nothing'];
/** What the clock says while a solve is running. */
export const running = (ms, kind = 'tenths') => {
  if (kind === 'inspection' || kind === 'nothing') return 'solve';
  if (kind === 'hundredths') return single(ms, 2);
  if (kind === 'seconds') { const s = Math.floor(ms / 1000); return s < 60 ? String(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  return single(ms, 2).slice(0, -1);
};
