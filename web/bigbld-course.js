// 4x4 and 5x5 blindfolded: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { LESSONS } from './bigbld-text.js';
import { EVENT, activeFor, fullName, load, written, BB } from './bigbld-data.js';
import { renderTask } from './bigbld-tasks.js';
import { mountBig } from './big3d.js';
import { linksOf, standsStill, watchOf } from './course-rules.js';

const of = (set, direct = false) => c => c.set === set && (!direct || c.direct), oddWing = c => c.id.startsWith('wpar');
const DO3 = { need: 3, of: 4, check: 1 }, LONG = { need: 2, of: 3, check: 1 };

// ---------- 4x4 ----------
const FOUR_KEYS = {
  start: 'You keep your buffers, your letters and your corner algs. Centres and wings are what is new.',
  kinds: 'Corners, wings and centres never mix, so you memorise and solve one kind at a time.',
  'centre-letters': 'One letter for each of the four centres of a side, clockwise from the top left.',
  'centre-trace': 'Send the colour in your buffer to a wrong place of that colour, and end with an even number of letters.',
  hold: 'Take the hold with the fewest unsolved x-centres, and trace everything in it.',
  commutator: 'One part changes a single piece of a side, the other turns that side. In, turn, out, turn back.',
  'centre-setups': 'A setup brings the pieces into a shape you know. Do it, do the commutator, undo it.',
  'wing-letters': 'One letter for one wing. Going round a side clockwise, the first wing on each edge has that side’s letter.',
  'wing-trace': 'Read the lettered sticker. Which of its two colours it shows tells the two wings of an edge apart.',
  r2: 'A setup, 2R2, the setup undone. Do the letters in pairs, and the slice comes back by itself.',
  'r2-slice': 'C and W change places when the letter stands at an even place among your r2 letters.',
  parity: 'Wings and corners are counted apart. Each odd count needs its own extra alg.',
  order: 'Centres, wings, the odd wing alg, corners, the corner parity alg.',
  'wing-commutators': 'Two wing letters in one alg, and nothing else moves.',
};

