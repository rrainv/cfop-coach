// What every event shares on the page "Stuck?": where each topic belongs, and the topics that are the same everywhere. Text and rules only.
//   A place is 'stages kind next': for whom it is (s first solves, m getting steady, f getting faster), what it feels like (KINDS),
//   and which topic to look at when the test says that this one is not it. The other fields of a topic are explained in bld-stuck.js.
export const STAGES = [['s', 'I am still learning to solve it'], ['m', 'I can solve it and want to be quicker'], ['f', 'I know the algs and want the last seconds']];
const LONG = [['s', 'I am still learning to do it'], ['m', 'It works now and then'], ['f', 'It works most of the time']];
const MOVES = [['s', 'My first attempts'], ['m', 'I finish, with too many moves'], ['f', 'I use blocks, edges and insertions']];
export const stagesOf = event => ['bld', 'fourbld', 'fivebld', 'mbld'].includes(event) ? LONG : event === 'fmc' ? MOVES : STAGES;
export const KINDS = [['lost', 'I get lost, or something breaks'], ['stop', 'I stop and have to think'], ['slow', 'One part takes too long'], ['swing', 'It goes up and down'], ['forget', 'I forget what I learned'], ['next', 'I do not know what to do next']];

const PLACES = {
  333: { cross: 'sm slow after', after: 'sm stop ahead', pairs: 'smf slow ahead', ahead: 'mf stop look', algs: 'smf forget look', look: 'mf stop limit', plateau: 'mf slow swing', next: 'smf next plateau' },
  two: { side: 'sm slow pause', pause: 'mf stop reading', reading: 'sm lost forget', forget: 'smf forget reading', plateau: 'mf slow swing', next: 'mf next plateau' },
  pyra: { v: 'm slow pause', pause: 'mf stop reading', reading: 'mf lost forget', last: 's slow forget', forget: 'smf forget reading', turn: 'mf stop pause', plateau: 'mf slow swing', next: 'mf next plateau' },
  skewb: { layer: 'sm slow pause', pause: 'mf stop reading', reading: 'mf lost forget', centres: 'sm slow next', scramble: 's lost lost', forget: 'smf forget reading', plateau: 'mf slow swing', next: 'mf next plateau' },
  mega: { star: 'smf slow middle', middle: 'sm lost pairs', pairs: 'mf slow limit', lastlayer: 'mf stop forget', forget: 'smf forget lastlayer', scramble: 's lost lost', plateau: 'mf slow swing', next: 'mf next plateau' },
  sq: { shape: 'smf stop jam', jam: 'sm lost steps', steps: 'sm lost places', places: 'mf stop parity', parity: 'smf slow places', forget: 'smf forget steps', plateau: 'mf slow swing', next: 'mf next plateau' },
  fto: { centre: 'sm slow breaks', breaks: 'sm lost last', last: 'sm stop top', top: 'mf stop forget', forget: 'smf forget top', plateau: 'mf slow swing', next: 'mf next plateau' },
  oh: { grip: 'sm stop catch', catch: 'sm lost grip', pause: 'mf stop pairs', pairs: 'smf slow pause', reading: 'mf lost forget', forget: 'smf forget reading', plateau: 'mf slow swing', next: 'mf next plateau' },
  roux: { block: 'smf slow pause', second: 'sm lost lost', corners: 'sm lost edges', edges: 's stop finish', finish: 'sm slow pause', pause: 'mf stop limit', plateau: 'mf slow swing', next: 'mf next plateau' },
  four: { centres: 'smf slow lasttwo', breaking: 'sm lost lost', edges: 'smf slow parity', parity: 'smf stop forget', lasttwo: 's stop centres', forget: 'smf forget parity', plateau: 'mf slow swing', next: 'mf next plateau' },
  five: { centres: 'smf slow edges', breaking: 'sm lost lost', edges: 'smf slow lastedges', lastedges: 'smf stop forget', forget: 'smf forget lastedges', plateau: 'mf slow swing', next: 'mf next plateau' },
  six: { centres: 'smf slow kinds', edges: 'smf slow centres', kinds: 's lost lost', plateau: 'mf slow swing', next: 'mf next plateau' },
  seven: { centres: 'smf slow edges', edges: 'smf slow breaking', breaking: 'sm lost lost', plateau: 'mf slow swing', next: 'mf next plateau' },
  bld: { gone: 'sm lost pairs', pairs: 'sm lost letters', letters: 'sm lost cycles', cycles: 'smf stop turning', turning: 'sm lost small', faster: 'mf swing nerves', why: 'smf lost turning', memo: 'mf slow moves', moves: 'mf slow memo', nerves: 'mf swing faster', algs: 'mf forget turning', next: 'smf next small' },
  fourbld: { centres: 'mf slow gone', wings: 'sm lost r2', r2: 'sm lost parity', parity: 'sm lost small', gone: 'smf forget wings', hold: 's lost wings', plateau: 'f slow gone', next: 'mf next small' },
  fivebld: { midges: 'sm lost parity', tcentres: 'sm lost letters', hold: 's lost letters', parity: 'sm lost small', memo: 'smf forget letters', letters: 'mf slow memo', plateau: 'f slow memo', next: 'mf next small' },
  mbld: { second: 's lost mixed', pictures: 'smf forget words', mixed: 'sm lost pictures', words: 'smf stop pictures', clock: 'mf slow words', plateau: 'mf swing small', next: 'mf next plateau' },
  fmc: { long: 's slow skeleton', edges: 'm stop dr', skeleton: 'm stop insert', insert: 'mf slow dr', dr: 'mf stop one', wrong: 'smf lost time', time: 'smf slow one', plateau: 'mf slow one', next: 'mf next plateau' },
};

