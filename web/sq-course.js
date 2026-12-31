// Square-1: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { dressed } from './schemes.js';
import { LESSONS } from './sq-text.js';
import { M } from './sq-lib.js';
import { renderDrill, renderTask } from './sq-tasks.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';
import { pick } from './event-drill.js';

const task = kind => ['task', kind, renderTask], drill = kind => ['task', kind, renderDrill], { lesson, page } = linksOf('sq', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;
const BAR3 = { need: 3, of: 4, check: 1 };
const short = c => c.set === 'cs' && c.algs[0].moves <= 3, four = c => c.set === 'cs' && c.algs[0].moves === 4, oneLayer = c => c.set === 'ep' && c.group === 'One layer';
const often = c => c.set === 'ep' && c.odds[0] === 16;
const turned = () => `${pick([0, 3, 6, -3])},${pick([0, 3, 6, -3])}`;
const which = (cases, ask) => ['read', cases, { turned, ask: `${ask} The top is on the left, the bottom on the right. Either layer may be turned.` }];

const KEYS = {
  pieces: 'A corner is twice as wide as an edge, and every layer has twelve steps.',
  moves: 'The first number turns the top, the second the bottom, clockwise as you look straight at each.',
  cut: 'A slice needs the cut free in front and at the back, in both layers.',
  steps: 'Shape, corners, edges, corner places, edge places, and the middle last.',
  'count-edges': 'Count the corners, then the edges between one corner and the next.',
  shape: 'Learn it from the end: one slice from the square is a kite on both layers.',
  corners: 'Turn by quarters, put the wrong corners where your line says, then slice.',
  edges: 'Find your line in the table, hold the wrong edges as it says, and do A or B.',
  'corner-places': 'Two matching corners on a side tell you the case. Hold Adj on both layers with the pairs at the back.',
  'edge-places': 'Turn the corners to their sides first, then see which edges are home.',
  parity: 'An odd number of trades on one layer and an even number on the other is parity.',
  middle: 'After an odd number of slices the middle is turned over. Fix it last.',
  whole: 'Finish each step and check it before you start the next.',
  'shapes-more': 'A shape of four slices turns into one you know after a single slice.',
  look: 'Learn what comes up most, and turn the layer into place with the last move before it.',
  hands: 'Small steps such as 1,0 need care, or the next slice is blocked.',
  next: 'All the short steps in one alg each come before the parity count.',
};

const ASK = {
  pieces: [
    ['A layer has six corners. How many edges does it have?', ['None', 'Six', 'Two'], 'A corner takes two of the twelve steps, so six corners fill the layer.'],
    ['A layer has five corners. How many edges are there?', ['Two', 'Five', 'Seven'], 'Five corners take ten steps, and two edges fill the rest.'],
    ['A layer has two corners. How many edges are there?', ['Eight', 'Four', 'Ten'], 'Two corners take four steps, and eight edges take one each.'],
    ['Your top has four corners and four edges. Do you know that it is a square?', ['No, the pieces can come in another order', 'Yes, always', 'Yes, if the middle fits'], 'The same pieces make many shapes. Square has an edge between each two corners.'],
    ['In front, the narrow part of the middle is on the right, and red is in front. What happened?', ['The middle is turned over', 'The top is turned', 'You are holding it upside down'], 'Held as here the narrow part is on the left. On the right means the middle is turned over.'],
    ['Why does a Square-1 lose its square look?', ['A slice can put corners and edges where the others were', 'The middle turns with every layer', 'A layer turns by thirds'], 'A corner is twice as wide as an edge, and a slice swaps halves of the two layers.'],
  ],
  steps: [
    ['Both layers are square, and the yellow and white corners are mixed. What now?', ['Corners to their layers', 'Edge places', 'Corner places'], 'After the shape come the corners, then the edges, then the places.'],
    ['The corners are in their layers and the top has white edges. What is next?', ['Edges to their layers', 'Parity', 'The middle'], 'Edges up comes before any place is looked at.'],
    ['Yellow is all on top and white all below, but the side colours are mixed. What first?', ['Corner places', 'Edge places', 'The middle'], 'Corners go to their places before the edges.'],
    ['Only the middle is turned over. What do you do?', ['Use its short alg at the very end', 'Start again from the shape', 'Run the edge places once more'], 'The middle is the last thing to fix.'],
    ['You are lost in the middle of the corners step. What do you do?', ['Go back to the first step that is not done', 'Keep turning until it looks right', 'Scramble again'], 'Every step can be started again.'],
    ['Edges are all that is left and two of them in one layer must trade. What is this?', ['Parity', 'A turned middle', 'A wrong shape'], 'An odd number of trades is left, and parity algs change that.'],
    ['You have eight algs for a solve and one case seems not to fit. What do you do?', ['Do one of them, look again and go on', 'Give up the step', 'Do the shape again'], 'Some algs are done more than once, with a look in between.'],
  ],
  corners: [
    ['Both layers show two neighbouring wrong corners. Where do they go?', ['Both pairs to the right, then slice', 'One pair to the front, one to the back', 'Both pairs to the left, then slice'], 'Two pairs on the right trade layers in one slice.'],
    ['Three corners are wrong on each layer. What do you do?', ['Two of them to the right on each layer, then slice', 'One to the front, then slice twice', 'Turn the middle over first'], 'One wrong corner is then left on each layer.'],
    ['All four corners are wrong on both layers. What does one slice leave?', ['Two neighbours on both layers', 'All four again', 'One wrong on both layers'], 'Then use the line for two neighbours.'],
    ['Two neighbours on top and two across below. What do you do?', ['Turn the neighbours to the right and slice', 'Turn both across to the front', 'Do the line for one wrong'], 'One wrong corner is left.'],
    ['Two corners across are wrong on both layers. Where do you put one on top and one below?', ['Front right on top, back right below', 'Front left on top, front left below', 'Back left on both'], 'One slice then leaves two neighbours on each layer.'],
    ['One corner is wrong on each layer. Which alg?', ['0,-1 / -3,0 / 0,1', '0,-1 / 0,1', '/ 6,6 /'], 'Hold it at front left on top and front right below first.'],
    ['Between the slices you turned a layer by 1. What is wrong?', ['The layer is no longer square', 'Nothing, any turn will do', 'The corners change layers'], 'Quarter turns, 3 or -3, keep the layers square.'],
  ],
  edges: [
    ['Two wrong edges lie across on both layers, in front and at the back. Which alg?', ['A, and nothing is left', 'B, and nothing is left', 'A, and two neighbours are left'], 'A, with the wrong edges in front and at the back, solves this.'],
    ['Two neighbouring wrong edges on both layers, front and right on top, front and left below?', ['B', 'A', 'A twice'], 'That is the line B was made for.'],
    ['All four edges are wrong on both layers. What is left after A?', ['Two across on both layers', 'Nothing', 'Three wrong'], 'Then use A once more with the edges held as the line for two across.'],
    ['Exactly one edge is wrong on each layer. Which alg first?', ['A', 'B', 'Neither, scramble again'], 'With the top one at the back and the lower one on the right, A leaves a known line.'],
    ['Three edges are wrong on each layer. What is left after A?', ['Neighbours on top and across below', 'Nothing', 'All four'], 'Then use the line for that mix.'],
    ['After your alg a corner is in the wrong layer. What happened?', ['A turn or a sign in the alg was wrong', 'That alg always moves corners', 'The middle turned over'], 'A and B move edges between the layers and leave the corners.'],
    ['Wrong edges: neighbours on top, across below. Which alg, and what is left?', ['B, and two neighbours on both', 'A, and nothing', 'B, and nothing'], 'Hold the top pair front and left, the lower pair front and back.'],
  ],
  'corner-places': [
    ['Each side of a layer shows two corners of the same colour. What is that layer?', ['Its corners are done', 'Adj', 'Opp'], 'Matching colours on all four sides mean the corners are in place.'],
    ['Exactly one side of a layer matches. What is the layer?', ['Adj', 'Opp', 'Solved'], 'Two neighbours have to trade places.'],
    ['No side of a layer matches. What is it?', ['Opp', 'Adj', 'A parity'], 'Two corners across from each other have to trade.'],
    ['Both layers are Adj. Where do you hold the matching pairs?', ['At the back', 'In front', 'One front and one back'], 'With both pairs at the back the short alg puts all corners home.'],
    ['One layer is solved and one is Adj. How do you hold the solved one?', ['Any way you like', 'With yellow in front', 'With its pair at the back'], 'A layer without exactly one matching side can be held any way.'],
    ['After one alg both layers show one matching side. What now?', ['Bring both pairs to the back and do it again', 'Do the parity alg', 'Start the edges'], 'The first alg leaves Adj on both layers.'],
  ],
  'edge-places': [
    ['Before you look at the edges, what must be true?', ['The corners of both layers are home', 'The middle fits', 'There is no parity'], 'Turn each layer until its corners fit the sides.'],
    ['Two edges across from each other trade places. What is the name?', ['Opp', 'Adj', 'Ua'], 'Adj is for two neighbours, Ua for three going round.'],
    ['Three edges go round on a layer. Which names are these?', ['Ua and Ub', 'H and Z', 'Opp and Adj'], 'The names are those of the 3x3.'],
    ['You know only Opp and Adj on both layers. Can you solve any case without parity?', ['Yes, with turns in between', 'No, you need all 49', 'Only if one layer is solved'], 'The two algs, one after the other, do every case without parity.'],
    ['The case finder says your edges do not fit. What do you check first?', ['That the corners of both layers are home', 'That the middle is right', 'That the top is yellow'], 'The finder reads edges against home corners.'],
    ['Which cases are worth learning after the two algs?', ['Cases with only one layer to solve', 'All parity algs', 'The seven slice shapes'], 'They are the next step in the lesson.'],
  ],
  whole: [
    ['Your puzzle stops looking like the picture. What do you do?', ['Go back to the last step that matched and do the turn before its alg again', 'Scramble again from here', 'Go on and fix it at the end'], 'A missing turn is the usual cause.'],
    ['During the shape, what do you look at?', ['Only corners and edges, not colours', 'The top colour', 'The side colours'], 'Colours come after the layers are square.'],
    ['After the edges are up you have two corner algs to do. Why twice?', ['The first leaves a case the second finishes', 'The first one failed', 'Parity needs two'], 'One alg is enough, twice at most.'],
    ['When do you count for parity?', ['After the corner places, before the edge places', 'Before the shape', 'After the middle'], 'By then the corners are home and the trades can be counted.'],
    ['When do you fix the middle?', ['At the very end', 'Before the corners', 'Before the parity alg'], 'An alg before the end may put it right for free.'],
    ['You are about to scramble. How do you hold the puzzle?', ['Yellow on top, red in front, narrow middle on the left', 'White on top, green in front', 'Yellow on top, narrow middle on the right'], 'The pictures and the algs start from a solved puzzle held that way.'],
  ],
  look: [
    ['You know two corner cases and two edge cases. What do you learn next?', ['The other corners up and edges up cases', 'All the edge places', 'The parity algs'], 'You meet one of them in about six of seven solves.'],
    ['After those, what comes next?', ['The corner places', 'The seven slice shapes', 'The edge places with one layer'], 'The lesson puts the corner places after the steps up.'],
    ['Which edge place cases come up most?', ['Adj on both layers and three cycles on both', 'H on one layer', 'Z on one layer'], 'Each comes up sixteen times in 288 solves without parity.'],
    ['When do you turn a layer to fit the picture of your next case?', ['With the last slice of the step before', 'After a second look', 'In the middle of the alg'], 'The turn is part of the alg anyway.'],
    ['Which habit makes a solve take fewer looks?', ['One alg for each short step', 'Two shorter algs for each step', 'Turning the middle first'], 'Each case has its alg, so no step needs a second look.'],
    ['Your solves often end in the same case. What do you do?', ['Learn that one before rare ones', 'Ignore it, it is rare', 'Learn the longest ones first'], 'What comes up most saves the most.'],
  ],
  next: [
    ['You still use two algs for some steps. What first?', ['One alg for each short step', 'Count parity in the shape', 'Learn seven slice shapes'], 'The short steps come before the shapes and the counting.'],
    ['After the short steps, which set is next?', ['The edge places', 'The parity algs', 'The middle'], 'The shapes can grow beside them.'],
    ['How do fast solvers avoid the parity alg?', ['They choose the way to the square during inspection', 'They turn the middle first', 'They use a longer scramble'], 'They count before the first slice and take the other way.'],
    ['What do you need to choose between two ways for a shape?', ['A second way for each shape and a count of trades', 'Only the first way', 'A longer alg for the corners'], 'The page Parity in the shape has both.'],
    ['Your way to the square ends in parity nearly every other time. Is that wrong?', ['No, half of all solves have parity', 'Yes, your shape alg is wrong', 'Yes, you turned the middle'], 'Without counting, chance decides.'],
    ['Should you learn all shapes before the edge places?', ['No, learn a few shapes at a time beside them', 'Yes, all 170 pairs first', 'Only the edge places matter'], 'The shapes grow beside the other steps.'],
  ],
};

const ROUNDS = {
  pieces: { do: ['ask', ASK.pieces] },
  moves: { do: ['move', ['1,0', '-1,0', '0,1', '0,-1', '3,0', '-3,0', '0,3', '0,-3', '/']] },
  cut: { do: drill('cut') },
  steps: { do: ['ask', ASK.steps] },
  'count-edges': { do: drill('name') },
  shape: { do: [drill('short'), which(short, 'Which shapes are these?'), ['next', short]] },
  corners: { do: [task('corners'), ['ask', ASK.corners]] },
  edges: { do: [task('edges'), ['ask', ASK.edges]] },
  'corner-places': { do: [which('cp', 'Which corner case is this?'), ['ask', ASK['corner-places']], ['do', 'Name both layers, hold them as the lesson says and put all the corners home.', { scramble: 'cp' }]], bar: BAR3 },
  'edge-places': { do: [which(oneLayer, 'Which edge case is this?'), ['ask', ASK['edge-places']], ['next', ['ep-9', 'ep-10']], ['do', 'Turn the corners home, then do the alg of your case.', { scramble: ['ep-9', 'ep-10'] }]], bar: BAR3 },
  parity: { do: [drill('parity'), ['do', 'Solve as far as the corner places, say parity or not, and only then do the edges, with the parity alg first if needed.', { scramble: true }]], bar: BAR3 },
  middle: { do: [drill('middle'), ['do', 'From a solved puzzle, do / 6,0 / 6,0 / 6,0 twice. The puzzle ends solved, the middle included.', {}]], bar: BAR3 },
  whole: { do: [['do', 'Solve the whole puzzle step by step, and check each step before the next.', { scramble: true, clock: true }], ['ask', ASK.whole]], bar: { need: 2, of: 3, check: 1 } },
  'shapes-more': { do: [which(four, 'Which shapes are these?'), ['next', four]] },
  look: { do: [['ask', ASK.look], which(often, 'Which edge case is this?')] },
  hands: { do: ['do', 'Do 1,0 / -1,-1 / 0,1 six times slowly. The slice never sticks, and the puzzle ends as it began.', { clock: true }], bar: BAR3 },
  next: { do: ['ask', ASK.next] },
};

const STUCK = [
  { id: 'shape', title: 'I have to look up the shape every time', watch: 'shape',
    why: ['You read the finder slice by slice, so nothing stays. A shape is kept when you have named it yourself first.', 'Or you learn shapes in any order. From the end, each new one leads to something you know.'],
    test: ['Give yourself ten random shapes and name both layers. If the names come slowly, start with naming. If the names come but not the way, start with the algs.'],
    plan: [['Days 1 to 4', 'Name layers until you no longer count.', lesson('count-edges')], ['Days 5 to 9', 'The seventeen cases of up to three slices, a few a day.', lesson('shape')], ['Days 10 to 14', 'Random shapes your own way, then compare.', page('Practise a shape', 'sq', 'practice:shape')]],
    stop: 'When you make the square without the finder most of the time, take the shapes with four slices.',
    points: d => (d.share('shape') ?? 1) < .5 || (d.share('count-edges') ?? 1) < .5 },
  { id: 'jam', title: 'The slice jams', watch: 'cut',
    why: ['A corner lies a little across the cut. The small turns 1,0 and 0,-1 are the hardest to hit, and a layer can stop just short.', 'Never force it. A slice that does not move has a corner in its way.'],
    test: ['Before each slice, look along the cut in front and at the back, in both layers. If it is clear and the slice still sticks, the layers are not lined up.'],
    plan: [['Days 1 to 3', 'Say where the cut is blocked before you turn.', lesson('cut')], ['Days 4 to 9', 'One short alg again and again, slowly.', lesson('hands')], ['Days 10 to 14', 'The same algs at an easy pace with a steady hold.', page('Practise the algs', 'sq', 'practice:alg')]],
    stop: 'When you stop looking along the cut and nothing jams, this is done.',
    points: d => slipSum(d, 'cut') > 3 || (d.share('cut') ?? 1) < .5 },
  { id: 'steps', title: 'I get lost in the corners and edges', watch: 'corners',
    why: ['You turn a layer by something else than a quarter, or you use the line of a case you only nearly have.', 'Count the wrong pieces and say which kind they are before you touch a layer.'],
    test: ['At each case, say the line you will use before you move anything. If you hesitate, the cases are not yet known.'],
    plan: [['Days 1 to 4', 'Corners with the lines open, then without.', lesson('corners')], ['Days 5 to 9', 'Edges with A and B.', lesson('edges')], ['Days 10 to 14', 'Both steps your own way, one after the other.', page('Corners up', 'sq', 'practice:corners')]],
    stop: 'When a week goes by without a corner changing layers by mistake, move on to places.',
    points: d => slipSum(d, 'corners', 'edges') > 3 || (d.share('corners') ?? 1) < .5 || (d.share('edges') ?? 1) < .5 },
  { id: 'places', title: 'I cannot tell which case the places are', watch: 'corner-places',
    why: ['You read side colours one piece at a time. A side shows either a matching pair or not, and that is the whole clue.', 'For edges, the corners have to be home first, or every edge looks wrong.'],
    test: ['Turn a layer to its corners and say which edges are home. If you need to turn again, you were early.'],
    plan: [['Days 1 to 4', 'Corner places: find the matching side first.', lesson('corner-places')], ['Days 5 to 10', 'Edge places with the two algs.', lesson('edge-places')], ['Days 11 to 14', 'Name the cases from the pictures.', page('Name the cases', 'sq', 'practice:name')]],
    stop: 'When nine of ten cases are named without thinking, learn more algs instead.',
    points: d => slipSum(d, 'misread') > 3 },
  { id: 'parity', title: 'Parity costs me the solve', watch: 'parity',
    why: ['You find out only at the end, and the alg has ten slices. It is long, and one wrong turn loses the whole solve.', 'Half of all solves have it, so it is worth making the alg easy first.'],
    test: ['Do the parity alg from a solved puzzle four times in a row. If you do not come back to solved, the alg is not yet yours.'],
    plan: [['Days 1 to 4', 'The alg slowly, ten times a day, with a pause halfway.', lesson('parity')], ['Days 5 to 9', 'Say parity or not on corners home positions.', lesson('parity')], ['Days 10 to 14', 'Count in the shape to choose your way.', page('Parity in the shape', 'sq', 'parity')]],
    stop: 'When the alg never fails, decide whether counting before the first slice is worth it for you.',
    points: d => slipSum(d, 'thread') > 3 || (d.share('parity') ?? 1) < .5 },
  { id: 'forget', title: 'I forget algs I have learned', watch: 'edges',
    why: ['Numbers with commas are easy to muddle, and new ones push out old ones. An alg stays when you had to remember it several times, with days in between.'],
    test: ['Write out the eight algs of the first solve from memory. The ones that are wrong were copied, not learned.'],
    plan: [['Days 1 to 3', 'Nothing new. Repeat only what is due.', page('Reviews', 'due')], ['Days 4 to 9', 'Say each alg in groups of turns with a slice between.', page('Pick up the thread', 'sq', 'practice:thread')], ['Days 10 to 14', 'Use them in solves, even when it takes longer.', page('Timer', 'timer', 'square1')]],
    stop: 'When a week goes by without a forgotten alg, add new cases again.',
    points: d => slipSum(d, 'help') > 3 },
  { id: 'plateau', title: 'My times have not moved for weeks', watch: 'total',
    why: ['Solving alone repeats what you can do already, with its pauses. On a Square-1 a long look at the shape and a second look later are usual.'],
    test: ['Do the check-up. It takes a few minutes and shows which step is weak.'],
    plan: [['Day 1', 'The check-up, and one of the two lessons it names.', page('Check-up', 'sq', 'checkup')], ['Days 2 to 9', 'Ten minutes a day on that lesson, then ten solves.', page('All lessons', 'sq', 'lessons')], ['Days 10 to 14', 'Look longer before you start, and solve without a pause.', page('Timer', 'timer', 'square1')]],
    stop: 'If the time does not move after two weeks, take the next set from your study plan.',
    points: standsStill },
  { id: 'next', title: 'What should I learn next?', watch: 'total',
    why: ['The short steps come first. They are met in most solves and take little to learn, while shapes and parity counting take longer.'],
    test: ['Note which steps you still do with two looks. Those are the ones to learn.'],
    plan: [['Days 1 to 7', 'The other corners up and edges up, then the corner places.', lesson('look')], ['Days 8 to 14', 'Edge places that come up often, or shapes with four slices.', lesson('shapes-more')]],
    stop: 'If your shapes are still slow, keep to them before anything else.',
    points: () => false },
];

export const COURSE = dressed('sq', { event: 'sq', name: 'sq', lessons: LESSONS, p: M, scramble: 'square1', hold: 'Yellow on top, red in front, the narrow part of the middle on the left.', keys: KEYS, rounds: ROUNDS,
  check: ['count-edges', 'shape', 'corners', 'edges', 'corner-places', 'parity'], stuck: STUCK,
  watch: watchOf(Object.fromEntries(['shape', 'cut', 'corners', 'edges', 'corner-places', 'parity'].map(id => [id, titled(id)]))) }, ['hold', 'keys', 'rounds', 'stuck', 'watch']);
export const courseOf = () => COURSE;