const START_Q = [
  ['You solve the 3x3 blindfolded once in ten tries. You want to start the 4x4. What is the better move?', ['Practise the 3x3 blindfolded until it works some of the time', 'Start the 4x4 and learn both at once', 'Learn the centre algs first and skip the tracing', 'Start with the 5x5, as it has a fixed hold'], 'The 4x4 builds on the same ideas, and a scramble is more than twice as long.'],
  ['You solve 3x3 corners with your own alg set. What happens to it on the 4x4?', ['It works unchanged', 'You need a new set of corner algs', 'Only the letters stay, the algs do not', 'Corners are skipped on the 4x4'], 'Outer turns move corners in the same way on both cubes.'],
  ['You look for middle edges to memorise on a 4x4. What do you find?', ['There are none, only wings', 'Twelve, as on the 3x3', 'Six, one for each side', 'Twenty-four, one for each wing'], 'A 4x4 edge is two wings, so there is no middle edge.'],
  ['You have not met commutators yet. Which pieces will need them first?', ['The centres', 'The corners', 'The middle edges', 'The fixed middles'], 'Centres are solved first, with commutators, so their lessons come first.'],
  ['Your first try at a whole 4x4 takes very long. What is the sensible next step?', ['Practise one kind of piece at a time', 'Do whole solves until the time drops', 'Go back to the 3x3 for good', 'Memorise without letters'], 'A scramble is about 50 letters. Parts alone are easier to fix.'],
  ['A friend solves 3x3 edges with M2. Which 4x4 method will feel most familiar?', ['r2 for the wings', 'Commutators for the centres', 'Old Pochmann for the corners', 'The parity alg'], 'r2 is M2 moved to one slice.'],
];
const KINDS_Q = [
  ['A wing sits in the wrong place. Where can it go?', ['Only to another wing place', 'To a corner place', 'To a centre place', 'Anywhere on the same side'], 'Each kind of piece only ever takes the places of its own kind.'],
  ['You read 2R in an alg. What do you turn?', ['Only the second layer from the right', 'Both right layers together', 'The right side twice', 'The second layer from the left'], '2R is the inner slice alone.'],
  ['You read Rw in an alg. What do you turn?', ['Both right layers together', 'Only the inner right layer', 'The whole cube', 'Only the outer right layer'], 'Rw is a wide turn.'],
  ['You type a small r into this app, meaning the inner slice. What will the app do?', ['Read it as Rw, two layers', 'Read it as 2R, one layer', 'Read it as R', 'Refuse the alg'], 'Type 2R for the inner slice alone.'],
  ['A 4x4 has no fixed middles. How do you know which colour belongs on top?', ['From the hold you choose: white up and green front in the examples', 'From the first centre you see', 'From the corner in the top layer', 'It does not matter at all'], 'The hold is yours. The course takes white on top and green in front.'],
  ['An x-centre sits on the front side. Which place can it never go to?', ['A wing place', 'A centre place on the top', 'A centre place on the back', 'Another centre place on the front'], 'A centre piece only ever goes to a centre place.'],
];
const R2_Q = [
  ['You do one r2 letter and stop. Why do some centres look wrong?', ['2R2 also moves centres and wings in its slice', 'The setup was not undone', 'r2 always scrambles the corners', 'The buffer was chosen wrongly'], 'After an even number of letters all of that is back.'],
  ['Your setup for a letter would move the wing in the buffer. What is wrong?', ['A setup must leave the buffer where it is', 'Nothing, the undo fixes it', 'You must do 2R2 twice', 'You should turn the whole cube'], 'The swap is with the buffer, so the buffer has to wait in its place.'],
  ['The target is Q, the wing at UBr. What do you turn?', ['Just 2R2', 'A long setup and then 2R2', 'The 15-turn swap', 'Nothing, it is already solved'], 'UBr is where 2R2 puts the swap, so no setup is needed.'],
  ['Your wing memo has seven letters. How do you shoot the last one?', ['With the odd wing parity alg', 'With r2 like the others', 'Twice with r2', 'With the corner parity alg'], 'With an odd number of letters the last one uses the parity alg.'],
  ['You did two r2 letters. What has moved?', ['Three wings in a ring', 'Only two wings', 'Three wings and many centres', 'Two wings and two corners'], 'Two letters of r2 do exactly one ring of three wings.'],
  ['After your setup you did 2R2 and forgot to undo the setup. What should you have done?', ['Turn the setup moves backwards right after 2R2', 'Turn the setup again as it was', 'Turn 2R2 a second time', 'Start the next setup at once'], 'A setup, 2R2, the setup undone. That is one letter.'],
];
const ORDER_Q = [
  ['You have traced centres, wings and corners. What do you solve first?', ['The centres', 'The wings', 'The corners', 'The parity algs'], 'The parity algs move centres about, so the centres go first.'],
  ['Your wing memo is odd. When do you do the odd wing alg?', ['After the wing pairs', 'Before the centres', 'At the very end of the solve', 'Before the first wing pair'], 'It is for the last letter, after all the pairs.'],
  ['Your corner memo is odd. What follows the last corner shot?', ['The corner parity alg', 'The odd wing alg', 'Another corner shot', 'Nothing'], 'A single Old Pochmann corner alg leaves two whole edges swapped.'],
  ['Why should you not solve centres after a parity alg?', ['The parity alg moved centres, so your memo no longer fits', 'Centre algs move the corners', 'It takes too long', 'The wings would be solved twice'], 'The centres you traced would not be where you remember them.'],
  ['Which two can swap their order without spoiling anything?', ['Wings and corners', 'Centres and the odd wing alg', 'Centres and the corner parity alg', 'Wing pairs and the odd wing alg'], 'Corner pairs and the corner parity alg leave the wings where they were.'],
  ['Which memory order keeps the first solved part freshest?', ['Corners, then wings, then centres last', 'Centres first, corners last', 'Any order but wings last', 'Wings, then centres, then corners'], 'Many memorise last what they solve first.'],
];

