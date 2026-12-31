// Skewb: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { LESSONS } from './skewb-text.js';
import { K } from './skewb-lib.js';
import { renderTask, lettersTask, turnFirstTask, homeTask, kindTask, cornerKindTask } from './skewb-tasks.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';

const task = kind => ['task', kind, renderTask], own = (kind, mount) => ['task', kind, mount];
const { lesson, page } = linksOf('skewb', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;

const KEYS = {
  pieces: 'Every turn moves half the puzzle. Read a side from its corners, not from its centre.',
  moves: 'Capitals turn the upper corners, small letters the ones below. A mark turns the other way.',
  scramble: 'R, U, L and B of a scramble are r, B, l and b in the letters of the algs.',
  layer: 'Put the open place at the front right, find the corner on top and see where its white looks.',
  trigger: 'S is the sledgehammer and H takes it back.',
  corners: 'Two yellow side by side go to the left, then S.',
  last: 'The front centre belongs on top and the bottom one is wrong, then S z2 S.',
  whole: 'White layer, then the corners, then the centres.',
  any: 'Look for two corners that already match, in any of the six colours.',
  two: 'Side by side on one side is a Pi, across the top is a Peanut.',
  centres: 'Say for the front, top and right centre where each belongs.',
  all: 'Use one alg where you know it, and corners then centres where you do not.',
  reading: 'Corners first, then the three centres you see.',
  look: 'Follow one corner of each pair and watch where its yellow goes.',
  one: 'Corners first, then the centre that ends on top, then the one in front.',
  ways: 'Fewer looks save more than fewer moves.',
  twisted: 'Hold the twisted corner at the front right of the bottom layer, its white in front or on the right.',
};

const ASK = {
  pieces: [
    ['You turn one corner of a Skewb. How much of the puzzle moves?', ['Half of it: four corners and three centres.', 'Only that corner and the centres beside it.', 'Three corners and one centre.'], 'Every turn moves one half of the puzzle.'],
    ['You want to know which colour a side will have. Where do you look?', ['At the corners of that side.', 'At the centre of that side.', 'At the centre across from that side.'], 'Centres travel, so they do not tell you the colour.'],
    ['What has happened to the corner in the middle of the turn?', ['It stayed in its place and only spun.', 'It moved to another side.', 'It did not move at all.'], 'It stays where it is and only turns.'],
    ['Two corners belong next to each other. What shows it?', ['They have the same two colours along the edge between them.', 'They have the same three colours.', 'The centres next to them have the same colour.'], 'Matching corners show the same two colours along their edge.'],
    ['Your white layer is at the bottom. Which colour belongs on top?', ['Yellow.', 'Green.', 'Orange.'], 'The colours lie as on a 3x3, so white is across from yellow.'],
    ['You turn the same corner three times from a solved puzzle. What do you get?', ['It is solved again.', 'One half stays turned.', 'Only the centres are moved.'], 'Three turns bring a corner around once.'],
  ],
  all: [
    ['After a layer you do not know the one alg for this case. What do you do?', ['The corners first, then the centres, as before.', 'Turn the layer apart and build another.', 'Do S until the case changes to one you know.'], 'You can use the cases you know and solve the rest in two steps.'],
    ['After a layer all four upper corners are right. What is left?', ['Only the centres, which one alg can solve.', 'The corners need S first.', 'The layer has to be done again.'], 'With right corners, one of the 14 centre cases finishes.'],
    ['An alg for a case is made of S and H with turns of the whole puzzle. What is its drawback and its gain?', ['It has more moves, but your hands know the moves.', 'It has fewer moves, but it is hard to remember.', 'It only works when the corners are already right.'], 'The library shows such an alg first where there is one.'],
    ['You know an alg for every case after the layer. How many looks and steps does your solve have?', ['Two steps and one short stop.', 'Three steps and two stops.', 'One step and no stop.'], 'The layer and then one alg.'],
    ['You want to start learning these cases. Which ones first?', ['Those you meet in your own solves.', 'All 134 at once in a row.', 'Only those with the most moves.'], 'They help as soon as you see one you know.'],
    ['A library entry shows two algs, one with S and H and one shorter. Which is shown first?', ['The one with S and H.', 'The shorter one.', 'The one with the most turns of the whole puzzle.'], 'The library shows the trigger alg first where there is one.'],
  ],
  ways: [
    ['You know only S. Which way can you use today?', ['Layer, corners, centres, with nothing but S.', 'Corners, then one alg for the centres.', 'All at once after the layer.'], 'It needs no other alg.'],
    ['You know the centre algs but not the algs for all at once. Which way fits?', ['The corners, then one alg for the centres.', 'Only the trigger.', 'All at once.'], 'The centres are finished with one alg.'],
    ['Which way has a look less than the other two?', ['All at once after the layer.', 'Only the trigger.', 'Corners, then one alg for the centres.'], 'It does corners and centres with one look and one alg.'],
    ['Two ways need the same number of moves here. What can still make one better?', ['Fewer looks and rounds.', 'A longer scramble.', 'More turns of the whole puzzle.'], 'A round saved or a look saved is time saved.'],
    ['What does one alg for the centres save on average, compared with S alone?', ['A round or two of S z2 S.', 'The whole layer.', 'All looks.'], 'On average it saves you a round or two.'],
    ['You want to compare ways on your own scrambles. How do you hold the puzzle first?', ['White on top and green in front, then turn it over with z2.', 'White on top, and leave it so.', 'Yellow on the bottom and red in front.'], 'Scramble that way, then z2 puts white at the bottom.'],
  ],
};
const ROUNDS = {
  pieces: { do: ['ask', ASK.pieces] },
  moves: { do: [['move', ['R', "R'", 'B', "B'", 'L', "L'", 'F', "F'"]], ['move', ['r', "r'", 'b', "b'", 'l', "l'", 'f', "f'"]]] },
  scramble: { do: own('letters', lettersTask) },
  layer: { do: [task('layer'), ['do', 'Build the white layer on your own Skewb. Use the pictures of the lesson only when you are stuck.', { scramble: true }]], bar: { need: 3, of: 4, check: 1 } },
  trigger: { do: [['do', 'From a solved Skewb, do S six times without a pause. It is solved again at the end.', { clock: true }], ['move', ['L', "L'", 'F', "F'"]]], bar: { need: 3, of: 4, check: 1 } },
  corners: { do: [own('turnfirst', turnFirstTask), ['do', 'Build the white layer, hold it behind, and get all four other corners right with S.', { scramble: true }]], bar: { need: 3, of: 4, check: 1 } },
  last: { do: [own('home', homeTask), ['do', 'Make the layer and the corners, then finish the centres with S z2 S. Say which centre goes on top before each round.', { scramble: true }]], bar: { need: 3, of: 4, check: 1 } },
  whole: { do: ['do', 'Solve the whole Skewb without looking anything up.', { scramble: true, clock: true }], bar: { need: 3, of: 4, check: 1 } },
  any: { do: ['task', 'layer', (host, kind) => renderTask(host, kind, { over: 1 })] },
  two: { do: own('pi', cornerKindTask) },
  centres: { do: [own('kind', kindTask), ['next', 'centres']] },
  all: { do: ['ask', ASK.all] },
  reading: { do: [own('kind', kindTask), own('home', homeTask)] },
  look: { do: task('next') },
  one: { do: [task('next'), ['do', 'Take up to a minute. Plan a layer, say Pi, Peanut or right, and which centre ends on top. Then solve it without a stop.', { scramble: true, clock: true }]], bar: { need: 3, of: 5, check: 1 } },
  ways: { do: ['ask', ASK.ways] },
  twisted: { do: ['next', 'twist-corners'] },
};

const STUCK = [
  { id: 'layer', title: 'My first layer takes too long', watch: 'layer',
    why: ['You build it corner by corner with the pictures, or you always take white. The best white layer takes 4.9 moves on average, the best of all six colours 3.9.'],
    test: ['Take five scrambles and look at every colour for as long as you like. If you find a layer of four moves or fewer in most of them, only your looking stops too early.'],
    plan: [['Days 1 to 4', 'Ten scrambles a day. Compare your layer with the short ones.', lesson('layer')], ['Days 5 to 9', 'Look for two corners that match before you turn anything.', lesson('any')], ['Days 10 to 14', 'Layers in as few moves as you can, in any colour.', page('Find a layer', 'skewb', 'practice:layer')]],
    stop: 'When eight of ten layers have five moves or fewer, the layer no longer holds you back.',
    points: d => (d.share('layer') ?? 1) < .5 },
  { id: 'pause', title: 'I stop after the layer', watch: 'look',
    why: ['You begin to look only when the layer is done. A layer has about four moves, so there is time to look further before you start.'],
    test: ['Listen to your own turning. If there is a clear silence after the layer, this is it.'],
    plan: [['Days 1 to 5', 'Follow the corners through short layers, without a clock.', lesson('look')], ['Days 6 to 10', 'Then also one centre.', lesson('one')], ['Days 11 to 14', 'Whole solves at a pace at which you never stop.', page('Timer', 'timer', 'skewb')]],
    stop: 'When you know Pi, Peanut or right before you start in most solves, go on to the centres.',
    points: d => (d.share('look') ?? 1) < .5 },
  { id: 'reading', title: 'I cannot read the centre cases', watch: 'reading',
    why: ['You try to remember whole pictures. There are only three kinds: three go round, two pairs trade places, or all five move.', 'The three centres you see are enough to tell which.'],
    test: ['Ten cases, and say only the kind. If you are slow or wrong, it is the reading and not the algs.'],
    plan: [['Days 1 to 4', 'Only the kind, out loud.', lesson('reading')], ['Days 5 to 9', 'Name one group of cases at a time.', page('Which case', 'skewb', 'practice:name')], ['Days 10 to 14', 'With Atlas, then solves.', page('Read with Atlas', 'skewb', 'atlas:read-skewb')]],
    stop: 'When nine of ten are right, learn the algs for the group you read best.',
    points: d => (d.share('reading') ?? 1) < .5 || slipSum(d, 'misread') > 3 },
  { id: 'centres', title: 'I do S z2 S again and again for the centres', watch: 'last',
    why: ['The puzzle is held another way than the rule says, or a wrong centre is taken for a right one. A centre belongs to the side whose corners have its colour.'],
    test: ['On five solves, count the rounds. It is never more than four. If you need more, the corners were not right before.'],
    plan: [['Days 1 to 4', 'Say where each centre belongs before each round.', lesson('last')], ['Days 5 to 14', 'Learn the U Perm and then the other centre algs.', lesson('centres')]],
    stop: 'When two rounds are usually enough, take one alg for each centre case.',
    points: d => (d.share('last') ?? 1) < .5 },
  { id: 'scramble', title: 'My Skewb does not look like the screen', watch: 'scramble',
    why: ['A scramble has letters of its own. R, U, L and B turn other corners than the letters of the algs.'],
    test: ['Scramble twice with white on top and green in front, and compare with the picture.'],
    plan: [['Days 1 to 4', 'Read the four letters of a scramble until you no longer think.', lesson('scramble')], ['Days 5 to 14', 'Scramble from the screen for every solve and check the picture.', page('Timer', 'timer', 'skewb')]],
    stop: 'When ten scrambles in a row match, this is done.',
    points: d => (d.share('scramble') ?? 1) < .5 },
  { id: 'forget', title: 'I forget algs I have learned', watch: 'two',
    why: ['Too many new ones at once push each other out. An alg stays when you had to remember it several times, with days in between.'],
    test: ['Do each alg you learned this week once, without looking. Those that do not come were only copied.'],
    plan: [['Days 1 to 3', 'Nothing new. Only repeat what is due.', page('Reviews', 'due')], ['Days 4 to 9', 'Two new cases a day at most, and stop in the middle of the known ones.', page('Pick up the thread', 'skewb', 'practice:thread')], ['Days 10 to 14', 'Use them in solves, also when it takes longer.', page('Timer', 'timer', 'skewb')]],
    stop: 'When a week goes by without a forgotten alg, take three new ones a day.',
    points: d => slipSum(d, 'thread') > 3 },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Solving alone keeps you where you are. You repeat what you can do already, together with its pauses.', 'A Skewb solve is a dozen moves, so the pause after the layer decides more than how fast you turn.'],
    test: ['Do the check-up. It takes five minutes and shows which step is weak.'],
    plan: [['Day 1', 'The check-up, and one of the lessons it names.', page('Check-up', 'skewb', 'checkup')], ['Days 2 to 9', 'Ten minutes a day only that lesson, then ten solves.', page('All lessons', 'skewb', 'lessons')], ['Days 10 to 14', 'Twenty solves a day, slow enough that you never stop.', page('Timer', 'timer', 'skewb')]],
    stop: 'If the time does not move after two weeks, take the next thing: centre algs, then all at once.',
    points: standsStill },
  { id: 'next', title: 'Should I learn algs for all at once?', watch: 'total',
    why: ['There are 134 cases, so the centres come first. The 14 centre cases make your solve shorter and the reading of them is the same as later.'],
    test: ['Name the kind of ten centre cases. If that goes quickly and you know the 14 algs, start.'],
    plan: [['Days 1 to 4', 'Read the lesson, then look at the cases you meet.', lesson('all')], ['Days 5 to 14', 'Add the cases you meet to the study plan, two a day.', page('Study plan', 'skewb', 'plan')]],
    stop: 'If you lose the centre algs while you learn, stop adding and repeat.',
    points: () => false },
];

export const COURSE = { event: 'skewb', name: 'skewb', lessons: LESSONS, p: K, scramble: 'skewb', hold: 'White on top, green in front. The scramble has the letters of the WCA.', keys: KEYS, rounds: ROUNDS,
  check: ['scramble', 'layer', 'two', 'reading', 'look'], stuck: STUCK, watch: watchOf(Object.fromEntries(['layer', 'look', 'reading', 'last', 'scramble', 'two'].map(id => [id, titled(id)]))) };
export const courseOf = () => COURSE;
