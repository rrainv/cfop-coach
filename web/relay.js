// Relays: several puzzles one after another on one clock. Which puzzles, what a mix is called (its solves are a session of that
// name), how its scramble is written and what your usual times in it are. No page code.

/** [event, name] of what can be in a relay: every event of the timer that is one solve. */
export const RELAY_EVENTS = [['2x2', '2x2'], ['3x3', '3x3'], ['4x4', '4x4'], ['5x5', '5x5'], ['6x6', '6x6'], ['7x7', '7x7'], ['3x3-oh', 'One-handed'], ['pyra', 'Pyraminx'], ['skewb', 'Skewb'], ['megaminx', 'Megaminx'], ['square1', 'Square-1'], ['fto', 'FTO'], ['3bld', '3BLD']];
const NAMES = Object.fromEntries(RELAY_EVENTS);
const SHORT = { '2x2': '2', '3x3': '3', '4x4': '4', '5x5': '5', '6x6': '6', '7x7': '7', '3x3-oh': 'OH', pyra: 'Py', skewb: 'Sk', megaminx: 'Mega', square1: 'Sq1', fto: 'FTO', '3bld': 'BLD' };
const CUBES = ['2x2', '3x3', '4x4', '5x5', '6x6', '7x7'];
/** [name, events] of the ready mixes. */
export const READY = [4, 5, 6, 7].map(n => [`2x2 to ${n}x${n}`, CUBES.slice(0, n - 1)]);
export const LEAST = 2, MOST = 12;
export const relayName = id => NAMES[id] || id;
export const relayNames = ids => ids.map(relayName);

/** The events of a list that can be a mix, or null. An event is in a mix once. */
export function cleanMix(x) {
  if (!Array.isArray(x)) return null;
  const ids = [...new Set(x.filter(id => Object.hasOwn(NAMES, id)))];
  return ids.length >= LEAST && ids.length <= MOST ? ids : null;
}
/** The mix that was kept, whatever was kept. */
export function readMix(text) {
  let x = null; try { x = JSON.parse(text); } catch { /* nothing usable */ }
  return cleanMix(x) || [...READY[0][1]];
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** What a mix is called. A session name has 40 characters, so a long mix is written short. */
export function mixName(ids) {
  const ready = READY.find(r => same(r[1], ids))?.[0];
  if (ready) return ready;
  const long = relayNames(ids).join(', ');
  return long.length <= 40 ? long : ids.map(id => SHORT[id]).join(',');
}
/** The mix of a session name, or null when the name is not one. */
export function mixOf(name) {
  const ready = READY.find(r => r[0] === name)?.[1];
  if (ready) return [...ready];
  const parts = String(name).split(/, ?/), ids = parts.map(p => RELAY_EVENTS.find(([id, n]) => n === p || SHORT[id] === p)?.[0]);
  return ids.every(Boolean) && cleanMix(ids)?.length === ids.length ? ids : null;
}

/** One line a puzzle, with its name. A scramble of several lines goes under the name. */
export const scrambleText = (ids, scrambles) => ids.map((id, i) => `${relayName(id)}:${scrambles[i].includes('\n') ? '\n' : ' '}${scrambles[i]}`).join('\n');

export const median = list => { const a = [...list].sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
export const ENOUGH = 5;
/** Your usual time of each puzzle and of the whole, from the earlier relays of the same mix (`ids`) that have step times. null below 5.
 *  `solves` as the server gives them; `before`: the id of the solve that is compared, only older ones count. */
export function usualOf(solves, ids, before = Infinity) {
  const count = ids.length, mix = ids.join();
  const rows = solves.filter(x => x.id < before && x.penalty !== 'DNF' && x.splits?.length === count && x.extra?.relay?.join?.() === mix);
  if (rows.length < ENOUGH) return null;
  return { each: Array.from({ length: count }, (_, i) => median(rows.map(x => x.splits[i]))), total: median(rows.map(x => x.time_ms + (x.penalty === '+2' ? 2000 : 0))) };
}
