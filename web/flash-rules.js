// The rules of the flash recognition trainer: how long a case is shown, which case comes next, what counts as its name,
// how a picture is turned, and what is kept. No page code here: tests/test_flash.py runs it.
import { rotateMask } from './svg.js';
import { turnFace } from './practice.js';

export const MIN = 100, MAX = 8000, START = 1500;          // milliseconds a picture is shown
const clamp = t => Math.round(Math.max(MIN, Math.min(MAX, t)));

// ---------- how long ----------
// A weighted staircase: a right answer shortens the time by one step, a wrong one lengthens it by four. It stands still
// where four answers in five are right. A case is [time now, times asked, estimate, direction of the last step, usual answer time].
export const newCase = (t = START) => [clamp(t), 0, 0, 0];
export const stepSize = n => Math.max(.07, .2 * .9 ** n);
export function step([t, n, est, last, ms], ok) {
  const dir = ok ? -1 : 1;
  // the estimate is taken where the staircase changes direction
  if (last && dir !== last) est = est ? Math.round(Math.sqrt(est * t)) : t;
  return [clamp(t * Math.exp(dir * stepSize(n) * (ok ? 1 : 4))), n + 1, est, dir, ...(ms ? [ms] : [])];
}
// How long you took to say the right name, evened out over the last few. A long pause away from the screen is no answer time.
export const LONGEST = 15000;
export const timed = (c, ms) => ms > 0 && ms <= LONGEST ? [...c.slice(0, 4), Math.round(c[4] ? c[4] * .7 + ms * .3 : ms)] : c;
/** { case: how much more often it is asked, 1 to 3 }: a case that takes twice your usual time comes twice as often. */
export function slowness(cases) {
  const known = Object.entries(cases).filter(([, c]) => c?.[4]); if (known.length < 4) return {};
  const all = known.map(([, c]) => c[4]).sort((a, b) => a - b), usual = (all[(all.length - 1) >> 1] + all[all.length >> 1]) / 2;
  return Object.fromEntries(known.map(([id, c]) => [id, Math.max(1, Math.min(3, c[4] / usual))]));
}
/** The time this case needs, as well as it is known. */
export const need = c => c[2] || c[0];
/** The geometric mean, or the start time for a list of nothing. */
export const typical = times => times.length ? clamp(Math.exp(times.reduce((s, t) => s + Math.log(t), 0) / times.length)) : START;

// ---------- mix-ups ----------
// `m` = { "a~b": [times mixed up, how much it still counts] }
export const pairKey = (a, b) => [String(a), String(b)].sort().join('~');
export function confuse(m, shown, said) {
  const k = pairKey(shown, said), [n, heat] = m[k] || [0, 0];
  return { ...m, [k]: [n + 1, Math.min(3, heat + 1)] };
}
/** A right answer lets the pairs of this case count a little less. */
export const settle = (m, id) => Object.fromEntries(Object.entries(m).map(([k, [n, heat]]) => [k, [n, k.split('~').includes(String(id)) ? Math.max(0, heat - .25) : heat]]));
export const partners = (m, id) => Object.entries(m).filter(([k, v]) => v[1] > 0 && k.split('~').includes(String(id))).sort((a, b) => b[1][1] - a[1][1]).map(([k]) => k.split('~').find(x => x !== String(id)));
export const weight = (m, id) => 1 + 2 * Math.min(3, Object.entries(m).reduce((s, [k, v]) => k.split('~').includes(String(id)) ? s + v[1] : s, 0));

/** The next case: never the last one again, ones not yet asked in this round sooner, mixed-up and slow ones more often. */
export function nextCase(ids, m, asked = {}, last = null, rnd = Math.random, slow = {}) {
  const list = ids.length > 1 ? ids.filter(id => id !== last) : ids;
  const w = list.map(id => weight(m, id) * (slow[id] || 1) * (asked[id] ? 1 / asked[id] : 4));
  let at = rnd() * w.reduce((s, x) => s + x, 0);
  for (let i = 0; i < list.length; i++) if ((at -= w[i]) < 0) return list[i];
  return list[list.length - 1];
}

const shuffle = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** The buttons offered: all of a short list, else the right one, the ones mixed up with it, some of its group and some others. In the order of the list. */
export function choices(right, ids, m, groupOf, n = 6, rnd = Math.random) {
  if (ids.length <= 9) return [...ids];
  const others = shuffle(ids.filter(x => x !== right), rnd), mixed = partners(m, right).filter(x => others.includes(x)).slice(0, 2);
  const near = others.filter(x => !mixed.includes(x) && groupOf(x) === groupOf(right)).slice(0, 2);
  const take = [...new Set([right, ...mixed, ...near, ...others])].slice(0, n);
  return ids.filter(x => take.includes(x));
}

// ---------- names ----------
export const normal = s => String(s).toLowerCase().replace(/[\s-]*perm\b/g, '').replace(/([a-z])-(?=[a-z])/g, '$1').replace(/[^a-z0-9+\-]/g, '');
/** `items` = [[id, [names]]]. A whole name wins, else a beginning that only one case has. */
export function match(text, items) {
  const q = normal(text); if (!q) return {};
  for (const fits of [n => n === q, n => n.startsWith(q)]) {
    const found = items.filter(([, names]) => names.some(n => fits(normal(n))));
    if (found.length) return found.length === 1 ? { id: found[0][0] } : { many: found.length };
  }
  return {};
}

