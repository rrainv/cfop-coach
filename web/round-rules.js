// The rules of a competition round, after the WCA Regulations (9b, 9f, 9g, A1a, A3, A4). Pure functions: no page code.
// Times are milliseconds. A result of null is a DNF.

/** format: 'ao5' drops best and worst, 'mo3' takes all three. 'bo5' (9b3a) is ranked by the best; its average of 5 is shown but does not count (9b3b).
 *  'bo3' is ranked by the best of 3, with the mean shown beside it. noLimit: the organisers set the limit, so none is assumed. */
export const EVENTS = {
  '3x3': { name: '3x3', format: 'ao5' }, '2x2': { name: '2x2', format: 'ao5' }, '4x4': { name: '4x4', format: 'ao5' }, '5x5': { name: '5x5', format: 'ao5' },
  '6x6': { name: '6x6', format: 'mo3' }, '7x7': { name: '7x7', format: 'mo3' }, '3x3-oh': { name: 'One-handed', format: 'ao5' },
  '3bld': { name: 'Blindfolded', format: 'bo5', noInspection: true }, pyra: { name: 'Pyraminx', format: 'ao5' }, skewb: { name: 'Skewb', format: 'ao5' },
  '4bld': { name: '4x4 blindfolded', format: 'bo3', noInspection: true, noLimit: true }, '5bld': { name: '5x5 blindfolded', format: 'bo3', noInspection: true, noLimit: true },
  megaminx: { name: 'Megaminx', format: 'ao5' }, square1: { name: 'Square-1', format: 'ao5' }, fto: { name: 'FTO', format: 'ao5' },
};
export const SESSION = 'competition rounds';
export const DEFAULT_LIMIT = 600000;                       // A1a1: 10 minutes an attempt unless the organisers say otherwise
export const countOf = event => ['mo3', 'bo3'].includes(EVENTS[event].format) ? 3 : 5;
/** 9b: a cutoff phase is two attempts before an average of 5, one before a mean of 3; 9b3 has none for blindfolded (0). */
export const cutoffAttempts = event => ({ ao5: 2, mo3: 1, bo5: 0, bo3: 0 })[EVENTS[event].format];

/** A3a, A4d: inspection time used when the solve starts. */
export const inspectionPenalty = ms => ms >= 17000 ? 'DNF' : ms >= 15000 ? '+2' : '';

/** 9f1, 9f2: a single time is truncated, to hundredths under 10 minutes and to seconds from there. */
export const truncate = ms => { const unit = ms >= 600000 ? 1000 : 10; return Math.floor(Math.round(ms) / unit) * unit; };
const roundAverage = ms => { const unit = ms >= 600000 ? 1000 : 10; return Math.round(ms / unit) * unit; };

/** One attempt as it is scored and as it is stored.
 *  time: what the clock showed; inspection: '', '+2' or 'DNF'; plus2 and dnf: given by the judge after the solve.
 *  Penalties add up (A4e). The stored solve knows only one '+2', so a second one is added into time_ms.
 *  A1a4, A1a5: the time with its penalties must be under the limit. */
export function attempt({ time, inspection = '', plus2 = false, dnf = false, limit = 0 }) {
  const raw = truncate(time), pluses = (inspection === '+2' ? 1 : 0) + (plus2 ? 1 : 0), final = raw + 2000 * pluses;
  const late = !!limit && final >= limit, out = dnf || inspection === 'DNF' || late;
  return { time_ms: raw + 2000 * Math.max(0, pluses - 1), penalty: out ? 'DNF' : pluses ? '+2' : '', result: out ? null : final, late, pluses };
}

export function best(results) { const ok = results.filter(r => r != null); return ok.length ? Math.min(...ok) : null; }

/** The average or mean of a full set of results; null is DNF (9f8 to 9f11). */
export function average(event, results) {
  const trim = ['mo3', 'bo3'].includes(EVENTS[event].format) ? 0 : 1;
  if (results.filter(r => r == null).length > trim) return null;
  const sorted = results.map(r => r ?? Infinity).sort((a, b) => a - b).slice(trim, results.length - trim);
  return roundAverage(sorted.reduce((a, b) => a + b, 0) / sorted.length);
}

/** 9g. cutoff: {attempts, time} or null. 'none' | 'open' | 'made' | 'missed'. A result must be strictly under the time. */
export function cutoffState(results, cutoff) {
  if (!cutoff?.time) return 'none';
  if (results.slice(0, cutoff.attempts).some(r => r != null && r < cutoff.time)) return 'made';
  return results.length < cutoff.attempts ? 'open' : 'missed';
}

/** Where the round stands. average is undefined when there is none to have (not finished, or cutoff missed). */
export function standing(event, results, cutoff) {
  const n = countOf(event), cut = cutoffState(results, cutoff), over = cut === 'missed' || results.length >= n;
  return { n, cutoff: cut, over, best: best(results), average: results.length >= n && cut !== 'missed' ? average(event, results) : undefined };
}

/** The best and worst average or mean still possible part way through: the rest all instant, or all DNF. null when there is nothing to say. */
export function possible(event, results) {
  const left = countOf(event) - results.length;
  if (left <= 0 || !results.length) return null;
  return { best: average(event, [...results, ...Array(left).fill(0)]), worst: average(event, [...results, ...Array(left).fill(null)]) };
}

/** Seconds, m:ss.cc or h:mm:ss. Returns milliseconds, 0 for an empty field, NaN for anything else. */
export function parseTime(text) {
  const v = String(text ?? '').trim().replace(',', '.');
  if (!v) return 0;
  const m = v.match(/^(?:(?:(\d+):)?(\d+):)?(\d+(?:\.\d+)?)$/);
  if (!m || (m[2] !== undefined && +m[3] >= 60) || (m[1] !== undefined && +m[2] >= 60)) return NaN;
  const ms = Math.round(((+(m[1] || 0) * 60 + +(m[2] || 0)) * 60 + +m[3]) * 1000);
  return ms > 0 ? ms : NaN;
}

/** The usual average in practice: the last 50 finished solves, the fastest and slowest 5% left out. null below 5 solves.
 *  solves: stored solves, newest first. */
export function usual(solves) {
  const t = solves.filter(s => s.penalty !== 'DNF').slice(0, 50).map(s => s.time_ms + (s.penalty === '+2' ? 2000 : 0)).sort((a, b) => a - b);
  if (t.length < 5) return null;
  const trim = Math.ceil(t.length * 0.05), kept = t.slice(trim, t.length - trim);
  return Math.round(kept.reduce((a, b) => a + b, 0) / kept.length);
}

/** How the last rounds went against practice: the mean difference over those that have both numbers. rounds: [{average, usual}], oldest first. */
export function againstPractice(rounds, last = 5) {
  const both = rounds.filter(r => r.average != null && r.usual != null).slice(-last);
  return both.length ? { rounds: both.length, diff: Math.round(both.reduce((a, r) => a + r.average - r.usual, 0) / both.length) } : null;
}
