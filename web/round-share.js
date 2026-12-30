// A round with a friend: the line you send with your results, and reading the one you get. Pure functions: no page code.
import { EVENTS, average, best, countOf, parseTime } from './round-rules.js';

const clock = ms => { const s = Math.round(ms / 10) / 100; return s < 60 ? s.toFixed(2) : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
export const written = code => `${code.slice(0, 4)}-${code.slice(4)}`;
const one = r => r.result == null ? 'DNF' : clock(r.result) + '+'.repeat(r.pluses || 0);

/** A code of its own reads back into the same results, so the line can be compared on the other computer. */
export const lineOf = r => `Cubing Atlas, round ${written(r.code)}, ${EVENTS[r.event].name}: ${r.results.map(one).join(', ')}.`;

/** { code, results } from a text with such a line in it, or null. A copied chat may hold your own line too: `own` is left out while there is another. */
export function readLine(text, own = '', code = '') {
  const all = [...String(text ?? '').matchAll(/round\s+([0-9A-Z]{4})-?([0-9A-Z]{4}),[^:\n]*:\s*((?:(?:DNF|[\d:.]*\d\+*)(?:,\s*)?)+)/gi)];
  const theirs = all.filter(x => !own.includes(x[0])), m = theirs.filter(x => (x[1] + x[2]).toUpperCase() === code).at(-1) || theirs.at(-1) || all.at(-1);
  if (!m) return null;
  const results = m[3].split(/,\s*/).filter(Boolean).map(t => {
    const pluses = t.length - t.replace(/\++$/, '').length, ms = parseTime(t.slice(0, t.length - pluses));
    return /^DNF$/i.test(t) ? { result: null, pluses: 0 } : { result: ms || NaN, pluses };
  });
  if (!results.length || results.length > 5 || results.some(r => Number.isNaN(r.result))) return null;
  return { code: (m[1] + m[2]).toUpperCase(), results: results.map(r => ({ penalty: r.result == null ? 'DNF' : r.pluses ? '+2' : '', ...r })) };
}

/** Both sides by side: [mine, theirs] for each attempt, and who has the better result by the rules of the event. `ahead`: 'me', 'them', 'same', or '' while one side is not complete. */
export function compare(event, mine, theirs) {
  const n = countOf(event), byBest = EVENTS[event].format.startsWith('bo'), of = rs => rs.map(r => r.result);
  const total = rs => byBest ? best(of(rs)) : average(event, of(rs)), full = mine.length === n && theirs.length === n;
  const rows = Array.from({ length: Math.max(mine.length, theirs.length) }, (_, i) => [mine[i], theirs[i]].map(r => r ? one(r) : ''));
  if (!full) return { rows, ahead: '', totals: null, byBest };
  const rank = rs => [total(rs) ?? Infinity, best(of(rs)) ?? Infinity], [a, b] = [rank(mine), rank(theirs)];       // 9f: a tie goes to the better single
  const d = a[0] === b[0] ? (a[1] === b[1] ? 0 : a[1] - b[1]) : a[0] - b[0];
  return { rows, ahead: d === 0 ? 'same' : d < 0 ? 'me' : 'them', totals: [mine, theirs].map(rs => { const t = total(rs); return t == null ? 'DNF' : clock(t); }), byBest };
}