const FOUR_ROUNDS = {
  start: { do: ['ask', START_Q] },
  kinds: { do: [['move', ['R', "R'", '2R', "2R'", 'Rw', "Rw'", 'U', '2U', 'Uw', 'F', '2F', 'Fw']], ['ask', KINDS_Q]] },
  'centre-letters': { do: ['task', 'letters-x'] },
  'centre-trace': { do: ['task', 'trace-x'], bar: DO3 },
  hold: { do: ['task', 'hold'] },
  commutator: { do: [['task', 'write-x'], ['do', 'Trace the two letters on your cube, then solve it with one commutator.', { scramble: of('x', true) }]], bar: DO3 },
  'centre-setups': { do: [['task', 'write-x-setup'], ['task', 'cycle-x']], bar: DO3 },
  'wing-letters': { do: ['task', 'letters-wing'] },
  'wing-trace': { do: [['task', 'trace-wing'], ['task', 'cycle-wing']], bar: LONG },
  r2: { do: [['ask', R2_Q], ['do', 'Shoot two r2 letters other than C and W, and see that only three wings moved. Shoot the same two in the opposite order, and the cube is solved.', {}]], bar: DO3 },
  'r2-slice': { do: ['task', 'trade'] },
  parity: { do: [['task', 'parity'], ['do', 'Find the wing that trades with your buffer, then do the odd wing alg with its setup.', { scramble: oddWing }]], bar: DO3 },
  order: { do: [['ask', ORDER_Q], ['do', 'Scramble, memorise and solve the whole cube without looking. Centres first.', { scramble: true, clock: true }]], bar: LONG },
  'wing-commutators': { do: [['task', 'cycle-wing'], ['do', 'Trace the two letters on your cube, then solve it with one wing commutator.', { scramble: of('wing', true) }]], bar: DO3 },
};

