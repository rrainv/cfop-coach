// The words cubers use, in plain language: what it is, how to use it, the usual slip.
import { esc } from './html.js';

export const WORDS = {
  cfop: ['CFOP', 'Cross, First two layers, Orient the last layer, Permute the last layer: the way of solving most fast cubers use.', 'This app teaches the last three letters case by case.', ''],
  oll: ['OLL', 'Orienting the last layer: making the whole top yellow. There are 57 cases.', 'Look only at where yellow is. The other colours do not matter yet.', 'Reading the side colours too early.'],
  pll: ['PLL', 'Permuting the last layer: the top is yellow, and its pieces still have to swap places. There are 21 cases.', 'Look for matching pairs and headlights along the sides.', 'Turning the cube round and round to look. Two sides are enough.'],
  f2l: ['F2L', 'First two layers: a corner and its edge are paired up on top and inserted together.', 'Find the pair first, then think about the insert.', 'Solving the corner and the edge one after the other.'],
  twolook: ['2-look', 'Doing OLL or PLL in two short steps instead of one long alg. 10 algs for OLL and 6 for PLL finish any cube.', 'Learn this before the full sets. You keep every alg you learn here.', 'Starting on all 57 OLLs before the 2-look set is solid.'],
  alg: ['Alg', 'Short for algorithm: a fixed row of moves that solves one case.', 'Learn it in chunks, not letter by letter.', ''],
  trigger: ['Trigger', "A short group of moves your hands do as one, such as R U R' U'.", 'An alg is easier to remember as two or three triggers than as twelve letters.', ''],
  auf: ['AUF', 'Adjusting the U face: the last turn of the top that lines everything up.', 'Look for it while you finish PLL, so there is no pause at the end.', ''],
  preauf: ['Pre-AUF', 'The turn of the top you make before an alg, so the case faces the way the alg expects.', 'Try to see the case from any side, then turn the top once.', 'Turning the whole cube instead of the top.'],
  lookalike: ['Lookalike', 'A case that is easy to mistake for another one.', 'Compare the two side by side and find the one spot that differs.', 'Drilling each alone. The mix-up only shows when they are mixed.'],
  headlights: ['Headlights', 'Two corners on one side that show the same colour (yellow in OLL).', 'Often the fastest thing to spot, so look for them first.', ''],
  block: ['Block', 'Two stickers of the same colour side by side on one side of the top layer.', 'Say which half of the side it sits on, left or right. That often names the case.', ''],
  lopsided: ['Lopsided', 'A side of an OLL whose yellow sits to one half: a block, or a single tile at a corner.', 'One lookalike often always has such a side while the other never does.', 'Counting a tile in the middle. That side is balanced.'],
  setup: ['Setup', 'Moves that bring a solved cube to a case, so you can practise it.', 'Start solved, yellow on top and green in front, do the setup, then the alg.', 'Doing it on a cube that is not solved.'],
  wide: ['Wide move', 'Two layers turned together, written small: r is the right side plus the middle.', 'Same hand movement as R, with the middle taken along.', 'Reading r as R.'],
  slice: ['Slice move', 'Only a middle layer turns: M is between left and right, E between top and bottom, S between front and back.', 'M follows the direction of L. Push it with your ring finger.', "Turning M the wrong way. M' is the common one."],
  rotation: ['Rotation', 'Turning the whole cube in your hands: x as R turns, y as U turns, z as F turns.', 'Nothing is solved by it, so good algs avoid it in the middle.', ''],
  recognition: ['Recognition', 'The moment between seeing a case and knowing which one it is.', 'Often costs more time than the moves. Train it with the quiz, without a cube.', ''],
  stm: ['STM', 'Slice turn metric: a way to count moves in which M counts as one.', 'Use it to compare algs. The shortest is not always the fastest.', ''],
  eo: ['EO', 'Edge orientation: whether each edge can be put in its place without turning a certain pair of faces. An edge that cannot is called flipped or bad.', 'Count the flipped edges before you begin.', ''],
  buffer: ['Buffer', 'In blindfolded solving, the one place every alg starts from. The piece standing there is the one you send away next.', 'Learn where your buffer is before you learn the letters.', 'Treating the buffer as a target.'],
  setupmoves: ['Setup moves', 'A few turns that bring pieces to where an alg can reach them. After the alg you undo them, in reverse order.', 'Keep them short, and say them back to yourself as you undo them.', 'Forgetting to undo one.'],
  commutator: ['Commutator', 'Two short groups of moves done as A, B, then A undone, then B undone. It moves three pieces and leaves the rest.', 'Find the one move that swaps a piece in and out; that is B.', ''],
  parity: ['Parity', 'An odd number of swaps left over, which needs one alg of its own.', 'Check for it at the same point in every solve.', ''],
  inspection: ['Inspection', 'The time before a solve, 15 seconds in competition, to look at the scramble without turning it.', 'Plan the first step all the way, then start.', ''],
  review: ['Review', 'A case comes back just before you would forget it: after days at first, then weeks.', 'Rate honestly. Again means it comes back soon, and nothing is lost.', 'Marking a case as known because you did it once.'],
};

/** The word with an explanation on hover or focus. */
export const term = (id, text = WORDS[id][0]) => `<span class="term" tabindex="0" data-ref="TERM:${id}">${esc(text)}</span>`;
export function wordHtml(id) {
  const [name, what, use, slip] = WORDS[id];
  return `<b>${esc(name)}</b><div>${esc(what)}</div><div class="muted">${esc(use)}</div>${slip ? `<div class="muted">Usual slip: ${esc(slip[0].toLowerCase() + slip.slice(1))}</div>` : ''}`;
}
