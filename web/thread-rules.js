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

/** One question: { moves, at, view, next, options }. `at` moves are done. The other answers come from the alg itself, nearest first,
 *  and then from the layers it turns the other way, since those are the moves you would mix up. */
export function ask(setup, alg, rnd = Math.random) {
  const moves = parse(alg), can = stops(alg); if (!can.length) return null;
  const at = can[Math.floor(rnd() * can.length)], next = moves[at], pool = [];
  const near = moves.map((m, i) => [Math.abs(i - at), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const other = [...new Set(moves.filter(turns).map(m => m.replace(/['2]+$/, '')))].flatMap(l => [l, `${l}'`, `${l}2`]);
  for (const m of [...near, ...other]) if (turns(m) && m !== next && !pool.includes(m)) pool.push(m);
  const options = [next, ...pool.slice(0, 3)].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const cube = moves.slice(0, at).reduce(turn, apply(solved(), setup));
  return { moves, at, view: viewOf(cube), next, options };
}