// ---------- 5x5 ----------
const FIVE_KEYS = {
  'from-four': 'Corners, wings and x-centres behave as on the 4x4. New are t-centres and middle edges.',
  hold: 'The six middle pieces show your hold. Turn the cube until top and front match, then trace.',
  't-letters': 'One t-centre between the middle and each edge of a side, clockwise from the top.',
  't-trace': 'Trace t-centres like x-centres, but as a list of their own.',
  't-commutators': 'T-centre commutators often use M, E or S, which turn the middle layer alone here.',
  midges: 'Use only clean three-cycles for middle edges. 3x3 habits move wings and t-centres.',
  parity: 'Odd corners mean odd middle edges too. Their alg comes before the wings.',
  memo: 'Give each orbit its own stretch of a route, and review the oldest parts most.',
  whole: 'X-centres, t-centres, middle edges, corners, parity, wings, odd wing alg.',
};
const MOVE_Q = [
  ['A 4x4 x-centre commutator you know. What happens on the 5x5?', ['It does the same to the x-centres', 'It no longer works', 'It moves the middle edges too', 'It moves t-centres instead'], 'Second-layer and outer turns do the same to these pieces on both cubes.'],
  ['You do wide turns on a 5x5. Which pieces stay in their places?', ['The middle piece of each side', 'The t-centres', 'The wings', 'The middle edges'], 'The middle of each side stays, so it decides the hold.'],
  ['You read M in a 5x5 alg. What turns?', ['Only the middle layer', 'All three inner layers', 'The second layer from the left', 'The left half of the cube'], 'On a big cube M is the middle layer alone.'],
  ['Which kinds do you have on a 5x5 that a 4x4 does not?', ['Middle edges and t-centres', 'Wings and x-centres', 'Corners and x-centres', 'Wings and corners'], 'Their algs and lists are what you still have to learn.'],
  ['You know corner and wing letters from the 4x4. What happens to them on the 5x5?', ['They stay as they are', 'They must be relearned', 'Wings get two letters', 'Corners lose their buffer'], 'Letters and buffers carry over unchanged.'],
  ['A scramble of a 5x5 has parity in the wings. Does it say anything about the corners?', ['No, wing parity stands on its own', 'Yes, corners are odd too', 'Yes, corners are even', 'Only if the t-centres are odd'], 'Corners go with the middle edges. Wings are independent.'],
];
const MIDGE_Q = [
  ['You shoot middle edges with M2 after solving the centres. What can go wrong?', ['T-centres land on the wrong sides', 'The corners twist', 'The scramble changes', 'Nothing, it is the normal way'], 'For more than half of the pairs, M2 two at a time leaves t-centres wrong.'],
  ['You do a T perm to shoot a middle edge. What else moves?', ['The wings beside the whole edges', 'Only two corners', 'Only the middle edges', 'The x-centres'], 'A T perm moves whole edges, wings included.'],
  ['You want a safe alg for two middle-edge letters. Where do you look?', ['The clean three-cycles in the library', 'Your usual 3x3 perms', 'The corner algs', 'The odd wing alg'], 'The library holds only the cycles that move nothing else you can see.'],
  ['A middle edge is flipped in place. What do you use?', ['A flip alg from the library for two pieces', 'Two M2 shots', 'The wing parity alg', 'A whole cube turn'], 'Flips are one alg for two pieces turned in place.'],
  ['A clean alg turns M. Which layer is that on the 5x5?', ['The single middle layer', 'All layers between the outer two', 'The left two layers', 'The front slice'], 'M means only the middle layer on a big cube.'],
  ['Your 3x3 buffer and letters: what is their place on the 5x5 middle edges?', ['The same letters and buffer', 'New letters are needed', 'Only the buffer changes', 'They are used for wings instead'], 'Middle edges are the edges of a 3x3.'],
];
const FIVE_PARITY_Q = [
  ['Your corner memo is odd. What do you know about the middle edges?', ['They are odd too', 'They are even', 'Nothing', 'The wings are odd'], 'Corners and middle edges are odd or even together.'],
  ['The corners are odd. When does the parity alg come?', ['After the corner and middle-edge pairs, before the wings', 'After the wings', 'First of all', 'At the very end'], 'It carries the wings beside the edges, so it goes before them.'],
  ['You traced the wings before adding the parity alg. What do you have to do?', ['Trace them as they will be after the alg', 'Trace them again after solving', 'Ignore it', 'Trace the corners again'], 'The two wings beside your buffer edge trade with the two beside the last middle edge.'],
  ['Only the wing memo is odd. Which extra alg do you use?', ['The 15-turn wing swap', 'The middle edge and corner alg', 'Both', 'None'], 'Odd wings use the same swap as on the 4x4.'],
  ['Can the centres give you parity?', ['No, never', 'Yes, the x-centres', 'Yes, the t-centres', 'Only after M2'], 'Two centres of one colour can trade places.'],
  ['The parity alg for the edge and corner turns only outer sides. What does that carry with it?', ['The wings beside each middle edge', 'The t-centres', 'The x-centres', 'Nothing at all'], 'Whole edges move, and each has two wings.'],
];
const WHOLE_Q = [
  ['You have just put on the blindfold. What do you solve first?', ['X-centres', 'Wings', 'Corners', 'The parity alg'], 'Centres come first, x before t.'],
  ['You have finished middle edges and corners, both odd. What comes next?', ['The parity alg', 'The wings', 'The t-centres', 'Nothing, you are done'], 'The last middle edge and corner go into the parity alg.'],
  ['The last wing alg is done. What is left?', ['Nothing', 'The corners', 'The parity alg', 'The centres'], 'The wings, then their odd alg, come last.'],
  ['You forget a wing picture halfway. What do you keep safe by having one route stretch per orbit?', ['The other orbits are still in place', 'The whole memo is lost', 'You can redo the centres', 'You can look again'], 'A lost picture costs a few letters, not the whole solve.'],
  ['Your scramble ends with a turn of the whole cube. How do you find your hold?', ['Turn it until the middle pieces on top and in front have your colours', 'Turn it until a corner is home', 'Trace from the hold it lands in', 'Choose the hold with the fewest unsolved centres'], 'The middle pieces of a 5x5 show which colour each side has.'],
  ['Where do the t-centres go in the order?', ['After the x-centres, before the middle edges', 'After the wings', 'Before the x-centres', 'Last of all'], 'X-centres, t-centres, middle edges, corners, parity, wings.'],
];
const MEMO_Q = [
  ['A 5x5 memo is about how many letters?', ['About 85', 'About 25', 'About 200', 'About 40'], 'That is too much for one quick pass, so you need places.'],
  ['Which parts should you review most often?', ['The ones memorised first', 'The ones memorised last', 'Only the wings', 'None, review once'], 'The oldest parts fade first.'],
  ['You keep forgetting which list is the wings. What helps?', ['Each orbit gets its own stretch of the route', 'A faster memo', 'Fewer places', 'Saying all letters in one list'], 'Then you know where each list begins.'],
  ['When should you review a stretch for the first time?', ['Right after you place it', 'Only at the very end', 'During the solve', 'Never'], 'Once right after placing, once more before the blindfold.'],
  ['Pictures fade after another task. Which practice shows this?', ['Delayed recall', 'Tracing', 'Writing commutators', 'Choosing the hold'], 'Recall after a pause shows which pictures fade.'],
  ['Before you try the whole cube, what should you practise alone?', ['Memo and recall', 'The full solve at speed', 'Looking at the scramble', 'Turning fast'], 'Memo and recall alone first, then the whole cube.'],
];