// timer: event of the timer   whole: [words, page, argument], a solve from start to finish   main: the exercise used most
// broken: what cannot happen by turning   limit: [why, test, three weeks' worth of steps], for those who know the algs
const P = (words, ...to) => ({ words, to });
const CUBE = 'By turning alone, one corner can never be twisted, one edge never flipped, and two pieces never swapped while everything else is right.';
const BIG = 'A twisted corner with everything else right never comes from turning. A flipped or swapped edge can be normal here: that is parity, and it has algs.';
const EVENT = {
  333: { tab: 'lessons', timer: '3x3', whole: P('The whole route', 'lessons', 'route'), main: P('Look-ahead drills', 'ahead'), broken: CUBE, limit: [
    'At this level the turning is rarely the reason. Time goes where one step ends and the next has not been seen yet, most of all at the first pair.',
    'Film five solves and note after which step each stop comes. If most come after the cross or the first pair, begin with the plan. If they are spread out, begin with looking ahead.',
    [['Plan the cross and one corner of the first pair in every solve. Do the cross without looking at it.', P('Cross trainer', 'cross')], ['Follow the next pair while this one goes in. Turn only as fast as you can see.', P('Look-ahead drills', 'ahead')], ['Find your three slowest cases and try another alg for each of them.', P('Statistics', 'stats')]]] },
  two: { timer: '2x2', whole: P('All lessons', 'two', 'lessons'), main: P('Practise the first side', 'two', 'practice:side'), broken: 'By turning alone, one corner can never be twisted while the seven others are right. Two swapped corners are normal on this cube.', limit: [
    'A solve is two steps. If you see the second only after the first is done, that one look costs more than all your turning.',
    'In ten scrambles, plan the first side, name the case that will follow, and only then turn. If you are right fewer than three times, the look is what is missing.',
    [['Plan the first side and follow two of the top corners through it.', P('The whole solve in one look', 'two', 'lesson:onelook')], ['Know the last turn before the alg begins, so that you stop the timer without a look.', P('The last turn', 'two', 'lesson:auf')], ['Choose between two first sides by the case that follows, not by the number of turns.', P('Timer', 'timer', '2x2')]]] },
  pyra: { timer: 'pyra', whole: P('All lessons', 'pyra', 'lessons'), main: P('Find a V', 'pyra', 'practice:v'), broken: 'A tip can always be turned back. By turning alone, one edge can never be flipped, and two edges never swapped, while everything else is right.', limit: [
    'The V takes few turns, so most of what is left is the look after it. The fastest solvers know the case before they begin.',
    'In ten scrambles, plan the V and say where the yellow edge will be. If you cannot say it, this is your next step.',
    [['Plan the V, then follow one more edge.', P('Knowing the case before you begin', 'pyra', 'lesson:one')], ['Count the last turn of the top before you do it.', P('The last turn is no surprise', 'pyra', 'lesson:turn')], ['Look at two ways for every scramble and take the one with the easier end.', P('One scramble, three ways', 'pyra', 'lesson:ways')]]] },
  skewb: { timer: 'skewb', whole: P('A whole solve', 'skewb', 'lesson:whole'), main: P('Find a layer', 'skewb', 'practice:layer'), broken: 'By turning alone, one corner can never be twisted while everything else is right.', limit: [
    'A good layer has four or five turns. The time is in the look that follows, and in the choice of colour before you start.',
    'Plan ten layers and say Pi, Peanut or right before you turn. If you are often wrong, you do not follow the corners yet.',
    [['Plan the layer together with the four other corners.', P('Seeing the corners before you start', 'skewb', 'lesson:look')], ['Read corners first and then only as many centres as you need.', P('How to read a case quickly', 'skewb', 'lesson:reading')], ['Compare two colours and take the one whose end you know.', P('One scramble, three ways', 'skewb', 'lesson:ways')]]] },
  mega: { timer: 'megaminx', whole: P('One whole solve', 'mega', 'lesson:whole'), main: P('Solve a pair', 'mega', 'practice:pair'), broken: CUBE, limit: [
    'About fifteen pairs make up most of a solve. A short search before each of them adds up to more than the whole last layer.',
    'Time one solve with Steps on. If the middle and the last pairs take more than half, work there, not on more algs.',
    [['Solve the middle in a fixed order, so that you search fewer sides.', P('An order for the middle', 'mega', 'lesson:order')], ['One solve a day at half speed without a stop. Look for the next pair while this one goes in.', P('Timer', 'timer', 'megaminx')], ['Slow solves, and count how often you stand still.', P('An even pace', 'mega', 'lesson:even-pace')]]] },
  sq: { timer: 'square1', whole: P('One whole solve', 'sq', 'lesson:whole'), main: P('Solve a shape', 'sq', 'practice:shape'), limit: [
    'Two looks are left in most solves: the one in the middle of the shape, and the one that finds parity at the end.',
    'Time ten solves with Steps on. If the shape varies most, see the whole way before you start. If the end does, look at parity.',
    [['See the whole way to the square before the first slice.', P('Fifteen seconds of looking', 'sq', 'lesson:inspect')], ['Say the corners before the last slice of the shape.', P('See through the last slice', 'sq', 'lesson:last-slice')], ['Count parity while you look at the shape.', P('Parity in the shape', 'sq', 'parity')]]] },
  fto: { timer: 'fto', whole: P('One whole solve', 'fto', 'lesson:whole-solve'), main: P('Build a triple', 'fto', 'practice:triple'), limit: [
    'Most of the time is in finding triples, not in turning. Equal pieces help you: there is often a second one that is easier to reach.',
    'Time ten solves with Steps on. The step whose slow time is furthest from the usual one is where you search.',
    [['Plan the first centre, and where the next corner is after it.', P('A plan with a next step', 'fto', 'lesson:first-plan')], ['One stop a week: look at the next piece earlier.', P('Where the stops hide', 'fto', 'lesson:no-stops')], ['Know the ends in which only triangles are left.', P('When only triangles are left', 'fto', 'lesson:triangles')]]] },
  oh: { timer: '3x3-oh', whole: P('Your first solve with one hand', 'oh', 'lesson:first'), main: P('Pairs with two sides', 'oh', 'practice:two'), broken: CUBE, limit: [
    'With one hand a change of grip costs as much as several turns. The same solution can be quick or slow, only by the sides it uses.',
    'Film three solves and count the changes of grip in the pairs. More than one for each pair is where your time is.',
    [['Film one solve and sort what you see into three kinds.', P('Where one hand loses time', 'oh', 'lesson:spend')], ['Slower turning, no stops, eyes on the next pair.', P('Looking ahead', 'oh', 'lesson:look')], ['Replace the last layer alg that makes you change your grip most.', P('Which algs you can keep', 'oh', 'lesson:keep')]]] },
  roux: { timer: '3x3', whole: P('One whole solve', 'roux', 'lesson:solve'), main: P('Build the first block', 'roux', 'practice:fb'), broken: CUBE, limit: [
    'The first block decides the most. Two turns more there are small, but a block you did not plan to the end makes you stop straight after it.',
    'In ten scrambles, plan the whole first block and do it with your eyes closed. Fewer than five right means that the plan ends too early.',
    [['Compare two blocks before you choose.', P('Choosing the first block well', 'roux', 'lesson:choose')], ['Plan the block to its last piece, then look for one piece of the second.', P('Inspection', 'roux', 'lesson:inspect')], ['Look at your last six edges for moves that undo each other.', P('Common wastes', 'roux', 'lesson:wastes')]]] },
  four: { timer: '4x4', whole: P('Turn it into a 3x3', 'four', 'lesson:plan'), main: P('Practise joining', 'four', 'practice:edge'), broken: BIG, limit: [
    'Centres and edges are searching, and searching gets shorter with a fixed order. Then your eyes know where to go next.',
    'Time ten solves with Steps on. Compare the usual time of each part with its slow time. The largest gap is where you search.',
    [['The first two centres planned in inspection.', P('Where the time goes', 'four', 'lesson:look')], ['Eight edges in the order three, two, three.', P('Eight edges: three, two, three', 'four', 'lesson:yau-edges')], ['Turn parity to the side that keeps the end short.', P('The best side for the parity alg', 'four', 'lesson:parity-side')]]] },
  five: { timer: '5x5', whole: P('All lessons', 'five', 'lessons'), main: P('Practise joining', 'five', 'practice:edge'), broken: BIG, limit: [
    'You turn all the time and still lose seconds, because each slide does one thing where it could do two.',
    'Time ten solves with Steps on. If the edges vary more than the centres, begin with sliding. If the centres do, begin with the cases.',
    [['Slide without going back for the first edges.', P('Sliding without going back', 'five', 'lesson:freeslice')], ['The centre cases that come up most.', P('Centre cases worth knowing', 'five', 'lesson:all-centres')], ['Every case of the last two edges at first sight.', P('All cases of the last two edges', 'five', 'lesson:all-edges')]]] },
  six: { timer: '6x6', whole: P('All lessons', 'six', 'lessons'), main: P('Practise joining', 'six', 'practice:edge'), broken: BIG, limit: [
    'On a long solve an even pace wins. Short bursts are followed by searching, and by layers that catch.',
    'Do one solve at three quarters of your speed and never stop. If the time is close to your usual one, stops are what you pay for.',
    [['One solve a day without a stop, however slow.', P('Faster on a big cube', 'six', 'lesson:look')], ['Find the next bar while the last one goes in.', P('Four bars for a centre', 'six', 'lesson:centres')], ['Four edges left: look at all of them, then turn.', P('The last four edges', 'six', 'lesson:last-four')]]] },
  seven: { timer: '7x7', whole: P('All lessons', 'seven', 'lessons'), main: P('Practise joining', 'seven', 'practice:edge'), broken: BIG, limit: [
    'On a long solve an even pace wins. Short bursts are followed by searching, and by layers that catch.',
    'Do one solve at three quarters of your speed and never stop. If the time is close to your usual one, stops are what you pay for.',
    [['One solve a day without a stop, however slow.', P('Keep it steady', 'seven', 'lesson:look')], ['Find the next bar while the last one goes in.', P('Five bars for a centre', 'seven', 'lesson:centres')], ['Four edges left: look at all of them, then turn.', P('The last four edges', 'seven', 'lesson:last-four')]]] },
};
const share = v => `${Math.round(v * 100)}%`;
/** Numbers any timed event can watch. */
export const WATCH = {
  spread: { name: 'How far apart the middle half of your last 20 solves is, as a part of your usual time', read: d => d.lately?.spread ?? null, show: share },
  cold: { name: 'The first solve of a day, against the others of that day', read: d => d.cold ?? null, show: v => v > 1 ? `${Math.round((v - 1) * 100)}% slower` : 'no slower' },
};

