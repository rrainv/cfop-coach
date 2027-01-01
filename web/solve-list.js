// What the page with all solves works out. Pure functions, no page code.
import { effective, trimOf } from './solve-stats.js';
import { esc } from './html.js';

/** Every event a solve can be saved under. The one list for Statistics and the page with all solves. */
export const EVENTS = { '3x3': '3x3', cross: 'Cross', oll: 'OLL', pll: 'PLL', ll: 'OLL→PLL', f2l: 'F2L', '3x3-oh': 'One-handed', relay: 'Relay', '3bld': '3BLD', '4bld': '4BLD', '5bld': '5BLD', 'bld-memo': 'BLD memo checks', '2x2': '2x2', '4x4': '4x4', '5x5': '5x5', '6x6': '6x6', '7x7': '7x7', pyra: 'Pyraminx', skewb: 'Skewb', megaminx: 'Megaminx', square1: 'Square-1', fto: 'FTO', coll: 'COLL', zbll: 'ZBLL', hls: 'HLS', cmll: 'CMLL', own: 'Your own cases', '2x2-ortega': '2x2 Ortega', '2x2-cll': '2x2 CLL', '2x2-eg1': '2x2 EG-1', '2x2-eg2': '2x2 EG-2', '2x2-leg1': '2x2 LEG-1', 'pyra-l4e': 'Pyraminx L4E', 'square1-ori': 'Square-1 orientation', 'square1-layer': 'Square-1 one layer', easycross: 'Easy cross', lsll: 'Last pair and last layer', corners: 'Corners only', edges: 'Edges only', rug: 'Only R and U', lse: 'Last six edges (Roux)', '4x4-edges': '4x4 with the centres done', '4x4-three': '4x4 from the 3x3 step on', '4x4-ll': '4x4 last layer', free: 'Other imported solves' };
const option = (k, name, now) => `<option value="${esc(k)}" ${k === now ? 'selected' : ''}>${esc(name)}</option>`;
/** The options of a list of events, those you have solves in first. `counts`: {event: solves}, `events`: {event: words}. */
export function eventOptions(events, now, counts = {}) {
  const all = Object.entries(events), mine = all.filter(([k]) => counts[k]), rest = all.filter(([k]) => !counts[k]);
  const part = list => list.map(([k, name]) => option(k, name, now)).join('');
  return mine.length && rest.length ? `<optgroup label="With your solves">${part(mine)}</optgroup><optgroup label="No solves yet">${part(rest)}</optgroup>` : part(all);
}
/** A session name as it is shown. The warm-up session is stored as 'warm-up' and written in the language of the app. */
export const sessionLabel = name => name === 'warm-up' ? 'Warm-up' : name === 'on-screen cube' ? 'On-screen cube' : name;
/** Seconds or m:ss.cc as milliseconds; null when it is no time above zero. */
export function parseTime(text) {
  const m = String(text).trim().replace(',', '.').match(/^(?:(\d+):)?(\d+(?:\.\d*)?|\.\d+)$/);
  if (!m || (m[1] && +m[2] >= 60)) return null;
  const ms = Math.round(((+(m[1] || 0)) * 60 + +m[2]) * 1000);
  return ms > 0 ? ms : null;
}

/** A solve's time as it is written in the list. `fmt` cuts a time off, never rounds it up. */
export const solveText = (s, fmt) => s.penalty === 'DNF' ? 'DNF' : fmt(effective(s)) + (s.penalty === '+2' ? '+' : '');

/** An average in a row: a hyphen before there are enough solves, DNF when the average is one. */
export const averageText = (value, number, n, fmt) => number < n ? '-' : value == null ? 'DNF' : fmt(value);

// two days typed into date fields, as the instants at your local midnight: from the first, up to the end of the second
const day = (text, add) => { const [y, m, d] = text.split('-').map(Number); return new Date(y, m - 1, d + add).toISOString(); };

export const NO_FILTERS = { penalty: 'all', text: '', from: '', to: '', under: '', over: '', first: null, last: null, odd: '' };
/** Solves far from those around them. The value says how many times as slow (s) or as fast (f) they are. */
export const ODD = [['', 'Any time'], ['s1.8f0.5', 'Odd times'], ['s1.7', '70% slower than those around'], ['s1.8', '80% slower than those around'], ['s1.9', '90% slower than those around'], ['s2', 'Twice as slow or more'], ['f0.6', '40% faster than those around'], ['f0.5', 'Half the time or less']];

/** The address of a page of the list (without `page`, for all the ids that match). */
export function query(event, session, filters = {}, page) {
  const f = { ...NO_FILTERS, ...filters }, q = new URLSearchParams({ event, session });
  if (page != null) q.set('page', page);
  if (f.penalty !== 'all') q.set('penalty', f.penalty);
  if (f.text) q.set('text', f.text);
  if (f.from) q.set('since', day(f.from, 0));
  if (f.to) q.set('until', day(f.to, 1));
  for (const k of ['under', 'over']) { const ms = parseTime(f[k]); if (ms != null) q.set(k, ms); }
  for (const [, k, v] of f.odd.matchAll(/([sf])([\d.]+)/g)) q.set(k === 's' ? 'slow' : 'fast', v);
  for (const k of ['first', 'last']) if (f[k] != null) q.set(k, f[k]);
  return q.toString();
}

export const filtered = filters => Object.entries(NO_FILTERS).some(([k, v]) => (filters[k] ?? v) !== v);

/** Which places of an average's solves are dropped from it: the best and the worst few. */
export function leftOut(values, trim = values.length < 4 ? 0 : trimOf(values.length)) {
  if (!trim) return new Set();
  const key = v => v == null ? Infinity : v;
  const order = values.map((v, i) => [key(v), i]).sort((a, b) => a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1);
  return new Set([...order.slice(0, trim), ...order.slice(-trim)].map(x => x[1]));
}

/** The line about the goal of a session. A DNF does not count as under it. */
export function goalText(under, total, goal, fmt) {
  if (!goal) return 'No goal time for this session.';
  if (!total) return `Goal ${fmt(goal)}. No solves yet.`;
  return `${under} of ${total} ${total === 1 ? 'solve' : 'solves'} under ${fmt(goal)} (${Math.round(100 * under / total)}%).`;
}

export const solves = n => `${n} ${n === 1 ? 'solve' : 'solves'}`;

/** The scramble of an old solve that was sent to the timer, once, and only to the timer of its event. */
export function takeScramble(holder, event) {
  const n = holder.nextScramble;
  if (!n || n.event !== event) return null;
  holder.nextScramble = null;
  return { scramble: n.scramble, extra: n.extra || {}, html: '<span class="pill">scramble of an earlier solve</span>' };
}