const FIVE_ROUNDS = {
  'from-four': { do: [['move', ['R', "R'", '2R', "2R'", 'Rw', "Rw'", 'M', "M'", 'U', '2U', 'E', 'F']], ['ask', MOVE_Q]] },
  hold: { do: ['task', 'turnhold'] },
  't-letters': { do: ['task', 'letters-t'] },
  't-trace': { do: ['task', 'trace-t'], bar: DO3 },
  't-commutators': { do: [['task', 'write-t'], ['task', 'cycle-t'], ['do', 'Trace the two letters on your cube, then solve it with one t-centre commutator.', { scramble: of('t', true) }]], bar: DO3 },
  midges: { do: [['task', 'cycle-midge'], ['ask', MIDGE_Q], ['do', 'Trace the two middle-edge letters, then solve it with one clean alg.', { scramble: of('edge') }]], bar: DO3 },
  parity: { do: [['task', 'parity'], ['ask', FIVE_PARITY_Q]] },
  memo: { do: [['task', 'recall-wing'], ['task', 'recall-x+t'], ['ask', MEMO_Q]], bar: LONG },
  whole: { do: [['ask', WHOLE_Q], ['do', 'Scramble, memorise the whole cube along your route and solve it without looking.', { scramble: true, clock: true }]], bar: LONG },
};

// ---------- stuck ----------
const four = linksOf('fourbld', LESSONS.fourbld), five = linksOf('fivebld', LESSONS.fivebld);
const low = (d, ...ids) => ids.some(id => (d.share(id) ?? 1) < .5);
const share = id => d => low(d, id);