const timed = (e, x) => {
  const timer = P('Timer', 'timer', x.timer), check = P('Check-up', x.tab || e, 'checkup'), all = P('All lessons', x.tab || e, 'lessons');
  return [
    [`s lost ${x.broken ? 'broken' : 'forget'}`, { id: 'lost', title: 'I lose my way in the middle of a solve', watch: 'total',
      why: ['You do not know which step is finished, so you cannot know what comes next. After each step certain pieces are right, and they stay right.', 'Or a step broke something, and you saw it only later.'],
      test: ['In one slow solve, say after every step what is finished, and then check it. The first wrong answer shows the step you need.'],
      plan: [['Days 1 to 4', 'One slow solve a day with the lesson beside you. After every step, compare your puzzle with the picture.', x.whole], ['Days 5 to 10', 'Two solves a day without the lesson. When you are lost, go back to the last step that is finished, not to the start.', x.whole], ['Days 11 to 14', 'Whole solves without help. Note only the step at which you had to think.', timer]],
      stop: 'When three solves in a row work without looking anything up, start to use the timer.', points: () => false }],
    x.broken && ['s lost lost', { id: 'broken', title: 'I think my puzzle cannot be solved', watch: 'total',
      why: [x.broken, 'It happens when a piece popped out and went back in the wrong way, or when a corner was twisted in the hand.'],
      test: ['Do the last step twice more, slowly, with the lesson open. If you reach the same impossible end again, look at the puzzle and not at your moves.'],
      plan: [['Day 1', 'Turn the twisted corner back, or take the puzzle apart carefully and build it solved. Then scramble it by turning only.', x.whole], ['Days 2 to 14', 'Go on as before. If a corner twists again and again, the puzzle is too loose.', all]],
      stop: 'If it comes back on a puzzle nobody has taken apart, it is a mistake in the last step. Do that lesson again.', points: () => false }],
    ['mf swing gap', { id: 'swing', title: 'One good solve, then three bad ones', watch: 'spread',
      why: ['The good solve shows what you can do when nothing goes wrong. The bad ones show what goes wrong, and it is usually the same thing.', 'Luck is a part of it too: a skipped step or an easy start makes one solve fast.'],
      test: ['After each of your next 25 solves, write one word for what cost the most time. If one word comes up again and again, you have found it. If none does, it is the pace.'],
      plan: [['Days 1 to 3', 'Turn on Steps in the timer. The step whose slow time is far from its usual time is the one to work on.', timer], ['Days 4 to 10', 'Ten minutes a day on that step alone, before your solves.', x.main], ['Days 11 to 14', 'Solves at the pace of your average, not of your best. Finish every solve, also the bad ones.', timer]],
      stop: 'When three of four solves are close to your average, the average falls by itself. Then look at the slowest step.', points: d => (d.lately?.spread ?? 0) > .28 }],
    ['mf swing nerves', { id: 'gap', title: 'I am fast in exercises, but not in solves', watch: 'total',
      why: ['In an exercise you know what comes. In a solve you first have to see it, and you have just finished something else.', 'New things need a while before they work in a hurry.'],
      test: ['Do ten solves without a clock and use what you practised every time you can. If you miss the chance, it is the seeing. If you see it and are slow, it needs more repeats.'],
      plan: [['Days 1 to 5', 'Mix the cases: not one again and again, but a new one each time.', x.main], ['Days 6 to 10', 'Ten solves a day with a single aim: use the new thing whenever it fits, however long it takes.', timer], ['Days 11 to 14', 'The same with the clock. Your times may be worse at first.', timer]],
      stop: 'When you use it in most solves without thinking about it, practise something else.', points: () => false }],
    ['mf swing swing', { id: 'nerves', title: 'In competitions I am slower than at home', watch: 'cold',
      why: ['At home you are warm and count the good solves. In a round there are only five solves, and the first of them is cold.', 'Under pressure most people turn faster and see less. Then they stop more.'],
      test: ['Look at the first solve of each day at home. If it is much slower than the rest, you need a start routine. If not, it is the pressure, and that is what the rounds are for.'],
      plan: [['Days 1 to 5', 'One solve a day, cold: inspect, breathe out, start. Always in the same order.', timer], ['Days 6 to 12', 'One round of five a day with the same rules as in a competition. No solve is done again.', P('Competition round', 'round')], ['Days 13 to 14', 'Decide on a pace at which you never stop, and use it for the whole round.', P('Competition round', 'round')]],
      stop: 'When your rounds are close to your usual average, keep one round a week.', points: d => (d.cold ?? 0) > 1.12 }],
    ['smf forget nerves', { id: 'away', title: 'I took a break and everything is slower', watch: 'total',
      why: ['Most of it is still there. What fades first are algs you had used only a few times, and the calm view of the whole solve.'],
      test: ['Do twelve solves without caring about the time. If the last four are clearly faster than the first four, you only need solves. If not, look at what you had to think about.'],
      plan: [['Days 1 to 3', 'Only solves and what is due. Nothing new.', P('Reviews', 'due')], ['Days 4 to 8', 'The check-up, and the lesson it names.', check], ['Days 9 to 14', 'Your old practice again, a little less than before.', timer]],
      stop: 'When you are within a tenth of your old average, go on where you stopped.', points: () => false }],
    ['smf next plateau', { id: 'short', title: 'I have only ten minutes a day', watch: 'total',
      why: ['Ten minutes every day are worth more than an hour on Sunday, as long as you do not spend them on ordinary solves alone.', 'With little time, one thing at a time matters most.'],
      test: ['Count how many of your last ten sessions had a single aim. If it was fewer than half, the aim is missing and not the time.'],
      plan: [['Days 1 to 7', 'Five minutes on the lesson that is marked as next, then five solves.', all], ['Days 8 to 14', 'Three minutes for what is due, five for one exercise, and two solves in which you use it.', x.main]],
      stop: 'After two weeks do the check-up and choose the next single thing.', points: () => false }],
    ['f slow swing', { id: 'limit', title: 'I know the algs, and my times still do not fall', watch: 'total', why: [x.limit[0]], test: [x.limit[1]],
      plan: ['Days 1 to 5', 'Days 6 to 10', 'Days 11 to 14'].map((days, i) => [days, ...x.limit[2][i]]),
      stop: 'If the time has not moved, take the step with the largest gap between usual and slow, and give it two weeks alone.', points: () => false }],
  ].filter(Boolean);
};

