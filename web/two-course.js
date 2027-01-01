// 2x2: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { LESSONS } from './two-text.js';
import { T } from './two-lib.js';
import { renderTask } from './two-tasks.js';
import { pick } from './event-drill.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';

const Y = ['', 'y', 'y2', "y'"], U = ['', 'U', 'U2', "U'"];
const task = kind => ['task', kind, renderTask], { lesson, page } = linksOf('two', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;
const turned = () => `${pick(Y)} ${pick(U)}`, tops = c => c.set === 'ortega' && c.kind === 'top', bars = c => c.set === 'ortega' && c.kind === 'bars';

const KEYS = {
  cube: 'The first corner you put down decides where every other corner goes.',
  layer: 'Look where the white sticker is, then do the four moves until the corner is in.',
  odd: 'A corner in an odd place first comes up to the top, then goes in the usual way.',
  top: 'One yellow corner on top goes to the back right. With none or two, the back right corner shows yellow on the right.',
  last: 'Look for two equal colours next to each other on a side. Hold that bar in front.',
  face: 'Only the colour of the side counts. The colours around it can wait.',
  short: 'Look for two or three stickers that already belong together before you turn anything.',
  tops: 'Count the yellow stickers on top first, then look where the others point.',
  reading: 'A bar is two equal stickers side by side. Two sides of a layer tell you all about it.',
  both: 'First ask how many bars each layer has. Then hold the bar where the alg wants it.',
  look: 'Follow the four other corners while you plan the side, not only the ones you build.',
  flow: 'Read the bottom layer while your hands still do the first side.',
  cll: 'The shape says which group, the colours at the sides say which of the six.',
  angles: 'Learn one thing to look at that you can find from every side.',
  auf: 'Follow one corner through the alg, and you know the last turn before you begin.',
  eg: 'The top is read in the same way. Only the bar at the bottom decides between the three sets.',
  cancel: 'When the layer ends and the alg begins with turns of the same side, do them as one.',
  onelook: 'Plan the side, then the case it leaves, then say both before you start.',
  tcll: 'One corner of the layer may stay twisted. That saves the moves that turn it.',
};
const ROUNDS = {
  cube: { do: ['move', ['R', "R'", 'U', "U'", 'F', "F'", 'R2', 'U2', 'F2']] },
  layer: { do: task('layer') },
  odd: { do: ['do', 'One corner is in an odd place, or all of them are in the wrong order. Finish the layer without taking a finished corner out for good.', { setups: LESSONS.find(l => l.id === 'odd').cases.map(c => c.setup), hold: 'Start from a solved cube, held as in the lesson.' }], bar: { need: 4, of: 5, check: 1 } },
  top: { do: ['do', 'Build the white layer, turn it to the bottom, and make the top yellow with the Anti-Sune.', { scramble: true }], bar: { need: 3, of: 4, check: 1 } },
  last: { do: ['do', 'Solve the whole cube without looking anything up.', { scramble: true, clock: true }], bar: { need: 3, of: 4, check: 1 } },
  face: { do: task('side') },
  short: { do: ['task', 'side', (host, kind) => renderTask(host, kind, { spare: 1 })] },
  tops: { do: ['read', tops, { turned, words: true, ask: 'The side below is done. Which top is this?', extra: () => '' }] },
  reading: { do: ['read', bars, { turned: () => `${pick(['', 'x2'])} ${pick(Y)} ${pick(U)}`, words: true, few: 5, ask: 'Top and bottom are one colour each. What do you see?', extra: () => '' }] },
  both: { do: [['next', c => tops(c) || bars(c)], ['do', 'Solve it with one alg. Read both layers first.', { scramble: bars }]] },
  look: { do: task('next') },
  flow: { do: task('flow') },
  cll: { do: [['read', 'cll', { turned: () => ({ before: pick(Y), after: '' }) }], ['next', 'cll']] },
  angles: { do: ['read', 'cll', { turned: () => ({ before: pick(Y), after: pick(U) }) }] },
  auf: { do: task('turn') },
  eg: { do: [['read', ['eg1', 'eg2'], { turned: () => ({ before: pick(Y), after: '' }) }], ['next', ['eg1', 'eg2']]] },
  cancel: { do: task('cancel') },
  onelook: { do: ['do', 'Take up to a minute. Say the side, the case and its alg out loud, then solve it without a stop.', { scramble: true, clock: true }], bar: { need: 3, of: 5, check: 1 } },
};

const STUCK = [
  { id: 'side', title: 'My first side takes too long', watch: 'face',
    why: ['You build it corner by corner. Four corners put in one after another cost ten turns or more, although almost every scramble has a side of four turns or fewer.', 'Or you always take the same colour. With six colours to choose from, white is the shortest in only about one scramble of three.'],
    test: ['Take five scrambles and look for a side for as long as you like. If you find one of four turns or fewer in most of them, the skill is there and you only stop looking too early.', 'If you do not find them, you still have to learn what a short side looks like.'],
    plan: [['Days 1 to 4', 'Ten scrambles a day without a clock. Compare your side with the short ones each time.', lesson('face')], ['Days 5 to 9', 'Ten a day, and aim for three turns. Look for two stickers of a colour that are already side by side.', lesson('short')], ['Days 10 to 14', 'Now with 15 seconds to look, as in a competition.', page('Inspection', 'two', 'practice:inspect')]],
    stop: 'When eight of ten sides have four turns or fewer, the side no longer holds you back.',
    points: d => (d.share('face') ?? 1) < .5 || (d.share('short') ?? 1) < .5 },
  { id: 'pause', title: 'I stop after the first side', watch: 'flow',
    why: ['You begin to look only when the side is done. Then the pause is as long as the reading.', 'The four other corners were in your hands the whole time. With so few moves you can know beforehand where they go.'],
    test: ['Let somebody film one solve, or listen to your own turning. If there is a clear silence in the middle, this is it.'],
    plan: [['Days 1 to 4', 'Say which top comes before you do the side. It is slow at first.', lesson('look')], ['Days 5 to 9', 'Read the bottom layer before the top alg, so that the last step begins without a look.', lesson('flow')], ['Days 10 to 14', 'Whole solves at a pace at which you never stop. Turn more slowly if you have to.', page('Timer', 'timer', '2x2')]],
    stop: 'When you can say the top before you start in most solves, go on to the last turn.',
    points: d => (d.share('look') ?? 1) < .5 || (d.share('flow') ?? 1) < .5 },
  { id: 'reading', title: 'I take one case for another', watch: 'tops',
    why: ['You look at the whole picture at once and guess. Cases that look alike differ in one place, and that is the place to look at.', 'Or you know a case from one side only.'],
    test: ['Do ten rounds of reading without turning anything. If you are slow or wrong there as well, it is the reading and not the algs.'],
    plan: [['Days 1 to 5', 'Read tops from every side until you no longer count.', lesson('tops')], ['Days 6 to 10', 'The same with the bars.', lesson('reading')], ['Days 11 to 14', 'If you know CLL, read it with the top turned.', lesson('angles')]],
    stop: 'When nine of ten are right without thinking, practise the algs instead.',
    points: d => slipSum(d, 'misread') > 3 },
  { id: 'forget', title: 'I forget algs I have learned', watch: 'cll',
    why: ['Too many new ones at once push each other out. An alg stays when you had to remember it several times, with days in between.', 'Hands remember a whole alg. When they are stopped in the middle, nothing is left. That can be practised.'],
    test: ['Do each alg you learned this week once, without looking. Those that do not come were not learned, only copied.'],
    plan: [['Days 1 to 3', 'Nothing new. Only repeat what is due.', page('Reviews', 'due')], ['Days 4 to 9', 'Two new cases a day at most, and stop in the middle of the known ones.', page('Pick up the thread', 'two', 'practice:thread')], ['Days 10 to 14', 'Use them in solves, also when it takes longer.', page('Timer', 'timer', '2x2')]],
    stop: 'When a week goes by without a forgotten alg, take three a day.',
    points: d => slipSum(d, 'thread') > 3 },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Solving alone keeps you where you are. You repeat what you can do already, together with its pauses.', 'On a 2x2 nearly all of the time is looking, so turning faster gives little.'],
    test: ['Do the check-up. It takes five minutes and shows which step is weak.'],
    plan: [['Day 1', 'The check-up, and one of the two lessons it names.', page('Check-up', 'two', 'checkup')], ['Days 2 to 9', 'Ten minutes a day only that lesson, then ten solves.', page('All lessons', 'two', 'lessons')], ['Days 10 to 14', 'Twenty solves a day, slow enough that you never stop.', page('Timer', 'timer', '2x2')]],
    stop: 'If the time does not move after two weeks, take the next thing: from Ortega to CLL, or from CLL to EG-1.',
    points: standsStill },
  { id: 'next', title: 'Should I learn CLL now?', watch: 'total',
    why: ['CLL needs a whole first layer, and then one alg. It is worth it when you find a layer nearly as fast as a side.', 'With Ortega and 12 algs, times of four to five seconds are possible. Below that the second look is what costs.'],
    test: ['Find a first layer on ten scrambles. If you need seven turns or fewer for most of them, you are ready.'],
    plan: [['Days 1 to 4', 'First layers without a clock.', lesson('layer')], ['Days 5 to 14', 'One shape of CLL at a time, about two cases a day.', lesson('cll')]],
    stop: 'If your layers stay long, go back to short sides first. They help both ways.',
    points: () => false },
];

export const COURSE = { event: 'two', name: '2x2', lessons: LESSONS, p: T, scramble: '2x2', hold: 'White on top, green in front.', keys: KEYS, rounds: ROUNDS, check: ['face', 'tops', 'look', 'reading', 'flow'], stuck: STUCK,
  watch: watchOf(Object.fromEntries(['face', 'flow', 'tops', 'cll'].map(id => [id, titled(id)]))) };
export const courseOf = () => COURSE;
