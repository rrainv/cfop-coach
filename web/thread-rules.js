// "Pick up the thread": where an alg is stopped, and which moves are offered. No page code; tests/test_thread.py runs it.
import { apply, parse, solved, turn } from './cube3d.js';

/** The 27 stickers you see (top, front, right) of a cube, in the order viewSvg draws them. */
export function viewOf(stickers) {
  const at = Object.fromEntries(stickers.map(([p, n, c]) => [`${p}|${n}`, c])), ax = [-1, 0, 1], down = [1, 0, -1];
  return [...ax.flatMap(z => ax.map(x => at[`${x},1,${z}|0,1,0`])), ...down.flatMap(y => ax.map(x => at[`${x},${y},1|0,0,1`])), ...down.flatMap(y => down.map(z => at[`1,${y},${z}|1,0,0`]))].join('');
}
const turns = m => !'xyz'.includes(m[0]);
/** The places where an alg can be stopped: at least two moves in, at least two to go, and the next move turns a layer. */
export const stops = alg => { const m = parse(alg); return m.map((_, i) => i).filter(i => i >= 2 && i <= m.length - 2 && turns(m[i])); };

const axis = m => 'xyz'.includes(m[0]) ? '' : ['UDE', 'RLM', 'FBS'].findIndex(a => a.includes((m.match(/[A-Za-z]/) || ' ')[0].toUpperCase()));
/** Moves after the next one that turn around the same axis: R and L may be done in either order, so L is no wrong answer to R. */
export function eitherOrder(moves, at) { let i = at + 1; while (i < moves.length && axis(moves[i]) !== '' && axis(moves[i]) === axis(moves[at])) i++; return moves.slice(at + 1, i); }
/** One question: { moves, at, view, next, options }. `at` moves are done. The other answers come from the alg itself, nearest first,
 *  and then from the layers it turns the other way, since those are the moves you would mix up. */
export function ask(setup, alg, rnd = Math.random) {
  const moves = parse(alg), can = stops(alg); if (!can.length) return null;
  const at = can[Math.floor(rnd() * can.length)], next = moves[at], pool = [], either = eitherOrder(moves, at);
  const near = moves.map((m, i) => [Math.abs(i - at), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const other = [...new Set(moves.filter(turns).map(m => m.replace(/['2]+$/, '')))].flatMap(l => [l, `${l}'`, `${l}2`]);
  for (const m of [...near, ...other]) if (turns(m) && m !== next && !either.includes(m) && !pool.includes(m)) pool.push(m);
  const options = [next, ...pool.slice(0, 3)].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const cube = moves.slice(0, at).reduce(turn, apply(solved(), setup));
  return { moves, at, view: viewOf(cube), next, options };
}

// ---- the other puzzles: the same question, asked of the written moves alone
/** How many of the smallest turn make a full one. */
const ROUND = { mega: 5, pyra: 3, skewb: 3, fto: 3, sq: 12 };
const isTurn = m => m !== '/' && !/^[xyz]/.test(m);
/** What a move does, in one spelling: R2 and R2' are the same turn on a cube, and not on a Megaminx. */
export function meaning(m, event) {
  const n = ROUND[event] || 4, mod = x => (x % n + n) % n;
  if (m.includes(',')) return m.split(',').map(x => mod(+x)).join(',');
  const [, layer, two, back] = m.match(/^(\d*[A-Za-z]+)(2?)('?)$/);
  return `${layer}${mod((two ? 2 : 1) * (back ? -1 : 1))}`;
}
export const stopsIn = alg => { const m = alg.split(' ').filter(Boolean); return m.map((_, i) => i).filter(i => i >= 2 && i <= m.length - 2 && isTurn(m[i])); };
/** { moves, at, next, options } or null for an alg that is too short. No two options turn the puzzle the same way. */
export function askIn(event, alg, rnd = Math.random) {
  const moves = alg.split(' ').filter(Boolean), can = stopsIn(alg); if (!can.length) return null;
  const at = can[Math.floor(rnd() * can.length)], next = moves[at], pool = [], had = new Set([next, ...(ROUND[event] ? [] : eitherOrder(moves, at))].map(m => meaning(m, event)));
  const near = moves.map((m, i) => [Math.abs(i - at), m]).filter(x => isTurn(x[1])).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const flip = m => { const [a, b] = m.split(',').map(Number), t = (x, y) => [x, y].map(v => (v === -6 ? 6 : v) || 0).join(','); return [t(-a, -b), t(b, a), t(-b, -a), t(a, 0), t(0, b)].filter(x => x !== '0,0'); };
  const layers = xs => [...new Set(xs.map(m => m.replace(/2?'?$/, '')))].flatMap(l => ROUND[event] === 3 ? [l, `${l}'`] : ROUND[event] === 5 ? [l, `${l}'`, `${l}2`, `${l}2'`] : [l, `${l}'`, `${l}2`]);
  for (const m of [...near, ...(event === 'sq' ? near.flatMap(flip) : layers(near))]) { const w = meaning(m, event); if (!had.has(w)) { had.add(w); pool.push(m); } }
  if (!pool.length) return null;
  return { moves, at, next, options: [next, ...pool.slice(0, 3)].sort((a, b) => a < b ? -1 : a > b ? 1 : 0) };
}
