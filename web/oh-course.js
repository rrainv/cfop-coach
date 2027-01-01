// One-handed: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
// The words hold for either hand. Where a question names a side, it says which hand it speaks of.
import { LESSONS } from './oh-text.js';
import { O } from './oh-lib.js';
import { OH, handNow, hasTwo } from './oh-data.js';
import { renderSlot, renderTask } from './oh-tasks.js';
import { pick } from './event-drill.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';

const { lesson, page } = linksOf('oh', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;
const Y = ['', 'y', 'y2', "y'"], U = ['', 'U', 'U2', "U'"], turned = () => ({ before: pick(Y), after: pick(U) });
const task = (kind, draw = renderTask) => ['task', kind, draw];
const twoPll = ['pll-ua', 'pll-ub', 'pll-h', 'pll-z'], ocll = c => c.set === 'oll' && c.group === 'OCLL', pair = c => c.set === 'f2l' && hasTwo(c) && !/F/.test(OH.active(c).alg);
// the cases a lesson shows for your hand, and those you have begun
const taught = id => c => { const l = LESSONS.find(x => x.id === id); return c.set === (id === 'oll' ? 'oll' : 'f2l') && ((handNow() === 'right' && l.other || l.list).includes(c.id) || !['unseen', 'suspended'].includes(OH.state(c.id).status) && (id === 'oll' ? ocll(c) : pair(c))); };
const front = c => (handNow() === 'left' ? ['f2l-2', 'f2l-3', 'f2l-15', 'f2l-22'] : ['f2l-1', 'f2l-4', 'f2l-16', 'f2l-21']).includes(c.id), bar = (need = 3, of = 4) => ({ need, of, check: 1 });

const KEYS = {
  hand: 'Take the hand that feels steady. The side your fingers turn and the top are the easy turns.',
  rules: 'Both hands only while you inspect. From the first touch one hand, and the table may help.',
  first: 'Solve it as you always do, slowly, and keep the cube in one grip as long as you can.',
  sides: 'A longer alg with only the easy side and U can beat a shorter one with F and B.',
  cross: 'Among the short crosses, take the one your hand can turn, even if it is a move longer.',
  pairs: 'The two slots on your turning side are the best places for a pair.',
  slots: 'Turn the whole cube once to bring a slot on the other side over, then fill it as usual.',
  front: 'Choose F or a turn of the cube once, and then do it the same way every time.',
  table: 'Use the table for whole algs of the last layer, not for single moves.',
  keep: 'Keep your alg when it turns mostly the easy sides. Change one at a time.',
  pll: 'Start with the four PLLs that need only the easy side and U.',
  oll: 'When all four yellow edges look up, seven cases remain, and most are easy.',
  edges: 'Watch where your fingers move to another place. It is mostly the same two or three spots.',
  look: 'Turn at half speed, without a stop, and look for the next pair while you work.',
  right: 'The other hand is a mirror image: every turn goes the other way on the other side.',
  commented: 'Choose the way your hand can turn, also when it is not the shortest.',
  spend: 'Film one solve. Looking, gripping or a tired hand: work on the one that comes up most.',
};

const ROUNDS = {
  hand: { do: ['ask', [
    ['The cube is in your left hand. Which turns are easy?', ['R and U', 'L and D', 'B and F'], 'The hand holds the left side, so the right side and the top are free.'],
    ['The cube is in your right hand. Which turns are easy?', ['L and U', 'R and U', 'D and B'], 'In the right hand it is the left side and the top.'],
    ['You write with your right hand. Why might you still hold the cube in the left?', ['Most algs are made of R and U', 'The rules require it', 'The timer is on the left'], 'Many algs for two hands use those two turns.'],
    ['You tried both hands. How do you choose?', ['The one that feels steady when you turn', 'The one that was faster on the first day', 'Always the hand you write with'], 'The first day says little about speed.'],
    ['You changed your hand. What does the app do with the algs?', ['Gives each hand its own list, sorted for it', 'Keeps the same list', 'Turns the cube pictures upside down'], 'The switch sets the hand for the whole event.'],
    ['Which four moves can you do again and again to loosen up with the left hand?', ["R U R' U'", "L U L' U'", "F R F' R'"], 'Six rounds bring the solved cube back.'],
  ]] },
  rules: { do: ['ask', [
    ['Inspection is running. May your other hand help you turn the cube over?', ['Yes, until the solve begins', 'No, never', 'Only if you hold it on the table'], 'One hand only from the first turn of the solve.'],
    ['In the middle of a solve your other hand steadies the cube. What happens?', ['The solve does not count', 'You get two extra seconds', 'Nothing, if you turn with one hand'], 'Only one hand may work on the cube.'],
    ['A piece pops out. Who puts it back?', ['The solving hand only', 'Both hands, as it is not a turn', 'The judge'], 'You repair it with the solving hand.'],
    ['Your hand is tired after solve two. May you use the other one for solve three?', ['Yes, a new solve may use another hand', 'No, the whole round is one hand', 'Only after asking for a new scramble'], 'You may not change during a solve.'],
    ['May you press the cube on the table while you turn?', ['Yes', 'No', 'Only before the solve'], 'The table is allowed.'],
    ['How do you stop the timer?', ['Cube down, both hands flat on it', 'With the hand that holds the cube', 'Press it with the cube'], 'It is stopped as in every other event.'],
  ]] },
  first: { do: ['do', 'Solve the whole cube with one hand, slowly. Stop for the day if your hand hurts.', { scramble: true }], bar: bar(3, 4) },
  sides: { do: ['ask', [
    ['Two algs do the same job. One is seven moves of R and U, the other seven moves with L twice. Which is better for the left hand?', ['The one with R and U', 'The one with L', 'Both are equal'], 'The left side is the one your palm holds.'],
    ['The cube is in your left hand. Which turn is easiest to add to R and U?', ['A turn of r', 'A turn of B', 'A middle layer'], 'A turn of two layers on your turning side is close.'],
    ['The cube is in your left hand. An alg of nine moves uses only R and U, one of eight uses B twice. Which may win?', ['The longer one with R and U', 'The shorter one, always', 'Neither can be done'], 'B costs a grip change or the table.'],
    ['Which turn usually needs the table or a new grip?', ['A middle layer such as M', 'A quarter turn of your easy side', 'U'], 'Middle layers and B are the hard ones.'],
    ['The app lists an alg first, but another feels better to you. What do you do?', ['Press Use next to yours', 'Stick to the first', 'Delete the case'], 'The order is our own judgement, and hands differ.'],
    ['Which costs a little more, a quarter turn or a half turn of the same face?', ['A half turn', 'A quarter turn', 'They cost the same'], 'Half turns cost a little more.'],
  ]] },
  cross: { do: [['ask', [
    ['Two crosses take six moves. One turns your easy side and D, the other the back twice and the side in your palm. Which do you take?', ['The one with the easy side and D', 'The one with the back twice', 'Either, they are equal'], 'With one hand your easy side, U and D beat the back and the side in your palm.'],
    ['Your easy cross is seven moves, the hard one six. What is sensible?', ['Take seven if it turns much easier sides', 'Always take six', 'Take neither and search for five'], 'A move longer is worth it.'],
    ['The edges you need are on the far side. What can you do before the clock runs?', ['Turn the whole cube during inspection', 'Solve with two hands for a moment', 'Turn L in the air'], 'Turning the cube during inspection is free.'],
    ['When should the cross be planned?', ['All of it before you start', 'Edge by edge while turning', 'After the first pair'], 'Each correction costs more with one hand.'],
    ['Which half turns are the slowest here?', ['F2 and B2', 'R2 and U2', 'U2 only'], 'Half turns of the front or back are the slowest.'],
    ['The cross you found takes eleven moves. What do you know?', ['A shorter one exists, so look again', 'It may be the shortest there is', 'Only a turn of B can shorten it'], 'Every cross can be solved in eight moves or fewer.'],
  ]], task('cross')], bar: bar() },
  pairs: { do: [task('two'), ['next', taught('pairs')]] },
  slots: { do: task('slot', renderSlot) },
  front: { do: [['ask', [
    ['A pair can go in with F or with a turn of the cube. What is the case for F?', ['You go on seeing the next pair', 'It is always faster for everyone', 'It needs no fingers'], 'F keeps the cube still.'],
    ['What is the case for turning the cube?', ['Your fingers stay where they are', 'You see all slots at once', 'It is free of any time'], 'With the cube turned you use your easy side again.'],
    ['You tried both. What next?', ['Always take the calmer one', 'Change between them by mood', 'Learn a third way first'], 'Hesitating between two costs more than either.'],
    ['Turning F with one hand. What are your options?', ['A reaching finger or the table', 'Both hands', 'A turn of the back in its place'], 'You can turn F in the air or against the table.'],
    ['Why turn the cube while looking at the next pair?', ['The turn then costs almost nothing', 'The rules ask you to do it then', 'To rest your hand'], 'The turn hides behind your looking.'],
  ]], ['do', 'Put the pair in once with F and once with a turn of the cube. Say which one felt calm.', { scramble: front }]], bar: bar() },
  table: { do: ['ask', [
    ['You want to turn a middle layer at speed. What helps?', ['Pressing the cube on a table', 'Holding it higher in the hand', 'A turn of the back'], 'On the table your hand is free.'],
    ['What is the price of going down to the table?', ['The way down and back up', 'The solve does not count', 'The cube must be put down for good'], 'Use it for whole algs.'],
    ['You are building pairs. Table or air?', ['Air', 'The table', 'Two hands'], 'Everything before the last layer is better in the air.'],
    ['Which is the H perm to learn first?', ['The one without middle layers', 'The one with middle layers', 'Any one with B'], 'It works anywhere.'],
    ['One single turn of the side in your palm is needed. Go to the table?', ['No, the trip costs more', 'Yes, always, for the grip', 'Only with two hands'], 'The table is for whole algs.'],
    ['When is the table allowed by the rules?', ['During the solve as well', 'Only during inspection', 'Never'], 'Pressing the cube on the table is allowed.'],
  ]] },
  keep: { do: ['ask', [
    ['Your two-handed alg turns mostly your easy side and U. What do you do?', ['Keep it', 'Learn a new one anyway', 'Drop the case'], 'Look at each only once and keep what fits.'],
    ['Where can you find the cases worth a second look?', ['With a filter in the library', 'The statistics page only', 'Nowhere'], 'Cases where your alg is not among the best five are worth it.'],
    ['You know two algs for one case and pause to choose. What now?', ['Keep one of them', 'Learn a third', 'Alternate by solve'], 'Hesitating is slower than either.'],
    ['How many algs should you change at once?', ['One at a time', 'All of a set', 'Ten a day'], 'Practise the new one until it comes without thinking.'],
    ['An alg always forces you to move your fingers. What is it a candidate for?', ['Being replaced first', 'Doing twice as fast', 'Doing on the back'], 'Regripping costs time and often the thread.'],
    ['Do you have to learn all the algs again for one hand?', ['No, start with the ones you know', 'Yes, every one of them', 'Only OLL'], 'Many of them are fine.'],
  ]] },
  pll: { do: [['read', twoPll, { turned, words: true, ask: 'Which PLL is this?', few: 4, extra: () => '' }], ['next', twoPll], ['do', 'Do the PLL with only your easy side and U.', { scramble: twoPll }]], bar: bar(3, 4) },
  oll: { do: [['read', ocll, { turned, ask: 'The first two layers are done and the yellow cross is there. Which case is this?', extra: () => '' }], ['next', taught('oll')], ['do', 'Do this case. Its yellow cross is there already.', { scramble: ocll }]], bar: bar() },
  edges: { do: [['ask', [
    ['What is the big difference to two hands?', ['The change of grip', 'Slower eyes', 'More scrambles'], 'Watch where your fingers move.'],
    ['A pair ends with your easy side. Which alg is kind to start next?', ['One that starts with the same side', 'One that starts with the back', 'One that starts with a middle layer'], 'It needs no new grip.'],
    ['How do you find your grip changes?', ['Watch where the fingers move', 'Count the moves of the solve', 'Time every move'], 'It is nearly always the same two or three spots.'],
    ['Which method turns the edges first so that later only R, U and L are needed?', ['ZZ', 'Roux', 'The cross and pairs method'], 'Nobody has to change to it.'],
    ['Do you have to change your method for one hand?', ['No, the usual steps work', 'Yes, to Roux or to ZZ', 'Yes, to one with fewer pairs'], 'This event works with cross, pairs, OLL and PLL.'],
  ]], ['do', 'Solve it and note each place where your fingers moved.', { scramble: true }]], bar: bar() },
  look: { do: [['ask', [
    ['Your turning is slower than with two hands. What does that give you?', ['Time to find the next pair', 'Time to close your eyes', 'Nothing'], 'Your eyes are as fast as ever.'],
    ['You keep stopping in a slow solve. What was wrong?', ['You were still too fast', 'You were too slow', 'The cube is bad'], 'If you have to stop, turn slower.'],
    ['During the last pair, what do you watch?', ['The yellow edges', 'The white stickers', 'Your wrist'], 'Then a part of the OLL is known before it is there.'],
    ['During OLL, what can you watch for PLL?', ['Two corners on one side', 'The edges of the bottom layer', 'The centre of U'], 'That gives a hint of the next case.'],
    ['Which solve is better?', ['Slow turns and no stops', 'Fast turns and pauses', 'They are equal'], 'Stops cost more than slow turns.'],
  ]], ['do', 'Solve it at half your speed and never stop turning.', { scramble: true, clock: true }]], bar: bar(3, 4) },
  right: { do: ['ask', [
    ["In the left hand you do R U R' U R U2 R'. What is the mirror image for the right hand?", ["L' U' L U' L' U2 L", "L U L' U L U2 L'", "R' U' R U' R' U2 R"], 'R becomes L and turns the other way, and U turns the other way.'],
    ['Sune is mirrored for the other hand. Which case does it become?', ['Anti-Sune', 'Sune again', 'A PLL'], 'A case turns into its mirror image.'],
    ['What happens to F in a mirror image?', ['It turns the other way', 'It becomes B', 'It stays the same'], 'R and L swap, and every turn goes the other way.'],
    ['You use the right hand and know your two-handed algs. What can you try before you learn mirrors?', ['Turning the whole cube first', 'Turning with both of your hands', 'Only L turns'], 'Some people turn the cube and keep what they know.'],
    ['Where do you find the algs for your hand?', ['In the case, listed by hand', 'You have to mirror them yourself', 'Only in the lessons'], 'The app keeps a sorted list for each hand.'],
    ["In the mirror, what does U' become?", ['U', "U'", 'D'], 'U keeps its side and turns the other way.'],
  ]] },
  commented: { do: [['ask', [
    ['Two ways for the same pair: seven turns with the side in your palm, or eight with your easy side and U. Which one?', ['The eight easy ones', 'The seven', 'Neither, turn the cube over'], 'One more easy turn costs less than one from the palm.'],
    ['When is a turn of the whole cube worth it?', ['When a slot comes to your easy side', 'When you want to see the back', 'Before every pair'], 'A turn only for looking is lost time.'],
    ['A cross has a way with your easy side and D only, one move longer than the shortest. What do you take?', ['The longer one', 'The shorter one', 'The one you saw first'], 'The grip does not change in it.'],
    ['Your pair needs one turn of F or a turn of the whole cube. How do you decide?', ['Always the one you practised', 'By how many moves are left', 'F is never allowed'], 'Hesitating costs more than either.'],
    ['An alg begins with the cube tipped once, and then stays in one grip. Is that bad?', ['No, one tip is cheap', 'Yes, always avoid it', 'Only with the other hand'], 'What costs is changing the grip in the middle.'],
  ]], ['do', 'Solve slowly. After each step, name one other way you could have taken, and why yours was easier for the hand.', { scramble: true }]], bar: bar() },
  spend: { do: ['ask', [
    ['The film shows the cube standing still while your fingers are ready. What is it?', ['You are looking', 'A change of grip', 'A tired hand'], 'Nothing is wrong with the hand in that moment.'],
    ['Your fingers walk to another place before the same alg each time. What helps?', ['Another alg for that case', 'Turning faster', 'Longer practice of the same alg'], 'The change of grip belongs to the alg.'],
    ['Turns start twice at the end of a long practice. What do you do?', ['Stop for today', 'Go on until it works', 'Press harder'], 'A tired hand learns bad turns.'],
    ['You find all three kinds in your film. What do you work on?', ['The one that comes up most', 'All three at the same time', 'The easiest one'], 'Two weeks for one thing.'],
    ['Which of these gets better by itself with many solves?', ['The strength of the hand', 'Looking ahead', 'The choice of algs'], 'The other two need attention.'],
    ['How long is a good round of practice with one hand?', ['Ten to fifteen minutes', 'An hour without a break', 'Until it hurts'], 'Pain means stop at once.'],
  ]] },
};

const STUCK = [
  { id: 'grip', title: 'My fingers keep letting go and catching again', watch: 'sides',
    why: ['Each change of grip costs more than a slow turn. Mostly it is the same two or three places.', 'Some algs only look short: they turn the side your palm holds or the back.'],
    test: ['Film three solves and mark each place where the cube moves in your hand. If it is the same alg each time, that alg is the cause.'],
    plan: [['Days 1 to 4', 'Note where the fingers move, and look at the alg before and after.', lesson('edges')], ['Days 5 to 9', 'Replace one alg that forces a regrip.', page('Library', 'oh', 'library')], ['Days 10 to 14', 'Use the new alg in solves until it comes on its own.', page('Timer', 'timer', '3x3-oh')]],
    stop: 'When a solve has only a few changes of grip, look at pauses instead.',
    points: d => (d.share('sides') ?? 1) < .5 },
  { id: 'catch', title: 'The cube catches or locks up', watch: 'total',
    why: ['The layers are not square when you start the next turn, often because a finger rests on the side you want to turn.'],
    test: ['Do the four easy moves for a minute. If it catches there, the hold is the reason and not the algs.'],
    plan: [['Days 1 to 3', 'Adjust the grip and turn your easy side and U until the cube no longer wobbles.', lesson('first')], ['Days 4 to 9', 'Single algs, slowly, with the layers lined up each time.', page('Practise a case', 'oh', 'practice:alg')], ['Days 10 to 14', 'Solves at a slow, even pace.', page('Timer', 'timer', '3x3-oh')]],
    stop: 'If your hand hurts, stop for the day.',
    points: d => slipSum(d, 'first-1', 'first-2') > 2 },
  { id: 'pause', title: 'I stop between the pairs', watch: 'slots',
    why: ['You look for the next pair only when the last one is in. With one hand there is time to look while you turn.', 'Or a slot on the far side stops you while you wonder how to reach it.'],
    test: ['Do a solve at half speed. If you still stop, the looking is the slow part.'],
    plan: [['Days 1 to 4', 'Turn at half speed and keep going.', lesson('look')], ['Days 5 to 9', 'Bring the far slots over with one turn of the cube.', lesson('slots')], ['Days 10 to 14', 'Solves with both, without a stop.', page('Timer', 'timer', '3x3-oh')]],
    stop: 'When most pairs begin without a pause, go on to the last layer.',
    points: d => (d.share('slots') ?? 1) < .5 || (d.share('look') ?? 1) < .5 },
  { id: 'pairs', title: 'Pairs take me too long', watch: 'pairs',
    why: ['You turn the far side or do a long alg where the easy side and U could do it.'],
    test: ['Do ten rounds of two sides only. Count how often you find a way without help.'],
    plan: [['Days 1 to 4', 'Easy pairs with two sides only.', lesson('pairs')], ['Days 5 to 9', 'Slots on the other side.', lesson('slots')], ['Days 10 to 14', 'F or a turn of the cube, settled once.', lesson('front')]],
    stop: 'When you find eight of ten at once, work on the last layer.',
    points: d => (d.share('pairs') ?? 1) < .5 },
  { id: 'reading', title: 'I take one last layer case for another', watch: 'pll',
    why: ['You guess from the whole picture. Look for one thing that differs, such as headlights or the place of the yellow edges.'],
    test: ['Do ten rounds of naming without turning. If they are slow too, it is reading.'],
    plan: [['Days 1 to 5', 'Name the four easy PLLs from every side.', lesson('pll')], ['Days 6 to 10', 'Name the seven cross cases.', lesson('oll')], ['Days 11 to 14', 'Name them in mixed order.', page('Which case', 'oh', 'practice:name')]],
    stop: 'When nine of ten are right at once, practise the algs instead.',
    points: d => slipSum(d, 'misread') > 3 },
  { id: 'forget', title: 'I forget algs I have changed', watch: 'pll',
    why: ['A new alg for a case you know fights the old one. Change one at a time.', 'An alg stays when you had to remember it several times, with days in between.'],
    test: ['Do each alg you changed this month once, without looking. The ones that fail are not learned yet.'],
    plan: [['Days 1 to 3', 'Nothing new. Only repeat what is due.', page('Reviews', 'due')], ['Days 4 to 9', 'One new alg at a time, and stop in the middle of the old ones.', lesson('keep')], ['Days 10 to 14', 'Use them in solves.', page('Timer', 'timer', '3x3-oh')]],
    stop: 'When a week goes by without falling back on the old alg, change the next one.',
    points: d => slipSum(d, 'thread') > 3 },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Solving alone repeats what you can do already, with all its pauses and regrips.'],
    test: ['Do the check-up. It shows which step is weak.'],
    plan: [['Day 1', 'The check-up, and one of the lessons it names.', page('Check-up', 'oh', 'checkup')], ['Days 2 to 9', 'Ten minutes a day on that lesson, then ten solves.', page('All lessons', 'oh', 'lessons')], ['Days 10 to 14', 'Solves slow enough that you never stop.', page('Timer', 'timer', '3x3-oh')]],
    stop: 'If nothing moves, film solves and count the changes of grip.',
    points: standsStill },
  { id: 'next', title: 'What should I learn next?', watch: 'total',
    why: ['The next step depends on your weakest part. PLL comes up in nearly every solve, so it goes before rare cases.'],
    test: ['Look at your library and the plan. Which PLLs do you still do with two looks?'],
    plan: [['Days 1 to 4', 'The easy PLLs with the two sides.', lesson('pll')], ['Days 5 to 14', 'The cross cases of OLL, one or two a day.', page('Study plan', 'oh', 'plan')]],
    stop: 'Take one new case a day when the old ones are quick.',
    points: () => false },
];

export const COURSE = { event: 'oh', name: 'One-handed', lessons: LESSONS, p: O, scramble: '3x3-oh', hold: 'White on top, green in front. Use both hands for the scramble.', keys: KEYS, rounds: ROUNDS, check: ['sides', 'pairs', 'slots', 'pll', 'oll'], stuck: STUCK,
  watch: watchOf(Object.fromEntries(['sides', 'pairs', 'slots', 'pll'].map(id => [id, titled(id)]))) };
export const courseOf = () => COURSE;
