// Pyraminx: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { LESSONS } from './pyra-text.js';
import { P } from './pyra-lib.js';
import { renderTask, cornersTask, holdTask, looksTask } from './pyra-tasks.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';

const task = kind => ['task', kind, renderTask], own = (kind, mount) => ['task', kind, mount];
const { lesson, page } = linksOf('pyra', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;
const SHORT = c => c.set === 'l4e' && ['Sledge', 'Hedge', 'Good Niky', 'Super Sledge'].includes(c.name);

const KEYS = {
  pieces: 'Corners never leave their places. Tips turn on their own. Only the six edges travel.',
  moves: 'A letter turns one corner, clockwise as you look straight at it. A mark means the other way.',
  corners: 'Put the corner with no yellow on top, then turn the other three until yellow looks down.',
  edge: 'Open the way with a corner, bring the edge over with the top, and close the way again.',
  last: 'Count the sides with a bar. With two, the side without one goes to your left.',
  five: 'Count the bars first, then look at the colours beside the top corner.',
  v: 'A layer without one edge is enough. That edge is solved together with the last three.',
  four: 'After a V four edges are left. One alg for each case you know, the old way for the rest.',
  yellow: 'Find the yellow edge first, then look for a bar at the top, a bar pointing down and a block.',
  families: 'A long alg is mostly two short ones that you know already.',
  look: 'Plan the edges of the V first, then follow only the last edge of the layer.',
  turn: 'Only U moves the top corner, so look at it and count the U turns.',
  one: 'Follow the last edge, then one edge of the top. The case is known before you start.',
  top: 'Three edges around one corner, then the lower corners, then the bottom edges.',
  ways: 'Count how often you have to stop and look, then the moves.',
  extra: 'A flipped V edge needs no repair when you know its set.',
  'v-front': 'With the good edge hidden at the bottom left, the edge in front belongs on the right.',
  'one-edge': 'Hide the good edge at the bottom left, fit the top corner, then look where the two others are.',
};

const ASK = {
  pieces: [
    ['You turned a tip and nothing else on the puzzle seems to have changed. What happened?', ['A tip turns on its own and touches no other piece.', 'Some edges moved too, at the back of the puzzle.', 'The corner under it turned along with it.'], 'A tip is separate from all other pieces.'],
    ['You want to know which colour belongs on a side. Which pieces tell you?', ['The corners, which never leave their places.', 'The edges next to that side.', 'The pieces you moved last.'], 'A corner only turns where it is, as a centre does on a 3x3.'],
    ['A corner shows the wrong colour at the bottom. How does it get right?', ['It turns where it is.', 'It has to travel to another place first.', 'Its tip has to be turned to fix it.'], 'A corner never leaves its place, it only turns there.'],
    ['All corners and tips are right and the puzzle is still not solved. Which pieces are wrong?', ['Edges.', 'Corners.', 'Tips.'], 'The edges are the only pieces that travel.'],
    ['You set all the tips at the start. What happens to them while you solve the rest?', ['Each stays matched with the corner under it.', 'The big turns mix them up again.', 'They have to be set again after every alg.'], 'Nothing you do later will spoil a tip that matches its corner.'],
    ['Everything is solved except one tip. What is enough?', ['Turn that tip.', 'Solve the top edges again.', 'Turn the corner under it.'], 'The turn of a tip is separate from the big turns, so nothing else moves.'],
  ],
  ways: [
    ['Two ways cost you the same number of looks. Which one do you take?', ['The one with fewer moves.', 'The one with the longer algs.', 'The one that starts with the top.'], 'With equal looks, the shorter one is better.'],
    ['You have a V and know the case of the last four edges. How many looks has your solve had, counted with the V?', ['Two.', 'Three.', 'Four.'], 'One look for the V and one for the case.'],
    ['You have a V, but you do not know this case of the last four edges. What do you do?', ['Put the last edge in as before, then do the last three edges.', 'Start the whole solve again with the top.', 'Turn the top until a case you know appears by itself.'], 'You can use a case when you know it, and fill the gap the old way when you do not.'],
    ['Three edges around one corner already lie almost together. Which way uses that?', ['Beginning with the top.', 'A V, then the last four edges.', 'A whole layer, then the last three edges.'], 'That way begins with the three edges around one corner.'],
    ['In the way that begins with the top, the three lower corners are turned. What do you look at to read the case?', ['The yellow stickers alone.', 'The bars beside the top corner.', 'The colours of the six edges.'], 'The 10 cases of those corners are read from yellow alone.'],
    ['One way costs fewer moves but stops you more often than another. What should decide?', ['How often you have to stop and look, and how the algs lie in your hands.', 'Only the number of moves.', 'Which way you learned first.'], 'Moves are not everything.'],
  ],
  families: [
    ['An alg is a way in from the right with a sledge after it. Which one is it?', ['Super Sledge.', 'Good Niky.', 'Left Sexy.'], 'Super Sledge is a way in from the right and then a sledge.'],
    ['Which two algs turn only the two lower corners?', ['Sledge and Hedge.', 'Sexy and Left Sexy.', 'Righty and Lefty.'], 'Sledge and Hedge use the two lower corners, without the top.'],
    ['An alg is one way in from the right and then one from the left. Which one is it?', ['Good Niky.', 'Super Sledge.', 'Hedge.'], 'Good Niky is made of a way in from each side.'],
    ['Righty and Lefty are moves you know from your first solve. What are they?', ['The two ways an edge goes into the layer.', 'The two directions of a tip.', 'The turns of the whole puzzle.'], 'They are the three move ways in.'],
    ['A new long alg looks hard. What should you look for first?', ['Short algs inside it that you know already.', 'The number of tips it moves.', 'Whether it has a y at the front.'], 'Most longer algs are made of the short groups.'],
    ['Where R\' at the end of the first part meets R\' at the start of the second, what happens?', ['The two become one R.', 'Both are left out.', 'They become R2, which is done twice.'], 'Two turns one way are the same as one turn the other way.'],
  ],
};
const ROUNDS = {
  pieces: { do: [['ask', ASK.pieces], ['move', ['u', "u'", 'l', "l'", 'r', "r'"]]] },
  moves: { do: ['move', ['U', "U'", 'L', "L'", 'R', "R'", 'B', "B'"]] },
  corners: { do: own('corners', cornersTask) },
  edge: { do: [['read', 'insert', { words: true, turned: () => '' }], task('layer')] },
  last: { do: [own('hold', holdTask), ['do', 'Build the yellow side, then finish with the one alg for the last three edges. Look up nothing.', { scramble: true }]], bar: { need: 3, of: 4, check: 1 } },
  five: { do: [['read', 'l3e', { words: true }], ['next', 'l3e']] },
  v: { do: task('v') },
  four: { do: [['read', 'l4e', { words: true }], ['next', 'l4e']] },
  yellow: { do: [own('yellow', looksTask), ['read', 'l4e', { words: true }]] },
  families: { do: [['next', SHORT], ['ask', ASK.families]] },
  look: { do: task('next') },
  turn: { do: task('turn') },
  one: { do: [task('next'), ['do', 'Take up to a minute. Plan a V and say where the last edge goes and whether there will be a bar. Then solve it without a stop.', { scramble: true, clock: true }]], bar: { need: 3, of: 5, check: 1 } },
  top: { do: [task('top'), ['read', 'turn', { words: true }], ['read', 'base', { words: true }]] },
  ways: { do: ['ask', ASK.ways] },
  extra: { do: ['next', ['flip', 'vleft']] },
  'v-front': { do: ['next', 'vfront'] },
  'one-edge': { do: ['next', ['vright', 'vtop']] },
};

const STUCK = [
  { id: 'v', title: 'My V takes too many moves', watch: 'v',
    why: ['You always begin with the same colour, or you place the corners first and then fight to fit the edges.', 'With four colours to choose from, nine of ten scrambles have a V in four moves or fewer.'],
    test: ['On five scrambles, look for a V in every colour for as long as you like. If you find one in four moves or fewer in most of them, only your looking stops too early.'],
    plan: [['Days 1 to 4', 'Ten scrambles a day without a clock. Compare your V with the short ones.', lesson('v')], ['Days 5 to 9', 'Choose two edges that belong to one corner of a layer before you touch a corner.', page('Find a V', 'pyra', 'practice:v')], ['Days 10 to 14', 'The same with 15 seconds to look.', page('Inspection', 'pyra', 'practice:inspect')]],
    stop: 'When eight of ten Vs have four moves or fewer, the V no longer holds you back.',
    points: d => (d.share('v') ?? 1) < .5 },
  { id: 'pause', title: 'I stop after the V', watch: 'look',
    why: ['You begin to look only when the V is done. The pause is then as long as the reading.', 'The last edge and the edges of the top are on the puzzle from the start. With so few moves you can know where they go.'],
    test: ['Listen to your own turning. If there is a clear silence after the V, this is it.'],
    plan: [['Days 1 to 4', 'Follow the last edge of the layer through your V.', lesson('look')], ['Days 5 to 9', 'Also follow one edge of the top.', lesson('one')], ['Days 10 to 14', 'Whole solves at a pace at which you never stop.', page('Timer', 'timer', 'pyra')]],
    stop: 'When you can say in most solves, before you start, whether the last edge ends at the top or in its place, go on.',
    points: d => (d.share('look') ?? 1) < .5 },
  { id: 'reading', title: 'I cannot tell the cases apart', watch: 'yellow',
    why: ['You look at everything at once. The cases are told apart in a fixed order: the yellow edge, then the bars and the block.', 'Until you have that order, every case is a new picture.'],
    test: ['Read ten cases without turning anything. If you are slow or wrong there, it is the reading and not the algs.'],
    plan: [['Days 1 to 4', 'Only the four looks, in order, out loud.', lesson('yellow')], ['Days 5 to 9', 'Name cases of one side of the top at a time.', page('Which case', 'pyra', 'practice:name')], ['Days 10 to 14', 'The other side. Each of its cases is a mirror of one you know.', page('Which case', 'pyra', 'practice:name')]],
    stop: 'When nine of ten are right without thinking, practise the algs instead.',
    points: d => (d.share('yellow') ?? 1) < .5 || slipSum(d, 'misread') > 3 },
  { id: 'last', title: 'The last three edges take me many tries', watch: 'last',
    why: ['You hold the puzzle the wrong way, or you do the alg again without looking.', 'The rule for how to hold it is short: with two bars, the side without one goes to your left.'],
    test: ['Do five finished layers and count how often you need the one alg. It is never more than four times. If you do, the layer or the hold was wrong.'],
    plan: [['Days 1 to 4', 'Count the bars out loud before every alg.', lesson('last')], ['Days 5 to 14', 'Learn the other four cases, one every few days.', lesson('five')]],
    stop: 'When each finished layer needs at most two looks at the bars, go on to the V.',
    points: d => (d.share('last') ?? 1) < .5 },
  { id: 'forget', title: 'I forget algs I have learned', watch: 'five',
    why: ['Too many new ones at once push each other out. An alg stays when you had to remember it several times, with days in between.'],
    test: ['Do each alg you learned this week once, without looking. Those that do not come were only copied.'],
    plan: [['Days 1 to 3', 'Nothing new. Only repeat what is due.', page('Reviews', 'due')], ['Days 4 to 9', 'Two new cases a day at most, and stop in the middle of the known ones.', page('Pick up the thread', 'pyra', 'practice:thread')], ['Days 10 to 14', 'Use them in solves, also when it takes longer.', page('Timer', 'timer', 'pyra')]],
    stop: 'When a week goes by without a forgotten alg, take three new ones a day.',
    points: d => slipSum(d, 'thread') > 3 },
  { id: 'turn', title: 'I often need one more turn at the end', watch: 'turn',
    why: ['The last turn of the top can be known before the alg. Only U moves the top corner, so the corner now and the U turns of the alg decide it.'],
    test: ['Before your next five algs, say which turn will be left. Count how often you were right.'],
    plan: [['Days 1 to 5', 'Count the U turns of the algs you use.', lesson('turn')], ['Days 6 to 14', 'Say the last turn out loud before every alg.', page('Last turn', 'pyra', 'practice:turn')]],
    stop: 'When you are right nine times out of ten, you can stop thinking about it.',
    points: d => (d.share('turn') ?? 1) < .5 },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Solving alone keeps you where you are. You repeat what you can do already, together with its pauses.'],
    test: ['Do the check-up. It takes five minutes and shows which step is weak.'],
    plan: [['Day 1', 'The check-up, and one of the lessons it names.', page('Check-up', 'pyra', 'checkup')], ['Days 2 to 9', 'Ten minutes a day only that lesson, then ten solves.', page('All lessons', 'pyra', 'lessons')], ['Days 10 to 14', 'Twenty solves a day, slow enough that you never stop.', page('Timer', 'timer', 'pyra')]],
    stop: 'If the time does not move after two weeks, take the next thing: the last four edges, then the top way.',
    points: standsStill },
  { id: 'next', title: 'Should I learn the last four edges now?', watch: 'total',
    why: ['A V and one alg take about ten moves and two looks. A finished layer and the last three edges take a move or two more, and a third look.', 'It is worth it when you find a V without trouble and know the five cases of the last three edges.'],
    test: ['Find a V on ten scrambles and name the case of five finished layers. If both go well, start.'],
    plan: [['Days 1 to 4', 'Read the four looks.', lesson('yellow')], ['Days 5 to 9', 'The short algs first, two cases a day.', lesson('families')], ['Days 10 to 14', 'Use them in solves. Fill the gaps the old way.', page('Study plan', 'pyra', 'plan')]],
    stop: 'If the V is still slow, go back to it first. Every way begins there.',
    points: () => false },
];

export const COURSE = { event: 'pyra', name: 'pyra', lessons: LESSONS, p: P, scramble: 'pyra', hold: 'Yellow at the bottom, green in front.', keys: KEYS, rounds: ROUNDS,
  check: ['corners', 'last', 'v', 'five', 'yellow', 'turn'], stuck: STUCK, watch: watchOf(Object.fromEntries(['v', 'look', 'yellow', 'last', 'five', 'turn'].map(id => [id, titled(id)]))) };
export const courseOf = () => COURSE;