const LESSON = (event, words, id) => P(words, event, `lesson:${id}`);
const small = (event, watch, all, slow, attempts, how) => ['mf swing next', { id: 'small', title: 'Almost every miss is one small mistake', watch,
  why: ['One small mistake each time looks like bad luck. But if it is always of the same kind, it can be practised.', 'You learn it only if you look at the puzzle after a miss, before you solve it.'],
  test: ['After your next ten misses, write one word: letter, memory, turn, or parity. The word that comes most often is your next two weeks.'],
  plan: [['Days 1 to 3', 'After every miss, look at what is left and work out where it came from. Do not scramble before you know.', attempts], ['Days 4 to 10', 'Practise only the kind that came most often.', all], ['Days 11 to 14', how, slow]],
  stop: 'When the misses are of different kinds, no single one holds you back. Then go a little faster.', points: () => false }];
// The big cubes: the last part of the solve is a 3x3, and often a slower one than usual.
const end = (event, timer, lesson) => ['mf slow limit', { id: 'end', title: 'The 3x3 at the end is slower than my normal 3x3', watch: 'total',
  why: ['The cross was not planned. On a 3x3 you have time to look, and here you arrive at it in the middle of a solve.', 'A bigger cube also turns more slowly. That part is normal: a few seconds more are no fault.'],
  test: ['Turn on Steps and do ten solves. Then compare the last part with your 3x3 average. If it takes more than a third longer, the start of it is the reason.'],
  plan: [['Days 1 to 4', 'While you join the last two edges, look where the cross edges are.', lesson], ['Days 5 to 9', 'Ordinary 3x3 solves on the big cube: scramble only the outer layers, and start without inspection.', P('Look-ahead drills', 'ahead')], ['Days 10 to 14', 'Whole solves. Do not stop between the last edge and the cross.', P('Timer', 'timer', timer)]],
  stop: 'When it is within a third of your normal 3x3, the time is somewhere else. Look at the centres and edges.', points: () => false }];
