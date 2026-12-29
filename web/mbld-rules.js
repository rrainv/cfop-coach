// Multi-blind routes and what your results say. Without page code, so tests/test_mbld_routes.py can run it.
const DAY = 86400000;
/** Pictures of an older attempt can come back for a few days; after this many the route counts as rested. */
export const REST = 3;
export const PER = [2, 3, 4, 5, 6];

/** The places of a text, one on a line. */
export const placesOf = text => text.split('\n').map(x => x.trim()).filter(Boolean);
/** Calendar days since a route was used, or null for one never used. `used` and `now` are ISO dates and a Date. */
export function daysSince(used, now) {
  if (!used) return null;
  const day = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((day(now) - day(new Date(used))) / DAY));
}
export const usedText = days => days === null ? 'not used yet' : days === 0 ? 'used today' : days === 1 ? 'used yesterday' : `used ${days} days ago`;
/** The places of cube number i (from 0). */
export const placesFor = (route, i, per) => route.places.slice(i * per, (i + 1) * per);
export const cubesIn = (route, per) => Math.floor(route.places.length / per);

/** The route to offer for n cubes: among those with enough places, one never used, else the one that rested longest. Null if none is long enough. */
export function offer(routes, n, per, now) {
  const long = routes.filter(r => cubesIn(r, per) >= n), rest = r => daysSince(r.used, now) ?? Infinity;
  return long.sort((a, b) => rest(b) === rest(a) ? 0 : rest(b) - rest(a))[0] || null;
}
/** What to say about a route before an attempt: {warn, text}. */
export function advice(route, routes, n, per, now) {
  const fits = cubesIn(route, per), days = daysSince(route.used, now);
  const short = fits < n ? `This route has places for ${fits} ${fits === 1 ? 'cube' : 'cubes'}. ${n} cubes need ${n * per} places. ` : '', rested = days === null || days >= REST;
  if (short && rested) return { warn: true, text: short.trim() };
  if (rested) return { warn: false, text: `${n * per} places, ${usedText(days)}.` };
  const other = offer(routes, n, per, now), rest = other && other.id !== route.id && (daysSince(other.used, now) ?? Infinity) > days;
  return { warn: true, text: `${short}You ${usedText(days).replace('used', 'used it')}. Pictures from then may still be there.` + (rest ? ` ${other.name} has rested longer.` : '') };
}

const rate = cubes => cubes.filter(c => c.ok).length / cubes.length;
const LAST = 3, MANY = 100, HOUR = 6;
const limit = n => Math.min(n, HOUR) * 600000;
/** How many cubes to try next, from the last three attempts with the newest number of cubes: {n, text}, or null when there are too few.
 *  `results` as /api/mbld/results gives them, newest first. */
export function nextCount(results) {
  const n = results[0]?.attempted, same = results.filter(r => r.attempted === n).slice(0, LAST);
  if (same.length < LAST) return null;
  const cubes = same.flatMap(r => r.cubes), solved = cubes.filter(c => c.ok).length, took = same.map(r => r.raw_ms ?? r.time_ms), out = took.filter(t => t >= limit(n)).length;      // the clock without the +2 seconds
  const so = `In your last three attempts with ${n} cubes you solved ${solved} of ${cubes.length}`;
  if (out) {
    const late = `${so}, and ${out === LAST ? 'all three' : `${out} of the three`} ran out of time`;
    return n > HOUR ? { n: n - 1, text: `${late}. Try ${n - 1}, which leaves more time for each cube.` } : { n, text: `${late}. Stay with ${n} until they fit the time.` };
  }
  if (rate(cubes) < .6 && n > 2) return { n: n - 1, text: `${so}. Try ${n - 1} until most of them come back.` };
  if (rate(cubes) < .85) return { n, text: `${so}. Stay with ${n} until nearly all of them come back.` };
  if (n >= MANY) return { n, text: `${so}.` };
  if (Math.max(...took) / n * (n + 1) >= limit(n + 1)) return { n, text: `${so}. At the speed of your slowest of the three, ${n + 1} cubes do not fit into ${limit(n + 1) / 60000} minutes. Get faster with ${n} first.` };
  return { n: n + 1, text: `${so}, and ${n + 1} cubes fit the time. Try ${n + 1}.` };
}
/** Which part of the attempt loses cubes: the first, the middle or the last ones you memorised. Null while no part stands out.
 *  Cubes you never began are left out: there the clock was the reason, not the memory. */
export function weakPart(results) {
  const parts = [[], [], []];
  results.slice(0, 12).filter(r => r.attempted >= 3).forEach(r => r.cubes.forEach((c, i) => { if (c.ok || c.exec_ms !== 0) parts[Math.min(2, Math.floor(i * 3 / r.cubes.length))].push(c); }));
  if (parts.some(p => p.length < 5)) return null;
  const miss = parts.map(p => 1 - rate(p)), worst = miss.indexOf(Math.max(...miss)), second = Math.max(...miss.filter((_, i) => i !== worst));
  if (miss[worst] - second < .2) return null;
  const lost = parts[worst].filter(c => !c.ok).length;
  return { part: worst, text: [
    `You lose the cubes you memorise first most often: ${lost} of ${parts[0].length} were not solved. Go back to them sooner, and once more just before the blindfold.`,
    `You lose the cubes in the middle most often: ${lost} of ${parts[1].length} were not solved. Give them a review of their own before you go on to the last ones.`,
    `You lose the cubes you memorise last most often: ${lost} of ${parts[2].length} were not solved. Solve them first, while they are fresh, or review them once before the blindfold.`][worst] };
}
/** Memo and solving time for one cube, over the attempts given. Null without times. */
export function perCube(results) {
  const cubes = results.flatMap(r => r.cubes).filter(c => c.memo_ms > 0 && c.exec_ms > 0);
  if (!cubes.length) return null;
  const mean = k => cubes.reduce((s, c) => s + c[k], 0) / cubes.length;
  return { memo: mean('memo_ms'), exec: mean('exec_ms'), cubes: cubes.length };
}