const FOUR_STUCK = [
  { id: 'centres', title: 'My centres take forever', watch: 'commutator',
    why: ['Each centre pair is a commutator, and you build it from nothing every time. About half of the pairs have no setup, but you treat them all as hard.', 'A memo of centres with needless cycle breaks is longer too.'],
    test: ['Take ten centre pairs and time how long you need before the first turn. If it is mostly thinking, the shapes are not yet known.'],
    plan: [['Days 1 to 4', 'Ten pairs a day without setup. Say which part brings a piece to the top before you turn.', four.lesson('commutator')], ['Days 5 to 9', 'Now pairs with one setup turn.', four.lesson('centre-setups')], ['Days 10 to 14', 'Trace whole centre lists and send the buffer colour home last.', four.lesson('centre-trace')]],
    stop: 'When most pairs start at once, the time goes on the memo, not on the turning.',
    points: d => low(d, 'commutator', 'centre-setups') },
  { id: 'wings', title: 'I trace a wing wrong', watch: 'wing-trace',
    why: ['Two wings share the same two colours. If you read the unlettered sticker, or look only at the colours, you take one wing for its twin.'],
    test: ['Do a few rounds of wing letters. If the ringed stickers on the same edge give you trouble, it is the reading of the lettered sticker.'],
    plan: [['Days 1 to 5', 'Wing letters until the lettered sticker is found without counting.', four.lesson('wing-letters')], ['Days 6 to 10', 'Short rings of three: name the two letters.', four.lesson('wing-trace')], ['Days 11 to 14', 'Trace whole wing lists.', four.page('Trace one orbit', 'fourbld', 'practice:trace')]],
    stop: 'When a whole wing list is right without help, leave it and practise the solve.',
    points: share('wing-trace') },
  { id: 'r2', title: 'The r2 slice ends up turned wrong', watch: 'r2-slice',
    why: ['After an odd number of r2 letters the slice has changed places, so C and W need each other’s moves. It is easy to lose count when some letters are done with wing commutators.'],
    test: ['Write your r2 letters in a row and mark every second one: the second, fourth, sixth, eighth and so on. Check whether you did C and W with each other’s moves at those places, and only there.'],
    plan: [['Days 1 to 4', 'Name the moves for marked letters until the count is easy.', four.lesson('r2-slice')], ['Days 5 to 9', 'Shoot memos of four letters with C or W in them on a real cube.', four.page('r2 letters', 'fourbld', 'library:r2')], ['Days 10 to 14', 'One orbit blind, wings only.', four.page('One orbit blind', 'fourbld', 'practice:solve')]],
    stop: 'When five wing solves in a row end clean, the count is safe.',
    points: share('r2-slice') },
  { id: 'parity', title: 'Parity spoils my solve', watch: 'parity',
    why: ['A solve fails on parity because the odd wing alg and the corner parity alg are done at the wrong time or with a setup left undone. Wings and corners are counted apart.'],
    test: ['Count the letters of both lists on ten memos before you solve. If you are ever unsure which alg is needed, this is the step.'],
    plan: [['Days 1 to 4', 'Say which steps are needed for each memo.', four.lesson('parity')], ['Days 5 to 9', 'Do the odd wing alg on a case from the library, with its setup.', four.page('Parity cases', 'fourbld', 'library:parity')], ['Days 10 to 14', 'Full solves, and say the parity plan out loud at the end of the memo.', four.page('Full solve', 'fourbld', 'practice:full')]],
    stop: 'When a week of solves gives no parity mistake, you have it.',
    points: share('parity') },
  { id: 'gone', title: 'The letters are gone when I solve', watch: 'total',
    why: ['About 50 letters do not fit in one quick look. Without places the oldest pictures fade first, while you are still turning.', 'Or you review only the last part, which needed no review.'],
    test: ['Memorise, wait a minute and write the letters down. If pairs are missing, it is the memory and not the turning.'],
    plan: [['Days 1 to 4', 'Whole memo, one orbit per part of a route, without turning.', four.page('Whole memo', 'fourbld', 'practice:memo')], ['Days 5 to 9', 'Recall after a pause, with a pause that gets longer.', four.page('Recall after a pause', 'fourbld', 'practice:recall')], ['Days 10 to 14', 'Full solves, reviewing the first stretch twice.', four.page('Full solve', 'fourbld', 'practice:full')]],
    stop: 'When your recall after three minutes is almost complete, the trouble is elsewhere.',
    points: () => false },
  { id: 'hold', title: 'I begin with the wrong hold', watch: 'hold',
    why: ['A 4x4 lets you pick any of 24 holds. Looking at only one costs you several letters of centres, and tracing in another hold than you chose spoils the whole memo.'],
    test: ['On the next scrambles, choose a hold and then check whether another one leaves fewer x-centres unsolved.'],
    plan: [['Days 1 to 5', 'Choose the hold on scrambles until your pick is mostly the best.', four.lesson('hold')], ['Days 6 to 14', 'Choose and trace straight after, in that hold.', four.page('Choose the hold', 'fourbld', 'practice:hold')]],
    stop: 'When your choice takes a few seconds and is mostly right, stop practising it on its own.',
    points: share('hold') },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Full solves alone repeat your habits. A memo that is slow and a commutator that is slow look the same on the clock.'],
    test: ['Do the check-up, and compare memo and execution on your last solves. The longer part is where to work.'],
    plan: [['Day 1', 'The check-up.', four.page('Check-up', 'fourbld', 'checkup')], ['Days 2 to 9', 'Only the weakest part, a few rounds a day.', four.page('All lessons', 'fourbld', 'lessons')], ['Days 10 to 14', 'Full solves again, and compare.', four.page('Timer', 'timer', '4bld')]],
    stop: 'If neither part moves, take a few days off the 4x4 and solve the 3x3 blindfolded.',
    points: standsStill },
  { id: 'next', title: 'Should I learn wing commutators or the 5x5 now?', watch: 'total',
    why: ['Wing commutators cut the turning of the wings. The 5x5 adds two kinds of piece and more memory.', 'If your solves often fail, neither helps yet. Accuracy comes first.'],
    test: ['Count your last ten full solves. If more than half fail, keep to what you have.'],
    plan: [['Days 1 to 5', 'Wing commutators without setup, a few pairs a day.', four.lesson('wing-commutators')], ['Days 6 to 14', 'Or read how the 5x5 builds on what you know.', five.lesson('from-four')]],
    stop: 'Take only one new thing at a time.',
    points: () => false },
];

