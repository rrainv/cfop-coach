// Roux: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { LESSONS } from './roux-text.js';
import { renderTask } from './roux-tasks.js';
import { api } from './core.js';
import { dataOf } from './event-data.js';
import { algHtml, paintOf } from './sets-data.js';
import { openSetCase } from './sets.js';
import { mountPlayer } from './cube3d.js';
import { pick } from './event-drill.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';

const task = kind => ['task', kind, renderTask], { lesson, page } = linksOf('roux', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;

// The corner cases of More sets, in a copy of our own: the pages of More sets keep theirs.
const RD = dataOf('sets');
RD.load = async () => {
  const [lib, states] = await Promise.all([RD.cases ? { cases: RD.cases } : api('/api/sets/cases?pack=cmll'), api('/api/sets/states')]);
  Object.assign(RD, { cases: lib.cases, by: Object.fromEntries(lib.cases.map(c => [c.id, c])), states });
  return RD;
};
const P = { event: 'roux', data: RD, quiz: {}, algHtml, open: id => openSetCase('cmll', '', id, 'roux'),
  player: (host, o) => mountPlayer(host, { ...o, ...(o.step || o.case ? { paint: paintOf(o.step || o.case.set) } : {}) }) };

const TOPS = ['', 'U', 'U2', "U'"], SUNES = ['cmll-sune-1', 'cmll-antisune-1'], LOOKS = [...SUNES, 'cmll-cp-1', 'cmll-cp-2'];
/** For two neighbouring corners only the turns of the top that leave the matching side where you can see it: in front or on the right. */
const seen = c => ({ before: '', after: pick(c.id === 'cmll-cp-1' ? ['', "U'"] : TOPS) });

const KEYS = {
  what: 'Two blocks, the top corners, then six edges with M and U.',
  hold: 'Yellow on top, green in front: the red block goes left, the orange block right, white underneath.',
  moves: "M turns the way L turns, r is the right side with the middle slice. M' sends the front up.",
  pieces: 'Find the five pieces before you turn anything: one bottom edge and two pairs.',
  square: 'Bottom edge and one pair first, then join the other pair and bring both in.',
  second: 'Turn only R, r, U and M, and the first block cannot move.',
  cmll: 'First turn all four corners yellow side up, then look for two matching corners on a side.',
  eo: 'White or yellow facing up or down is good. Count on top, then underneath.',
  'eo-arrow': 'Good top edge opposite the bad one underneath, then slice, U, slice.',
  'eo-any': 'Count, turn the top as your row says, do the moves and count again.',
  lr: 'Both side edges go underneath first, then M2 lifts them and U takes them home.',
  l4: 'Only M and U2, so that the corners and both sides come back.',
  solve: 'Finish each step fully before you look at the next one.',
  choose: 'Compare the squares and take the one that leaves an easy second pair.',
  inspect: 'Do not start until you know which square you will build and where its three pieces are.',
  wastes: 'Keep the cube still, and keep the first block whole while you build the second.',
  cfop: 'Neither method is right for everyone. Try each and keep the one that you like to practise.',
  oh: 'With the left hand everything stays as you learned it. With the right hand, mirror it.',
};

const ROUNDS = {
  what: { do: ['ask', [
    ['Both blocks are done. What do you solve next?', ['The four top corners', 'A cross underneath', 'The six edges that are left', 'Four pairs'], 'After the two blocks come the four top corners, and the six edges are last.'],
    ['The blocks and the corners are done. Which turns finish the cube?', ['M and U', 'R and U', 'R and F', 'U and D'], 'The six edges that are left are solved with the middle slice and the top. Both turns leave the blocks alone.'],
    ['Both blocks are built. How many edges are still loose?', ['Six', 'Four', 'Eight', 'Two'], 'A block holds three edges, so six of the twelve are in the blocks and six are left.'],
    ['A friend wants a method with few algs, much of it worked out by looking. Does Roux fit?', ['Yes: with the corners in two looks it takes four algs', 'No: it needs all of OLL and PLL first', 'No: every step is learned by heart'], 'The blocks and the last edges are worked out, and two looks for the corners need only four algs.'],
    ['Which of these is one block of Roux?', ['A 1x2x3 on one side, one row short of the top', 'A 2x2x2 around one corner', 'A cross with two pairs', 'The whole bottom layer'], 'Each block is three long and two high and lies against one side.'],
    ['You are about to start your first solve with Roux. What do you build first?', ['A block on the left side', 'A cross', 'The four top corners', 'The middle slice'], 'The block on the left comes first, then its mirror on the right.'],
  ]] },
  hold: { do: ['ask', [
    ['Yellow is on top and green in front. Which colour is on the side of the first block?', ['Red', 'Orange', 'Blue', 'White'], 'The usual first block is on the left, and there the red side is.'],
    ['Yellow is on top and green in front. Which colour is on the side of the second block?', ['Orange', 'Red', 'Green', 'Yellow'], 'The second block is the mirror on the right, with orange.'],
    ['Which colour is underneath both blocks?', ['White', 'Yellow', 'Green', 'Blue'], 'Yellow is on top, so white is underneath.'],
    ['While you build a block, the white centre is in front and not underneath. What do you do?', ['Go on: the middle slice is solved at the very end', 'Turn the whole cube until white is underneath', 'Do M turns first, until white is underneath'], 'The centres of the middle slice are not part of a block, so they can be anywhere on the slice.'],
    ['The first block is in on the left. How do you hold the cube for the second?', ['As it is: the second block goes on the right', 'Turned so that the first block is on the right', 'Turned so that the first block is underneath'], 'Both blocks stay where they belong, and you do not turn the cube while you build.'],
    ['You have done an M turn. Is the red centre still on the left?', ['Yes: a slice turn never moves it', 'No: it went to the top', 'No: it went to the front'], 'M turns only the slice between left and right, so the two side centres stay.'],
  ]] },
  moves: { do: ['move', ['M', "M'", 'M2', 'r', "r'", 'R', "R'", 'U', "U'"]] },
  pieces: { do: ['ask', [
    ['Which pieces make the first block, besides its centre?', ['Three edges and two corners', 'Two edges and three corners', 'Four edges and two corners', 'Three edges and three corners'], 'The bottom edge and two pairs, each an edge with a corner.'],
    ['Which edge goes at the bottom of the block on the left?', ['White and red', 'White and green', 'Red and yellow', 'Red and green'], 'White is underneath and red on the left.'],
    ['You find the corner with white, red and blue. Where does it go?', ['At the back, under the red and blue edge', 'At the front, under the red and green edge', 'On top, above the red and blue edge'], 'Blue is at the back, and the corners of this block are at the bottom.'],
    ['Which of these is a square?', ['The bottom edge with one of the pairs', 'The two pairs without the bottom edge', 'The bottom edge with both corners'], 'A square is the bottom edge with one pair. The block is a square and one more pair.'],
    ['You see the edge with red and yellow. Does it belong to the first block?', ['No: the block has no yellow', 'Yes: it goes in front', 'Yes: it goes at the back'], 'The block is at the bottom left, so its pieces never carry yellow.'],
    ['Where does the edge with red and green go?', ['In front, above the corner with red, white and green', 'At the back, above the corner with red, white and blue', 'At the bottom, between the two corners'], 'Green is in front, so this edge and its corner make the front pair.'],
  ]] },
  square: { do: task('fb') },
  second: { do: task('sb') },
  cmll: { do: [['read', LOOKS, { turned: seen, words: true, ask: 'Both blocks are done. Which of the four is it?', extra: () => '' }], ['next', SUNES]] },
  eo: { do: task('count') },
  'eo-arrow': { do: task('arrow') },
  'eo-any': { do: task('eo') },
  lr: { do: task('lr') },
  l4: { do: task('l4') },
  solve: { do: ['do', 'Solve the whole cube with Roux: the two blocks, the corners and the six edges. No turns of the whole cube after the start.', { scramble: true, clock: true }], bar: { need: 3, of: 4, check: 1 } },
  choose: { do: task('short') },
  inspect: { do: ['do', 'Take 15 seconds and say the moves of your square out loud. Then do them without looking away, and finish the block.', { scramble: true }], bar: { need: 3, of: 4, check: 1 } },
  wastes: { do: ['ask', [
    ["Your moves have M2 followed by M'. What do you do instead?", ['M', "M'", 'M2', 'Nothing at all'], "A half turn and then a quarter turn back leave one quarter turn: M."],
    ["You find M followed by M' with nothing between. What is left?", ['Nothing: the two cancel', 'M2', 'M'], 'The second turn undoes the first.'],
    ['The first block is in. Which turns can you use for the second without breaking it?', ['R, r, U and M', 'R, U and F', 'R, U and D', 'r, U and B'], 'None of R, r, U and M moves the left block. F, B and D do.'],
    ['Both blocks are done. When do you look at the side colours of the corners?', ['After the yellow shape is solved, before the second alg', 'Before anything else, with the yellow shape', 'After the last six edges'], 'First the yellow shape before the first alg, then the side colours before the second.'],
    ['In the last step you look at the whole top after every move. What is better?', ['Plan two or three moves at once', 'Turn the cube to see every side', 'Do each move twice to be sure'], 'There are only two kinds of turns, so a few moves can be planned together.'],
    ['You want to see the other side of a block while you build. What does turning the whole cube cost?', ['A pause in which no side turns', 'One move each time', 'Nothing at all'], 'It counts no moves, but it is a moment in which you do not turn a side. Both blocks can be built without it.'],
  ]] },
  oh: { do: ['do', 'Build the first block with one hand. Put the cube on the table for M turns if you want to.', { scramble: true }], bar: { need: 3, of: 4, check: 1 } },
};

const STUCK = [
  { id: 'block', title: 'My first block takes too many moves', watch: 'choose',
    why: ['You build it piece by piece and repair what each new piece breaks. A square is three pieces and can nearly always be planned whole.', 'Or you take the first square you see, although the other one is shorter.'],
    test: ['Do five scrambles in the block exercise and press Show the shortest way after each. If you are often more than three moves over, the block is the place to work.'],
    plan: [['Days 1 to 4', 'Squares only, ten a day, with no clock. Compare each with the shortest way.', lesson('square')], ['Days 5 to 9', 'Look for both squares before you move, and take the shorter one.', lesson('choose')], ['Days 10 to 14', 'Plan the square in the inspection and do it without a stop.', page('Practice: first block', 'roux', 'practice:fb')]],
    stop: 'When eight of ten blocks are within three moves of the shortest, move on to the second block.',
    points: d => (d.share('choose') ?? 1) < .5 || (d.share('square') ?? 1) < .5 },
  { id: 'second', title: 'I break the first block while building the second', watch: 'second',
    why: ['A turn of F, B, L or D moves part of the first block. Hands that learned another method do these turns without asking.'],
    test: ['Write down the moves of your second block on three scrambles. Any F, B, L or D in them is the cause.'],
    plan: [['Days 1 to 4', 'Second blocks without a clock. Say each turn before you do it.', lesson('second')], ['Days 5 to 9', 'Ten a day in the exercise, only R, r, U and M.', page('Practice: second block', 'roux', 'practice:sb')], ['Days 10 to 14', 'Whole solves, slow enough to stop before a wrong turn.', page('Timer', 'timer', '3x3')]],
    stop: 'When a week of solves goes by without a broken block, stop counting and build for speed.',
    points: d => (d.share('second') ?? 1) < .5 },
  { id: 'corners', title: 'The corners come out wrong', watch: 'cmll',
    why: ['The first alg was aimed by habit, not by looking where the yellow stickers point. Or the two neighbours that match were not held on the left.', 'Both mistakes are in the looking before the alg, not in the alg.'],
    test: ['Do ten rounds of the corner lesson. If naming the case is slow or wrong there, it is the looking.'],
    plan: [['Days 1 to 4', 'Read the four cases until you name them at once.', lesson('cmll')], ['Days 5 to 9', 'Do Sune and Anti-Sune ten times each without looking at your hands.', lesson('cmll')], ['Days 10 to 14', 'When that is easy, take two cases a day from the full set.', page('CMLL in More sets', 'sets', 'pack:cmll')]],
    stop: 'When nine of ten are right, learn the full set.',
    points: d => slipSum(d, 'cmll') + slipSum(d, 'thread') > 3 },
  { id: 'edges', title: 'I do not know what to do with the last six edges', watch: 'eo-any',
    why: ['You turn M and U and hope. There is a way through: count the bad edges, then take the row for that count.', 'Most often the count is off by one, because an edge underneath was not looked at.'],
    test: ['Count the bad edges on ten positions. If any count is odd or wrong, the counting comes first.'],
    plan: [['Days 1 to 4', 'Counts only, say two numbers each time.', lesson('eo')], ['Days 5 to 8', 'The arrow from both sides until it needs no thought.', lesson('eo-arrow')], ['Days 9 to 14', 'From any count, with the table next to you, then without.', lesson('eo-any')]],
    stop: 'When you finish the edges without the table, go on to the left and right edges.',
    points: d => (d.share('eo') ?? 1) < .5 || (d.share('eo-any') ?? 1) < .5 },
  { id: 'finish', title: 'The end of the solve takes many tries', watch: 'l4',
    why: ['After the edges are turned you put one of the side edges in the wrong way, or you do a quarter turn of U between two M turns and turn edges over again.'],
    test: ['Do five rounds of the left and right edges and five of the last four. Note where you needed a second try.'],
    plan: [['Days 1 to 4', 'Left and right edges slowly, both underneath first.', lesson('lr')], ['Days 5 to 9', 'The 24 positions of the last four, a few at a time.', lesson('l4')], ['Days 10 to 14', 'Both in one go, planning two moves ahead.', page('Practice: last four edges', 'roux', 'practice:l4')]],
    stop: 'When you finish from the turned edges without a wrong turn, the end is no longer the problem.',
    points: d => (d.share('lr') ?? 1) < .5 || (d.share('l4') ?? 1) < .5 },
  { id: 'pause', title: 'I stop between the steps', watch: 'total',
    why: ['You start to look only when a step is finished. The pause is then as long as the looking.', 'The pieces of the next step are often in view while you finish the last one.'],
    test: ['Film one solve. Long still moments after each block and after the corners are the sign.'],
    plan: [['Days 1 to 4', 'Plan the whole square in the inspection.', lesson('inspect')], ['Days 5 to 9', 'While a pair goes in, look for the next piece. Turn slower if you must.', lesson('wastes')], ['Days 10 to 14', 'Ten whole solves a day at a pace at which you do not stop.', page('Timer', 'timer', '3x3')]],
    stop: 'When the next step is chosen before the last one is done, turn faster again.',
    points: d => slipSum(d, 'help') > 3 },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Solving alone repeats what you can do already. The weak step stays weak, because it is only one part of every solve.'],
    test: ['Do the check-up. It takes a few rounds and shows which step is weak.'],
    plan: [['Day 1', 'The check-up.', page('Check-up', 'roux', 'checkup')], ['Days 2 to 9', 'Ten minutes a day only the lesson it names, then ten solves.', page('All lessons', 'roux', 'lessons')], ['Days 10 to 14', 'Twenty solves a day without stops.', page('Timer', 'timer', '3x3')]],
    stop: 'If the time still stands after two weeks, take the next thing: the full set for the corners, or shorter first blocks.',
    points: standsStill },
  { id: 'next', title: 'Should I learn all of CMLL now?', watch: 'total',
    why: ['Two looks cost an extra pause in every solve. The full set makes it one look, but it is many cases.', 'It pays off when the blocks and the last edges no longer need your attention.'],
    test: ['Watch your own solve. If the pauses in the blocks are longer than the one at the corners, work on the blocks first.'],
    plan: [['Days 1 to 4', 'Check that the four algs of the two looks come without thinking.', lesson('cmll')], ['Days 5 to 14', 'One shape of CMLL at a time, about two cases a day.', page('Study plan', 'roux', 'plan')]],
    stop: 'If cases start to get mixed up, stop adding and only repeat for a few days.',
    points: () => false },
];

export const COURSE = { event: 'roux', name: 'roux', lessons: LESSONS, p: P, scramble: '3x3', hold: 'Yellow on top, green in front.', keys: KEYS, rounds: ROUNDS,
  check: ['square', 'second', 'cmll', 'eo-any', 'lr', 'l4'], stuck: STUCK, watch: watchOf(Object.fromEntries(['choose', 'second', 'cmll', 'eo-any', 'l4'].map(id => [id, titled(id)]))) };
export const courseOf = () => COURSE;