const MORE = {
  four: [end('four', '4x4', LESSON('four', 'Now it is a 3x3', 'three'))], five: [end('five', '5x5', LESSON('five', 'The 3x3 at the end', 'three'))],
  six: [end('six', '6x6', LESSON('six', 'The parities at the end', 'parity'))], seven: [end('seven', '7x7', LESSON('seven', 'The last four edges', 'last-four'))],
  bld: [small('bld', 'worked', P('All lessons', 'bld', 'course'), P('Timer', 'timer', '3bld'), P('Timer', 'timer', '3bld'), 'Whole solves, a little slower than you could.')],
  fourbld: [small('fourbld', 'total', P('All lessons', 'fourbld', 'lessons'), P('Practise solving', 'fourbld', 'practice:solve'), P('Practise solving', 'fourbld', 'practice:solve'), 'Whole solves, a little slower than you could.')],
  fivebld: [small('fivebld', 'total', P('All lessons', 'fivebld', 'lessons'), P('Practise solving', 'fivebld', 'practice:solve'), P('Practise solving', 'fivebld', 'practice:solve'), 'Whole solves, a little slower than you could.')],
  mbld: [small('mbld', 'review', P('All lessons', 'mbld', 'lessons'), P('Attempts', 'mbld', 'attempt'), P('My results', 'mbld', 'results'), 'One attempt with a cube less than usual, and none of the cubes missed.')],
  fmc: [
    ['mf swing time', { id: 'one', title: 'I find one good start and nothing after it', watch: 'blocks',
      why: ['You fall for the first good start and stay with it. A start is only as good as what follows, and you see that only when you compare.', 'The other direction gives you as many starts again, and most people look there too late.'],
      test: ['Look at your last three attempts. If each has a single start written down, this is it.'],
      plan: [['Days 1 to 4', 'Fifteen minutes a day: five starts for one scramble, none of them finished.', LESSON('fmc', 'Building blocks', 'blocks')], ['Days 5 to 9', 'The same, with at least two starts from the other direction.', LESSON('fmc', 'The other direction', 'inverse')], ['Days 10 to 14', 'A whole attempt in which you go on with the best two starts.', LESSON('fmc', 'Planning your hour', 'hour')]],
      stop: 'When you compare at least four starts without thinking about it, work on what comes after them.', points: () => false }],
    ['mf swing one', { id: 'safe', title: 'Some attempts end with no solution at all', watch: 'hour',
      why: ['You look for something better until the hour is over. The search never feels finished, so it needs a time at which it ends.'],
      test: ['In your last attempts, when did you have the first complete solution on paper? If it was after three quarters of an hour, this is it.'],
      plan: [['Days 1 to 5', 'Write a plain solution within ten minutes. It may be long.', LESSON('fmc', 'Your first solution', 'first')], ['Days 6 to 14', 'Attempts in which writing down and checking begin ten minutes before the end, whatever you have.', LESSON('fmc', 'Planning your hour', 'hour')]],
      stop: 'When five attempts in a row have a result, use the last minutes for searching again.', points: () => false }],
  ],
};