const FIVE_STUCK = [
  { id: 'midges', title: 'My middle edges leave pieces wrong', watch: 'midges',
    why: ['A 3x3 habit sneaks in: the T perm moves wings, and M2 in pairs often leaves t-centres on the wrong sides. Only the clean three-cycles are safe here.'],
    test: ['Do your middle-edge pairs on a solved 5x5 and look at the wings and t-centres. Anything that moved was not clean.'],
    plan: [['Days 1 to 5', 'Practise clean cycles on your own cube.', five.lesson('midges')], ['Days 6 to 14', 'Learn the middle-edge algs that come up most for you.', five.page('Middle edges', 'fivebld', 'library:edge')]],
    stop: 'When your middle-edge pairs leave the rest untouched, go on to the full solve.',
    points: share('midges') },
  { id: 'tcentres', title: 'T-centre algs come out wrong', watch: 't-commutators',
    why: ['M, E and S are the middle layer alone here. Turning the wider slices, or the wrong direction, moves other pieces and you only see it at the end.'],
    test: ['Do a few t-centre pairs on a solved cube. Each one should move three t-centres and nothing else.'],
    plan: [['Days 1 to 4', 'Write out t-centre commutators until the slices are clear.', five.lesson('t-commutators')], ['Days 5 to 9', 'Practise pairs from the library on your cube.', five.page('T-centre pairs', 'fivebld', 'library:t')], ['Days 10 to 14', 'One orbit blind, t-centres only.', five.page('One orbit blind', 'fivebld', 'practice:solve')]],
    stop: 'When five pairs in a row leave nothing else moved, stop.',
    points: share('t-commutators') },
  { id: 'hold', title: 'I trace from the wrong hold', watch: 'hold',
    why: ['A blindfolded scramble may end with a turn of the whole cube. If you trace before you turn it back, every letter is off.'],
    test: ['On your last failed solve, check the middle pieces on top and in front. If they were not your colours, that was it.'],
    plan: [['Days 1 to 4', 'Turn to your hold from middle pieces only.', five.lesson('hold')], ['Days 5 to 14', 'Look at top and front before the first letter of each solve.', five.page('Full solve', 'fivebld', 'practice:full')]],
    stop: 'When you turn to your hold without thinking, this is done.',
    points: share('hold') },
  { id: 'parity', title: 'My parity goes wrong', watch: 'parity',
    why: ['The edge and corner alg must come before the wings, and the wings must be traced as they will be after it. Tracing them as they stand now breaks the wing list.'],
    test: ['On a memo with odd corners, check whether you traced the two wings beside the buffer edge after the swap.'],
    plan: [['Days 1 to 4', 'Say which steps each memo needs.', five.lesson('parity')], ['Days 5 to 14', 'Trace wings on odd scrambles. The app shows them as after the parity alg.', five.page('Trace one orbit', 'fivebld', 'practice:trace')]],
    stop: 'When parity no longer changes your order, leave it.',
    points: share('parity') },
  { id: 'memo', title: 'I run out of memory', watch: 'memo',
    why: ['85 letters need places and review. One long string of pictures without places loses the start while you memorise the end.'],
    test: ['Memorise only the wings, wait a minute, recall. If that works but the whole scramble does not, it is the review.'],
    plan: [['Days 1 to 4', 'One orbit at a time, each on its own stretch of the route.', five.lesson('memo')], ['Days 5 to 9', 'Two orbits, with a longer pause.', five.page('Recall after a pause', 'fivebld', 'practice:recall')], ['Days 10 to 14', 'The whole memo without turning.', five.page('Whole memo', 'fivebld', 'practice:memo')]],
    stop: 'When your whole recall is almost complete two times in a row, add the turning.',
    points: share('memo') },
  { id: 'letters', title: 'My centre letters are slow', watch: 't-trace',
    why: ['Each letter is a hunt: you count the places on the side instead of seeing them. With four pieces of one colour you also stop to choose.'],
    test: ['Do a round of t-centre letters. If you count clockwise to find one, the places are not yet known.'],
    plan: [['Days 1 to 4', 'Letters for t-centres until you no longer count.', five.lesson('t-letters')], ['Days 5 to 14', 'Trace t-centres and x-centres as separate lists.', five.lesson('t-trace')]],
    stop: 'When letters come without counting, go back to the memo as a whole.',
    points: share('t-trace') },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Whole solves repeat your pauses. On a 5x5 one slow kind of piece hides behind all the others.'],
    test: ['Do the check-up, and compare memo and execution on your last solves.'],
    plan: [['Day 1', 'The check-up.', five.page('Check-up', 'fivebld', 'checkup')], ['Days 2 to 9', 'Only the weakest part, a few rounds a day.', five.page('All lessons', 'fivebld', 'lessons')], ['Days 10 to 14', 'Full solves again, and compare.', five.page('Timer', 'timer', '5bld')]],
    stop: 'If nothing moves, solve the 4x4 blindfolded for a few days. The centre work carries over.',
    points: standsStill },
  { id: 'next', title: 'What should I learn next?', watch: 'total',
    why: ['After a 5x5 that sometimes works, the best next step is often accuracy, not a new puzzle.', 'Multi-blind trains the same memory with a smaller memo per cube.'],
    test: ['Count your last five full solves. If two or more work, you are ready for more.'],
    plan: [['Days 1 to 7', 'Full solves, and fix the one thing that fails most.', five.page('Full solve', 'fivebld', 'practice:full')], ['Days 8 to 14', 'Try the multi-blind lessons for more memory.', five.page('Multi-blind lessons', 'mbld', 'lessons')]],
    stop: 'If the 5x5 starts to fail again, stay with it.',
    points: () => false },
];

