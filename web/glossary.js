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
  setup: ['Setup', 'Moves done before an alg. To practise a case, they bring a solved cube to it. In blindfolded solving, they bring a piece to where the alg can reach it, and you undo them afterwards.', 'To practise a case, start solved, yellow on top and green in front, do the setup, then the alg.', ''],
  wide: ['Wide move', 'Two layers turned together, written small: r is the right side plus the middle.', 'Same hand movement as R, with the middle taken along.', 'Reading r as R.'],
  slice: ['Slice move', 'Only a middle layer turns: M is between left and right, E between top and bottom, S between front and back.', 'M turns the way L turns, and M\' goes the other way, up at the front.', "Turning M the wrong way. M' is the common one."],
  rotation: ['Rotation', 'Turning the whole cube in your hands: x as R turns, y as U turns, z as F turns.', 'Nothing is solved by it, so good algs avoid it in the middle.', ''],
  recognition: ['Recognition', 'The moment between seeing a case and knowing which one it is.', 'Often costs more time than the moves. Train it with the quiz, without a cube.', ''],
  stm: ['STM', 'Slice turn metric: a way to count moves in which M counts as one.', 'Use it to compare algs. The shortest is not always the fastest.', ''],
  eo: ['EO', 'Edge orientation: whether each edge can be put in its place without turning a certain pair of faces. An edge that cannot is called flipped or bad.', 'Count the flipped edges before you begin.', ''],
  buffer: ['Buffer', 'In blindfolded solving, the one place every alg starts from. The piece standing there is the one you send away next.', 'Learn where your buffer is before you learn the letters.', 'Treating the buffer as a target.'],
  setupmoves: ['Setup moves', 'A few turns that bring pieces to where an alg can reach them. After the alg you undo them, in reverse order.', 'Keep them short, and say them back to yourself as you undo them.', 'Forgetting to undo one.'],
  commutator: ['Commutator', 'Two short groups of moves done as A, B, then A undone, then B undone. It moves three pieces and leaves the rest.', 'Look for one turn that takes one of your three stickers to the place of another. That is one part, the interchange. The other part, the insert, brings in the third.', ''],
  parity: ['Parity', 'An odd number of swaps left over, which needs one alg of its own.', 'Check for it at the same point in every solve.', ''],
  inspection: ['Inspection', 'The time before a solve, 15 seconds in competition, to look at the scramble without turning it.', 'Plan the first step all the way, then start.', ''],
  slot: ['Slot', 'The place between two sides where a corner and the edge above it belong. The first two layers have four.', 'Find the empty slot before you pick the pieces that go in it.', ''],
  insert: ['Insert', 'The moves that bring a piece or a pair into its place. In a commutator it is the part that brings in the third piece.', 'Watch what else the moves disturb.', ''],
  tracing: ['Tracing', 'In blindfolded solving, reading off the cube which letter comes next, one piece after another.', 'Keep your eye on the one sticker of each letter.', 'Looking at another sticker of the same piece.'],
  cycle: ['Cycle', 'Pieces that have to move round in a ring: each one belongs where the next one is.', 'When a cycle ends and pieces are left, start a new one on any of them.', ''],
  memo: ['Memo', 'What you hold in your head before a blindfolded solve, usually letters made into pictures or sounds.', 'Go over it once more before you close your eyes.', ''],
  skeleton: ['Skeleton', 'In fewest moves, a solution that leaves a few pieces unsolved, usually three corners, to be fixed by an insertion.', 'Keep more than one.', ''],
  reduction: ['Reduction', 'Making a puzzle simpler to turn before solving it. On big cubes, centres and edges are made whole, then it turns like a 3x3. In fewest moves, the domino is one too.', 'Finish the reducing step before you start to solve.', ''],
  bar: ['Bar', 'Stickers of one colour in a row. On the last layer, all three on one side match. On big cubes, it is a row of centre pieces of one colour.', 'On the last layer, where the bar sits often names the case.', ''],
  wing: ['Wing', 'An edge piece of a big cube that is not the middle one. On a 4x4 every edge has two.', 'Two wings of one edge look alike but each has one right place.', ''],
  lookahead: ['Look-ahead', 'Finding the next pieces while your hands are still finishing the last step.', 'Turn a little slower and keep your eyes on what comes next.', ''],
  cross: ['Cross', 'The first step of CFOP: the four edges of one colour round their centre, each also matching the side next to it.', 'Most fast cubers use white and solve it at the bottom, so the pieces they need next are in view.', 'Matching only the white and not the side colours.'],
  xcross: ['X-cross', 'A cross that solves one pair on the way.', 'Look for it when a pair already stands together in inspection.', 'Spending the whole inspection on it when the plain cross is easy.'],
  pair: ['Pair', 'A corner and the edge that belongs next to it. Four pairs fill the four slots.', 'Look for the corner with white first, then for the edge with its other two colours.', ''],
  keyhole: ['Keyhole', 'Solving a corner or an edge through a slot that is still empty.', 'Useful when the two pieces of a pair are far apart and another slot is free.', ''],
  neutral: ['Colour neutral', 'Able to start the cross on any colour, whichever is easiest.', 'It is a choice and not a must. Many fast cubers always start on white.', ''],
  regrip: ['Regrip', 'Letting go of the cube for a moment to hold it another way in the middle of an alg.', 'Compare algs by feel as well as by length. One without a regrip can be faster.', ''],
  lockup: ['Lockup', 'A layer that catches because another one was not turned all the way.', 'Turn a little slower and finish each turn. It costs less than one lockup.', ''],
  tps: ['TPS', 'Turns per second: the number of moves divided by the time.', 'Fewer pauses raise it more than faster fingers do.', ''],
  average: ['Average of five', 'Five solves, of which the fastest and the slowest do not count. The mean of the other three is the result. Also written ao5.', 'One bad solve does no harm, so keep going after it.', ''],
  pb: ['PB', 'Personal best: your own fastest result.', 'Keep one for single solves and one for averages. The average tells you more.', ''],
  plustwo: ['+2', 'Two seconds added to a solve, most often because one layer is still turned when the timer stops.', 'If one turn finishes the cube, the solve counts, two seconds later.', ''],
  dnf: ['DNF', 'Did not finish: a solve that does not count.', 'One in an average of five is dropped like a slow solve. With two, the average does not count.', ''],
  centrepiece: ['Centre piece', 'A piece with one colour. On cubes of odd size the middle one of each side never leaves its place and tells you the colour of that side.', 'On a 4x4 nothing in the middle is fixed, so learn which colours lie next to each other.', ''],
  conjugate: ['Conjugate', 'A setup, then something that works there, then the setup undone.', "Blindfolded algs are often used this way, and fewest moves solutions too.", ''],
  domino: ['Domino', 'A cube that can be finished with U and D in any way, and only half turns of the other sides.', 'Many fewest moves solutions go through it.', ''],
  niss: ['NISS', 'Changing between the scramble and its inverse while you look for a solution.', 'When you are stuck on one of the two, write the inverse and look there.', 'Losing track of which moves belong to which side.'],
  review: ['Review', 'A case comes back just before you would forget it: after days at first, then weeks.', 'Rate honestly. Again means it comes back soon, and nothing is lost.', 'Marking a case as known because you did it once.'],
};

/** The word with an explanation on hover or focus. */
export const term = (id, text = WORDS[id][0]) => `<span class="term" tabindex="0" data-ref="TERM:${id}">${esc(text)}</span>`;
export function wordHtml(id) {
  const [name, what, use, slip] = WORDS[id];
  return `<b>${esc(name)}</b><div>${esc(what)}</div><div class="muted">${esc(use)}</div>${slip ? `<div class="muted">Usual slip: ${esc(slip[0].toLowerCase() + slip.slice(1))}</div>` : ''}`;
}
