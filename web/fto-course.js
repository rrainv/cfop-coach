// FTO: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { LESSONS } from './fto-text.js';
import { M } from './fto-lib.js';
import { renderOwn, renderTask } from './fto-tasks.js';
import { pick } from './event-drill.js';
import { dressed } from './schemes.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';

const U = ['', 'U', "U'"], turned = () => pick(U);
const task = kind => ['task', kind, renderTask], own = kind => ['task', kind, renderOwn];
const { lesson, page } = linksOf('fto', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;
const SEEN = ['U', "U'", 'R', "R'", 'F', "F'", 'L', "L'"];
const look = { turned, ask: 'Which case is this? The top may be turned. Drag the puzzle to look around it.' };
const bar = (need = 3, of = 4) => ({ need, of, check: 1 });

const KEYS = dressed('fto', {
  parts: 'Corners have four colours, edges two, small triangles one. The two groups of triangles never mix.',
  moves: 'A letter is a third of a turn, clockwise as you look straight at that face. A prime goes back.',
  blocks: 'U, F, BR and BL carry whole blocks. R, L, B and D break them and build them.',
  scramble: 'White on top, green below, a corner towards you. Then every letter means the same face.',
  'first-centre': 'Build half a centre, then add the rest. One turn brings it in and the same turn undone puts things back.',
  'first-triples': 'Join the triple where it is easy, then carry it home with turns that keep it whole.',
  centres: 'When the orange work is done, use runs that open a side, turn, and close it again.',
  'white-centre': 'Find which three edges are wrong, or which two triangles trade, and do that one case.',
  'green-centre': 'When white is whole, only three green edges can be wrong. They go round with BL F BL prime.',
  'last-bottom': 'Look where the loose triangle is. Both on the corner is Insert, one apart is Join.',
  'first-triangle': 'Bring the corner to the front, then look at the side that shows its yellow sticker.',
  'three-corner': 'R L R prime L prime moves three corners and no edge. It also moves centre triangles.',
  pair: 'Corners home first, triangles afterwards. From any position that takes two algs at most.',
  finish: 'With every triple formed, turn U first, then see how the three blocks stand.',
  'whole-solve': 'Compare with the picture after each step. Go back to the last one that matched.',
  order: 'Start with the half that borders D. Join pieces at the back while your eyes are on the front.',
  ahead: 'Plan the first half while you inspect, and watch the next block while your hands work.',
  triangles: 'Say which faces the wrong triangles are on and what colour each has, then look the case up.',
  'whole-top': 'Count the loose triangles first. Two or three often have a short alg for the whole top.',
  'first-plan': 'The plan ends with the place of the next corner, not with the centre.',
  'no-stops': 'While a known alg runs, look at the pieces it leaves alone.',
});

const shortTop = c => c.set === 'whole' && !c.group.startsWith('Longer');          // the lesson practises the tops of ten moves or fewer
const ROUNDS = dressed('fto', {
  parts: { do: ['ask', [
    ['You hold a piece with two colours. What is it?', ['An edge', 'A corner', 'A small triangle'], 'Corners have four colours and small triangles one.'],
    ['You hold a piece with four colours. Where can it go?', ['Only into one of the six corner places', 'Into any of the twelve edge places', 'Into any triangle place'], 'Four colours make a corner, and a corner stays a corner.'],
    ['You want to swap a triangle of the U group with a triangle of the R group. What happens?', ['They cannot trade places', 'One R turn does it', 'It takes an alg of the last layer'], 'U, F, BR and BL triangles never mix with R, L, B and D triangles.'],
    ['You turn one face. What should you do before the next turn?', ['Look where the pieces went, also outside that face', 'Check only the face you turned', 'Nothing, the other faces stay'], 'A face turn moves far more than its own face.'],
    ['A small triangle shows white. Where are its other colours?', ['It has none', 'On the next face', 'On the far side'], 'A small triangle has one sticker only.'],
    ['How many stickers of one face are corner tips?', ['Three', 'Six', 'One'], 'Each face has three corner tips, three edge stickers and three triangles.'],
  ]] },
  moves: { do: [['move', SEEN], ['ask', [
    ['Your scramble shows R prime. Which way do you turn?', ['Anticlockwise, looking straight at R', 'Clockwise, looking straight at R', 'A half turn of R'], 'A prime goes the other way, and there are no half turns.'],
    ['You did R twice by mistake. How do you get back with the fewest turns?', ['One more R', 'R prime once', 'R prime three times'], 'Three turns of a third bring a face back, so one more R finishes the circle.'],
    ['The corner points at you. Which face is at the bottom in front?', ['F', 'D', 'BR'], 'Around that corner are U on top, R right, F bottom and L left.'],
    ['Which face lies behind F?', ['D', 'B', 'BL'], 'D is behind F, B behind U, BR behind R and BL behind L.'],
    ['You want to turn D clockwise. How do you find the direction?', ['Look straight at D, then turn clockwise', 'Copy what clockwise looks like from the front', 'Turn the whole puzzle and use the F direction'], 'Every letter means clockwise as seen from its own face.'],
  ]]] },
  blocks: { do: ['ask', [
    ['A triple is finished and in the wrong corner. Which turns carry it without breaking it?', ['U, F, BR and BL', 'R, L, B and D', 'Any turn at all'], 'Those four faces only carry whole blocks around.'],
    ['A finished centre fell apart. Which kind of turn did it?', ['A turn of R, L, B or D', 'A turn of U', 'A turn of BL'], 'Only R, L, B and D take blocks apart.'],
    ['You want a new triple and have to join its pieces. Which turns can do that?', ['R, L, B and D', 'Only U and F', 'Only BR and BL'], 'The turns that break blocks are also the ones that build them.'],
    ['You turn U, F prime, BR and then BL prime on a solved puzzle. What do the centres and triples look like?', ['All whole, only moved', 'Every one broken', 'Centres whole, triples broken'], 'None of these four faces splits a block.'],
    ['Which of these is a triple?', ['A corner with its two triangles of R, L, B or D', 'Three edges of one face', 'A corner with one edge and one triangle'], 'A centre is edges and triangles. A triple is built on a corner.'],
    ['What is in a centre of the U face?', ['Its three edges and three triangles', 'Its three corners', 'Three corners and three edges'], 'The centre holds the edges and triangles of that face, not the corners.'],
  ]] },
  scramble: { do: ['ask', [
    ['You want to scramble from a solved puzzle. Which hold?', ['White on top, green below it, a corner towards you', 'Green on top, white in front', 'Any face towards you'], 'With another hold the same letters turn other faces.'],
    ['After a few moves your puzzle differs from the picture of the timer. What do you do?', ['Check the hold, solve it and begin again', 'Carry on, it will even out', 'Turn faces until it matches'], 'A wrong hold or one wrong turn makes the rest wrong as well.'],
    ["You did R U' BL and want it solved again. Which moves do that?", ["BL' U R'", "R U' BL", "R' U BL'"], 'Undo in reverse order, and turn each move the other way.'],
    ['Which of these cannot come in a scramble of this app?', ['The same face twice in a row', 'A prime move', 'A turn of BR'], 'No face comes twice in a row.'],
    ['You meet BL in a scramble. Which face is that?', ['The one behind L', 'The one behind R', 'The bottom in front'], 'BL is behind L, BR behind R.'],
    ['Where is the face D when you hold it to scramble?', ['Behind F', 'Behind U', 'Behind L'], 'D is behind F and B behind U.'],
  ]] },
  'first-centre': { do: task('centre') },
  'first-triples': { do: task('triple') },
  centres: { do: task('finish') },
  'white-centre': { do: [['ask', [
    ['White is nearly done. Two white edges are wrong. What can you be sure of?', ['There is a third wrong edge', 'Only those two are wrong', 'A triple has broken'], 'The set moves three edges round, so two wrong edges never come alone.'],
    ['A white triangle is not on U. What do you look for next?', ['A green triangle that is on U', 'A red triangle on R', 'A white edge on F'], 'The case that trades a white and a green triangle swaps them.'],
    ['White is being built. What must stay?', ['The orange and grey centres and the two bottom triples', 'The green centre', 'The whole top'], 'Green and the top may stay mixed while you do white.'],
    ['Before you look up a case, which turn may solve a part already?', ['A turn of U', 'A turn of R', 'A turn of D'], 'U moves the three white edge places round.'],
    ['Why do the white and green cases not break what you built?', ['Each case changes only the pieces it names', 'They use only U', 'They turn no face at all'], 'So you can do one case at a time until white is whole.'],
  ]], ['next', 'centre3'], ['do', 'Open the set Last centres, find your three edges or two triangles, and do the case.', { scramble: 'centre3' }]], bar: bar() },
  'green-centre': { do: own('green') },
  'last-bottom': { do: [own('slot'), ['next', ['insert', 'join']], ['do', 'Find the case in Insert or Join and put the triple in. Turn U first if the case needs it.', { scramble: ['insert', 'join'] }]], bar: bar() },
  'first-triangle': { do: own('onto') },
  'three-corner': { do: ['ask', [
    ['You want to move corners and leave every edge where it is. Which fits?', ["R L R' L'", "BL F BL'", "U F' BR BL'"], 'R and L touch only at the front corner, so only corners and triangles move.'],
    ["You did R L R' L' once. What happened to the centres?", ['Their triangles moved, so they are apart', 'Nothing moved in them', 'Their edges changed places'], 'Edges stay, but triangles move.'],
    ['How many corners does it move?', ['Three', 'Two', 'Six'], 'The front one, the back left one and the bottom right one.'],
    ["Your centres look broken after R L R' L'. How do you get them back?", ["Do R L R' L' twice more", 'Do a turn of U', 'Turn F twice'], 'Three times in a row puts everything back.'],
    ['Why is it not used alone at the end of a solve?', ['It leaves the centre triangles in the wrong places', 'It moves no corner', 'It moves the edges of D'], 'Algs of the last layer add moves that bring the triangles back.'],
  ]] },
  pair: { do: [['ask', [
    ['Only the top is left, and two corners do not match the edges beside them. What first?', ['A triple case that brings the corners home', 'The triangles, one by one', 'The case for three wrong triangles'], 'Corners first, triangles afterwards.'],
    ['The corners are home and two or three triangles are wrong. Which finder choice?', ['Only triangles are wrong', 'Triples are formed', 'The whole top from the corners'], 'The six triangle colours name the case.'],
    ['You give the finder the corner colours only. What does its alg do with the triangles?', ['Carries whatever is beside each corner', 'Solves all of them', 'Puts them into the centres'], 'So some triangles can still be wrong afterwards.'],
    ['When is a triangle right?', ['When it has the colour of the corner sticker on the same face', 'When it has the colour of the face below', 'When it touches an edge'], 'That is what formed means.'],
    ['How many algs does the top need at the most?', ['Two', 'One', 'Six'], 'One for the corners and one for the triangles.'],
  ]], ['next', 'triple']] },
  finish: { do: [['read', 'triple', look], ['next', 'triple'], ['do', 'Turn U, find the case and bring the three top triples home.', { scramble: 'triple' }]], bar: bar() },
  'whole-solve': { do: ['do', 'Solve the whole puzzle. Compare with the steps of the lesson only when you lose the thread.', { scramble: true, clock: true }], bar: bar(2, 3) },
  order: { do: [task('centre'), ['ask', [
    ['A finished triple is in the wrong corner. What do you do?', ['Carry it with one turn of U, F, BR or BL', 'Take it apart and build it in place', 'Turn R until it moves'], 'A whole block only needs carrying.'],
    ['Which half of a centre is a good start, and why?', ['The one by D: turns of the top and front leave it alone', 'The one by U: you see it best', 'The one by F: it moves most'], 'It sits low and at the back.'],
    ['A piece you need lies at the back while your eyes are at the front. What do you do?', ['Join it there and leave it', 'Turn the whole puzzle to see it', 'Skip it for good'], 'Turning the puzzle costs more than joining it there.'],
    ['You have two ways to build a block. Which is better?', ['The one with fewer moves', 'The one that uses more faces', 'The one that breaks finished blocks first'], 'Count your moves.'],
    ['You plan where to do the first join. Where is a good place?', ['At the back, out of the way', 'On the front face', 'Always on U'], 'Work hidden at the back is not disturbed by the next turns.'],
  ]]] },
  ahead: { do: ['do', 'Look for up to 15 seconds, plan the first half of the orange centre, then build the whole centre without a stop.', { scramble: true, clock: true }], bar: bar() },
  triangles: { do: [['read', 'tri3', look], ['next', 'tri3'], ['do', 'Name the three wrong triangles and their colours, then do the case.', { scramble: 'tri3' }]], bar: bar() },
  'whole-top': { do: [['ask', [
    ['You count two loose triangles. What is worth doing?', ['Give the colours to the finder under The whole top', 'Always do the two algs', 'Start the solve again'], 'With two loose triangles there is an alg of ten moves or fewer more than half of the time.'],
    ['You count six loose triangles and do not know the case. What do you do?', ['Corners first, then triangles', 'Look through the whole set', 'Turn U until there are fewer'], 'The two steps always work, and six loose triangles rarely have a short alg.'],
    ['What makes a triangle loose?', ['Its colour differs from the corner beside it on the same side', 'It is not on its home face', 'It touches no edge'], 'The corner can be anywhere, only the side beside it counts.'],
    ['The finder shows nothing for your top. What does it mean?', ['A colour is wrong, or the corners or triples are done', 'This top has no alg', 'Your puzzle is broken'], 'Every whole top is in the set. When the corners are home or the triples are formed, another choice in the finder fits.'],
    ['When should you learn this set?', ['After the triple cases and the three triangles', 'Before the first solve', 'Before the bottom triples'], 'You need those two steps in all the other solves.'],
  ]], ['next', shortTop], ['do', 'Count the loose triangles, then solve the top with one alg.', { scramble: shortTop }]], bar: bar() },
  'first-plan': { do: [task('centre'), ['ask', [
    ['Your way for the first centre has nine moves. What do you do?', ['Look for another start', 'Take it, that is normal', 'Leave out the last piece'], 'Most scrambles have a way of five or six moves.'],
    ['Your centre is planned and there are five seconds left. What now?', ['Follow one corner of the next triple through the plan', 'Go over the plan a third time', 'Start at once'], 'Then you know where to look when the centre is done.'],
    ['Your hands do the planned centre. Where are your eyes?', ['On the corner of the next triple', 'On the centre', 'On your fingers'], 'You know the moves already.'],
    ['You lose the corner after three moves. How do you practise?', ['Follow it through the last three moves only', 'Follow two corners at once', 'Turn faster'], 'A short way first, then one move more.'],
    ['Where should a good plan end?', ['With the place of the next piece', 'With the last move of the centre', 'With the first half'], 'Otherwise the solve stops right after it.'],
  ]]], bar: bar() },
  'no-stops': { do: [['ask', [
    ['You are putting in the last bottom triple. What can you look at already?', ['The three top corners', 'The yellow triangles', 'The orange centre'], 'They decide the first alg of the top.'],
    ['Which moment of an alg is best for looking?', ['Its first turns', 'Its last turn', 'After it'], 'The pieces it does not touch are lying still, and there is time left.'],
    ['You look ahead and turn wrongly. What does that tell you?', ['The alg is not safe enough yet', 'Looking ahead is not for you', 'You turn too slowly'], 'Your eyes are only free when the hands know the way.'],
    ['How do you find your longest stop?', ['Compare slow and usual times of each step', 'Count the moves', 'Ask which step feels hard'], 'A step with a wide gap is a step in which you search.'],
    ['The grey centre is nearly done. What comes next, and what do you look for?', ['White, so the white edges on U', 'The top corners', 'The yellow triangles'], 'White is built on U, and some of its edges are often there.'],
  ]], ['do', 'Solve at half your speed and never stand still. If you stop, say what you were looking for.', { scramble: true, clock: true }]], bar: bar() },
});

const STUCK = dressed('fto', [
  { id: 'centre', title: 'My first centre takes forever', watch: 'first-centre',
    why: ['You look for one piece at a time and turn to find out what a turn does. Half a centre is an edge and two triangles, and it is easier to see than six pieces at once.', 'Or you do not yet know which pieces the turns carry.'],
    test: ['Do five positions of the first centre exercise. Count your moves and compare with the short way. If you need twice as many, the search is the slow part.'],
    plan: [['Days 1 to 4', 'Five positions a day, only the first half. Say which edge and triangles you want before you turn.', lesson('first-centre')], ['Days 5 to 9', 'Plan the first half before the first turn.', lesson('ahead')], ['Days 10 to 14', 'Whole centres, without a stop in the middle.', page('Exercise', 'fto', 'practice:centre')]],
    stop: 'When nine of ten centres come without searching, go on to the triples.',
    points: d => (d.share('first-centre') ?? 1) < .5 || (d.share('order') ?? 1) < .5 },
  { id: 'breaks', title: 'I break what I have built', watch: 'centres',
    why: ['You turn a face that carries a finished block away, mostly F, BR or BL alone before an R.', 'Or a run was left open: the turn that started it was never undone.'],
    test: ['After every turn of one solve, look at the blocks you finished. The turn that broke one is the one to remember.'],
    plan: [['Days 1 to 4', 'Say for each face whether it keeps blocks whole.', lesson('blocks')], ['Days 5 to 9', 'Finish grey centres, using only the runs.', lesson('centres')], ['Days 10 to 14', 'Whole solves slowly, with a look at the blocks after every step.', page('Timer', 'timer', 'fto')]],
    stop: 'When a week of solves has no broken block, turn faster.',
    points: d => slipSum(d, 'centres', 'first-triples') > 2 || (d.share('centres') ?? 1) < .5 },
  { id: 'last', title: 'The last bottom triple confuses me', watch: 'last-bottom',
    why: ['You look at all the stickers at once. Only two things matter: where the corner is and where the loose triangle is.'],
    test: ['Do ten rounds of the slot task. Say the two places aloud before you choose moves.'],
    plan: [['Days 1 to 4', 'Get the yellow triangle onto the corner from many places.', lesson('first-triangle')], ['Days 5 to 9', 'Insert and Join cases, a few each day.', page('Library', 'fto', 'library:join')], ['Days 10 to 14', 'Put triples in without looking at the table.', lesson('last-bottom')]],
    stop: 'When the two places are clear at a glance, the step no longer costs you.',
    points: d => (d.share('last-bottom') ?? 1) < .5 || (d.share('first-triangle') ?? 1) < .5 },
  { id: 'top', title: 'I mix up the cases of the top', watch: 'finish',
    why: ['Cases of the top look alike until you read them in one order: the corners first, then the triangles.', 'Or you forget the turn of U before or after the alg.'],
    test: ['Do ten rounds of naming the triple cases without turning your puzzle. If they are slow, it is reading and not the algs.'],
    plan: [['Days 1 to 4', 'Name the triple cases from both ways round.', lesson('finish')], ['Days 5 to 9', 'The corner and triangle steps on real tops, with the finder when you need it.', lesson('pair')], ['Days 10 to 14', 'Three wrong triangles.', lesson('triangles')]],
    stop: 'When nine of ten are named right at once, practise the algs.',
    points: d => slipSum(d, 'misread') > 3 },
  { id: 'forget', title: 'I forget algs I have learned', watch: 'finish',
    why: ['Too many new ones at once push each other out. An alg stays when you had to remember it several times, with days in between.', 'Stop an alg in the middle and see whether you can go on. If not, you only know it as one movement.'],
    test: ['Do every alg you learned this week once, without looking. Those that do not come were only copied.'],
    plan: [['Days 1 to 3', 'Nothing new. Only repeat what is due.', page('Reviews', 'due')], ['Days 4 to 9', 'Two new cases a day at most, and stop in the middle of the known ones.', page('Pick up the thread', 'fto', 'practice:thread')], ['Days 10 to 14', 'Use them in whole solves, also when it takes longer.', page('Timer', 'timer', 'fto')]],
    stop: 'When a week goes by without a forgotten alg, take three new ones a day.',
    points: d => slipSum(d, 'thread') > 3 },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Solving alone repeats what you can do already, with all its pauses. Find the step where the pause is and practise that one.'],
    test: ['Do the check-up. It takes a few minutes and shows which step is weak.'],
    plan: [['Day 1', 'The check-up, and one of the lessons it names.', page('Check-up', 'fto', 'checkup')], ['Days 2 to 9', 'Ten minutes a day on that lesson, then five solves.', page('All lessons', 'fto', 'lessons')], ['Days 10 to 14', 'Solves at a pace at which you never stop.', page('Timer', 'timer', 'fto')]],
    stop: 'If the time does not move, film a solve and watch where your hands wait.',
    points: standsStill },
  { id: 'next', title: 'What should I learn next?', watch: 'total',
    why: ['More algs pay off when the steps before them flow. A long pause at a centre costs more than an extra alg on the top.'],
    test: ['Time the first four steps and the last layer apart on a few solves. Where most of the time goes is where to learn next.'],
    plan: [['Days 1 to 4', 'If the blocks are slow, work on their order.', lesson('order')], ['Days 5 to 9', 'If the top is slow, learn the three triangles.', lesson('triangles')], ['Days 10 to 14', 'If both are quick, look at the whole top set.', lesson('whole-top')]],
    stop: 'Take one set at a time, and only the cases that come up often.',
    points: () => false },
]);

export const COURSE = dressed('fto', { event: 'fto', name: 'fto', lessons: LESSONS, p: M, scramble: 'fto', hold: 'White on top, green below it, a corner towards you.', keys: KEYS, rounds: ROUNDS, check: ['moves', 'first-centre', 'centres', 'last-bottom', 'finish'], stuck: STUCK,
  watch: watchOf(Object.fromEntries(['first-centre', 'centres', 'last-bottom', 'finish'].map(id => [id, titled(id)]))) }, ['hold', 'keys', 'rounds', 'stuck', 'watch']);
export const courseOf = () => COURSE;