// ---------- the two courses ----------
const titled = (event, id) => LESSONS[event].find(l => l.id === id).title;
const SPEC = {
  fourbld: { keys: FOUR_KEYS, rounds: FOUR_ROUNDS, stuck: FOUR_STUCK, check: ['centre-trace', 'hold', 'commutator', 'wing-trace', 'r2-slice', 'parity'], watch: ['commutator', 'wing-trace', 'r2-slice', 'parity', 'hold'] },
  fivebld: { keys: FIVE_KEYS, rounds: FIVE_ROUNDS, stuck: FIVE_STUCK, check: ['hold', 't-letters', 't-trace', 't-commutators', 'parity', 'memo'], watch: ['midges', 't-commutators', 'hold', 'parity', 'memo', 't-trace'] },
};

function make(event) {
  const s = SPEC[event], n = EVENT[event].n, d = BB.events[event];
  const task = kind => ['task', kind, (host, k) => renderTask(host, k, event)];
  const rounds = Object.fromEntries(Object.entries(s.rounds).map(([id, r]) => {
    const list = typeof r.do[0] === 'string' ? [r.do] : r.do;
    return [id, { ...r, do: list.map(k => k[0] === 'task' ? task(k[1]) : k) }];
  }));
  // what the shared rounds need: the cases and how one is written, and a player for "which move was done"
  const p = { player: (host, o) => mountBig(host, n, o), data: { get cases() { return d.cases || []; }, load: () => load(event), active: c => activeFor(event, c) },
    algHtml: written, full: fullName, start: 'Start from a solved cube, held as you memorise it.' };
  return { event, name: EVENT[event].name, lessons: LESSONS[event], p, scramble: `${n}bld`, hold: 'White on top, green in front.', keys: s.keys, rounds, check: s.check, stuck: s.stuck,
    watch: watchOf(Object.fromEntries(s.watch.map(id => [id, titled(event, id)]))) };
}
const kept = {};
export const courseOf = event => kept[event] ||= make(event);