/** The topics of an event with their places: [{ ...topic, stages, kind, not }]. */
export function topicsOf(event, own) {
  const more = [...(EVENT[event] ? timed(event, EVENT[event]) : []), ...(MORE[event] || [])], at = PLACES[event] || {};
  return [...own.map(t => [at[t.id], t]), ...more].map(([place, t]) => { const [stages, kind, not] = place.split(' '); return { ...t, stages, kind, not }; });
}

// Which topic a step of the timer belongs to.
const LL = 'look', STEP = {
  333: { Cross: 'cross', F2L: 'pairs', 'Cross and F2L': 'pairs', OLL: LL, PLL: LL, 'Last layer': LL },
  oh: { Cross: 'grip', F2L: 'pairs', 'Cross and F2L': 'pairs', OLL: 'reading', PLL: 'reading', 'Last layer': 'reading' },
  roux: { 'First block': 'block', 'Second block': 'second', Corners: 'corners', 'Last six edges': 'finish' },
  two: { 'First side': 'side', Rest: 'reading' }, pyra: { 'V or layer': 'v', 'Last edges': 'reading' }, skewb: { 'First layer': 'layer', Rest: 'reading' },
  mega: { Star: 'star', 'First layer': 'middle', Middle: 'middle', 'Last pairs': 'pairs', Pairs: 'pairs', 'Last layer': 'lastlayer' },
  sq: { Shape: 'shape', 'Corners up': 'steps', 'Edges up': 'steps', 'Places and parity': 'parity' },
  fto: { 'First centre': 'centre', 'First triples': 'breaks', 'Other centres': 'breaks', 'Last bottom triple': 'last', Corners: 'top', 'Top triples': 'top' },
  bld: { Memo: 'memo', Execution: 'moves' },
};
const CENTRES = { 'First two centres': 'centres', 'Last centres': 'centres', 'Last four centres': 'centres', Centres: 'centres', 'Three cross edges': 'edges', Edges: 'edges', '3x3': 'end', 'Cross and F2L': 'end' };
Object.assign(STEP, { four: { ...CENTRES, OLL: 'parity', PLL: 'parity' }, five: CENTRES, six: CENTRES, seven: CENTRES });
/** What the step times say: at most two of { step, topic, how: 'slower' | 'varies', ms }. Roux and the other 3x3 solves share one timer event. */
export function stepsSay(event, d) {
  const a = d.steps, map = STEP[event]; if (!a || !map || event === 'roux' !== (a.kind === 'roux') && ['333', 'roux', 'oh'].includes(event)) return [];
  const whole = a.steps.reduce((n, s) => n + (s.usual || 0), 0), out = [];
  const worse = a.steps.filter(s => s.change > whole * .03).sort((x, y) => y.change - x.change)[0], wide = a.steps.find(s => s.name === a.varies && s.slow - s.usual > whole * .05);
  if (worse && map[worse.name]) out.push({ step: worse.name, topic: map[worse.name], how: 'slower', ms: worse.change });
  if (wide && map[wide.name] && wide !== worse) out.push({ step: wide.name, topic: map[wide.name], how: 'varies', ms: wide.slow - wide.usual });
  return out;
}
/** Did the watched number move the right way by enough to mean something? null when it cannot be told. */
export function movedOn(w, from, now) {
  if (from === null || from === undefined || now === null || now === undefined) return null;
  return w.up ? now - from >= .1 : from - now >= Math.abs(from) * .03;
}