// ---------- how a picture is turned ----------
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
const U = ['', 'U', 'U2', "U'"], Y = ['', 'y', 'y2', "y'"], SQUARE = [0, 3, 6, -3];
/** Moves done before and after the setup of a case, so that it is seen from any angle and is still the same case.
 *  The same choices as the "Which case" quiz of each event. `kind` only matters for the 2x2. */
export function turns(event, set, kind = '', rnd = Math.random) {
  const u = () => pick(U, rnd), y = () => pick(Y, rnd), out = (before, after) => ({ before, after: after.trim() });
  if (set === 'f2l') return out('', u());
  if (event === 'two') return kind === 'top' ? out('', `${y()} ${u()}`) : kind === 'bars' ? out('', `${pick(['', 'x2'], rnd)} ${y()} ${u()}`) : out(y(), u());
  if (['four', 'five', 'six', 'seven'].includes(event)) return out(y(), ['oll', 'pll'].includes(set) ? u() : '');
  if (event === 'pyra') {
    const half = () => pick(['', 'U', "U'"], rnd), third = () => pick(['', 'y', "y'"], rnd);
    return set === 'l3e' ? out('', `${third()} ${half()}`) : ['l4e', 'flip', 'vleft', 'vfront', 'vright', 'vtop', 'up'].includes(set) ? out('', half()) : set === 'insert' ? out('', '') : out('', third());
  }
  if (event === 'skewb') return out('', set.startsWith('twist') ? '' : y());   // a twisted corner is read from one side
  if (event === 'mega') return out('', pick(['', 'U', 'U2', "U2'", "U'"], rnd));
  if (event === 'fto') return out('', set === 'centre3' ? '' : pick(['', 'U', "U'"], rnd));
  // More sets: the colours stay, and a last slot stays at the front right
  if (event === 'sets') return out('', ['wv', 'sv', 'cls', 'vls', 'hls', 'zbls', 'sbls', 'own'].includes(set.split('.')[0]) ? '' : u());
  if (event === 'sq') return out('', `${pick(SQUARE, rnd)},${pick(SQUARE, rnd)}`);
  return out(y(), u());
}

// ---------- the last layer of a 3x3: what differs between two pictures ----------
const reverse = s => [...s].reverse().join('');
/** Each face as you read it when you face it; U with the back at the top. */
export const ollFaces = (mask, k = 0) => { const m = rotateMask(mask, k); return { F: m.slice(15, 18), R: reverse(m.slice(12, 15)), B: reverse(m.slice(9, 12)), L: m.slice(18, 21), U: m.slice(0, 9) }; };
export const pllFaces = (view, bl, k = 0, y = 0) => { const f = turnFace(view, bl, k, y); return { F: f.view.slice(9, 12), R: f.view.slice(18, 21), B: reverse(f.bl.slice(0, 3)), L: f.bl.slice(3, 6), U: f.view.slice(0, 9) }; };

const same = (a, b, faces) => faces.reduce((s, f) => s + [...a[f]].filter((c, i) => b[f][i] === c).length, 0);
/** Of the ways the other case can be turned, the one that looks most like the one shown. */
export function closest(shown, ways, faces) {
  let best = 0, most = -1;
  ways.forEach((w, i) => { const n = same(shown, w, faces); if (n > most) { most = n; best = i; } });
  return best;
}
const SIDE = { F: 'front', R: 'right', B: 'back', L: 'left' }, ROW = ['left', 'middle', 'right'];
const TOP = ['back left', 'back', 'back right', 'left', 'centre', 'right', 'front left', 'front', 'front right'];
/** The first sticker that is not the same, front first: { place, a, b, count }, or null. */
export function difference(a, b, faces) {
  let first = null, count = 0;
  for (const f of faces) [...a[f]].forEach((c, i) => {
    if (b[f][i] === c) return;
    count++;
    first ||= { place: f === 'U' ? `top, ${TOP[i]} sticker` : `${SIDE[f]} side, ${ROW[i]} sticker`, a: c, b: b[f][i] };
  });
  return first && { ...first, count };
}

// ---------- what is kept ----------
export const LIMIT = 1900, PARTS = 4;      // the app keeps no preference longer than 2000 characters
/** { c: { id: case }, m: mix-ups } as at most `parts` strings of at most `limit` characters. What does not fit is left out:
 *  first the mix-ups that no longer count, then the cases asked longest ago (they are first in `c`). */
export function pack(data, limit = LIMIT, parts = PARTS) {
  const mixed = Object.entries(data.m || {}).filter(([, v]) => v[1] > 0).sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0]).slice(0, 40);
  const entries = [...mixed.map(e => ['m', e]), ...Object.entries(data.c || {}).reverse().map(e => ['c', e])];
  const out = []; let part = { c: [], m: [] };
  const text = p => JSON.stringify({ c: Object.fromEntries([...p.c].reverse()), m: Object.fromEntries(p.m) });
  for (const [kind, e] of entries) {
    part[kind].push(e);
    if (text(part).length <= limit) continue;
    part[kind].pop(); out.push(text(part));
    if (out.length === parts) return out;
    part = { c: [], m: [] }; part[kind].push(e);
  }
  if (part.c.length || part.m.length) out.push(text(part));
  return out;
}
export function unpack(strings) {
  const data = { c: {}, m: {} };
  for (const s of [...strings].reverse()) {
    try { const p = JSON.parse(s); Object.assign(data.c, p.c); Object.assign(data.m, p.m); } catch { /* a part that cannot be read is dropped */ }
  }
  return data;
}
