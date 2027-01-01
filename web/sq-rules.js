// Which edge case someone entered. Nothing here touches the page, so tests/test_sq_lessons.py can run it.
import { apply, solved } from './sq3d.js';

export const AROUND = ['F', 'R', 'B', 'L'];
const mod = i => ((i % 4) + 4) % 4, home = u => Math.floor(u % 12 / 3);
/** A layer whose corners are home: the side in front, and for each side the edge that lies between its two corners. */
const read = layer => { const front = home(layer[1]); return { front, edges: [0, 1, 2, 3].map(s => home(layer[3 * mod(s - front)])) }; };
const pictures = {};
const pictureOf = c => pictures[c.id] ||= (s => [read(s.t), read(s.b)])(apply(solved(), c.setup));
/** The side to hold in front so that a layer looks like the picture, or -1. */
const turned = (pic, edges) => { const r = [0, 1, 2, 3].find(r => edges.every((e, s) => pic.edges[mod(s + r)] === mod(e + r))); return r === undefined ? -1 : mod(pic.front - r); };
const odd = p => p.some((x, i) => p.slice(0, i).filter(y => y > x).length) && p.reduce((n, x, i) => n + p.slice(0, i).filter(y => y > x).length, 0) % 2 === 1;
/** `top` and `bottom`: for the sides front, right, back and left the number of the side whose colour the edge there has.
 *  Gives { case, top, bottom } with the sides to hold in front, { done: true }, or { parity: true } when no single alg of the library does it. */
export function edgeFits(cases, top, bottom) {
  if ([top, bottom].every(l => l.every((e, i) => e === i))) return { done: true };
  for (const c of cases) if (c.set === 'ep' || c.set === 'par') {
    const [t, b] = pictureOf(c), x = turned(t, top), y = turned(b, bottom);
    if (x >= 0 && y >= 0) return { case: c, top: AROUND[x], bottom: AROUND[y], parity: c.set === 'par' };
  }
  return { parity: odd(top) !== odd(bottom) };
}
/** The fewest uses of `own` (cases of the edges) that bring every edge home, one after the other: [{ case, top, bottom }] with the
 *  sides to hold in front each time. null when they cannot do it, which is so with parity. */
export function wayWith(own, top, bottom) {
  const does = own.map(c => pictureOf(c).map(({ front, edges }) => [0, 1, 2, 3].map(i => mod(edges[mod(front + i)] - front))));       // what the alg does: the edge at place i goes to place q[i], counted from the front
  const after = (e, q, x) => { const out = []; q.forEach((to, i) => { out[mod(x + to)] = e[mod(x + i)]; }); return out; };
  const name = (t, b) => `${t.join('')}|${b.join('')}`, seen = new Map([[name(top, bottom), []]]), queue = [[top, bottom]];
  for (const [t, b] of queue) {
    const way = seen.get(name(t, b)); if (name(t, b) === '0123|0123') return way;
    does.forEach(([qt, qb], n) => { for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const next = [after(t, qt, x), after(b, qb, y)], k = name(...next); if (seen.has(k)) continue;
      seen.set(k, [...way, { case: own[n], top: AROUND[x], bottom: AROUND[y] }]); queue.push(next);
    } });
  }
  return null;
}
